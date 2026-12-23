import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { reloadForNewVersion } from '../lib/new-version';

const missing = new TypeError('Failed to fetch dynamically imported module: /assets/a.js');

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('a page opened before a new release', () => {
  it.each([
    'Failed to fetch dynamically imported module: /assets/a.js',
    'error loading dynamically imported module: /assets/a.js',
    'Importing a module script failed.',
    'Unable to preload CSS for /assets/a.css',
  ])('reloads after "%s"', (message) => {
    const reload = vi.fn();
    expect(reloadForNewVersion(new Error(message), reload)).toBe(true);
    expect(reload).toHaveBeenCalledOnce();
  });

  it('does not reload again and again, but does for a later release', () => {
    const reload = vi.fn();
    expect(reloadForNewVersion(missing, reload)).toBe(true);
    expect(reloadForNewVersion(missing, reload)).toBe(false);
    vi.advanceTimersByTime(61_000);
    expect(reloadForNewVersion(missing, reload)).toBe(true);
    expect(reload).toHaveBeenCalledTimes(2);
  });

  it('leaves other errors and lost connections alone', () => {
    const reload = vi.fn();
    expect(reloadForNewVersion(new Error('no water'), reload)).toBe(false);
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    expect(reloadForNewVersion(missing, reload)).toBe(false);
    expect(reload).not.toHaveBeenCalled();
  });
});
