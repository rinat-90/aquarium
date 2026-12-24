import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { ApiError } from '../lib/api-client';

const mocks = vi.hoisted(() => ({
  get: vi.fn(),
  start: vi.fn(),
  stop: vi.fn(),
  fish: vi.fn(),
  picture: vi.fn(),
}));
vi.mock('../lib/aquarium-api', () => ({ fishApi: { get: mocks.get } }));
vi.mock('../lib/share-api', async (original) => ({
  ...(await original<typeof import('../lib/share-api')>()),
  shareApi: { start: mocks.start, stop: mocks.stop, fish: mocks.fish },
}));
vi.mock('../components/ShareFish/makeSharePicture', () => ({ makeSharePicture: mocks.picture }));
vi.mock('../components/ShareFish/FishFilm', () => ({ FishFilm: () => null }));
vi.mock('../components/WelcomeTank/WelcomeTank', () => ({ WelcomeTank: () => null }));
vi.mock('../lib/report-error', () => ({ reportError: vi.fn() }));

import { ShareFishDialog } from '../components/ShareFish/ShareFishDialog';
import { SharedFishPage } from '../pages/SharedFishPage/SharedFishPage';

const fish = {
  id: 'fish-1',
  name: 'Bubbles',
  species: 'clownfish',
  bodyColor: '#ff6a13',
  finColor: '#ff7d1f',
  paintKey: null,
  size: 1,
  shareCode: null as string | null,
};
const link = `${window.location.origin}/f/abcd_efgh-ijkl12`;

beforeEach(() => {
  vi.resetAllMocks();
  URL.createObjectURL = vi.fn(() => 'blob:picture');
  URL.revokeObjectURL = vi.fn();
  mocks.get.mockResolvedValue(fish);
  mocks.picture.mockResolvedValue(new Blob(['picture'], { type: 'image/jpeg' }));
  mocks.start.mockResolvedValue({ shareCode: 'abcd_efgh-ijkl12' });
});

describe('sharing a fish', () => {
  const open = () => render(<ShareFishDialog fishId="fish-1" name="Bubbles" onClose={vi.fn()} />);

  it('makes the fish public only when asked', async () => {
    open();
    const create = await screen.findByRole('button', { name: 'Create a link' });
    expect(mocks.start).not.toHaveBeenCalled();

    fireEvent.click(create);
    expect(await screen.findByLabelText('Link to this fish')).toHaveValue(link);
    expect(mocks.start).toHaveBeenCalledExactlyOnceWith('fish-1', expect.any(Blob));
  });

  it('shows the link of a fish that is already shared, and can end it', async () => {
    mocks.get.mockResolvedValue({ ...fish, shareCode: 'abcd_efgh-ijkl12' });
    open();
    expect(await screen.findByLabelText('Link to this fish')).toHaveValue(link);

    fireEvent.click(screen.getByRole('button', { name: 'Stop sharing' }));
    await waitFor(() => expect(screen.queryByLabelText('Link to this fish')).toBeNull());
    expect(mocks.stop).toHaveBeenCalledExactlyOnceWith('fish-1');
  });

  it('keeps showing the link when sharing could not be stopped', async () => {
    mocks.get.mockResolvedValue({ ...fish, shareCode: 'abcd_efgh-ijkl12' });
    mocks.stop.mockRejectedValue(new Error('offline'));
    open();
    fireEvent.click(await screen.findByRole('button', { name: 'Stop sharing' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Sharing is still on');
    expect(screen.getByLabelText('Link to this fish')).toHaveValue(link);
  });
});

describe('the page of a shared fish', () => {
  function visit() {
    const router = createMemoryRouter([{ path: '/f/:code', element: <SharedFishPage /> }], {
      initialEntries: ['/f/abcd_efgh-ijkl12'],
    });
    render(<RouterProvider router={router} />);
  }

  it('introduces the fish and invites the visitor to draw one', async () => {
    mocks.fish.mockResolvedValue(fish);
    visit();
    expect(await screen.findByRole('heading', { name: 'Meet Bubbles' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'Draw your own fish' })).toHaveAttribute(
      'href',
      '/?draw=1',
    );
  });

  it('tells a link that has ended from a lost connection', async () => {
    mocks.fish.mockRejectedValueOnce(new ApiError(404, 'gone'));
    visit();
    expect(await screen.findByRole('heading', { name: 'This fish swam away' })).toBeVisible();
  });

  it('can try again', async () => {
    mocks.fish.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(fish);
    visit();
    fireEvent.click(await screen.findByRole('button', { name: 'Try again' }));
    expect(await screen.findByRole('heading', { name: 'Meet Bubbles' })).toBeVisible();
  });
});
