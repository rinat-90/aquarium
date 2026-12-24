import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rememberSignedIn } from '../lib/signed-in-hint';

const fetchMock = vi.fn<typeof fetch>(async () => new Response(null));
const sent = () =>
  fetchMock.mock.calls.map(
    ([, options]) => (JSON.parse(String(options?.body)) as { name: string }).name,
  );

const came = (referrer: string, type = 'navigate') => {
  vi.spyOn(document, 'referrer', 'get').mockReturnValue(referrer);
  performance.getEntriesByType = (() => [{ type }]) as never;
};

async function open(path: string) {
  window.history.replaceState(null, '', path);
  const module = await import('../lib/visit-counts');
  module.countVisit();
  return module;
}

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
  came('');
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
  localStorage.clear();
});

describe('counting visits', () => {
  it('sends only the name of the count, without cookies', async () => {
    await open('/f/abcdefghijklmnop?from=mia');
    expect(fetchMock).toHaveBeenCalledOnce();
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      credentials: 'omit',
      body: '{"name":"shared.visit"}',
    });
    expect(localStorage).toHaveLength(0);
    expect(sessionStorage).toHaveLength(0);
  });

  it('counts each step once, for the page where the visit began', async () => {
    const { countStep } = await open('/coloring-pages/betta');
    window.history.replaceState(null, '', '/');
    for (const step of ['fish', 'fish', 'account'] as const) countStep(step);
    expect(sent()).toEqual(['coloring.visit', 'coloring.fish', 'coloring.account']);
  });

  it('does not count a reload, a link inside the site or somebody with an account', async () => {
    came('', 'reload');
    await open('/');
    came(`${window.location.origin}/privacy`);
    await open('/');
    came('');
    rememberSignedIn(true);
    const { countStep } = await open('/');
    countStep('fish');
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('counts a new Google account for the page where the visit began', async () => {
    const { newAccountAddress } = await open('/coloring-pages');
    const back = newAccountAddress(`${window.location.origin}/tv/pair/ABC?x=1`);

    vi.resetModules();
    came('https://accounts.google.com/');
    await open(back);
    expect(window.location.href).toBe(`${window.location.origin}/tv/pair/ABC?x=1`);
    await open('/aquariums?new-from=nonsense');
    await open('/login?error=access_denied');
    expect(sent()).toEqual(['coloring.visit', 'coloring.account']);
  });

  it('tells apart where people come in, and leaves out TVs and links from our emails', async () => {
    const { visitSource } = await import('../lib/visit-counts');
    expect(visitSource('/coloring-pages/')).toBe('coloring');
    expect(visitSource('/coloring-pages/betta/scan')).toBe('printed');
    expect(visitSource('/join/ABC')).toBe('guest');
    expect(visitSource('/signup')).toBe('other');
    for (const path of ['/tv', '/tv/pair/ABC', '/native-preview', '/aquariums', '/verify-email']) {
      expect(visitSource(path)).toBeNull();
    }
  });
});
