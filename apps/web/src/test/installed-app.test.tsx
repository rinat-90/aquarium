import { existsSync, readFileSync } from 'node:fs';
import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ProtectedRoute } from '../app/ProtectedRoute';
import { isInstallable, watchForNewRelease } from '../lib/installed-app';
import { hasNewRelease } from '../lib/new-version';

const useSession = vi.hoisted(() => vi.fn());
vi.mock('../lib/auth-client', () => ({ authClient: { useSession } }));

const publicFile = (path: string) => `${process.cwd()}/public${path}`;

function serverHas(html: string, ok = true) {
  const fetch = vi.fn(async () => ({ ok, text: async () => html }));
  vi.stubGlobal('fetch', fetch);
  return fetch;
}

afterEach(() => {
  vi.unstubAllGlobals();
  document.head.innerHTML = '';
  document.body.innerHTML = '';
});

describe('installed app', () => {
  it('has every icon the manifest names, with a separate one for round masks', () => {
    const manifest = JSON.parse(readFileSync(publicFile('/manifest.webmanifest'), 'utf8')) as {
      icons: { src: string; sizes: string; purpose: string }[];
    };
    for (const icon of manifest.icons) {
      expect(existsSync(publicFile(icon.src))).toBe(true);
      const png = readFileSync(publicFile(icon.src));
      expect(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`).toBe(icon.sizes);
    }
    expect(manifest.icons.map((icon) => icon.purpose)).toEqual(['any', 'any', 'maskable']);
  });

  it('leaves out TVs and pages inside the iPhone app', () => {
    const phone = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_7 like Mac OS X) Safari/604.1';
    expect(isInstallable(phone, '/aquariums')).toBe(true);
    expect(isInstallable(phone, '/tv/manage')).toBe(true);
    expect(isInstallable(phone, '/tv')).toBe(false);
    expect(isInstallable(phone, '/native/draw-fish')).toBe(false);
    expect(isInstallable('Mozilla/5.0 (Linux; NetCast; U) SmartTV/10.0 Colt/2.0', '/')).toBe(false);
    expect(isInstallable('Mozilla/5.0 (Web0S; Linux/SmartTV)', '/')).toBe(false);
  });

  it('tells a new release from the one that is open', async () => {
    document.head.innerHTML = '<script src="/assets/index-a.js" type="text/plain"></script>';
    serverHas('<script src="/assets/index-a.js"></script>');
    expect(await hasNewRelease()).toBe(false);
    serverHas('<script src="/assets/index-b.js"></script>');
    expect(await hasNewRelease()).toBe(true);
    serverHas('<script src="/assets/index-b.js"></script>', false);
    expect(await hasNewRelease()).toBe(false);
  });

  it('offers a new release once and stays quiet after Later', async () => {
    const fetch = serverHas('<script src="/assets/index-b.js"></script>');
    watchForNewRelease();
    fireEvent(document, new Event('visibilitychange'));
    fireEvent(document, new Event('visibilitychange'));
    fireEvent.click(await screen.findByRole('button', { name: 'Later' }));
    expect(screen.queryByRole('status')).toBeNull();
    fireEvent(document, new Event('visibilitychange'));
    expect(fetch).toHaveBeenCalledOnce();
  });
});

describe('a failed session check', () => {
  const refetch = vi.fn();
  function open(session: object) {
    useSession.mockReturnValue({
      isPending: false,
      error: new Error('offline'),
      refetch,
      ...session,
    });
    render(
      <MemoryRouter initialEntries={['/draw']}>
        <Routes>
          <Route element={<ProtectedRoute />}>
            <Route path="/draw" element={<p>My drawing</p>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
  }

  it('keeps the page of someone who was signed in', () => {
    open({ data: { user: { email: 'a@b.c', emailVerified: true } } });
    expect(screen.getByText('My drawing')).toBeTruthy();
  });

  it('offers to try again when it is not known who is asking', () => {
    open({ data: null });
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    expect(refetch).toHaveBeenCalledOnce();
  });
});
