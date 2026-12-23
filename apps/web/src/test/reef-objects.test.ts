import { reefAssetSchema, themeIdSchema } from '@aquarium/aquarium-engine/content';
import { describe, expect, it } from 'vitest';
import { createReefGeometry } from '../components/Aquarium3D/reef/reefObjects';
import { DECORATION_REGISTRY } from '../features/aquarium-customization/decorationRegistry';
import { REEF_ASSET_IDS } from '../features/aquarium-customization/reefAssets';
import { AQUARIUM_THEMES } from '../features/aquarium-customization/themeRegistry';
import { THEME_SCENERY } from '@aquarium/aquarium-engine/theme-scenery';

describe('reef objects', () => {
  it('knows the same objects and themes as the API', () => {
    expect([...REEF_ASSET_IDS].sort()).toEqual([...reefAssetSchema.options].sort());
    expect(AQUARIUM_THEMES.map(({ id }) => id).sort()).toEqual([...themeIdSchema.options].sort());
  });

  it.each(REEF_ASSET_IDS)('builds %s with sound, light geometry', (id) => {
    const { defaultColor } = DECORATION_REGISTRY[id];
    const full = createReefGeometry(id, defaultColor, 'test');
    const light = createReefGeometry(id, defaultColor, 'test', 0.6);

    for (const name of ['position', 'normal', 'color', 'motion']) {
      expect(Array.from(full.getAttribute(name).array).every(Number.isFinite)).toBe(true);
    }
    expect(full.index!.count / 3).toBeLessThan(26_000);
    expect(light.index!.count).toBeLessThanOrEqual(full.index!.count);

    // It stands on the sand: the base is just below the ground, not far under it.
    full.computeBoundingBox();
    expect(full.boundingBox!.min.y).toBeLessThan(0.05);
    expect(full.boundingBox!.min.y).toBeGreaterThan(-0.5);
  });

  it('grows the same object the same way every time', () => {
    const build = (id: string) =>
      Array.from(createReefGeometry('coral', '#ff83a9', id).getAttribute('position').array);
    expect(build('a')).toEqual(build('a'));
    expect(build('a')).not.toEqual(build('b'));
  });

  it('gives every theme valid scenery', () => {
    for (const { id } of AQUARIUM_THEMES) {
      const scenery = THEME_SCENERY[id];
      expect(scenery.length).toBeGreaterThan(5);
      expect(scenery.length).toBeLessThanOrEqual(30);
      for (const { x, depth } of scenery) {
        expect(x).toBeGreaterThanOrEqual(0);
        expect(x).toBeLessThanOrEqual(1);
        expect(depth).toBeGreaterThanOrEqual(0);
        expect(depth).toBeLessThanOrEqual(1);
      }
    }
  });
});
