import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, Outlet, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const createFish = vi.hoisted(() => vi.fn());
vi.mock('../lib/create-fish', () => ({ AQUARIUM_CAPACITY: 24, createFish }));
vi.mock('../lib/finish-first-fish', () => ({
  finishFirstFish: async (id: string) => `/aquariums/${id}`,
}));

import { StartAtTop } from '../app/StartAtTop';
import { useKeepScreenOn } from '../hooks/useKeepScreenOn';
import type { ApiAquarium } from '../lib/aquarium-api';
import { readFirstFish, saveFirstFish, type FirstFish } from '../lib/first-fish';
import { WaitingFish } from '../pages/AquariumsPage/WaitingFish';

const fish: FirstFish = {
  type: 'drawn',
  name: 'Ruby',
  image: 'data:image/png;base64,AA==',
  size: 1,
  headDirection: 'left',
};
const tank = (id: string, residents: number, lastUsedAt: string | null = null) =>
  ({
    id,
    name: id,
    isDefault: false,
    lastUsedAt,
    fish: Array.from({ length: residents }, () => ({ size: 1 })),
  }) as unknown as ApiAquarium;

describe('a fish made before signing in', () => {
  beforeEach(() => {
    localStorage.clear();
    createFish.mockReset().mockResolvedValue({});
    saveFirstFish(fish);
  });

  function open(aquariums: ApiAquarium[], onDiscard = vi.fn()) {
    const router = createMemoryRouter([
      { path: '/', element: <WaitingFish {...{ fish, aquariums, onDiscard }} /> },
      { path: '*', element: null },
    ]);
    render(<RouterProvider router={router} />);
    return { router, onDiscard };
  }

  it('moves into the aquarium used last that has room', async () => {
    const { router } = open([
      tank('calm', 3),
      tank('full', 24, '2026-12-24T00:00:00Z'),
      tank('busy', 5, '2026-12-23T00:00:00Z'),
    ]);
    expect(screen.queryByRole('option', { name: 'full' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Put it in my aquarium' }));
    await waitFor(() => expect(router.state.location.pathname).toBe('/aquariums/busy'));
    expect(createFish).toHaveBeenCalledWith('busy', fish, 5);
    expect(readFirstFish()).toBeNull();
  });

  it('stays in the browser when there is no room', () => {
    open([tank('full', 24)]);
    expect(screen.getByRole('button', { name: 'Put it in my aquarium' })).toBeDisabled();
    expect(readFirstFish()).toEqual(fish);
  });

  it('is deleted only after a confirmation', async () => {
    const { onDiscard } = open([tank('calm', 0)]);
    fireEvent.click(screen.getByRole('button', { name: "Don't keep it" }));
    expect(readFirstFish()).toEqual(fish);
    fireEvent.click(screen.getByRole('button', { name: 'Delete' }));
    await waitFor(() => expect(onDiscard).toHaveBeenCalled());
    expect(readFirstFish()).toBeNull();
  });
});

describe('StartAtTop', () => {
  it('goes to the top of a new page, but not when going back', async () => {
    const scrollTo = vi.spyOn(window, 'scrollTo').mockImplementation(() => undefined);
    const page = (
      <>
        <StartAtTop />
        <Outlet />
      </>
    );
    const router = createMemoryRouter(
      [
        { path: '/a', element: page },
        { path: '/b', element: page },
      ],
      { initialEntries: ['/a'] },
    );
    render(<RouterProvider router={router} />);
    expect(scrollTo).not.toHaveBeenCalled();
    await act(() => router.navigate('/b'));
    expect(scrollTo).toHaveBeenCalledOnce();
    await act(() => router.navigate('/b?tab=2'));
    await act(() => router.navigate('/a', { replace: true }));
    expect(scrollTo).toHaveBeenCalledTimes(2);
    await act(() => router.navigate(-1));
    expect(scrollTo).toHaveBeenCalledTimes(2);
    scrollTo.mockRestore();
  });
});

describe('useKeepScreenOn', () => {
  afterEach(() => Reflect.deleteProperty(navigator, 'wakeLock'));

  it('asks again when the page is back in front, and lets go when paused', async () => {
    const locks: { released: boolean; release: () => Promise<void> }[] = [];
    const request = vi.fn(async () => {
      const lock = {
        released: false,
        release: async () => {
          lock.released = true;
        },
      };
      locks.push(lock);
      return lock;
    });
    Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });

    const { rerender } = renderHook(({ on }) => useKeepScreenOn(on), {
      initialProps: { on: true },
    });
    await waitFor(() => expect(locks).toHaveLength(1));
    // Hiding the page ends the lock.
    locks[0].released = true;
    await act(async () => void document.dispatchEvent(new Event('visibilitychange')));
    expect(locks).toHaveLength(2);
    rerender({ on: false });
    expect(locks[1].released).toBe(true);
  });

  it('does nothing in a browser without it', () => {
    expect(() => renderHook(() => useKeepScreenOn(true))).not.toThrow();
  });
});
