import type { AquariumBackground } from '../../../features/aquarium-customization/types';
import type { ReefAssetId } from '../../../features/aquarium-customization/reefAssets';

export type FarPlacement = [
  asset: ReefAssetId,
  /** 0 is the middle of a wide screen, -0.89 its left edge and 0.89 its right edge. */
  x: number,
  bank: 'near' | 'far',
  scale: number,
  rotation: number,
  color: string,
];

/**
 * What stands behind the tank. The middle stays open, so the fish are easy to see.
 * Every object here is drawn by all screens: prefer the ones with few triangles.
 */
export const FAR_SCENERY: Record<AquariumBackground, FarPlacement[]> = {
  coral: [
    ['rocks', -0.62, 'near', 2.6, 0.4, '#8f887c'],
    ['coral', -0.5, 'near', 1.5, 0, '#e9b48a'],
    ['sea-fan', -0.36, 'near', 1.5, 0.2, '#c0397a'],
    ['tube-sponge', -0.72, 'near', 1.6, 0.5, '#dfa23e'],
    ['rocks', 0.42, 'near', 2.3, 2.3, '#8f887c'],
    ['tube-sponge', 0.34, 'near', 1.5, 1.2, '#a678c8'],
    ['coral', 0.27, 'near', 1.3, 1, '#e6dcc8'],
    ['sea-fan', 0.6, 'near', 1.7, -0.2, '#d8557f'],
    ['rocks', -0.2, 'far', 3.6, 1.1, '#8f887c'],
    ['rocks', -0.8, 'far', 5, 2.1, '#8f887c'],
    ['sea-fan', -0.09, 'far', 2.2, 0, '#b8506e'],
    ['rocks', 0.78, 'far', 6, 1.4, '#8f887c'],
    ['coral', 0.16, 'far', 2.2, 0.4, '#e9b48a'],
    ['rocks', 0.55, 'far', 4, 0.2, '#8f887c'],
    ['sea-fan', -0.62, 'far', 2.6, 0.3, '#d8557f'],
  ],
  ocean: [
    ['rocks', -0.55, 'near', 2.4, 0.4, '#8a857a'],
    ['kelp', -0.66, 'near', 2.1, 0.2, '#7f9a38'],
    ['seagrass', -0.4, 'near', 1.7, 0, '#5fa75a'],
    ['kelp', -0.28, 'near', 1.5, 1.2, '#6d8c3a'],
    ['kelp', 0.44, 'near', 2, 0.7, '#7f9a38'],
    ['rocks', 0.33, 'near', 1.8, 1.5, '#8a857a'],
    ['sea-fan', 0.62, 'near', 1.6, -0.2, '#c0397a'],
    ['rocks', -0.14, 'far', 3.4, 1.1, '#8f887c'],
    ['rocks', -0.78, 'far', 4.6, 2, '#8a857a'],
    ['seagrass', 0.17, 'far', 2.6, 1, '#5fa75a'],
    ['rocks', 0.7, 'far', 5, 0.3, '#8a857a'],
  ],
  'deep-sea': [
    ['rocks', -0.5, 'near', 2.6, 0.4, '#5d6677'],
    ['glow-plant', -0.3, 'near', 1.5, 0.1, '#4de4db'],
    ['kelp', -0.68, 'near', 2, 0, '#2f6f7d'],
    ['rocks', 0.52, 'near', 2.2, 1.4, '#5d6677'],
    ['glow-plant', 0.34, 'near', 1.3, 0.4, '#7b8dff'],
    ['rocks', 0.12, 'far', 3.6, 1.1, '#5d6677'],
    ['rocks', -0.75, 'far', 5, 2, '#5d6677'],
    ['glow-plant', -0.08, 'near', 1.2, 0, '#56d6e9'],
    ['rocks', 0.78, 'far', 5, 0.6, '#5d6677'],
  ],
  fantasy: [
    ['glow-mushroom', -0.5, 'near', 2.3, 0.2, '#ff7bbd'],
    ['glow-mushroom', 0.3, 'near', 1.7, 1, '#d68bff'],
    ['glow-plant', -0.3, 'near', 1.6, 0.1, '#8fe8ff'],
    ['sea-fan', 0.52, 'near', 1.8, 0, '#b45be0'],
    ['rocks', 0.66, 'near', 2.4, 0.5, '#7d6fa0'],
    ['glow-mushroom', -0.1, 'far', 3.2, 0.4, '#ff9cda'],
    ['rocks', 0.14, 'far', 3.6, 1.3, '#7d6fa0'],
    ['glow-mushroom', -0.76, 'far', 4.2, 1.6, '#d68bff'],
    ['glow-mushroom', 0.74, 'far', 4, 2.2, '#ff7bbd'],
  ],
  freshwater: [
    ['seagrass', -0.5, 'near', 2.8, 0, '#5f9a48'],
    ['driftwood', -0.3, 'near', 2, 0.3, '#6e4f37'],
    ['rocks', -0.68, 'near', 2.4, 0.4, '#8d9490'],
    ['stem-plant', 0.3, 'near', 2, 0.6, '#86ab3e'],
    ['seagrass', 0.42, 'near', 2.4, 0.8, '#78ab4c'],
    ['rocks', 0.6, 'near', 2.2, 1.1, '#8d9490'],
    ['seagrass', -0.14, 'far', 3.2, 0.2, '#5f9a48'],
    ['stem-plant', -0.7, 'far', 4, 1.4, '#5f9a3a'],
    ['seagrass', 0.14, 'far', 3, 1, '#5f9a48'],
    ['stem-plant', 0.76, 'far', 4, 0.2, '#7fae42'],
  ],
  'kelp-forest': [
    ['kelp', -0.5, 'near', 2.6, 0.2, '#7a8234'],
    ['rocks', -0.36, 'near', 2, 0.4, '#7b7566'],
    ['kelp', 0.4, 'near', 2.4, 1.2, '#64793a'],
    ['rocks', 0.52, 'near', 2.4, 1.3, '#7b7566'],
    ['sea-fan', -0.2, 'near', 1.3, 0, '#c98a3c'],
    ['rocks', 0.12, 'far', 3.2, 2, '#7b7566'],
    ['rocks', -0.7, 'far', 5, 0.8, '#7b7566'],
  ],
  icy: [
    ['frosty-rocks', -0.46, 'near', 2.4, 0.4, '#6f7a84'],
    ['frosty-rocks', -0.3, 'near', 1.3, 1.9, '#77838c'],
    ['frosty-rocks', 0.24, 'near', 1.8, 1.2, '#74808a'],
    ['anchor-ice', 0.36, 'near', 1.7, 0, '#cfe9f4'],
    ['frosty-rocks', 0.62, 'near', 2.6, 2.4, '#6f7a84'],
    ['frosty-rocks', -0.1, 'far', 3, 0.7, '#6f7a84'],
    ['frosty-rocks', -0.74, 'far', 5.5, 2.2, '#6f7a84'],
    ['frosty-rocks', 0.5, 'far', 4.4, 0.1, '#6f7a84'],
    ['frosty-rocks', 0.8, 'far', 5.5, 1.6, '#6f7a84'],
  ],
};

/** Themes with something of their own far away, instead of what fits their water. */
export const THEME_FAR_SCENERY: Record<string, FarPlacement[]> = {
  'sunken-ruins': [
    ['ruin-column', -0.5, 'near', 2.2, 0.4, '#a39a80'],
    ['ruin-column', -0.3, 'near', 1.7, 1.6, '#9c9480'],
    ['rocks', -0.66, 'near', 2.2, 0.3, '#8a8474'],
    ['ruin-column', 0.12, 'near', 2, 2.4, '#a39a80'],
    ['sea-fan', 0.6, 'near', 1.5, 0, '#c96f52'],
    ['ruin-arch', -0.12, 'far', 3.4, 0.2, '#a39a80'],
    ['ruin-column', -0.72, 'far', 3.8, 0.9, '#a39a80'],
    ['ruin-column', 0.36, 'far', 3.4, 0.1, '#9c9480'],
    ['ruin-column', 0.56, 'far', 3, 2, '#a39a80'],
    ['rocks', 0.78, 'far', 4.6, 1.2, '#8a8474'],
  ],
};
