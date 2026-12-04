import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import ReviewHub from './pages/ReviewHub.jsx';
import WriteReview, { validate } from './pages/WriteReview.jsx';
import ReviewConfirmation from './pages/ReviewConfirmation.jsx';

const ENTITY = { id: 'e1', name: 'Dr. Sample (CS)', type: 'teacher', department: 'SEECS', avgRating: 4.5, reviewCount: 2 };
const REVIEW = {
  id: 'r1',
  entity: { id: 'e1', type: 'teacher', name: 'Dr. Sample (CS)', department: 'SEECS' },
  author: { name: 'Anonymous Student', anonymous: true },
  mine: false,
  rating: 5,
  title: 'Clear and well organised lectures',
  body: 'Explains every algorithm with a worked example.',
  isSample: true,
  createdAt: '2026-12-02T10:00:00.000Z',
};
const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

/** Routes GET calls by URL, like the real API. */
function mockApi({ reviews = [REVIEW] } = {}) {
  http.get.mockImplementation(async (url) => {
    if (url === '/reviews/reviews') return { data: { reviews, total: reviews.length } };
    if (url === '/reviews/entities') return { data: { entities: [ENTITY] } };
    if (url === '/reviews/popular') return { data: { popular: [{ id: 'e1', name: 'Dr. Sample (CS)', type: 'teacher', avgRating: 4.5, reviewCount: 2 }] } };
    throw new Error(`unexpected ${url}`);
  });
}

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/reviews" element={<ReviewHub />} />
          <Route path="/reviews/new" element={<WriteReview />} />
          <Route path="/reviews/confirmation" element={<ReviewConfirmation />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('Write a Review validation', () => {
  test('requires a place, a rating, a title and enough text', () => {
    expect(Object.keys(validate({ entityId: '', rating: 0, title: 'x', body: 'short' })).sort()).toEqual(['body', 'entityId', 'rating', 'title']);
    expect(validate({ entityId: 'e1', rating: 4, title: 'Great', body: 'A long enough description of the class.' })).toEqual({});
  });
});

describe('Campus Review Hub', () => {
  test('shows reviews and Popular on campus for the Teachers tab by default', async () => {
    mockApi();
    renderAt('/reviews');
    expect(await screen.findByRole('heading', { name: 'Clear and well organised lectures' })).toBeInTheDocument();
    expect(screen.getByText('Anonymous Student')).toBeInTheDocument();
    expect(http.get).toHaveBeenCalledWith('/reviews/reviews', { params: { type: 'teacher' } });
    expect(await screen.findByText(/4.5 · 2 reviews/)).toBeInTheDocument();
  });

  test('switching tab and filtering by rating queries the server', async () => {
    mockApi();
    renderAt('/reviews');
    await screen.findByText('Clear and well organised lectures');
    await userEvent.click(screen.getByRole('button', { name: 'Cafes' }));
    await waitFor(() => expect(http.get).toHaveBeenCalledWith('/reviews/reviews', { params: { type: 'cafe' } }));
    await userEvent.selectOptions(screen.getByLabelText('Rating'), '4');
    await waitFor(() => expect(http.get).toHaveBeenCalledWith('/reviews/reviews', { params: { type: 'cafe', minRating: '4' } }));
  });

  test('empty tab invites the first review', async () => {
    mockApi({ reviews: [] });
    renderAt('/reviews?type=mess');
    expect(await screen.findByText('No mess reviewed yet')).toBeInTheDocument();
  });
});

describe('Write a Review', () => {
  test('submits an anonymous review and shows the confirmation', async () => {
    mockApi();
    http.post.mockResolvedValue({ data: { review: { ...REVIEW, rating: 4 } } });
    renderAt('/reviews/new?type=teacher');
    await userEvent.selectOptions(await screen.findByLabelText('Which teacher?'), 'e1');
    await userEvent.click(screen.getByRole('radio', { name: '4 stars' }));
    await userEvent.type(screen.getByLabelText('Review title'), 'Helpful and approachable');
    await userEvent.type(screen.getByLabelText('Description'), 'Explains topics clearly and answers every question.');
    expect(screen.getByLabelText('Post anonymously')).toBeChecked();
    await userEvent.click(screen.getByRole('button', { name: 'Submit Review' }));

    expect(http.post).toHaveBeenCalledWith('/reviews/reviews', {
      entityId: 'e1',
      rating: 4,
      title: 'Helpful and approachable',
      body: 'Explains topics clearly and answers every question.',
      anonymous: true,
    });
    expect(await screen.findByRole('heading', { name: 'Thank You for Your Feedback!' })).toBeInTheDocument();
  });

  test('a duplicate review shows the server message', async () => {
    mockApi();
    http.post.mockRejectedValue({ status: 409, message: 'You have already reviewed Dr. Sample (CS)' });
    renderAt('/reviews/new?type=teacher&entityId=e1');
    await screen.findByRole('option', { name: 'Dr. Sample (CS)' });
    await userEvent.click(screen.getByRole('radio', { name: '5 stars' }));
    await userEvent.type(screen.getByLabelText('Review title'), 'Again');
    await userEvent.type(screen.getByLabelText('Description'), 'Trying to review the same teacher a second time.');
    await userEvent.click(screen.getByRole('button', { name: 'Submit Review' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('already reviewed');
  });
});
