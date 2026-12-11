import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({
  default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() },
}));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import { deadlineStatus } from './constants.js';
import Opportunities from './pages/Opportunities.jsx';
import OpportunityDetail from './pages/OpportunityDetail.jsx';
import PostOpportunity, { validate } from './pages/PostOpportunity.jsx';

const FUTURE_ISO = new Date(Date.now() + 5 * 86400000).toISOString();
const FUTURE_DATE = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Karachi' }).format(
  new Date(Date.now() + 5 * 86400000),
);
const PAST_ISO = new Date(Date.now() - 3 * 86400000).toISOString();

const OPEN_OPP = {
  id: 'o1',
  type: 'internship',
  title: 'Software Engineering Intern',
  organization: 'Systems Limited',
  location: 'Islamabad',
  description: 'Paid 10-week full-stack engineering internship for CS/SE students.',
  deadline: FUTURE_ISO,
  closed: false,
  status: 'open',
  applyLink: 'https://www.systemsltd.com/careers',
  postedByName: 'Ayesha Malik',
  postedBy: { name: 'Ayesha Malik', role: 'alumni', verified: true },
  mine: false,
  isSample: true,
};

const CLOSED_OPP = {
  ...OPEN_OPP,
  id: 'o2',
  type: 'referral',
  title: 'Winter AI Research Referral',
  organization: 'NCAI Lab',
  deadline: PAST_ISO,
  closed: true,
  status: 'closed',
};

const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/opportunities" element={<Opportunities />} />
          <Route path="/opportunities/new" element={<PostOpportunity />} />
          <Route path="/opportunities/:id/edit" element={<PostOpportunity />} />
          <Route path="/opportunities/:id" element={<OpportunityDetail />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('deadlineStatus & validate', () => {
  test('formats remaining days and past deadlines', () => {
    const base = new Date('2026-12-10T10:00:00+05:00').getTime();
    expect(deadlineStatus(new Date(base + 5 * 86400000).toISOString(), base)).toMatchObject({
      closed: false,
      label: 'Closes in 5 days',
    });
    expect(deadlineStatus(new Date(base + 6 * 3600000).toISOString(), base)).toMatchObject({
      closed: false,
      label: 'Closes today',
    });
    expect(deadlineStatus(new Date(base - 60000).toISOString(), base)).toMatchObject({
      closed: true,
      label: 'Closed',
    });
  });

  test('flags missing or invalid fields and past deadlines', () => {
    const bad = validate(
      {
        type: '',
        title: 'x',
        organization: '',
        location: '',
        deadline: '2026-01-01',
        applyLink: 'not-a-link',
        description: 'short',
      },
      { now: new Date('2026-12-10T10:00:00+05:00').getTime() },
    );
    expect(Object.keys(bad).sort()).toEqual([
      'applyLink',
      'deadline',
      'description',
      'location',
      'organization',
      'title',
      'type',
    ]);

    const ok = validate(
      {
        type: 'job',
        title: 'Junior Frontend Engineer',
        organization: 'SadaPay Tech',
        location: 'Remote',
        deadline: '2026-12-28',
        applyLink: 'https://sadapay.pk/careers',
        description: 'Entry-level React role for graduating NUST students.',
      },
      { now: new Date('2026-12-10T10:00:00+05:00').getTime() },
    );
    expect(ok).toEqual({});
  });
});

describe('Opportunities board (/opportunities)', () => {
  test('shows open and closed items, sample banner, and filters by type chip', async () => {
    http.get.mockResolvedValue({ data: { opportunities: [OPEN_OPP, CLOSED_OPP], total: 2 } });
    renderAt('/opportunities');

    expect(await screen.findByRole('link', { name: 'Software Engineering Intern' })).toBeInTheDocument();
    expect(screen.getByText('Winter AI Research Referral')).toBeInTheDocument();
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(screen.getByText(/sample data/i)).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'Referrals' }));
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/reviews/opportunities', { params: { type: 'referral' } }),
    );
  });

  test('sends open=true and mine=true filters to the API', async () => {
    http.get.mockResolvedValue({ data: { opportunities: [OPEN_OPP], total: 1 } });
    renderAt('/opportunities');
    await screen.findByRole('link', { name: 'Software Engineering Intern' });

    await userEvent.click(screen.getByLabelText(/open only/i));
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/reviews/opportunities', { params: { open: 'true' } }),
    );

    await userEvent.click(screen.getByLabelText(/my posts only/i));
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/reviews/opportunities', {
        params: { open: 'true', mine: 'true' },
      }),
    );
  });

  test('renders empty and error states cleanly', async () => {
    http.get.mockResolvedValueOnce({ data: { opportunities: [], total: 0 } });
    const { unmount } = renderAt('/opportunities');
    expect(await screen.findByText('No opportunities match')).toBeInTheDocument();
    unmount();

    http.get.mockRejectedValueOnce({ message: 'Database unavailable' });
    renderAt('/opportunities');
    expect(await screen.findByText('Database unavailable')).toBeInTheDocument();
  });
});

