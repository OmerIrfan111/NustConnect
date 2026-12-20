import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), put: vi.fn(), delete: vi.fn() },
}));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import EntityPage from './pages/EntityPage.jsx';
import Compare from './pages/Compare.jsx';
import ReviewDetail from './pages/ReviewDetail.jsx';
import WriteReview from './pages/WriteReview.jsx';
import Alumni from './pages/Alumni.jsx';
import AlumniDetail from './pages/AlumniDetail.jsx';
import AlumniProfileForm, { validate } from './pages/AlumniProfileForm.jsx';
import MentorshipRequests from './pages/MentorshipRequests.jsx';

const CAFE = { id: 'e1', name: 'Concordia', type: 'cafe', department: '', avgRating: 3, reviewCount: 2 };
const RETRO = { ...CAFE, id: 'e2', name: 'Retro Cafe', avgRating: 5, reviewCount: 1 };
const DIST = { 1: 0, 2: 1, 3: 0, 4: 1, 5: 0 };
const REVIEW = {
  id: 'r1',
  entity: { id: 'e1', type: 'cafe', name: 'Concordia', department: '' },
  author: { name: 'Anonymous Student', anonymous: true },
  mine: false,
  rating: 4,
  title: 'Nice biryani',
  body: 'Good food and quick service at lunch.',
  helpfulCount: 2,
  votedHelpful: false,
  createdAt: '2026-12-02T10:00:00.000Z',
};
const MENTOR = {
  id: 'p1',
  name: 'Hina Alumna',
  headline: 'SWE at Careem',
  company: 'Careem',
  field: 'software',
  school: 'SEECS',
  batch: '2019',
  city: 'Lahore',
  skills: ['react'],
  bio: '',
  mentoring: true,
  contactPreference: 'email',
};
const REQUEST = {
  id: 'q1',
  profileId: 'p1',
  mentorName: 'Hina Alumna',
  studentName: 'Ali',
  topic: 'Backend interviews',
  message: '',
  status: 'requested',
  createdAt: '2026-12-10T10:00:00.000Z',
};
const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

/** Route GET calls by URL; anything unknown rejects like a 404. */
const routeGet = (map) =>
  http.get.mockImplementation((url) =>
    url in map ? Promise.resolve({ data: map[url] }) : Promise.reject({ status: 404, message: 'Not found' }),
  );

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/reviews/compare" element={<Compare />} />
          <Route path="/reviews/place/:id" element={<EntityPage />} />
          <Route path="/reviews/:id/edit" element={<WriteReview />} />
          <Route path="/reviews/:id" element={<ReviewDetail />} />
          <Route path="/alumni" element={<Alumni />} />
          <Route path="/alumni/profile" element={<AlumniProfileForm />} />
          <Route path="/alumni/requests" element={<MentorshipRequests />} />
          <Route path="/alumni/:id" element={<AlumniDetail />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(window, 'confirm').mockReturnValue(true);
});

describe('Entity page and compare', () => {
  test('shows the breakdown and sorts reviews on the server', async () => {
    routeGet({
      '/reviews/entities/e1': { entity: CAFE, distribution: DIST, myReviewId: null },
      '/reviews/reviews': { reviews: [REVIEW], total: 1 },
    });
    renderAt('/reviews/place/e1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Concordia' })).toBeInTheDocument();
    expect(screen.getByLabelText('4 stars: 1 review')).toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'helpful');
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/reviews/reviews', {
        params: { entityId: 'e1', sort: 'helpful', limit: 50 },
      }),
    );
  });

  test('compares two places side by side', async () => {
    routeGet({
      '/reviews/entities': { entities: [CAFE, RETRO] },
      '/reviews/compare': {
        compare: [
          { entity: CAFE, distribution: DIST, topReview: REVIEW },
          { entity: RETRO, distribution: { 5: 1 }, topReview: null },
        ],
      },
    });
    renderAt('/reviews/compare?type=cafe&a=e1');
    expect(await screen.findByText('Pick two to compare')).toBeInTheDocument();
    await screen.findAllByRole('option', { name: 'Retro Cafe' });
    await userEvent.selectOptions(screen.getByLabelText('Second'), 'e2');
    expect(await screen.findByRole('link', { name: 'Retro Cafe' })).toHaveAttribute('href', '/reviews/place/e2');
    expect(http.get).toHaveBeenCalledWith('/reviews/compare', { params: { ids: 'e1,e2' } });
  });
});

