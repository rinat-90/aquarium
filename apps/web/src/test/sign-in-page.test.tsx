import { fireEvent, render, screen } from '@testing-library/react';
import { createMemoryRouter, RouterProvider } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const useSession = vi.hoisted(() => vi.fn());
const signUp = vi.hoisted(() => vi.fn());
const signIn = vi.hoisted(() => vi.fn());
const sendVerificationEmail = vi.hoisted(() => vi.fn());
const tank = vi.hoisted(() => ({ opened: 0, fish: [] as { name: string }[] }));
vi.mock('../lib/auth-client', () => ({
  authClient: {
    useSession,
    signUp: { email: signUp },
    signIn: { email: signIn },
    sendVerificationEmail,
  },
}));
vi.mock('../components/WelcomeTank/WelcomeTank', async () => {
  const { useEffect } = await import('react');
  return {
    WelcomeTank: ({ fish }: { fish: { name: string }[] }) => {
      tank.fish = fish;
      useEffect(() => {
        tank.opened++;
      }, []);
      return null;
    },
  };
});

import { router } from '../app/router';
import { saveFirstFish } from '../lib/first-fish';
import { rememberSignedIn } from '../lib/signed-in-hint';

function open(path: string) {
  // The real routes, so that the shared layout is tested too.
  render(<RouterProvider router={createMemoryRouter(router.routes, { initialEntries: [path] })} />);
}

beforeEach(() => {
  tank.opened = 0;
  useSession.mockReturnValue({ data: null, isPending: false });
});
afterEach(() => localStorage.clear());

describe('sign-in page', () => {
  it('shows the form without waiting for the session check', async () => {
    useSession.mockReturnValue({ data: null, isPending: true });
    open('/login');
    expect(await screen.findByLabelText('Email address')).toBeInTheDocument();
  });

  it('does not flash the form for someone who was signed in', async () => {
    rememberSignedIn(true);
    useSession.mockReturnValue({ data: null, isPending: true });
    open('/login');
    await vi.waitFor(() => expect(tank.opened).toBe(1));
    expect(screen.queryByLabelText('Email address')).toBeNull();
  });

  it('keeps the same aquarium from page to page', async () => {
    open('/login');
    fireEvent.click(await screen.findByRole('link', { name: 'Forgot password?' }));
    await screen.findByRole('heading', { name: 'Forgot your password?' });
    fireEvent.click(screen.getByRole('link', { name: 'Back to sign in' }));
    fireEvent.click(await screen.findByRole('link', { name: 'Create an account' }));
    await screen.findByRole('heading', { name: 'Create an account' });
    expect(tank.opened).toBe(1);
  });

  it('brings a new person back to the TV they were connecting', async () => {
    signUp.mockResolvedValue({ data: {}, error: null });
    sendVerificationEmail.mockResolvedValue({ data: {}, error: null });
    const callbackURL = `${window.location.origin}/tv/pair/abc`;

    open('/signup?redirect=%2Ftv%2Fpair%2Fabc');
    fireEvent.change(await screen.findByLabelText('Your name'), { target: { value: 'Ann' } });
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'long-enough' } });
    fireEvent.click(screen.getByRole('button', { name: 'Create account' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Resend verification email' }));
    expect(signUp).toHaveBeenCalledWith(expect.objectContaining({ callbackURL }));
    await vi.waitFor(() =>
      expect(sendVerificationEmail).toHaveBeenCalledWith({ email: 'a@b.test', callbackURL }),
    );
    expect(screen.getByRole('link', { name: "I've verified my email" })).toHaveAttribute(
      'href',
      '/tv/pair/abc',
    );
  });

  it('offers a new link to someone who has not confirmed their email', async () => {
    signIn.mockResolvedValue({
      data: null,
      error: { code: 'EMAIL_NOT_VERIFIED', message: 'Email not verified' },
    });
    sendVerificationEmail.mockResolvedValue({ data: {}, error: null });

    // Where a confirmation link that is too old ends.
    open('/login?redirect=%2Ftv%2Fpair%2Fabc%3Ferror%3DTOKEN_EXPIRED');
    expect(await screen.findByRole('alert')).toHaveTextContent('That link no longer works.');
    fireEvent.change(screen.getByLabelText('Email address'), { target: { value: 'a@b.test' } });
    fireEvent.change(screen.getByLabelText('Password'), { target: { value: 'long-enough' } });
    fireEvent.click(screen.getByRole('button', { name: 'Sign in' }));

    fireEvent.click(await screen.findByRole('button', { name: 'Resend verification email' }));
    await vi.waitFor(() =>
      expect(sendVerificationEmail).toHaveBeenLastCalledWith({
        email: 'a@b.test',
        callbackURL: `${window.location.origin}/tv/pair/abc`,
      }),
    );
  });

  it('has the fish that the visitor drew', async () => {
    saveFirstFish({
      type: 'drawn',
      name: 'Nemo',
      image: 'data:image/png;base64,AAAA',
      size: 1,
      headDirection: 'right',
    });
    open('/signup');
    expect(await screen.findByText('Nemo will be waiting for you inside.')).toBeInTheDocument();
    expect(tank.fish.at(-1)?.name).toBe('Nemo');
  });
});
