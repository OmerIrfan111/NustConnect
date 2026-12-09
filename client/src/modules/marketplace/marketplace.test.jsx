import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import Marketplace, { toApiParams } from './pages/Marketplace.jsx';
import ProductDetails from './pages/ProductDetails.jsx';
import { validate } from './pages/PostItem.jsx';

const ITEM = {
  id: 'i1',
  title: 'Scientific Calculator',
  description: 'Casio fx-991, lightly used.',
  category: 'electronics',
  condition: 'good',
  price: 2500,
  photos: [],
  status: 'available',
  isSample: true,
  seller: { id: 's1', name: 'Muhammad Ahmed', verified: true, department: 'BEE', batch: '2023' },
};
const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/marketplace" element={<Marketplace />} />
          <Route path="/marketplace/:id" element={<ProductDetails />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('helpers', () => {
  test('price range in the URL becomes minPrice / maxPrice', () => {
    expect(toApiParams(new URLSearchParams('category=fyp&price=1000-3000&sort=price-asc'))).toEqual({
      category: 'fyp',
      minPrice: '1000',
      maxPrice: '3000',
      sort: 'price-asc',
    });
    expect(toApiParams(new URLSearchParams('price=5000-'))).toEqual({ minPrice: '5000' });
  });

  test('Post an Item validation, including photos', () => {
    const ok = {
      title: 'Calculator',
      category: 'electronics',
      condition: 'good',
      price: '2500',
      description: 'Works perfectly fine.',
    };
    expect(validate(ok, [])).toEqual({});
    expect(Object.keys(validate({ ...ok, title: '', category: '', price: '-1' })).sort()).toEqual([
      'category',
      'price',
      'title',
    ]);
    const png = { type: 'image/png', size: 1000 };
    expect(validate(ok, [png, png, png, png]).photos).toMatch(/at most 3/);
    expect(validate(ok, [{ type: 'text/plain', size: 10 }]).photos).toMatch(/JPEG, PNG or WebP/);
    expect(validate(ok, [{ type: 'image/jpeg', size: 6 * 1024 * 1024 }]).photos).toMatch(/5 MB/);
  });
});

describe('Student Marketplace', () => {
  test('shows the grid from the API and filters by category chip', async () => {
    http.get.mockResolvedValue({ data: { items: [ITEM], total: 1 } });
    renderAt('/marketplace');
    expect(await screen.findByRole('heading', { name: 'Scientific Calculator' })).toBeInTheDocument();
    expect(screen.getByText('PKR 2,500')).toBeInTheDocument();
    expect(screen.getByText('Seller: Muhammad Ahmed')).toBeInTheDocument();

    await userEvent.click(screen.getByRole('button', { name: 'FYP/ESE Hardware' }));
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/marketplace/items', { params: { category: 'fyp' } }),
    );
    expect(screen.getByRole('button', { name: 'FYP/ESE Hardware' })).toHaveAttribute('aria-pressed', 'true');
  });

  test('price range and sort reach the server', async () => {
    http.get.mockResolvedValue({ data: { items: [ITEM], total: 1 } });
    renderAt('/marketplace');
    await screen.findByText('1 item');
    await userEvent.selectOptions(screen.getByLabelText('Price range'), '1000-3000');
    await userEvent.selectOptions(screen.getByLabelText('Sort by'), 'price-asc');
    await waitFor(() =>
      expect(http.get).toHaveBeenLastCalledWith('/marketplace/items', {
        params: { minPrice: '1000', maxPrice: '3000', sort: 'price-asc' },
      }),
    );
  });
});

describe('Product Details', () => {
  test('a buyer contacts the seller once', async () => {
    http.get.mockResolvedValue({ data: { item: ITEM, isSeller: false, contacted: false } });
    http.post.mockResolvedValue({ data: { contacted: true, alreadyContacted: false } });
    renderAt('/marketplace/i1');
    expect(await screen.findByRole('heading', { level: 1, name: 'Scientific Calculator' })).toBeInTheDocument();
    expect(screen.getByText('BEE · Batch 2023')).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Contact Seller/ }));
    expect(http.post).toHaveBeenCalledWith('/marketplace/items/i1/interest');
    expect(await screen.findByRole('button', { name: /Seller notified/ })).toBeDisabled();
  });

  test('the seller gets mark-as-sold and delete instead of Contact Seller', async () => {
    http.get.mockResolvedValue({ data: { item: ITEM, isSeller: true, contacted: false, interestCount: 2 } });
    http.patch.mockResolvedValue({ data: { item: { ...ITEM, status: 'sold' } } });
    renderAt('/marketplace/i1');
    expect(await screen.findByText('2 people have contacted you about this item.')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Contact Seller/ })).not.toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Mark as sold' }));
    expect(http.patch).toHaveBeenCalledWith('/marketplace/items/i1/status', { status: 'sold' });
    expect(await screen.findByRole('button', { name: 'Mark as available' })).toBeInTheDocument();
  });
});
