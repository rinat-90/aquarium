import { describe, expect, it, vi } from 'vitest';
import { matchRoutes } from 'react-router';

vi.mock('../lib/auth-client', () => ({ authClient: { useSession: vi.fn() } }));

import { router } from '../app/router';
import { modelForSpecies } from '../lib/mapApiFish';

// Pathless layout routes, such as the login guard, have no path of their own.
const layoutsAround = (path: string) =>
  (matchRoutes(router.routes, path) ?? []).filter((match) => !match.route.path).length;

describe('routes', () => {
  it.each(['/native-preview', '/native/draw-fish', '/tv'])('%s needs no web login', (path) => {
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

describe('modelForSpecies', () => {
  it.each([
    ['finny', 'finny'],
    ['guppy', 'guppy'],
    ['angelfish', 'angelfish'],
    ['classic', 'basic'],
  ])('shows %s as %s', (species, model) => {
    expect(modelForSpecies(species)).toBe(model);
  });
});
