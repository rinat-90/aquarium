import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const fetchMock = vi.fn<typeof fetch>(async () => new Response(null));

async function start() {
  const module = await import('../lib/report-error');
  module.startErrorReports();
  return module;
}

const sentBody = (call = 0) =>
  JSON.parse(String(fetchMock.mock.calls[call]?.[1]?.body)) as Record<string, unknown>;

beforeEach(() => {
  vi.resetModules();
  fetchMock.mockClear();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('reporting errors', () => {
  it('sends the error without cookies or the rest of the address', async () => {
    window.history.replaceState(null, '', '/fish/create?name=Mia');
    const { reportError } = await start();
    reportError(new TypeError('no water'));
    expect(fetchMock.mock.calls[0]?.[1]?.credentials).toBe('omit');
    expect(sentBody()).toMatchObject({
      source: 'web',
      name: 'TypeError',
      message: 'no water',
      page: '/fish/create',
    });
  });

  it('sends the same error once, and at most five per page load', async () => {
    const { reportError } = await start();
    for (const message of ['a', 'a', 'b', 'c', 'd', 'e', 'f']) reportError(new Error(message));
    expect(fetchMock).toHaveBeenCalledTimes(5);
  });

  it('catches errors that no page handles', async () => {
    await start();
    window.dispatchEvent(new ErrorEvent('error', { error: new Error('loose') }));
    expect(sentBody().message).toBe('loose');
  });

  it('skips lost connections, refused permissions, server answers and extensions', async () => {
    const { isWorthReporting } = await start();
    const extension = new Error('x');
    extension.stack = 'at f (chrome-extension://abc/a.js:1:2)';
    for (const error of [
      new TypeError('Failed to fetch'),
      new TypeError('Load failed'),
      new DOMException('no camera', 'NotAllowedError'),
      Object.assign(new Error('Not found'), { status: 404 }),
      new Error('Failed to load fish texture (404)'),
      extension,
    ]) {
      expect(isWorthReporting(error)).toBe(false);
    }
    expect(
      isWorthReporting(new TypeError('Failed to fetch dynamically imported module: /a.js')),
    ).toBe(true);
  });

  it('knows a TV screen from the page that manages it', async () => {
    const { sourceForPath } = await start();
    expect(sourceForPath('/tv')).toBe('tv');
    expect(sourceForPath('/tv/manage')).toBe('web');
    expect(sourceForPath('/tv/pair/ABC')).toBe('web');
    expect(sourceForPath('/native/draw-fish')).toBe('app');
  });
});