describe('Helpful votes and own review', () => {
  const stats = { avgRating: 4, reviewCount: 1 };
  test('votes, then takes the vote back', async () => {
    routeGet({ '/reviews/reviews/r1': { review: REVIEW, entityStats: stats } });
    http.post.mockResolvedValue({ data: { helpfulCount: 3, votedHelpful: true } });
    http.delete.mockResolvedValue({ data: { helpfulCount: 2, votedHelpful: false } });
    renderAt('/reviews/r1');
    await userEvent.click(await screen.findByRole('button', { name: /helpful \(2\)/i }));
    await userEvent.click(await screen.findByRole('button', { name: /helpful \(3\)/i }));
    expect(http.delete).toHaveBeenCalledWith('/reviews/reviews/r1/helpful');
    expect(await screen.findByRole('button', { name: /helpful \(2\)/i })).toHaveAttribute('aria-pressed', 'false');
  });

  test('my own review offers edit and delete, not voting', async () => {
    routeGet({ '/reviews/reviews/r1': { review: { ...REVIEW, mine: true }, entityStats: stats } });
    http.delete.mockResolvedValue({});
    renderAt('/reviews/r1');
    expect(await screen.findByRole('link', { name: /edit review/i })).toHaveAttribute('href', '/reviews/r1/edit');
    expect(screen.queryByRole('button', { name: /helpful/i })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    expect(http.delete).toHaveBeenCalledWith('/reviews/reviews/r1');
  });

  test('edit prefills and PATCHes without changing the place', async () => {
    routeGet({ '/reviews/reviews/r1': { review: { ...REVIEW, mine: true }, entityStats: stats } });
    http.patch.mockResolvedValue({ data: {} });
    renderAt('/reviews/r1/edit');
    const title = await screen.findByLabelText('Review title');
    expect(title).toHaveValue('Nice biryani');
    expect(screen.getByLabelText('Which cafe?')).toBeDisabled();
    await userEvent.clear(title);
    await userEvent.type(title, 'Still nice');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(http.patch).toHaveBeenCalledWith('/reviews/reviews/r1', {
      rating: 4,
      title: 'Still nice',
      body: REVIEW.body,
      anonymous: true,
    });
  });

  test("someone else's review cannot be edited", async () => {
    routeGet({ '/reviews/reviews/r1': { review: REVIEW, entityStats: stats } });
    renderAt('/reviews/r1/edit');
    expect(await screen.findByText(/only edit your own/i)).toBeInTheDocument();
  });
});

describe('Alumni and mentorship', () => {
  test('directory lists alumni; students are not offered a profile', async () => {
    routeGet({
      '/reviews/alumni': { alumni: [MENTOR], total: 1 },
      '/reviews/alumni/me': { profile: null, canCreate: false },
    });
    renderAt('/alumni');
    expect(await screen.findByRole('link', { name: 'Hina Alumna' })).toHaveAttribute('href', '/alumni/p1');
    expect(screen.queryByRole('link', { name: /join the directory/i })).not.toBeInTheDocument();
  });

  test('a student sends a request and sees it pending', async () => {
    routeGet({ '/reviews/alumni/p1': { profile: MENTOR, isMe: false, myRequest: null } });
    http.post.mockResolvedValue({ data: { request: REQUEST } });
    renderAt('/alumni/p1');
    await userEvent.type(await screen.findByLabelText('What would you like help with?'), 'Backend interviews');
    await userEvent.click(screen.getByRole('button', { name: 'Send request' }));
    expect(http.post).toHaveBeenCalledWith('/reviews/alumni/p1/mentorship', { topic: 'Backend interviews', message: '' });
    expect(await screen.findByText('Pending')).toBeInTheDocument();
  });

  test('the mentor accepts a received request', async () => {
    routeGet({ '/reviews/mentorship': { received: [REQUEST], sent: [] } });
    http.patch.mockResolvedValue({ data: { request: { ...REQUEST, status: 'accepted' } } });
    renderAt('/alumni/requests');
    await userEvent.click(await screen.findByRole('button', { name: 'Accept' }));
    expect(http.patch).toHaveBeenCalledWith('/reviews/mentorship/q1', { action: 'accept' });
    expect(await screen.findByText('Accepted')).toBeInTheDocument();
  });

  test('profile form is for alumni only and checks contact details', async () => {
    routeGet({ '/reviews/alumni/me': { profile: null, canCreate: false } });
    renderAt('/alumni/profile');
    expect(await screen.findByText(/only alumni accounts/i)).toBeInTheDocument();
    const f = { headline: 'SWE', batch: '', contactPreference: 'linkedin', contactValue: 'http://evil.example' };
    expect(validate(f).contactValue).toMatch(/LinkedIn/);
    expect(validate({ ...f, contactValue: 'https://www.linkedin.com/in/hina-a' })).toEqual({});
  });
});