describe('OpportunityDetail (/opportunities/:id)', () => {
  test('visitor sees Apply link and Report button without edit/delete controls', async () => {
    http.get.mockResolvedValue({ data: { opportunity: OPEN_OPP, canManage: false } });
    renderAt('/opportunities/o1');

    expect(await screen.findByRole('heading', { name: 'Software Engineering Intern' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /apply now/i })).toHaveAttribute(
      'href',
      'https://www.systemsltd.com/careers',
    );
    expect(screen.getByRole('button', { name: /report opportunity/i })).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /edit/i })).not.toBeInTheDocument();
  });

  test('poster or staff sees Edit and Delete controls and can delete', async () => {
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    http.get.mockResolvedValue({
      data: {
        opportunity: { ...OPEN_OPP, mine: true },
        canManage: true,
      },
    });
    http.delete.mockResolvedValue({});
    renderAt('/opportunities/o1');

    expect(await screen.findByRole('link', { name: /edit/i })).toHaveAttribute('href', '/opportunities/o1/edit');
    await userEvent.click(screen.getByRole('button', { name: /delete/i }));
    await waitFor(() => expect(http.delete).toHaveBeenCalledWith('/reviews/opportunities/o1'));
  });

  test('missing opportunity shows a friendly 404 message', async () => {
    http.get.mockRejectedValue({ status: 404, message: 'Not found' });
    renderAt('/opportunities/missing');
    expect(await screen.findByText(/does not exist or was removed/i)).toBeInTheDocument();
  });
});

describe('PostOpportunity (/opportunities/new and /opportunities/:id/edit)', () => {
  test('validates required fields and posts a valid opportunity', async () => {
    http.post.mockResolvedValue({ data: { opportunity: OPEN_OPP } });
    renderAt('/opportunities/new');

    await userEvent.click(screen.getByRole('button', { name: /publish opportunity/i }));
    expect(await screen.findByText('Choose internship, job or referral')).toBeInTheDocument();
    expect(http.post).not.toHaveBeenCalled();

    await userEvent.selectOptions(screen.getByLabelText('Opportunity type'), 'internship');
    await userEvent.type(screen.getByLabelText('Role title'), 'Software Engineering Intern');
    await userEvent.type(screen.getByLabelText('Organization'), 'Systems Limited');
    await userEvent.type(screen.getByLabelText('Location'), 'Islamabad');
    await userEvent.type(screen.getByLabelText('Application deadline'), FUTURE_DATE);
    await userEvent.type(screen.getByLabelText(/application link/i), 'https://www.systemsltd.com/careers');
    await userEvent.type(
      screen.getByLabelText('Description'),
      'Paid 10-week full-stack engineering internship for CS/SE students.',
    );
    await userEvent.click(screen.getByRole('button', { name: /publish opportunity/i }));

    await waitFor(() =>
      expect(http.post).toHaveBeenCalledWith('/reviews/opportunities', {
        type: 'internship',
        title: 'Software Engineering Intern',
        organization: 'Systems Limited',
        location: 'Islamabad',
        deadline: FUTURE_DATE,
        applyLink: 'https://www.systemsltd.com/careers',
        description: 'Paid 10-week full-stack engineering internship for CS/SE students.',
      }),
    );
  });

  test('editing pre-fills the form and saves with PATCH', async () => {
    http.get.mockResolvedValue({ data: { opportunity: { ...OPEN_OPP, mine: true }, canManage: true } });
    http.patch.mockResolvedValue({ data: { opportunity: OPEN_OPP } });
    renderAt('/opportunities/o1/edit');

    expect(await screen.findByDisplayValue('Software Engineering Intern')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /save changes/i }));
    await waitFor(() =>
      expect(http.patch).toHaveBeenCalledWith(
        '/reviews/opportunities/o1',
        expect.objectContaining({ type: 'internship', organization: 'Systems Limited' }),
      ),
    );
  });

  test('blocks unauthorized users from opening the edit form', async () => {
    http.get.mockResolvedValue({ data: { opportunity: OPEN_OPP, canManage: false } });
    renderAt('/opportunities/o1/edit');
    expect(await screen.findByText(/only the poster or staff can edit/i)).toBeInTheDocument();
  });
});
