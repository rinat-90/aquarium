import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  access: vi.fn(),
  families: vi.fn(),
  family: vi.fn(),
  familyFish: vi.fn(),
  block: vi.fn(),
  deleteFamily: vi.fn(),
  sharedFish: vi.fn(),
  stopSharing: vi.fn(),
  purchases: vi.fn(),
  refund: vi.fn(),
  useSession: vi.fn(),
  signIn: vi.fn(),
  signOut: vi.fn(async () => ({ error: null })),
}));
vi.mock('@aquarium/web/src/lib/auth-client', () => ({
  authClient: {
    useSession: mocks.useSession,
    signIn: { email: mocks.signIn },
    signOut: mocks.signOut,
  },
}));
vi.mock('../lib/admin-api', () => ({ adminApi: { ...mocks, getTexture: vi.fn() } }));

const { routes } = await import('../router');

const purchase = {
  id: 'cs_1',
  packId: 'big-reef',
  packName: 'Big Reef',
  amount: 499,
  createdAt: '2026-12-20T12:00:00Z',
  refundedAt: null,
  canRefund: true,
  user: { id: 'mia', name: 'Mia', email: 'mia@example.test' },
};
const mia = {
  id: 'mia',
  name: 'Mia',
  email: 'mia@example.test',
  emailVerified: true,
  blockedAt: null,
  createdAt: '2026-12-01T12:00:00Z',
  lastUsedAt: null,
  aquariumCount: 1,
  fishCount: 2,
  isYou: false,
  signsInWith: ['credential'],
  purchases: [purchase],
};
const fish = {
  id: 'f1',
  name: 'Bubbles',
  species: 'classic',
  bodyColor: '#4F9CF9',
  finColor: '#3B82F6',
  paintKey: null,
  size: 1,
  headDirection: null,
  fromGuest: false,
  artist: null,
  meals: 0,
  lastMealAt: null,
  shareCode: 'abc',
  createdAt: '2026-12-01T12:00:00Z',
};

beforeEach(() => {
  mocks.useSession.mockReturnValue({
    data: { user: { id: 'owner', email: 'o@example.test' } },
    isPending: false,
  });
  mocks.access.mockResolvedValue({ allowed: true });
  mocks.families.mockResolvedValue({ total: 1, items: [mia] });
  mocks.family.mockResolvedValue(mia);
  mocks.familyFish.mockResolvedValue([{ ...fish, aquariumName: 'Reef' }]);
  mocks.sharedFish.mockResolvedValue({
    total: 1,
    items: [{ ...fish, owner: { ...purchase.user, blockedAt: null } }],
  });
  mocks.purchases.mockResolvedValue({ total: 1, items: [purchase] });
});
afterEach(() => vi.clearAllMocks());

function open(path: string) {
  render(<RouterProvider router={createMemoryRouter(routes, { initialEntries: [path] })} />);
}
const button = (name: string) => screen.findByRole('button', { name });
/** Presses the button that the window has for what it asks about. */
const confirm = async (name: string) =>
  fireEvent.click(within(await screen.findByRole('dialog')).getByRole('button', { name }));

describe('admin', () => {
  it('asks to sign in before anything else, and says why it did not work', async () => {
    mocks.useSession.mockReturnValue({ data: null, isPending: false, error: null });
    mocks.signIn.mockResolvedValue({ error: { message: 'Invalid email or password' } });
    open('/payments');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.test ' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'wrong' } });
    fireEvent.click(await button('Sign in'));
    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(mocks.signIn).toHaveBeenCalledWith({ email: 'a@b.test', password: 'wrong' });
    expect(mocks.access).not.toHaveBeenCalled();
  });

  it('shows nothing to another account, and lets it sign out', async () => {
    mocks.access.mockResolvedValue({ allowed: false });
    open('/families');
    expect(await screen.findByText('No access')).toBeInTheDocument();
    expect(screen.queryByRole('navigation', { name: 'Admin' })).toBeNull();
    expect(mocks.families).not.toHaveBeenCalled();
    fireEvent.click(await button('Sign out'));
    expect(mocks.signOut).toHaveBeenCalled();
  });

  it('starts with the families and finds one by name or email', async () => {
    open('/');
    expect(await screen.findByRole('link', { name: 'Mia' })).toHaveAttribute(
      'href',
      '/families/mia',
    );
    mocks.families.mockResolvedValue({ total: 0, items: [] });
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: ' zoe ' } });
    expect(await screen.findByText('Nobody matches this.')).toBeInTheDocument();
    expect(mocks.families).toHaveBeenLastCalledWith('zoe', 0);
  });

  it('shows more of a long list below what is there', async () => {
    mocks.families.mockResolvedValue({ total: 2, items: [mia] });
    open('/families');
    fireEvent.click(await button('Show more'));
    await waitFor(() => expect(mocks.families).toHaveBeenLastCalledWith('', 1));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Show more' })).toBeNull());
    expect(screen.getAllByRole('link', { name: 'Mia' })).toHaveLength(2);
  });

  it('keeps the drawings of a family closed until asked', async () => {
    open('/families/mia');
    const show = await button('Show 2 fish');
    expect(mocks.familyFish).not.toHaveBeenCalled();
    fireEvent.click(show);
    expect(await screen.findByText('Bubbles')).toBeInTheDocument();
  });

  it('asks before blocking', async () => {
    open('/families/mia');
    fireEvent.click(await button('Block'));
    expect(mocks.block).not.toHaveBeenCalled();
    await confirm('Block');
    await waitFor(() => expect(mocks.block).toHaveBeenCalledWith('mia'));
  });

  it('deletes an account only with a password, and says that money stays', async () => {
    open('/families/mia');
    fireEvent.click(await button('Delete account'));
    const dialog = await screen.findByRole('dialog');
    expect(dialog).toHaveTextContent('They paid for 1 pack, and deleting does not give the money');
    expect(within(dialog).getByRole('button', { name: 'Delete account' })).toBeDisabled();
    fireEvent.change(screen.getByLabelText('Your password'), { target: { value: 'secret' } });
    await confirm('Delete account');
    await waitFor(() => expect(mocks.deleteFamily).toHaveBeenCalledWith('mia', 'secret'));
    expect(await screen.findByRole('heading', { name: 'Families' })).toBeInTheDocument();
  });

  it('cannot block or delete your own account', async () => {
    mocks.family.mockResolvedValue({ ...mia, isYou: true });
    open('/families/mia');
    expect(await screen.findByText(/This is your own account/)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Delete account' })).toBeNull();
  });

  it('ends a shared link', async () => {
    open('/shared-fish');
    fireEvent.click(await button('Stop sharing Bubbles'));
    await confirm('Stop sharing');
    await waitFor(() => expect(mocks.stopSharing).toHaveBeenCalledWith('f1'));
    await waitFor(() => expect(mocks.sharedFish).toHaveBeenCalledTimes(2));
  });

  it('refunds a payment, but not one that is refunded or too old', async () => {
    mocks.purchases.mockResolvedValue({
      total: 2,
      items: [purchase, { ...purchase, id: 'cs_2', packName: 'Night Glow', canRefund: false }],
    });
    open('/payments');
    expect(await screen.findByText('Big Reef, $4.99')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Refund Night Glow' })).toBeNull();
    fireEvent.click(await button('Refund Big Reef'));
    await confirm('Refund');
    await waitFor(() => expect(mocks.refund).toHaveBeenCalledWith('cs_1'));
  });
});
