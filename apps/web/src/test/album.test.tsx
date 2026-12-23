import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  fish: vi.fn(),
  aquariums: vi.fn(),
  update: vi.fn(),
  deletePermanently: vi.fn(),
}));
vi.mock('../lib/aquarium-api', () => ({
  fishApi: { list: api.fish, update: api.update, deletePermanently: api.deletePermanently },
  aquariumApi: { list: api.aquariums },
}));

import { aquariumsWithRoom, byMonth } from '../lib/album';
import type { ApiAquarium, ApiFish } from '../lib/aquarium-api';
import { AlbumPage } from '../pages/AlbumPage/AlbumPage';

const fish = (id: string, changes: Partial<ApiFish> = {}) =>
  ({
    id,
    name: id,
    species: 'clownfish',
    bodyColor: '#ff6a13',
    finColor: '#ff7d1f',
    paintKey: null,
    size: 1,
    artist: null,
    fromGuest: false,
    aquariumId: null,
    createdAt: '2026-12-10T12:00:00Z',
    ...changes,
  }) as ApiFish;

const tank = (id: string, changes: Partial<ApiAquarium> = {}) =>
  ({ id, name: id, isDefault: false, lastUsedAt: null, fish: [], ...changes }) as ApiAquarium;

describe('the album’s order', () => {
  it('starts with the newest month and the newest fish', () => {
    const months = byMonth([
      fish('old', { createdAt: '2026-10-10T12:00:00Z' }),
      fish('new', { createdAt: '2026-12-20T12:00:00Z' }),
      fish('newer', { createdAt: '2026-12-21T12:00:00Z' }),
    ]);
    expect(months.map((month) => month.fish.map((item) => item.id))).toEqual([
      ['newer', 'new'],
      ['old'],
    ]);
  });

  it('offers only aquariums with room, the last used first', () => {
    const full = tank('full', { fish: [fish('whale', { size: 5 }), fish('big', { size: 2 })] });
    const used = tank('used', { lastUsedAt: '2026-12-22T12:00:00Z' });
    const found = aquariumsWithRoom([full, tank('quiet'), used], 1.4);
    expect(found.map((aquarium) => aquarium.id)).toEqual(['used', 'quiet']);
  });
});

describe('the album page', () => {
  beforeEach(() => {
    vi.resetAllMocks();
    api.fish.mockResolvedValue([fish('Nemo', { aquariumId: 'Reef' }), fish('Dory')]);
    api.aquariums.mockResolvedValue([tank('Reef')]);
    api.update.mockResolvedValue({});
    api.deletePermanently.mockResolvedValue(undefined);
  });

  function open() {
    const router = createMemoryRouter(
      [
        { path: '/album', element: <AlbumPage /> },
        { path: '*', element: null },
      ],
      { initialEntries: ['/album'] },
    );
    render(<RouterProvider router={router} />);
    return router;
  }

  it('shows fish in and out of aquariums', async () => {
    open();
    expect(await screen.findByRole('button', { name: /Nemo/ })).toHaveTextContent(
      'Swimming in Reef',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Resting' }));
    expect(screen.queryByRole('button', { name: /Nemo/ })).toBeNull();
    expect(screen.getByRole('button', { name: /Dory/ })).toBeVisible();
  });

  it('puts a resting fish back and goes there to watch it', async () => {
    const router = open();
    fireEvent.click(await screen.findByRole('button', { name: /Dory/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Put in aquarium' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/aquariums/Reef'));
    expect(api.update).toHaveBeenCalledWith('Dory', { aquariumId: 'Reef' });
  });

  it('deletes for good only after a second confirmation', async () => {
    open();
    fireEvent.click(await screen.findByRole('button', { name: /Dory/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    expect(api.deletePermanently).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Delete for good' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: /Dory/ })).toBeNull());
    expect(api.deletePermanently).toHaveBeenCalledExactlyOnceWith('Dory');
    expect(screen.getByRole('button', { name: /Nemo/ })).toBeVisible();
  });
});
