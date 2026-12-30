import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { SignInButtons } from '../components/SignInButtons/SignInButtons';
import { AppLayout } from '../layout/AppLayout';
import { inPhoneApp, onAppTab, takePhotoInApp } from '../lib/phone-app';
import { shareOrDownload } from '../lib/share-file';

vi.mock('../lib/auth-client', () => ({
  authClient: { useSession: () => ({ data: { user: { name: 'Ana' } } }) },
}));
vi.mock('../lib/packs-api', () => ({ usePacks: () => ({ open: true }) }));
vi.mock('../app/page-loaders', () => ({ preloadMainPages: () => undefined }));

type Message = { type: string; id: string } & Record<string, unknown>;
const messages: Message[] = [];
const answer = (detail: object) =>
  window.dispatchEvent(new CustomEvent('drawarium-app', { detail }));
const lastOf = (type: string) => messages.findLast((message) => message.type === type);

function openInApp() {
  vi.spyOn(navigator, 'userAgent', 'get').mockReturnValue(
    'Mozilla/5.0 (iPhone; CPU iPhone OS 19_0 like Mac OS X) AppleWebKit/605.1.15 DrawariumApp/1',
  );
  vi.stubGlobal('ReactNativeWebView', {
    postMessage: (text: string) => messages.push(JSON.parse(text) as Message),
  });
}

beforeEach(openInApp);
afterEach(() => {
  messages.length = 0;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('inside the phone app', () => {
  it('needs both the name and the way to talk to the app', () => {
    expect(inPhoneApp()).toBe(true);
    vi.stubGlobal('ReactNativeWebView', undefined);
    expect(inPhoneApp()).toBe(false);
  });

  it('has no shop, and shows the tabs of the app only under the main pages', () => {
    const { unmount } = render(
      <MemoryRouter>
        <AppLayout>
          <p>Page</p>
        </AppLayout>
      </MemoryRouter>,
    );
    expect(screen.queryByText('Shop')).toBeNull();
    expect(lastOf('tabs')).toMatchObject({ shown: true });
    unmount();
    expect(lastOf('tabs')).toMatchObject({ shown: false });
  });

  it('opens the page of a tab, and never another address', () => {
    const open = vi.fn();
    onAppTab(open);
    answer({ type: 'go', path: 'https://example.com' });
    expect(open).not.toHaveBeenCalled();
    answer({ type: 'go', path: '/album' });
    expect(open).toHaveBeenCalledWith('/album');
  });

  it('gets a photo from the camera, and nothing when it is closed', async () => {
    const taken = takePhotoInApp();
    const closed = takePhotoInApp();
    const [first, second] = messages;
    answer({ type: 'answer', id: second!.id, value: null });
    answer({
      type: 'answer',
      id: first!.id,
      value: { base64: btoa('photo'), mimeType: 'image/jpeg' },
    });
    expect(await closed).toBeNull();
    const file = await taken;
    expect(file?.type).toBe('image/jpeg');
    expect(file?.size).toBe(5);
  });

  it('hands a video to the share sheet of the phone', async () => {
    const done = shareOrDownload(new Blob(['fish'], { type: 'video/mp4;codecs=avc1' }), 'fish.mp4');
    await waitFor(() => expect(lastOf('share-file')).toBeDefined());
    const sent = lastOf('share-file')!;
    expect(sent).toMatchObject({
      name: 'fish.mp4',
      mimeType: 'video/mp4',
      base64: btoa('fish'),
    });
    answer({ type: 'answer', id: sent.id });
    expect(await done).toBe(true);
  });

  it('signs in with Google through the browser of the phone', async () => {
    const fetch = vi.fn(async () => ({ ok: false }));
    vi.stubGlobal('fetch', fetch);
    const onError = vi.fn();
    render(
      <SignInButtons
        names={['google', 'apple']}
        returnTo="/aquariums"
        errorPath="/login"
        onError={onError}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(lastOf('google')).toBeDefined());
    answer({ type: 'answer', id: lastOf('google')!.id, value: { error: 'access_denied' } });
    await waitFor(() => expect(onError).toHaveBeenCalledWith('Sign-in was cancelled.'));
    expect(fetch).not.toHaveBeenCalled();

    messages.length = 0;
    fireEvent.click(await screen.findByRole('button', { name: 'Continue with Google' }));
    await waitFor(() => expect(lastOf('google')).toBeDefined());
    const { id, challenge } = lastOf('google')!;
    expect(challenge).toMatch(/^[A-Za-z0-9_-]{43}$/);
    answer({ type: 'answer', id, value: { code: 'one-time#' } });
    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    const [address, options] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(address).toBe('/api/app-sign-in/exchange');
    const { code, secret } = JSON.parse(options.body) as { code: string; secret: string };
    expect(code).toBe('one-time');
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
    expect(Buffer.from(digest).toString('base64url')).toBe(challenge);
  });

  it('signs in with what an iPhone gets from Apple', async () => {
    const fetch = vi.fn(async () => ({
      ok: false,
      json: async () => ({ error: 'ACCOUNT_BLOCKED' }),
    }));
    vi.stubGlobal('fetch', fetch);
    const onError = vi.fn();
    render(
      <SignInButtons
        names={['apple']}
        returnTo="/aquariums"
        errorPath="/login"
        onError={onError}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Continue with Apple' }));
    await waitFor(() => expect(lastOf('apple')).toBeDefined());
    const { id, challenge } = lastOf('apple')!;
    answer({
      type: 'answer',
      id,
      value: { identityToken: 'token', appleCode: 'code', firstName: 'Ann' },
    });

    await waitFor(() => expect(fetch).toHaveBeenCalledOnce());
    const [address, options] = fetch.mock.calls[0] as unknown as [string, { body: string }];
    expect(address).toBe('/api/app-sign-in/apple');
    const { secret, ...rest } = JSON.parse(options.body) as { secret: string };
    expect(rest).toEqual({ identityToken: 'token', code: 'code', firstName: 'Ann' });
    const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
    expect(Buffer.from(digest).toString('base64url')).toBe(challenge);
    await waitFor(() =>
      expect(onError).toHaveBeenCalledWith(expect.stringContaining('This account is blocked')),
    );
  });
});
