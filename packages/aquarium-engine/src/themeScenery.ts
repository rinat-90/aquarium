import type { ReefAssetId } from './content.js';

export type ThemeSceneryInstance = {
  id: string;
  assetId: ReefAssetId;
  /** 0 is the left edge of the tank, 1 the right edge. */
  x: number;
  /** 0 is the far edge of the sand, 1 the front glass. */
  depth: number;
  scale: number;
  rotation: number;
  color?: string;
};

/** Asset, x, depth, scale, rotation, color. */
type Placement = [ReefAssetId, number, number, number, number, string];

const LAYOUTS: Record<string, Placement[]> = {
  'sunny-reef': [
    ['reef-arch', 0.15, 0.3, 1.45, -0.12, '#9e9488'],
    ['rocks', 0.17, 0.62, 0.75, 0.3, '#8f887c'],
    ['sea-fan', 0.33, 0.35, 1.15, 0.12, '#d8557f'],
    ['finger-coral', 0.27, 0.72, 0.75, 0.2, '#e3a04e'],
    ['coral', 0.62, 0.25, 1.1, 0, '#e9c9a0'],
    ['brain-coral', 0.7, 0.7, 0.6, 0.4, '#9aa552'],
    ['sea-fan', 0.78, 0.4, 1, -0.2, '#e58a3f'],
    ['living-reef', 0.93, 0.25, 1.8, -0.35, '#a3978f'],
    ['anemone', 0.86, 0.68, 0.7, 0, '#e88fae'],
    ['starfish', 0.45, 0.85, 0.6, 0, '#d2552f'],
  ],
  'ocean-garden': [
    ['kelp', 0.07, 0.25, 1.35, -0.08, '#7f9a38'],
    ['kelp', 0.19, 0.45, 1.05, 0.3, '#6d8c3a'],
    ['seagrass', 0.29, 0.66, 0.95, 0, '#5fa75a'],
    ['rocks', 0.39, 0.3, 0.8, 0.2, '#8a857a'],
    ['seaweed', 0.47, 0.5, 0.9, 0, '#3f9a55'],
    ['seagrass', 0.62, 0.3, 1.1, 0.1, '#4d9460'],
    ['tube-sponge', 0.71, 0.62, 0.7, 0, '#cf9a3c'],
    ['kelp', 0.82, 0.4, 1.15, 0.2, '#78943a'],
    ['kelp', 0.94, 0.2, 1.45, 0.12, '#5f8436'],
    ['seagrass', 0.89, 0.74, 0.9, 0.2, '#69ad5c'],
  ],
  'midnight-sea': [
    ['kelp', 0.06, 0.2, 1.35, -0.1, '#2f6f7d'],
    ['glow-plant', 0.2, 0.5, 1.1, 0.1, '#4de4db'],
    ['rocks', 0.3, 0.7, 0.7, 0.2, '#5d6677'],
    ['finger-coral', 0.38, 0.3, 0.9, 0, '#5a6fd0'],
    ['glow-plant', 0.55, 0.35, 1.35, -0.12, '#7b8dff'],
    ['seagrass', 0.68, 0.62, 1, 0.1, '#387f98'],
    ['coral', 0.77, 0.25, 1.05, 0, '#6d83b8'],
    ['glow-plant', 0.89, 0.55, 1.15, 0.12, '#56d6e9'],
  ],
  'magic-lagoon': [
    ['glow-mushroom', 0.1, 0.4, 1.35, -0.08, '#ff7bbd'],
    ['glow-plant', 0.24, 0.62, 0.95, 0.1, '#6af5e3'],
    ['sea-fan', 0.35, 0.25, 1.15, 0, '#b45be0'],
    ['glow-mushroom', 0.52, 0.35, 1.4, 0, '#d68bff'],
    ['anemone', 0.63, 0.7, 0.75, 0, '#8fb8ff'],
    ['glow-plant', 0.75, 0.4, 1.2, -0.1, '#8fe8ff'],
    ['coral', 0.84, 0.2, 1.1, 0, '#e6a4e4'],
    ['glow-mushroom', 0.93, 0.6, 1, 0.12, '#ff9cda'],
  ],
  'coral-garden': [
    ['living-reef', 0.08, 0.25, 2.1, 0.1, '#92867a'],
    ['living-reef', 0.91, 0.2, 2.2, -0.45, '#92867a'],
    ['sea-fan', 0.24, 0.2, 1.45, 0.1, '#c0397a'],
    ['brain-coral', 0.21, 0.66, 0.95, 0.3, '#9aa552'],
    ['anemone', 0.31, 0.55, 0.95, 0, '#e08aa8'],
    ['finger-coral', 0.4, 0.3, 0.95, 0.1, '#a678c8'],
    ['starfish', 0.48, 0.86, 0.55, 0, '#c8452b'],
    ['coral', 0.61, 0.25, 1.15, 0.6, '#e6dcc8'],
    ['plate-coral', 0.7, 0.5, 1.05, 1, '#c98f6a'],
    ['tube-sponge', 0.77, 0.3, 1.25, 0.8, '#dfa23e'],
    ['coral', 0.83, 0.7, 0.9, 1.4, '#9b7fb8'],
    ['plate-coral', 0.06, 0.8, 0.85, 0.2, '#a3ab62'],
  ],
  'anemone-reef': [
    ['rocks', 0.05, 0.1, 2.6, 0.2, '#7d7570'],
    ['rocks', 0.95, 0.1, 2.7, 1.4, '#7d7570'],
    ['anemone', 0.09, 0.45, 1.7, 0, '#d9718f'],
    ['coral', 0.2, 0.2, 1.6, 0, '#6e5a55'],
    ['anemone', 0.23, 0.62, 1.15, 0.5, '#e39ab0'],
    ['finger-coral', 0.33, 0.3, 1, 0, '#b7c48a'],
    ['anemone', 0.35, 0.78, 0.75, 1, '#c8658c'],
    ['seagrass', 0.5, 0.3, 0.8, 0, '#6c9a55'],
    ['coral', 0.64, 0.25, 1.2, 1, '#e8e0cf'],
    ['anemone', 0.72, 0.66, 1.05, 1.5, '#dd8d6f'],
    ['anemone', 0.84, 0.45, 1.75, 2, '#e08aa8'],
    ['coral', 0.95, 0.4, 1.6, 0.8, '#6a8a58'],
    ['anemone', 0.93, 0.78, 0.9, 2.4, '#b673b5'],
  ],
  'sunken-ruins': [
    ['ruin-arch', 0.72, 0.1, 1.95, -0.22, '#a39a80'],
    ['ruin-column', 0.08, 0.35, 2, 0.2, '#a89f86'],
    ['ruin-column', 0.25, 0.1, 1.6, 0.9, '#9c9480'],
    ['rocks', 0.17, 0.62, 0.95, 0.4, '#8a8474'],
    ['seagrass', 0.33, 0.45, 0.95, 0, '#5c8a4a'],
    ['sea-fan', 0.41, 0.3, 0.95, 0, '#c96f52'],
    ['ruin-column', 0.51, 0, 1.2, 2, '#948d7c'],
    ['anemone', 0.3, 0.78, 0.75, 0, '#e0a06e'],
    ['living-reef', 0.95, 0.4, 1.5, -0.5, '#8a8474'],
    ['starfish', 0.6, 0.84, 0.5, 0, '#cf5a34'],
    ['seaweed', 0.83, 0.72, 0.65, 0, '#4f8d4c'],
  ],
  'sunken-ship': [
    ['shipwreck', 0.57, 0.1, 2.35, 0.14, '#7a5c3e'],
    ['treasure-chest', 0.29, 0.76, 1.05, 0.3, '#7d5230'],
    ['rocks', 0.05, 0.3, 1.7, 0.2, '#7d7a70'],
    ['coral', 0.13, 0.5, 1.05, 0, '#e07a4a'],
    ['kelp', 0.03, 0.62, 1.05, 0.2, '#6d8c3a'],
    ['tube-sponge', 0.2, 0.3, 0.9, 0.4, '#5f86c9'],
    ['rocks', 0.96, 0.35, 1.5, 1.2, '#7d7a70'],
    ['sea-fan', 0.89, 0.5, 1.05, -0.2, '#c0397a'],
    ['anemone', 0.79, 0.74, 0.7, 0, '#e39ab0'],
    ['seagrass', 0.97, 0.72, 0.9, 0, '#5c8a4a'],
    ['starfish', 0.66, 0.88, 0.5, 0, '#cf5a34'],
  ],
  'planted-garden': [
    ['driftwood', 0.56, 0.4, 2.2, 0.15, '#6e4f37'],
    ['rocks', 0.35, 0.4, 1.5, 0.3, '#8d9490'],
    ['rocks', 0.8, 0.62, 1.05, 1.1, '#8d9490'],
    ['stem-plant', 0.04, 0.15, 2.7, 0, '#5f9a3a'],
    ['stem-plant', 0.14, 0.05, 2.4, 0.6, '#86ab3e'],
    ['stem-plant', 0.22, 0.2, 2, 0.8, '#b5503c'],
    ['seagrass', 0.33, 0.02, 2.2, 0, '#5f9a48'],
    ['seagrass', 0.46, 0, 1.8, 0.4, '#78ab4c'],
    ['stem-plant', 0.72, 0.02, 2, 1.2, '#7fae42'],
    ['stem-plant', 0.82, 0.12, 2.3, 2.2, '#a8483a'],
    ['stem-plant', 0.95, 0.15, 2.8, 1.6, '#6fa83e'],
    ['broad-plant', 0.1, 0.55, 1.7, 0, '#3f8a3c'],
    ['broad-plant', 0.26, 0.6, 1.25, 1.4, '#4c8f3a'],
    ['broad-plant', 0.7, 0.55, 1.35, 1, '#4c8f3a'],
    ['broad-plant', 0.94, 0.58, 1.75, 2, '#357a3a'],
    ['moss-carpet', 0.08, 0.84, 1.6, 0, '#6fae3a'],
    ['moss-carpet', 0.36, 0.72, 1.4, 0.2, '#79b53e'],
    ['moss-carpet', 0.63, 0.74, 1.3, 0.1, '#72b040'],
    ['moss-carpet', 0.9, 0.86, 1.6, 0, '#6aa838'],
  ],
  'coral-canyon': [
    ['coral-tower', 0.06, 0.25, 1.65, 0.35, '#7c7478'],
    ['coral-tower', 0.94, 0.2, 1.75, -0.4, '#7c7478'],
    ['living-reef', 0.24, 0.12, 1.6, 0.1, '#92867a'],
    ['living-reef', 0.77, 0.08, 1.5, -0.3, '#92867a'],
    ['sea-fan', 0.32, 0.3, 1.1, 0.1, '#d8557f'],
    ['tube-sponge', 0.19, 0.62, 0.85, 0.3, '#5b7fd0'],
    ['brain-coral', 0.29, 0.76, 0.75, 0, '#9aa552'],
    ['plate-coral', 0.68, 0.42, 1, 0.8, '#e0a04c'],
    ['anemone', 0.79, 0.68, 0.9, 0, '#d9718f'],
    ['starfish', 0.54, 0.84, 0.5, 0, '#d2552f'],
  ],
};

/**
 * Scenery of each theme. The web uses it directly, and publish-content.ts in
 * packages/database publishes it. Published scenery wins when there is any.
 */
export const THEME_SCENERY: Record<string, ThemeSceneryInstance[]> = Object.fromEntries(
  Object.entries(LAYOUTS).map(([themeId, placements]) => [
    themeId,
    placements.map(([assetId, x, depth, scale, rotation, color], index) => ({
      id: `${themeId}-${index}`,
      assetId,
      x,
      depth,
      scale,
      rotation,
      color,
    })),
  ]),
);
