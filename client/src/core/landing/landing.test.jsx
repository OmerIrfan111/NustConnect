import { describe, expect, it } from 'vitest';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import Landing from './Landing.jsx';
import { sectionProgress } from './motion.js';

function Where() {
  const { pathname, search } = useLocation();
  return <output data-testid="where">{pathname + search}</output>;
}

const renderLanding = () =>
  render(
    <MemoryRouter>
      <Routes>
        <Route path="/" element={<Landing />} />
        <Route path="*" element={<Where />} />
      </Routes>
    </MemoryRouter>,
  );

describe('landing page', () => {
  it('works without WebGL: headline, sign-up and search are all there', async () => {
    renderLanding();
    expect(screen.getByRole('heading', { level: 1, name: 'One campus. One community.' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Get Started' })).toHaveAttribute('href', '/register');

    await userEvent.type(screen.getByRole('searchbox'), 'desk lamp{Enter}');
    expect(screen.getByTestId('where')).toHaveTextContent('/search?q=desk%20lamp');
  });

  it('shows the picked service with its description and link', async () => {
    renderLanding();
    await userEvent.click(screen.getByRole('button', { name: 'Campus Map' }));
    expect(screen.getByRole('button', { name: 'Campus Map' })).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByRole('link', { name: 'Open Campus Map' })).toHaveAttribute('href', '/map');

    await userEvent.click(screen.getByRole('button', { name: 'Next service' }));
    expect(screen.getByRole('link', { name: 'Open Opportunities' })).toHaveAttribute('href', '/opportunities');
  });

  it('steps through "How it works" and wraps around', async () => {
    renderLanding();
    expect(screen.getByRole('heading', { name: 'Register with your NUST email' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Previous step' }));
    expect(screen.getByRole('heading', { name: 'Connect and collaborate' })).toBeInTheDocument();
    expect(screen.getByText('Step 03 of 03')).toBeInTheDocument();
  });
});

describe('sectionProgress', () => {
  it('goes from 0 to the last section and never past it', () => {
    const tops = [0, 800, 1700];
    expect([0, 400, 800, 1250, 1700, 5000].map((y) => sectionProgress(tops, y))).toEqual([0, 0.5, 1, 1.5, 2, 2]);
    expect(sectionProgress([], 100)).toBe(0);
  });
});
