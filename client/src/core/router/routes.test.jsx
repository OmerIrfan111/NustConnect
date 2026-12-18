import { describe, expect, it } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router-dom';
import { AuthProvider, DEMO_USER } from '../../modules/auth/useAuth.js';
import { registry } from '../modules/registry.js';
import { buildRoutes } from './routes.jsx';

function renderAt(path, user = null) {
  const router = createMemoryRouter(buildRoutes(registry), { initialEntries: [path] });
  render(
    <AuthProvider initialUser={user}>
      <RouterProvider router={router} />
    </AuthProvider>,
  );
  return router;
}

describe('routing', () => {
  it('renders the landing page for guests', async () => {
    renderAt('/');
    expect(await screen.findByRole('heading', { level: 1, name: /one campus/i })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Register' })).toBeInTheDocument();
  });

  it('redirects guests from protected routes to /login?next=', async () => {
    const router = renderAt('/rides');
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
    expect(router.state.location.search).toBe('?next=%2Frides');
  });

  it('shows the module placeholder inside the AppShell when signed in', async () => {
    // /alumni is still a base placeholder (reviews Phase 3); /rides and /trips are real pages now.
    renderAt('/alumni', DEMO_USER);
    expect(await screen.findByRole('heading', { name: 'Alumni Directory' })).toBeInTheDocument();
    expect(screen.getByText(/planned for an upcoming release/)).toBeInTheDocument();
    expect(document.querySelector('[data-module="reviews"]')).toBeInTheDocument();
    const sidebar = screen.getByRole('navigation', { name: 'Modules' });
    expect(sidebar).toHaveTextContent('Bill Splitting');
    expect(sidebar).not.toHaveTextContent('Admin');
  });

  it('opens public module routes (map) for guests in the visitor shell', async () => {
    renderAt('/map');
    expect(await screen.findByRole('heading', { name: 'Campus Map' })).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Modules' })).not.toBeInTheDocument();
  });

  it('blocks students from admin routes with a 403', async () => {
    renderAt('/admin', DEMO_USER);
    expect(await screen.findByText('403')).toBeInTheDocument();
  });

  it('lets admins into admin routes and shows the Admin nav item', async () => {
    const router = renderAt('/admin', { ...DEMO_USER, role: 'admin' });
    expect(await screen.findByRole('navigation', { name: 'Modules' })).toHaveTextContent('Admin');
    expect(router.state.location.pathname).toBe('/admin');
    expect(screen.queryByText('403')).not.toBeInTheDocument();
  });

  // QA gate 0: "With fake auth on, every sidebar item opens its placeholder".
  const adminUser = { ...DEMO_USER, role: 'admin' };
  it.each([...registry.nav.main, ...registry.nav.more].map((n) => [n.label, n.path, n.module]))(
    'sidebar item "%s" (%s) opens inside the app shell (%s)',
    async (_label, path) => {
      const router = renderAt(path, adminUser);
      // Works for placeholders and for real pages alike: the shell renders, no 403 / 404, and the URL is kept.
      expect(await screen.findByRole('navigation', { name: 'Modules' })).toBeInTheDocument();
      expect(router.state.location.pathname).toBe(path);
      expect(screen.queryByText('403')).not.toBeInTheDocument();
      expect(screen.queryByText('404')).not.toBeInTheDocument();
    },
  );

  // QA gate 0: "with it off, protected routes redirect to the placeholder login".
  it.each(registry.routes.map((r) => [r.path.replace(':id', '1')]))('guest is redirected from %s', async (path) => {
    const router = renderAt(path);
    await waitFor(() => expect(router.state.location.pathname).toBe('/login'));
  });

  it('renders a 404 for unknown paths', async () => {
    renderAt('/definitely-not-a-page');
    expect(await screen.findByText('404')).toBeInTheDocument();
  });
});
