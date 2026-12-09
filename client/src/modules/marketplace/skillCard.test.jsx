import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, test } from 'vitest';
import SkillCard from './components/SkillCard.jsx';

const POST = {
  id: 'p9',
  kind: 'team',
  title: 'FYP robotics team',
  description: 'Looking for two people for a line-following robot.',
  skills: ['ros', 'c++'],
  status: 'open',
  owner: { id: 'o2', name: 'Hamza Ali', verified: false },
};

const show = (post) =>
  render(
    <MemoryRouter>
      <SkillCard post={post} />
    </MemoryRouter>,
  );

describe('SkillCard', () => {
  test('links to the post and lists its skills and author', () => {
    show(POST);
    expect(screen.getByRole('link', { name: 'FYP robotics team' })).toHaveAttribute('href', '/skillswap/p9');
    expect(screen.getByRole('list', { name: 'Skills' })).toHaveTextContent('ros');
    expect(screen.getByText('Hamza Ali')).toBeInTheDocument();
    expect(screen.queryByText('Closed')).not.toBeInTheDocument();
  });

  test('marks a closed post', () => {
    show({ ...POST, status: 'closed' });
    expect(screen.getByText('Closed')).toBeInTheDocument();
  });
});
