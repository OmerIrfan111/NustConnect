import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import RideDetails from './pages/RideDetails.jsx';
import PostRide from './pages/PostRide.jsx';
import MyRides from './pages/MyRides.jsx';
import Trips from './pages/Trips.jsx';
import PostTrip from './pages/PostTrip.jsx';
import TripDetails from './pages/TripDetails.jsx';

const FUTURE = '2027-01-10T03:00:00.000Z'; // 8:00 AM PKT
const RIDE = {
  id: 'r1',
  from: 'Islamabad F-10',
  to: 'NUST H-12',
  departAt: FUTURE,
  seatsTotal: 3,
  seatsAvailable: 2,
  full: false,
  pricePerSeat: 250,
  pickupPoint: 'F-10 Markaz',
  notes: '',
  status: 'open',
  driver: { id: 'd1', name: 'Ahmed Khan', verified: true },
};
const TRIP = {
  id: 't1',
  title: 'Margalla hike',
  destination: 'Trail 5',
  meetingPoint: 'Gate 1',
  description: 'Bring water.',
  startAt: FUTURE,
  endAt: null,
  visibility: 'open',
  status: 'planned',
  organizer: { id: 'o1', name: 'Sara Ali', verified: true },
  counts: { going: 2, maybe: 0, invited: 0, declined: 0 },
  attendees: [{ userId: 'x1', name: 'Bilal', status: 'going' }],
  myStatus: null,
  rideId: '',
  billId: '',
};
const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

/** Route GET calls by URL; anything unknown rejects like a 404. */
function routeGet(map) {
  http.get.mockImplementation((url) => {
    const hit = Object.entries(map).find(([k]) => url === k);
    return hit ? Promise.resolve({ data: hit[1] }) : Promise.reject({ status: 404, message: 'Not found' });
  });
}

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/rides/mine" element={<MyRides />} />
          <Route path="/rides/:id" element={<RideDetails />} />
          <Route path="/rides/:id/edit" element={<PostRide />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/trips/new" element={<PostTrip />} />
          <Route path="/trips/:id" element={<TripDetails />} />
          <Route path="/trips/:id/edit" element={<PostTrip />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.restoreAllMocks();
});

describe('Ride requests (driver side)', () => {
  const pending = { id: 'q1', passengerName: 'Hamza', seats: 1, status: 'requested', message: '' };

  test('the driver accepts a pending request', async () => {
    routeGet({ '/rideshare/rides/r1': { ride: RIDE, isDriver: true, requests: [pending] } });
    http.patch.mockResolvedValue({ data: { request: { ...pending, status: 'accepted' }, ride: { ...RIDE, seatsAvailable: 1 } } });
    renderAt('/rides/r1');
    await userEvent.click(await screen.findByRole('button', { name: /accept/i }));
    expect(http.patch).toHaveBeenCalledWith('/rideshare/requests/q1', { action: 'accept' });
  });

  test('the driver can cancel the ride after confirming', async () => {
    routeGet({ '/rideshare/rides/r1': { ride: RIDE, isDriver: true, requests: [] } });
    http.post.mockResolvedValue({ data: { ride: { ...RIDE, status: 'cancelled' } } });
    vi.spyOn(window, 'confirm').mockReturnValue(true);
    renderAt('/rides/r1');
    await userEvent.click(await screen.findByRole('button', { name: /cancel ride/i }));
    expect(http.post).toHaveBeenCalledWith('/rideshare/rides/r1/cancel');
  });
});

describe('Edit ride', () => {
  test('prefills the form and saves with PATCH', async () => {
    routeGet({
      '/rideshare/rides/r1': { ride: RIDE, isDriver: true, requests: [] },
      '/campus/locations': [{ name: 'NUST Gate 1' }],
    });
    http.patch.mockResolvedValue({ data: { ride: RIDE } });
    renderAt('/rides/r1/edit');
    expect(await screen.findByRole('heading', { name: 'Edit ride' })).toBeInTheDocument();
    expect(screen.getByLabelText('From')).toHaveValue('Islamabad F-10');
    expect(screen.getByLabelText('Departure time')).toHaveValue('08:00');
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(http.patch).toHaveBeenCalled());
    const [url, body] = http.patch.mock.calls[0];
    expect(url).toBe('/rideshare/rides/r1');
    expect(body).toMatchObject({ from: 'Islamabad F-10', date: '2027-01-10', time: '08:00', seats: 3 });
  });

  test('someone else gets an error instead of the form', async () => {
    routeGet({ '/rideshare/rides/r1': { ride: RIDE, isDriver: false, requests: [] } });
    renderAt('/rides/r1/edit');
    expect(await screen.findByText(/only the driver/i)).toBeInTheDocument();
  });
});

