import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const apiFetch = vi.hoisted(() => vi.fn());
vi.mock('../lib/api-client', () => ({ apiFetch }));
vi.mock('../lib/report-error', () => ({ reportError: vi.fn() }));

import { readFirstFish, saveFirstFish, type FirstFish } from '../lib/first-fish';
import { confirmedAddress, findWaitingFish, settleWaitingFish } from '../lib/waiting-fish';

const fish: FirstFish = {
  type: 'drawn',
  name: 'Ruby',
  image: 'data:image/png;base64,AA==',
  size: 1,
  headDirection: 'left',
};
const { type: _type, ...sent } = fish;

beforeEach(() => {
  apiFetch.mockReset().mockResolvedValue(undefined);
  saveFirstFish(fish);
});
afterEach(() => localStorage.clear());

describe('the address in the confirmation email', () => {
  it('brings the fish along, with the same code each time', async () => {
    const address = new URL(await confirmedAddress('/tv/pair/abc'));
    const code = address.searchParams.get('waitingFish');
    expect(address.pathname).toBe('/tv/pair/abc');
    expect(code).toMatch(/^[\w-]{32}$/);
    expect(apiFetch).toHaveBeenCalledWith(
      '/api/waiting-fish',
      expect.objectContaining({ method: 'PUT', headers: { Authorization: `Bearer ${code}` } }),
    );
    expect(JSON.parse(apiFetch.mock.calls[0][1].body)).toEqual(sent);
    expect(await confirmedAddress('/tv/pair/abc')).toBe(address.toString());
  });

  it('does not stop anyone from signing up when the fish cannot be sent', async () => {
    apiFetch.mockRejectedValue(new Error('offline'));
    expect(await confirmedAddress('/aquariums')).toBe(`${window.location.origin}/aquariums`);
    expect(readFirstFish()).toMatchObject(fish);
  });

  it('stays the same without a fish', async () => {
    localStorage.clear();
    expect(await confirmedAddress('/aquariums')).toBe(`${window.location.origin}/aquariums`);
    expect(apiFetch).not.toHaveBeenCalled();
  });
});

describe('the fish that waits after signing in', () => {
  it('comes from the server on another device', async () => {
    localStorage.clear();
    apiFetch.mockResolvedValue({ settled: false, fish: { ...sent, id: 'copy' } });
    const found = await findWaitingFish();
    expect(found).toEqual({ ...fish, id: 'copy' });
    settleWaitingFish(found!);
    expect(apiFetch).toHaveBeenLastCalledWith(
      '/api/waiting-fish/settle',
      expect.objectContaining({ body: '{"id":"copy"}' }),
    );
  });

  it('is forgotten here once it moved in elsewhere', async () => {
    saveFirstFish({ ...fish, code: 'c' });
    apiFetch.mockResolvedValue({ settled: true, fish: null });
    expect(await findWaitingFish()).toBeNull();
    expect(readFirstFish()).toBeNull();
  });

  it('is the one in this browser when the server does not answer', async () => {
    apiFetch.mockRejectedValue(new Error('offline'));
    expect(await findWaitingFish()).toEqual(fish);
  });
});
