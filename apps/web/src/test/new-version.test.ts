import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/** A reload starts the page afresh, so each attempt gets a fresh copy of the code. */
async function failOnNewPage(error: Error, reload: () => void) {
  vi.resetModules();
  const { reloadForMissingCode } = await import('../lib/new-version');
  return reloadForMissingCode(error, reload);
}

const missing = new TypeError('Failed to fetch dynamically imported module: /assets/a.js');

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a page whose code does not arrive', () => {
  it.each([
    'Failed to fetch dynamically imported module: /assets/a.js',
    'error loading dynamically imported module: /assets/a.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/a.css',
  ])('reloads after "%s"', async (message) => {
    const reload = vi.fn();
    expect(await failOnNewPage(new Error(message), reload)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('waits longer before each reload and gives up after three', async () => {
    const reload = vi.fn();
    for (const [index, wait] of [0, 2_000, 5_000].entries()) {
      expect(await failOnNewPage(missing, reload)).toBe(true);
      if (wait) {
        vi.advanceTimersByTime(wait - 1);
        expect(reload).toHaveBeenCalledTimes(index);
        vi.advanceTimersByTime(1);
      }
      expect(reload).toHaveBeenCalledTimes(index + 1);
    }
    expect(await failOnNewPage(missing, reload)).toBe(false);
    vi.advanceTimersByTime(61_000);
    expect(await failOnNewPage(missing, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(4);
  });

  it('reloads once when several parts of a page fail', async () => {
    const reload = vi.fn();
    await failOnNewPage(missing, reload);
    const { reloadForMissingCode } = await import('../lib/new-version');
    expect(reloadForMissingCode(missing, reload)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('leaves other errors and lost connections alone', async () => {
    const reload = vi.fn();
    expect(await failOnNewPage(new Error('no water'), reload)).toBe(false);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(await failOnNewPage(missing, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
