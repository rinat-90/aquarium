import { reefAssetSchema, themeIdSchema } from '@aquarium/aquarium-engine/content';
import { describe, expect, it } from 'vitest';
import { aquariumAppearanceSchema } from '../schemas/aquarium.schema.js';

const appearance = {
  themeId: 'winter-sea',
  background: 'icy',
  substrate: 'white-sand',
  decorations: [],
  decorationInstances: [],
  lighting: 'soft',
  bubbles: 'some',
};

describe('a saved look', () => {
  it.each(themeIdSchema.options)('can use the theme %s', (themeId) => {
    expect(aquariumAppearanceSchema.safeParse({ ...appearance, themeId }).success).toBe(true);
  });

  it.each(['ocean', 'coral', 'deep-sea', 'fantasy', 'freshwater', 'kelp-forest', 'icy', 'cave'])(
    'can use %s water',
    (background) => {
      expect(aquariumAppearanceSchema.safeParse({ ...appearance, background }).success).toBe(true);
    },
  );

  it.each(reefAssetSchema.options)('can hold the decoration %s', (assetId) => {
    const crab = { id: 'one', assetId, x: 0.5, depth: 0.5, scale: 1, rotation: 0 };
    expect(
      aquariumAppearanceSchema.safeParse({ ...appearance, decorationInstances: [crab] }).success,
    ).toBe(true);
  });

  it('can hold a whole sunken city that somebody built', () => {
    const decorationInstances = ['temple', 'statue', 'submarine', 'diver', 'anchor'].map(
      (assetId, index) => ({
        id: assetId,
        assetId,
        x: index / 5,
        depth: 0.5,
        scale: 1,
        rotation: 0,
      }),
    );
    const saved = { ...appearance, themeId: 'sunken-city', decorationInstances };
    expect(aquariumAppearanceSchema.safeParse(saved).success).toBe(true);
  });

  it('refuses names that no screen can draw', () => {
    expect(aquariumAppearanceSchema.safeParse({ ...appearance, themeId: 'moon' }).success).toBe(
      false,
    );
  });
});
