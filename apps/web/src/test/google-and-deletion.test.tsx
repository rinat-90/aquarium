import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { createMemoryRouter, MemoryRouter, RouterProvider, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  social: vi.fn(),
  options: vi.fn(),
  check: vi.fn(),
  remove: vi.fn(),
  leave: vi.fn(),
}));
vi.mock('../lib/auth-client', () => ({
  authClient: {
    useSession: () => ({ data: null, isPending: false }),
    signIn: { social: mocks.social },
  },
}));
vi.mock('../lib/account-api', () => ({
  accountApi: { signInOptions: mocks.options, checkDeletion: mocks.check, delete: mocks.remove },
  leaveDeletedAccount: mocks.leave,
}));
vi.mock('../components/WelcomeTank/WelcomeTank', () => ({ WelcomeTank: () => null }));

const origin = window.location.origin;

beforeEach(() => {
  mocks.social.mockResolvedValue({ error: null });
  mocks.options.mockResolvedValue({ google: true, apple: false });
  mocks.remove.mockResolvedValue(undefined);
});
afterEach(() => {
  vi.clearAllMocks();
  vi.resetModules();
});

async function openSignIn(path: string) {
  // A fresh copy each time, because the answer about Google is remembered.
  const { router } = await import('../app/router');
  render(<RouterProvider router={createMemoryRouter(router.routes, { initialEntries: [path] })} />);
}

describe('continue with Google', () => {
  it('comes back to the TV code, also after a mistake', async () => {
    await openSignIn('/signup?redirect=%2Ftv%2Fpair%2Fabc');
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(mocks.social).toHaveBeenCalledWith({
      provider: 'google',
      callbackURL: `${origin}/tv/pair/abc`,
      newUserCallbackURL: `${origin}/tv/pair/abc`,
      errorCallbackURL: `${origin}/signup?redirect=%2Ftv%2Fpair%2Fabc`,
      loginHint: undefined,
    });
  });

  it('offers Apple too when the server has its keys', async () => {
    mocks.options.mockResolvedValue({ google: true, apple: true });
    await openSignIn('/login');
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Apple' }));
    expect(mocks.social).toHaveBeenCalledWith(expect.objectContaining({ provider: 'apple' }));
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeDisabled();
  });

  it('is hidden when the server has no Google keys', async () => {
    mocks.options.mockResolvedValue({ google: false, apple: false });
    await openSignIn('/login');
    await screen.findByLabelText('Email address');
    await waitFor(() => expect(screen.queryByText('or')).toBeNull());
    expect(screen.queryByRole('button', { name: /Google/ })).toBeNull();
  });

  it('explains what went wrong and forgets it on the next page', async () => {
    await openSignIn('/login?redirect=%2Falbum&error=account_not_linked');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sign in with your password');
    expect(screen.getByRole('link', { name: 'Create an account' })).toHaveAttribute(
      'href',
      '/signup?redirect=%2Falbum',
    );
  });
});

describe('delete account', () => {
  async function openProfile(path = '/profile') {
    const { DeleteAccount } = await import('../pages/ProfilePage/DeleteAccount');
    const Address = () => <output>{useLocation().search}</output>;
    render(
      <MemoryRouter initialEntries={[path]}>
        <DeleteAccount email="ann@example.test" />
        <Address />
      </MemoryRouter>,
    );
  }
  const confirm = () => screen.getAllByRole('button', { name: 'Delete account' }).at(-1)!;

  it('asks for the password and keeps the account when it is wrong', async () => {
    mocks.check.mockResolvedValue({ needsPassword: true, needsSignIn: false, signIns: [] });
    mocks.remove.mockRejectedValueOnce(new Error('That is not your password. Try again.'));
    await openProfile();
    fireEvent.click(confirm());

    const field = await screen.findByLabelText('Your password');
    expect(confirm()).toBeDisabled();
    fireEvent.change(field, { target: { value: 'wrong' } });
    fireEvent.click(confirm());
    expect(await screen.findByRole('alert')).toHaveTextContent('not your password');
    expect(mocks.leave).not.toHaveBeenCalled();

    fireEvent.change(field, { target: { value: 'right' } });
    fireEvent.click(confirm());
    await waitFor(() => expect(mocks.leave).toHaveBeenCalled());
    expect(mocks.remove).toHaveBeenLastCalledWith('right');
  });

  it('sends a Google account to sign in again first', async () => {
    mocks.check.mockResolvedValue({ needsPassword: false, needsSignIn: true, signIns: ['google'] });
    await openProfile();
    fireEvent.click(confirm());
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    expect(mocks.social).toHaveBeenCalledWith(
      expect.objectContaining({
        callbackURL: `${origin}/profile?delete=1`,
        loginHint: 'ann@example.test',
      }),
    );
    expect(mocks.remove).not.toHaveBeenCalled();
  });

  it('carries on after Google, but still asks', async () => {
    mocks.check.mockResolvedValue({ needsPassword: false, needsSignIn: false, signIns: [] });
    await openProfile('/profile?delete=1');
    fireEvent.change(await screen.findByLabelText('Type “delete” to confirm'), {
      target: { value: 'delete' },
    });
    expect(screen.getByRole('status')).toBeEmptyDOMElement();
    expect(mocks.remove).not.toHaveBeenCalled();
    fireEvent.click(confirm());
    await waitFor(() => expect(mocks.leave).toHaveBeenCalled());
    expect(mocks.remove).toHaveBeenCalledWith(undefined);
  });
});
