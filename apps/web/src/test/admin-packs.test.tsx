import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import type { AdminPack } from '../lib/admin-packs-api';

const mocks = vi.hoisted(() => ({
  list: vi.fn(),
  create: vi.fn(async () => ({})),
  change: vi.fn(async () => ({})),
  remove: vi.fn(async () => undefined),
}));
vi.mock('../lib/admin-packs-api', () => ({ adminPacksApi: mocks }));

const { AdminPacksPage } = await import('../pages/AdminPage/packs/AdminPacksPage');
const { PackEditorPage } = await import('../pages/AdminPage/packs/PackEditorPage');

const lostWorlds: AdminPack = {
  id: 'lost-worlds',
  name: 'Lost Worlds',
  price: 499,
  themes: ['sunken-city'],
  species: ['octopus'],
  decorations: ['temple'],
  published: true,
  owners: 0,
};

function open(address: string, packs: AdminPack[] = [lostWorlds]) {
  mocks.list.mockResolvedValue(packs);
  const router = createMemoryRouter(
    [
      { path: '/admin/packs', element: <AdminPacksPage /> },
      { path: '/admin/packs/:id', element: <PackEditorPage /> },
    ],
    { initialEntries: [address] },
  );
  render(<RouterProvider router={router} />);
  return router;
}
const button = (name: string | RegExp) => screen.getByRole<HTMLButtonElement>('button', { name });
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => vi.clearAllMocks());
afterEach(cleanup);

it('lists the packs with their state', async () => {
  open('/admin/packs');
  const link = await screen.findByRole('link', { name: /Lost Worlds/ });
  expect(link.textContent).toContain('In the shop');
  expect(link.textContent).toContain('$4.99, nobody has it');
});

it('makes a pack and puts it in the shop', async () => {
  const router = open('/admin/packs/new');
  await screen.findByLabelText('Name');
  type('Name', ' Winter ');
  type('Price in US dollars', '2,5');
  fireEvent.click(screen.getByRole('switch', { name: 'In the shop' }));
  fireEvent.click(button('Save'));
  expect(screen.getByRole('alert').textContent).toContain('Choose something');

  fireEvent.click(button('Winter Sea'));
  fireEvent.click(button(/turtle/i));
  // In the other pack.
  expect(button(/^Octopus/).disabled).toBe(true);
  expect(screen.queryByRole('button', { name: 'Sunny Reef' })).toBeNull();
  fireEvent.click(button('Save'));
  await waitFor(() => expect(router.state.location.pathname).toBe('/admin/packs'));
  expect(mocks.create).toHaveBeenCalledWith({
    name: 'Winter',
    price: 250,
    themes: ['winter-sea'],
    species: ['turtle'],
    decorations: [],
    published: true,
  });
});

it('checks the price before saving', async () => {
  open('/admin/packs/lost-worlds');
  await screen.findByLabelText('Name');
  for (const price of ['0.5', '100', 'free', '4.999']) {
    type('Price in US dollars', price);
    fireEvent.click(button('Save'));
    expect(screen.getByRole('alert').textContent).toContain('from $0.99 to $99.99');
  }
  expect(mocks.change).not.toHaveBeenCalled();
});

it('takes nothing out of a pack that somebody has', async () => {
  open('/admin/packs/lost-worlds', [{ ...lostWorlds, owners: 1 }]);
  await screen.findByLabelText('Name');
  expect(button('Sunken City').disabled).toBe(true);
  expect(button('Winter Sea').disabled).toBe(false);
  expect(screen.queryByRole('button', { name: 'Delete' })).toBeNull();
});