describe('My rides', () => {
  test('shows pending counts for driven rides and request statuses', async () => {
    routeGet({
      '/rideshare/mine': {
        driving: [{ ...RIDE, pendingRequests: 2 }],
        requests: [{ request: { id: 'q9', seats: 1, status: 'accepted' }, ride: { ...RIDE, id: 'r2', to: 'Saddar' } }],
      },
    });
    renderAt('/rides/mine');
    expect(await screen.findByText('2 pending requests')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('tab', { name: /my requests/i }));
    expect(screen.getByText('Accepted')).toBeInTheDocument();
  });

  test('empty driving list offers to post a ride', async () => {
    routeGet({ '/rideshare/mine': { driving: [], requests: [] } });
    renderAt('/rides/mine');
    expect(await screen.findByText('You are not driving any rides')).toBeInTheDocument();
  });
});

describe('Trips list', () => {
  test('lists trips and switches scope', async () => {
    routeGet({ '/rideshare/trips': { trips: [TRIP] } });
    renderAt('/trips');
    expect(await screen.findByRole('link', { name: 'Margalla hike' })).toBeInTheDocument();
    expect(http.get).toHaveBeenCalledWith('/rideshare/trips', { params: { scope: 'upcoming' } });
    await userEvent.click(screen.getByRole('tab', { name: 'My trips' }));
    await waitFor(() => expect(http.get).toHaveBeenLastCalledWith('/rideshare/trips', { params: { scope: 'mine' } }));
  });

  test('error state with retry', async () => {
    http.get.mockRejectedValue({ message: 'Server down' });
    renderAt('/trips');
    expect(await screen.findByText('Server down')).toBeInTheDocument();
  });
});

describe('Plan a trip', () => {
  test('validates required fields before sending', async () => {
    renderAt('/trips/new');
    await userEvent.click(screen.getByRole('button', { name: 'Create trip' }));
    expect(screen.getByText(/give the trip a name/i)).toBeInTheDocument();
    expect(http.post).not.toHaveBeenCalled();
  });

  test('creates a trip', async () => {
    http.post.mockResolvedValue({ data: { trip: TRIP } });
    renderAt('/trips/new');
    await userEvent.type(screen.getByLabelText('Trip name'), 'Margalla hike');
    await userEvent.type(screen.getByLabelText('Destination'), 'Trail 5');
    await userEvent.type(screen.getByLabelText('Date'), '2027-01-10');
    await userEvent.type(screen.getByLabelText(/start time/i), '08:00');
    await userEvent.click(screen.getByRole('button', { name: 'Create trip' }));
    await waitFor(() => expect(http.post).toHaveBeenCalled());
    expect(http.post.mock.calls[0][0]).toBe('/rideshare/trips');
    expect(http.post.mock.calls[0][1]).toMatchObject({ title: 'Margalla hike', visibility: 'open' });
  });
});

describe('Trip details', () => {
  test('a visitor RSVPs going', async () => {
    routeGet({ '/rideshare/trips/t1': { trip: TRIP, isOrganizer: false } });
    http.post.mockResolvedValue({ data: { trip: { ...TRIP, myStatus: 'going' } } });
    renderAt('/trips/t1');
    const group = await screen.findByRole('group', { name: 'RSVP' });
    await userEvent.click(within(group).getByRole('button', { name: 'Going' }));
    expect(http.post).toHaveBeenCalledWith('/rideshare/trips/t1/rsvp', { status: 'going' });
    expect(await screen.findByText(/your answer: going/i)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /report this trip/i })).toBeInTheDocument();
  });

  test('the organizer sees edit, cancel and invite; invites a looked-up user', async () => {
    routeGet({
      '/rideshare/trips/t1': { trip: { ...TRIP, myStatus: 'organizer' }, isOrganizer: true },
      '/auth/users/lookup': [{ id: 'u5', name: 'Ayesha Malik', verified: true }],
    });
    http.post.mockResolvedValue({ data: { trip: TRIP, invited: 1 } });
    renderAt('/trips/t1');
    expect(await screen.findByRole('link', { name: /edit trip/i })).toHaveAttribute('href', '/trips/t1/edit');
    expect(screen.queryByRole('group', { name: 'RSVP' })).not.toBeInTheDocument();
    await userEvent.type(screen.getByLabelText('Search by name'), 'Ay');
    await userEvent.click(await screen.findByRole('button', { name: '+ Ayesha Malik' }));
    await userEvent.click(screen.getByRole('button', { name: 'Send invites' }));
    expect(http.post).toHaveBeenCalledWith('/rideshare/trips/t1/invite', { users: [{ id: 'u5', name: 'Ayesha Malik' }] });
    expect(await screen.findByText('1 person invited.')).toBeInTheDocument();
  });

  test('a cancelled trip shows a banner and no RSVP', async () => {
    routeGet({ '/rideshare/trips/t1': { trip: { ...TRIP, status: 'cancelled' }, isOrganizer: false } });
    renderAt('/trips/t1');
    expect(await screen.findByText(/organizer cancelled this trip/i)).toBeInTheDocument();
    expect(screen.queryByRole('group', { name: 'RSVP' })).not.toBeInTheDocument();
  });

  test('a hidden or missing trip shows an error', async () => {
    routeGet({});
    renderAt('/trips/zz');
    expect(await screen.findByText(/does not exist/i)).toBeInTheDocument();
  });
});
