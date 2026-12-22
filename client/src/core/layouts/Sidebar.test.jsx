import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';

vi.mock('../../modules/auth/useAuth.js', () => ({ useAuth: () => ({ user: { name: 'Test', role: 'student' } }) }));

import Sidebar from './Sidebar.jsx';

const show = (path) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Sidebar id="s" open={false} onNavigate={() => {}} />
    </MemoryRouter>,
  );
const nav = () => screen.getByRole('navigation', { name: 'Modules', hidden: true });

describe('Sidebar', () => {
  it('keeps its scroll position when a page in another shell mounts a new sidebar', () => {
    const first = show('/settings');
    nav().scrollTop = 240;
    fireEvent.scroll(nav());
    first.unmount();

    show('/donations');
    expect(nav().scrollTop).toBe(240);
  });
});
