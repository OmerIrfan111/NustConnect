import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import OpportunityCard from './components/OpportunityCard.jsx';

const NOW = new Date('2026-12-10T10:00:00+05:00').getTime();

const OPP = {
  id: 'opp1',
  type: 'internship',
  title: 'Software Engineering Summer Intern',
  organization: 'Systems Limited',
  location: 'Islamabad · Hybrid',
  description: 'Paid 10-week full-stack engineering internship.',
  deadline: new Date(NOW + 5 * 86400000).toISOString(),
  closed: false,
  applyLink: 'https://www.systemsltd.com/careers',
  postedByName: 'Ayesha Malik',
  postedBy: { name: 'Ayesha Malik', role: 'alumni', verified: true },
};

const show = (opportunity) =>
  render(
    <MemoryRouter>
      <OpportunityCard opportunity={opportunity} now={NOW} />
    </MemoryRouter>,
  );

describe('OpportunityCard', () => {
  test('renders organization, deadline countdown, poster and active Apply link', () => {
    show(OPP);
    expect(screen.getByRole('link', { name: 'Software Engineering Summer Intern' })).toHaveAttribute(
      'href',
      '/opportunities/opp1',
    );
    expect(screen.getByText('Systems Limited')).toBeInTheDocument();
    expect(screen.getByText('Closes in 5 days')).toBeInTheDocument();
    expect(screen.getByText('Ayesha Malik')).toBeInTheDocument();
    const apply = screen.getByRole('link', { name: /apply/i });
    expect(apply).toHaveAttribute('href', 'https://www.systemsltd.com/careers');
    expect(apply).toHaveAttribute('target', '_blank');
  });

  test('marks a past-deadline opportunity Closed and disables Apply', () => {
    show({
      ...OPP,
      deadline: new Date(NOW - 2 * 86400000).toISOString(),
      closed: true,
    });
    expect(screen.getByText('Closed')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /apply/i })).toBeDisabled();
  });
});
