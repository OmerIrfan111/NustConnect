import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import FindRide from './pages/FindRide.jsx';
import RideDetails from './pages/RideDetails.jsx';
import RequestConfirmation from './pages/RequestConfirmation.jsx';
import { validate } from './pages/PostRide.jsx';
import { formatPKR, seatsLabel } from './format.js';

const RIDE = {
  id: 'r1',
  from: 'Islamabad F-10',
  to: 'NUST H-12',
  departAt: '2027-01-04T03:00:00.000Z', // 8:00 AM PKT (future, so the ride is still open)
  seatsTotal: 3,
  seatsAvailable: 2,
  full: false,
  pricePerSeat: 250,
  pickupPoint: 'F-10 Markaz',
  notes: 'Daily morning ride.',
  status: 'open',
  isSample: true,
  driver: { id: 'd1', name: 'Ahmed Khan', verified: true, department: 'BSCS', batch: '2023' },
};

const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/rides" element={<FindRide />} />
          <Route path="/rides/:id" element={<RideDetails />} />
          <Route path="/rides/:id/confirmation" element={<RequestConfirmation />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('format helpers', () => {
  test('price and seats', () => {
    expect(formatPKR(2500)).toBe('PKR 2,500');
    expect(seatsLabel(1)).toBe('1 seat available');
    expect(seatsLabel(0)).toBe('Full');
  });
});

describe('Post a Ride validation', () => {
  const ok = { from: 'F-10', to: 'NUST H-12', date: '2026-12-04', time: '08:00', seats: '3', pricePerSeat: '250' };
  test('accepts a complete form', () => expect(validate(ok)).toEqual({}));
  test('flags missing and invalid fields', () => {
    const e = validate({ ...ok, from: '', date: '', pricePerSeat: '12.5' });
    expect(Object.keys(e).sort()).toEqual(['date', 'from', 'pricePerSeat']);
    expect(validate({ ...ok, to: 'f-10' }).to).toMatch(/differ/);
  });
});

describe('Find a Ride', () => {
  test('lists rides from the API with the count, sample label and Full badge', async () => {
    http.get.mockResolvedValue({ data: { rides: [RIDE, { ...RIDE, id: 'r2', seatsAvailable: 0, full: true }], total: 2 } });
    renderAt('/rides?to=NUST');
    expect(await screen.findByRole('heading', { name: '2 rides available' })).toBeInTheDocument();
    expect(http.get).toHaveBeenCalledWith('/rideshare/rides', { params: { to: 'NUST' } });
    expect(screen.getByLabelText('Destination')).toHaveValue('NUST');
    expect(screen.getAllByText('PKR 250')).toHaveLength(2);
    expect(screen.getByText('Full')).toBeInTheDocument();
    expect(screen.getByRole('note')).toHaveTextContent(/Sample data/);
  });

  test('changing a filter queries the server again', async () => {
    http.get.mockResolvedValue({ data: { rides: [RIDE], total: 1 } });
    renderAt('/rides');
    await screen.findByRole('heading', { name: '1 ride available' });
    await userEvent.selectOptions(screen.getByLabelText('Price range'), '200');
    await waitFor(() => expect(http.get).toHaveBeenLastCalledWith('/rideshare/rides', { params: { maxPrice: '200' } }));
  });

  test('empty state offers to clear the search', async () => {
    http.get.mockResolvedValue({ data: { rides: [], total: 0 } });
    renderAt('/rides?to=Karachi');
    expect(await screen.findByText('No rides match your search')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Clear search and filters' })).toBeInTheDocument();
  });
});

describe('Ride details and request', () => {
  test('shows the ride and sends a seat request, then the confirmation', async () => {
    http.get.mockResolvedValue({ data: { ride: RIDE, isDriver: false, myRequest: null, requests: [] } });
    http.post.mockResolvedValue({ data: { ride: RIDE, request: { id: 'q1', seats: 2, status: 'requested' } } });
    renderAt('/rides/r1');
    expect(await screen.findByRole('heading', { level: 1, name: /Islamabad F-10.*NUST H-12/ })).toBeInTheDocument();
    expect(screen.getByText('Ahmed Khan · BSCS · Batch 2023')).toBeInTheDocument();

    await userEvent.selectOptions(screen.getByLabelText('Seats'), '2');
    await userEvent.click(screen.getByRole('button', { name: /Request Seat · PKR 500/ }));
    expect(http.post).toHaveBeenCalledWith('/rideshare/rides/r1/requests', { seats: 2, message: '' });
    expect(await screen.findByRole('heading', { name: 'Your ride request has been submitted!' })).toBeInTheDocument();
    expect(screen.getByText('PKR 250 per passenger · PKR 500 in total')).toBeInTheDocument();
  });

  test('the driver sees requests instead of the request form', async () => {
    http.get.mockResolvedValue({
      data: { ride: RIDE, isDriver: true, myRequest: null, requests: [{ id: 'q1', passengerName: 'Ali Raza', seats: 1, status: 'requested' }] },
    });
    renderAt('/rides/r1');
    expect(await screen.findByText('Ali Raza')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Request Seat/ })).not.toBeInTheDocument();
  });

  test('a server error on request is shown to the user', async () => {
    http.get.mockResolvedValue({ data: { ride: RIDE, isDriver: false, myRequest: null, requests: [] } });
    http.post.mockRejectedValue({ status: 409, message: 'This ride is full' });
    renderAt('/rides/r1');
    await userEvent.click(await screen.findByRole('button', { name: /Request Seat · PKR 250/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('This ride is full');
  });
});
