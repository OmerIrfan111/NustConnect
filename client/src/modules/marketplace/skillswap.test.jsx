import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import SkillSwap from './pages/SkillSwap.jsx';
import SkillDetails from './pages/SkillDetails.jsx';
import PostSkill, { validate } from './pages/PostSkill.jsx';

const POST = {
  id: 'p1',
  kind: 'offer',
  title: 'Python tutoring',
  description: 'I can help with CS-101 problem sets.',
  skills: ['python', 'algorithms'],
  contactPreference: 'in-app',
  status: 'open',
  isSample: true,
  owner: { id: 'o1', name: 'Ayesha Malik', verified: true },
};
const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/skillswap" element={<SkillSwap />} />
          <Route path="/skillswap/new" element={<PostSkill />} />
          <Route path="/skillswap/:id/edit" element={<PostSkill />} />
          <Route path="/skillswap/:id" element={<SkillDetails />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('validate', () => {
  test('flags every missing field and too many skills', () => {
    expect(Object.keys(validate({ kind: '', title: '', description: '', skills: '' }))).toEqual([
      'kind',
      'title',
      'description',
      'skills',
    ]);
    expect(
      validate({ kind: 'team', title: 'Robot', description: 'A robotics team.', skills: 'a,b,c,d,e,f,g,h,i' }).skills,
    ).toMatch(/at most 8/);
    expect(validate({ kind: 'team', title: 'Robot', description: 'A robotics team.', skills: 'ros' })).toEqual({});
  });
});

describe('SkillSwap list', () => {
  test('shows posts, the sample banner and skill chips, and filters by tab', async () => {
    http.get.mockResolvedValue({ data: { posts: [POST], total: 1, topSkills: [{ skill: 'python', count: 1 }] } });
    renderAt('/skillswap');
    expect(await screen.findByRole('link', { name: 'Python tutoring' })).toBeInTheDocument();
    expect(screen.getByText(/sample data/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /team finder/i }));
    await waitFor(() => expect(http.get).toHaveBeenLastCalledWith('/marketplace/skills', { params: { kind: 'team' } }));
  });

  test('"My posts only" and a skill chip are sent to the API', async () => {
    http.get.mockResolvedValue({ data: { posts: [POST], total: 1, topSkills: [{ skill: 'python', count: 1 }] } });
    renderAt('/skillswap');
    await screen.findByRole('link', { name: 'Python tutoring' });
    await userEvent.click(screen.getByLabelText(/my posts only/i));
    await waitFor(() => expect(http.get).toHaveBeenLastCalledWith('/marketplace/skills', { params: { mine: 'true' } }));
    await userEvent.click(screen.getByRole('button', { name: /python \(1\)/i }));
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/marketplace/skills', { params: { mine: 'true', skill: 'python' } }),
    );
  });

  test('shows the empty and the error states', async () => {
    http.get.mockResolvedValueOnce({ data: { posts: [], total: 0, topSkills: [] } });
    const { unmount } = renderAt('/skillswap');
    expect(await screen.findByText('No posts match')).toBeInTheDocument();
    unmount();
    http.get.mockRejectedValueOnce({ message: 'Server down' });
    renderAt('/skillswap');
    expect(await screen.findByText('Server down')).toBeInTheDocument();
  });
});

describe('SkillDetails', () => {
  test('a visitor can contact the author once', async () => {
    http.get.mockResolvedValue({ data: { post: POST, isOwner: false, contacted: false } });
    http.post.mockResolvedValue({ data: { contacted: true } });
    renderAt('/skillswap/p1');
    await userEvent.click(await screen.findByRole('button', { name: /contact/i }));
    expect(http.post).toHaveBeenCalledWith('/marketplace/skills/p1/interest');
    expect(await screen.findByRole('button', { name: /author notified/i })).toBeDisabled();
  });

  test('the owner sees edit, close and delete instead of contact', async () => {
    http.get.mockResolvedValue({ data: { post: POST, isOwner: true, contacted: false, interestCount: 2 } });
    http.patch.mockResolvedValue({ data: { post: { ...POST, status: 'closed' } } });
    renderAt('/skillswap/p1');
    expect(await screen.findByText(/2 people have contacted you/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^contact/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /close post/i }));
    expect(http.patch).toHaveBeenCalledWith('/marketplace/skills/p1', { status: 'closed' });
    expect(await screen.findByRole('button', { name: /reopen/i })).toBeInTheDocument();
  });

  test('a missing post shows a friendly error', async () => {
    http.get.mockRejectedValue({ status: 404, message: 'Not found' });
    renderAt('/skillswap/zzz');
    expect(await screen.findByText(/does not exist or was removed/i)).toBeInTheDocument();
  });
});

describe('PostSkill', () => {
  test('refuses an empty form and posts a valid one', async () => {
    http.post.mockResolvedValue({ data: { post: POST } });
    renderAt('/skillswap/new');
    await userEvent.click(screen.getByRole('button', { name: /publish post/i }));
    expect(await screen.findByText('Choose offer, request or team')).toBeInTheDocument();
    expect(http.post).not.toHaveBeenCalled();

    await userEvent.selectOptions(screen.getByLabelText(/what kind of post/i), 'offer');
    await userEvent.type(screen.getByLabelText('Title'), 'Python tutoring');
    await userEvent.type(screen.getByLabelText('Description'), 'I can help with CS-101.');
    await userEvent.type(screen.getByLabelText(/skills/i), 'python, algorithms');
    await userEvent.click(screen.getByRole('button', { name: /publish post/i }));
    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('/marketplace/skills', {
        kind: 'offer',
        title: 'Python tutoring',
        description: 'I can help with CS-101.',
        skills: 'python, algorithms',
        contactPreference: 'in-app',
      }),
    );
  });

  test('editing loads the post into the form and saves with PATCH', async () => {
    http.get.mockResolvedValue({ data: { post: POST, isOwner: true } });
    http.patch.mockResolvedValue({ data: { post: POST } });
    renderAt('/skillswap/p1/edit');
    expect(await screen.findByDisplayValue('Python tutoring')).toBeInTheDocument();
    expect(screen.getByDisplayValue('python, algorithms')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() =>
      expect(http.patch).toHaveBeenCalledWith('/marketplace/skills/p1', expect.objectContaining({ kind: 'offer' })),
    );
  });

  test('someone who is not the author cannot open the edit form', async () => {
    http.get.mockResolvedValue({ data: { post: POST, isOwner: false } });
    renderAt('/skillswap/p1/edit');
    expect(await screen.findByText(/only the author can edit/i)).toBeInTheDocument();
  });
});
