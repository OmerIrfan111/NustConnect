import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider, SESSION_RETRY_MS, useAuth } from './useAuth.js';

const USER = { id: '1', name: 'Ahmed Khan', email: 'a@students.nust.edu.pk', role: 'student', verified: true };

function Who() {
  const { user } = useAuth();
  return <p>{user ? `SIGNED IN ${user.name}` : 'GUEST'}</p>;
}

const renderProvider = () =>
  render(
    <AuthProvider>
      <Who />
    </AuthProvider>,
  );

/** Let every back-off timer fire and the promises after it settle. */
async function runRetries() {
  for (const ms of SESSION_RETRY_MS) {
    await act(() => vi.advanceTimersByTimeAsync(ms));
  }
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers({ shouldAdvanceTime: true });
});
afterEach(() => vi.useRealTimers());

describe('session check', () => {
  test('401 means signed out', async () => {
    http.get.mockRejectedValue({ status: 401, message: 'Sign in required' });
    renderProvider();
    expect(await screen.findByText('GUEST')).toBeInTheDocument();
    expect(http.get).toHaveBeenCalledTimes(1);
  });

  test('a rate limit is retried, not treated as signed out', async () => {
    http.get.mockRejectedValueOnce({ status: 429, message: 'Too many requests' }).mockResolvedValueOnce({ data: { user: USER } });
    renderProvider();
    await runRetries();
    expect(await screen.findByText('SIGNED IN Ahmed Khan')).toBeInTheDocument();
    expect(screen.queryByText('GUEST')).not.toBeInTheDocument();
  });

  test('a persistent outage shows a retry screen instead of the guest view', async () => {
    http.get.mockRejectedValue({ status: 0, message: 'Cannot reach the server. Check your connection.' });
    renderProvider();
    await runRetries();
    expect(await screen.findByRole('heading', { name: /can't reach NUSTConnect/i })).toBeInTheDocument();
    expect(screen.getByText(/Cannot reach the server/)).toBeInTheDocument();
    expect(screen.queryByText('GUEST')).not.toBeInTheDocument();
    expect(http.get).toHaveBeenCalledTimes(SESSION_RETRY_MS.length + 1);

    http.get.mockResolvedValue({ data: { user: USER } });
    await userEvent.setup({ advanceTimers: vi.advanceTimersByTime }).click(screen.getByRole('button', { name: 'Try again' }));
    expect(await screen.findByText('SIGNED IN Ahmed Khan')).toBeInTheDocument();
  });
});
