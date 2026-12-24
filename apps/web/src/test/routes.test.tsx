import { describe, expect, it, vi } from 'vitest';
import { matchRoutes } from 'react-router';

vi.mock('../lib/auth-client', () => ({ authClient: { useSession: vi.fn() } }));

import { router } from '../app/router';
import { FISH_SPECIES_LIST, toFishSpecies } from '../config/fishSpecies';

// Pathless layout routes, such as the login guard, have no path of their own.
const layoutsAround = (path: string) =>
  (matchRoutes(router.routes, path) ?? []).filter((match) => !match.route.path).length;

describe('routes', () => {
  it.each([
    '/native-preview',
    '/native/draw-fish',
    '/tv',
    '/join/abc',
    '/f/abc',
    '/coloring-pages',
    '/coloring-pages/betta',
    '/coloring-pages/betta/scan',
    '/coloring-pages/betta/color',
    '/privacy',
    '/terms',
    '/feedback',
  ])('%s needs no web login', (path) => {
    expect(matchRoutes(router.routes, path)).toHaveLength(1);
  });

  it('keeps the web drawing page behind the login', () => {
    expect(layoutsAround('/fish/create/draw')).toBeGreaterThan(0);
  });

  it('shows our own page for an unknown address', () => {
    const matches = matchRoutes(router.routes, '/no/such/page');
    expect(matches?.at(-1)?.route.path).toBe('*');
  });
});

describe('toFishSpecies', () => {
  it('keeps every fish we know and shows any other as classic', () => {
    for (const { id } of FISH_SPECIES_LIST) expect(toFishSpecies(id)).toBe(id);
    for (const other of ['basic', 'whale', 'toString', undefined]) {
      expect(toFishSpecies(other)).toBe('classic');
    }
  });
});
