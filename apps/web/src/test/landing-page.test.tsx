import { fireEvent, render, screen, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const useSession = vi.hoisted(() => vi.fn());
vi.mock('../lib/auth-client', () => ({ authClient: { useSession } }));
vi.mock('../components/WelcomeTank/WelcomeTank', () => ({ WelcomeTank: () => null }));

import {
  firstFishName,
  forgetFirstFish,
  readFirstFish,
  saveFirstFish,
  type FirstFish,
} from '../lib/first-fish';
import { rememberSignedIn, wasSignedIn } from '../lib/signed-in-hint';
import { LandingPage } from '../pages/LandingPage/LandingPage';

const fish: FirstFish = {
  type: 'drawn',
  name: ' Nemo ',
  image: 'data:image/png;base64,AAAA',
  size: 1,
  headDirection: 'right',
};

function open() {
  const router = createMemoryRouter([
    { path: '/', element: <LandingPage /> },
    { path: '/aquariums', element: <p>My aquariums</p> },
  ]);
  render(<RouterProvider router={router} />);
}

afterEach(() => localStorage.clear());

describe('landing page', () => {
  it('invites a visitor to draw, without waiting for the session check', () => {
    useSession.mockReturnValue({ data: null, isPending: true });
    open();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Draw a fish.');
    expect(screen.getAllByRole('button', { name: 'Draw a fish' }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole('link', { name: 'Sign in' })[0]).toHaveAttribute('href', '/login');
    const footer = screen.getByRole('contentinfo');
    expect(within(footer).getByRole('link', { name: 'Feedback' })).toHaveAttribute(
      'href',
      '/feedback',
    );
    expect(within(footer).getByRole('link', { name: 'Privacy' })).toHaveAttribute(
      'href',
      '/privacy',
    );
  });

  it('loads the film only when somebody wants to see it', () => {
    useSession.mockReturnValue({ data: null, isPending: false });
    open();
    expect(document.querySelector('video')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Play the film' }));
    const film = document.querySelector('video')!;
    expect(film).toHaveAttribute('controls');
    expect(film.muted).toBe(true);
    expect(film.querySelectorAll('source')).toHaveLength(2);
  });

  it('sends a signed-in person to their aquariums', () => {
    useSession.mockReturnValue({ data: { user: {} }, isPending: false });
    open();
    expect(screen.getByText('My aquariums')).toBeInTheDocument();
  });

  it('does not flash by for someone who was signed in', () => {
    rememberSignedIn(true);
    useSession.mockReturnValue({ data: null, isPending: true });
    open();
    expect(screen.queryByRole('heading')).toBeNull();
  });

  it('forgets the sign-in once the session is over', () => {
    rememberSignedIn(true);
    useSession.mockReturnValue({ data: null, isPending: false });
    open();
    expect(screen.getByRole('heading', { level: 1 })).toBeInTheDocument();
    expect(wasSignedIn()).toBe(false);
  });

  it('offers an account to someone who already drew a fish', () => {
    saveFirstFish(fish);
    useSession.mockReturnValue({ data: null, isPending: false });
    open();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Nemo is swimming.');
    expect(screen.getAllByRole('link', { name: 'Create an aquarium' })[0]).toHaveAttribute(
      'href',
      '/signup',
    );
  });
});

describe('the fish drawn before signing up', () => {
  it('is kept until it is forgotten', () => {
    saveFirstFish(fish);
    expect(readFirstFish()).toEqual(fish);
    forgetFirstFish();
    expect(readFirstFish()).toBeNull();
  });

  it('ignores anything that is not a drawing', () => {
    for (const stored of ['{', 'null', '{"type":"drawn","image":"https://example.com/a.png"}']) {
      localStorage.setItem('drawarium-first-fish', stored);
      expect(readFirstFish()).toBeNull();
    }
  });

  it('has something to be called', () => {
    expect(firstFishName(fish)).toBe('Nemo');
    expect(firstFishName({ ...fish, name: '' })).toBe('Your fish');
  });
});
