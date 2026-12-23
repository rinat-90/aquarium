import { beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ getTexture: vi.fn() }));
vi.mock('../lib/aquarium-api', () => ({ fishApi: { getTexture: mocks.getTexture } }));

import type { ApiFish } from '../lib/aquarium-api';
import { mapAquariumFish } from '../lib/mapApiFish';

const drawn = (id: string, paintKey: string) =>
  ({ id, paintKey, species: 'drawn', size: 1, name: id }) as ApiFish;

beforeEach(() => {
  mocks.getTexture.mockReset();
  mocks.getTexture.mockImplementation(async () => new Blob(['png'], { type: 'image/png' }));
});

describe('fish drawings', () => {
  it('downloads each drawing once across refreshes', async () => {
    const fish = [drawn('a', 'a-1.png'), drawn('b', 'b-1.png')];
    await mapAquariumFish(fish);
    const second = await mapAquariumFish(fish);
    expect(mocks.getTexture).toHaveBeenCalledTimes(2);
    expect(second[0]).toMatchObject({ image: expect.stringMatching(/^data:image\/png/) });
  });

  it('downloads again when a drawing is replaced', async () => {
    await mapAquariumFish([drawn('c', 'c-1.png')]);
    await mapAquariumFish([drawn('c', 'c-2.png')]);
    expect(mocks.getTexture).toHaveBeenCalledTimes(2);
  });

  it('keeps the other fish when one drawing fails, then retries it', async () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => {});
    mocks.getTexture.mockRejectedValueOnce(new Error('offline'));
    const fish = [drawn('d', 'd-1.png'), drawn('e', 'e-1.png')];
    expect((await mapAquariumFish(fish)).map((item) => item.id)).toEqual(['e']);
    expect((await mapAquariumFish(fish)).map((item) => item.id)).toEqual(['d', 'e']);
    log.mockRestore();
  });
});
