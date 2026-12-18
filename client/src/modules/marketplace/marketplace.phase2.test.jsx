import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, test, vi } from 'vitest';

vi.mock('@core/api/http.js', () => ({ default: { get: vi.fn(), post: vi.fn(), patch: vi.fn(), delete: vi.fn() } }));
import http from '@core/api/http.js';
import { AuthProvider } from '../auth/useAuth.js';
import ProductDetails from './pages/ProductDetails.jsx';
import PostItem, { validate } from './pages/PostItem.jsx';
import { toApiParams } from './pages/Marketplace.jsx';
import compressImage from './compressImage.js';

const KIT = {
  id: 'i1',
  title: 'Arduino Starter Kit',
  description: 'Arduino Uno with sensors.',
  category: 'fyp',
  condition: 'good',
  price: 2800,
  photos: ['/uploads/marketplace/a.jpg'],
  status: 'available',
  archived: false,
  contactPreference: 'phone',
  hardware: { projectType: 'fyp', components: ['Arduino Uno R3', 'HC-SR04'], condition: 'working' },
  seller: { id: 's1', name: 'Bilal Ahmed', verified: true },
};
const USER = { id: 'u1', name: 'Demo Student', role: 'student', verified: true };

const renderAt = (path) =>
  render(
    <AuthProvider initialUser={USER}>
      <MemoryRouter initialEntries={[path]}>
        <Routes>
          <Route path="/marketplace/:id" element={<ProductDetails />} />
          <Route path="/marketplace/:id/edit" element={<PostItem />} />
          <Route path="/marketplace/new" element={<PostItem />} />
        </Routes>
      </MemoryRouter>
    </AuthProvider>,
  );

beforeEach(() => vi.clearAllMocks());

describe('helpers', () => {
  const ok = { title: 'Kit', category: 'fyp', condition: 'good', price: '100', description: 'Long enough text' };
  test('contact value is checked for phone and email', () => {
    expect(validate({ ...ok, title: 'Kit!', contactPreference: 'phone', contactValue: '123' }).contactValue).toMatch(
      /mobile/,
    );
    expect(validate({ ...ok, title: 'Kit!', contactPreference: 'phone', contactValue: '0300-1234567' })).toEqual({});
    expect(validate({ ...ok, title: 'Kit!', contactPreference: 'email', contactValue: 'x@' }).contactValue).toMatch(
      /email/,
    );
  });
  test('photos already on the listing count toward the limit', () => {
    const png = { type: 'image/png', size: 10 };
    expect(validate({ ...ok, title: 'Kit!' }, [png, png], 2).photos).toMatch(/at most 3/);
  });
  test('project type is sent only with the FYP/ESE category', () => {
    expect(toApiParams(new URLSearchParams('category=fyp&projectType=ese'))).toEqual({ category: 'fyp', projectType: 'ese' });
    expect(toApiParams(new URLSearchParams('category=books&projectType=ese'))).toEqual({ category: 'books' });
  });
  test('compression leaves files alone when the browser cannot decode them', async () => {
    const f = new File(['x'], 'a.txt', { type: 'text/plain' });
    expect(await compressImage(f)).toBe(f);
  });
});

describe('Product Details (Phase 2)', () => {
  test('shows hardware details and reveals the phone after Contact Seller', async () => {
    http.get.mockResolvedValue({ data: { item: KIT, isSeller: false, contacted: false } });
    http.post.mockResolvedValue({ data: { contacted: true, contact: '0300-1234567' } });
    renderAt('/marketplace/i1');
    expect(await screen.findByRole('heading', { name: /hardware details/i })).toBeInTheDocument();
    expect(screen.getByText('HC-SR04')).toBeInTheDocument();
    expect(screen.getByText('Fully working')).toBeInTheDocument();
    expect(screen.getByText(/press contact seller to see their phone/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /contact seller/i }));
    const link = await screen.findByRole('link', { name: /0300-1234567/ });
    expect(link).toHaveAttribute('href', 'tel:03001234567');
  });

  test('the seller sees Edit, and Renew on an archived listing', async () => {
    http.get.mockResolvedValue({ data: { item: { ...KIT, archived: true, contact: '0300-1234567' }, isSeller: true, interestCount: 2 } });
    http.post.mockResolvedValue({ data: { item: { ...KIT, archived: false } } });
    renderAt('/marketplace/i1');
    expect(await screen.findByRole('link', { name: /edit/i })).toHaveAttribute('href', '/marketplace/i1/edit');
    expect(screen.getByText(/archived: this listing/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /renew listing/i }));
    expect(http.post).toHaveBeenCalledWith('/marketplace/items/i1/renew');
    await waitFor(() => expect(screen.queryByText(/archived: this listing/i)).not.toBeInTheDocument());
  });
});

describe('Edit listing', () => {
  test('prefills, keeps or removes current photos, and PATCHes multipart', async () => {
    http.get.mockResolvedValue({ data: { item: { ...KIT, contact: '0300-1234567' }, isSeller: true } });
    http.patch.mockResolvedValue({ data: { item: KIT } });
    renderAt('/marketplace/i1/edit');
    expect(await screen.findByRole('heading', { name: 'Edit listing' })).toBeInTheDocument();
    expect(screen.getByLabelText('Item name')).toHaveValue('Arduino Starter Kit');
    expect(screen.getByLabelText('Components included')).toHaveValue('Arduino Uno R3\nHC-SR04');
    expect(screen.getByLabelText('Mobile / WhatsApp number')).toHaveValue('0300-1234567');
    await userEvent.click(screen.getByRole('button', { name: 'Remove current photo 1' }));
    await userEvent.click(screen.getByRole('button', { name: 'Save changes' }));
    await waitFor(() => expect(http.patch).toHaveBeenCalled());
    const [url, body] = http.patch.mock.calls[0];
    expect(url).toBe('/marketplace/items/i1');
    expect(body.get('keepPhotos')).toBe('[]');
    expect(body.get('contactPreference')).toBe('phone');
    expect(body.get('components')).toBe('Arduino Uno R3\nHC-SR04');
  });

  test('a non-seller cannot open the edit form', async () => {
    http.get.mockResolvedValue({ data: { item: KIT, isSeller: false } });
    renderAt('/marketplace/i1/edit');
    expect(await screen.findByText(/only the seller/i)).toBeInTheDocument();
  });

  test('hardware fields appear only for FYP/ESE Hardware', async () => {
    renderAt('/marketplace/new');
    expect(screen.queryByLabelText('Components included')).not.toBeInTheDocument();
    await userEvent.selectOptions(screen.getByLabelText('Category'), 'fyp');
    expect(screen.getByLabelText('Components included')).toBeInTheDocument();
  });
});
