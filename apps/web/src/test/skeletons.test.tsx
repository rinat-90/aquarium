import { render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';

const useSession = vi.hoisted(() => vi.fn());
vi.mock('../lib/auth-client', () => ({ authClient: { useSession } }));

import { RouteSkeleton } from '../app/RouteSkeleton';
import { ProtectedRoute } from '../app/ProtectedRoute';
import { rememberSignedIn } from '../lib/signed-in-hint';

function open(path: string, element = <RouteSkeleton />) {
  const router = createMemoryRouter([{ path: '*', element }], { initialEntries: [path] });
  return render(<RouterProvider router={router} />).container;
}

afterEach(() => localStorage.clear());

describe('skeletons', () => {
  it.each([
    ['/aquariums', 'Loading your aquariums…'],
    ['/album/', 'Opening the album…'],
    ['/fish/create', 'Loading your aquariums…'],
    ['/tv/manage', 'Looking for your TV…'],
    ['/profile', 'Loading your profile…'],
    ['/admin/families', 'Loading…'],
    ['/admin/visitors', 'Loading the numbers…'],
    ['/aquariums/abc', 'Loading the aquarium…'],
    ['/tv', 'Loading the aquarium…'],
    ['/tv/pair/abc', 'Checking your account…'],
    ['/join/abc', 'Loading the aquarium…'],
    ['/f/abc', 'Loading the aquarium…'],
    ['/fish/create/draw', 'Loading…'],
    ['/fish/create/scan', 'Loading…'],
    ['/fish/create/3d', 'Loading…'],
    ['/privacy', 'Loading…'],
    ['/feedback', 'Loading…'],
    ['/coloring-pages', 'Loading…'],
    ['/coloring-pages/betta', 'Loading…'],
    ['/coloring-pages/betta/scan', 'Loading…'],
    ['/coloring-pages/betta/color', 'Loading…'],
    ['/login', 'Loading…'],
  ])('stands in for %s and says what is loading', (path, label) => {
    const container = open(path);
    expect(screen.getAllByRole('status')[0]).toHaveTextContent(label);
    expect(container.querySelector('.ui-skeleton')).not.toBeNull();
  });

  it('shows nothing to a visitor whose landing page is on its way', () => {
    expect(open('/')).toBeEmptyDOMElement();
  });

  it('shows the way to the aquariums to someone who was signed in', () => {
    rememberSignedIn(true);
    useSession.mockReturnValue({ data: null, isPending: true });
    open('/');
    expect(screen.getByRole('status')).toHaveTextContent('Loading your aquariums…');
  });

  it('keeps the navigation in place while the session is checked', () => {
    useSession.mockReturnValue({ data: null, isPending: true });
    open('/album', <ProtectedRoute />);
    expect(screen.getAllByRole('link', { name: 'Album' }).length).toBeGreaterThan(0);
    expect(screen.getByRole('status')).toHaveTextContent('Opening the album…');
  });
});
