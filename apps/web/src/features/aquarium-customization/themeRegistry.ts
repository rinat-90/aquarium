import { getPublishedThemeScenery } from './publishedScenery';
import { THEME_SCENERY, type ThemeSceneryInstance } from '@aquarium/aquarium-engine/theme-scenery';
import type { ThemeAmbience } from '../ambience/themeAmbience';
import type { AquariumCustomization } from './types';

export type { ThemeSceneryInstance };

// Themes are content definitions, not rendering logic. Which of them belong to
// a paid pack is listed in the engine's packs.ts.
export type AquariumTheme = {
  id: string;
  name: string;
  description: string;
  emoji: string;
  gradient: string;
  /** A picture of the real 3D scene. */
  preview?: string;
  /** Shown even before the theme is published in the content catalog. */
  alwaysAvailable?: boolean;
  appearance: Pick<AquariumCustomization, 'background' | 'substrate' | 'lighting' | 'bubbles'>;
  /** Its own water sound and evening light, where the usual ones for its water do not fit. */
  ambience?: ThemeAmbience;
};

export const AQUARIUM_THEMES: readonly AquariumTheme[] = [
  {
    id: 'sunny-reef',
    name: 'Sunny Reef',
    description: 'Bright and bubbly',
    emoji: '🐠',
    gradient: 'linear-gradient(145deg,#3ed6d0,#0871a7 65%,#073e70)',
    preview: '/themes/sunny-reef.webp',
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'lots',
    },
  },
  {
    id: 'ocean-garden',
    name: 'Ocean Garden',
    description: 'Peaceful blue waters',
    emoji: '🌿',
    gradient: 'linear-gradient(145deg,#55bfd3,#146a9e 60%,#06294f)',
    preview: '/themes/ocean-garden.webp',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'soft', bubbles: 'some' },
  },
  {
    id: 'midnight-sea',
    name: 'Midnight Sea',
    description: 'A magical night',
    emoji: '🌙',
    gradient: 'linear-gradient(145deg,#374f9d,#152651 55%,#030b21)',
    preview: '/themes/midnight-sea.webp',
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'night',
      bubbles: 'some',
    },
    // Dark by day already, so the evening takes away less.
    ambience: { evening: { high: '#b9b2c4', low: '#77749a' } },
  },
  {
    id: 'magic-lagoon',
    name: 'Magic Lagoon',
    description: 'A dreamy underwater world',
    emoji: '✨',
    gradient: 'linear-gradient(145deg,#c287ee,#694cb8 55%,#1d1c61)',
    preview: '/themes/magic-lagoon.webp',
    appearance: { background: 'fantasy', substrate: 'pebbles', lighting: 'soft', bubbles: 'lots' },
  },
  {
    id: 'coral-garden',
    name: 'Coral Garden',
    description: 'A bright, busy coral reef',
    emoji: '🪸',
    gradient: 'linear-gradient(145deg,#4fd3dd,#1583b5 60%,#0a4672)',
    preview: '/themes/coral-garden.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'anemone-reef',
    name: 'Anemone Reef',
    description: 'Pink anemones in the blue',
    emoji: '🌸',
    gradient: 'linear-gradient(145deg,#3f9fd6,#17508f 60%,#0a2450)',
    preview: '/themes/anemone-reef.webp',
    alwaysAvailable: true,
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'sunken-ruins',
    name: 'Sunken Ruins',
    description: 'A lost city under the sea',
    emoji: '🏛️',
    gradient: 'linear-gradient(145deg,#58b7a6,#1c6c74 60%,#0a3640)',
    preview: '/themes/sunken-ruins.webp',
    alwaysAvailable: true,
    appearance: { background: 'coral', substrate: 'sand', lighting: 'soft', bubbles: 'some' },
    // Large, empty and still.
    ambience: { sound: { humHz: 260, hum: 0.8, bubbles: 6, bubbleHz: 750 } },
  },
  {
    id: 'sunken-ship',
    name: 'Sunken Ship',
    description: 'A lost ship and its treasure',
    emoji: '⚓',
    gradient: 'linear-gradient(145deg,#4f9fc4,#1a5c80 60%,#0a2a45)',
    preview: '/themes/sunken-ship.webp',
    alwaysAvailable: true,
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
    // Air still finds its way out of the hull.
    ambience: { sound: { humHz: 240, hum: 0.85, bubbles: 6, bubbleHz: 700, gurgles: 9 } },
  },
  {
    id: 'planted-garden',
    name: 'Planted Garden',
    description: 'Green freshwater jungle',
    emoji: '🌱',
    gradient: 'linear-gradient(145deg,#9ccf8f,#3f8258 60%,#123c30)',
    preview: '/themes/planted-garden.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'freshwater',
      substrate: 'pebbles',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'coral-canyon',
    name: 'Coral Canyon',
    description: 'Walls of coral on both sides',
    emoji: '🌈',
    gradient: 'linear-gradient(145deg,#58cfe0,#c0568f 65%,#3a2a6a)',
    preview: '/themes/coral-canyon.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'lots',
    },
  },
  {
    id: 'kelp-forest',
    name: 'Kelp Forest',
    description: 'Giant kelp up to the surface',
    emoji: '🦀',
    gradient: 'linear-gradient(145deg,#6fc0a0,#1f7468 60%,#06343a)',
    preview: '/themes/kelp-forest.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'kelp-forest',
      substrate: 'sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'winter-sea',
    name: 'Winter Sea',
    description: 'Clear, cold water under the ice',
    emoji: '❄️',
    gradient: 'linear-gradient(145deg,#d6eef6,#5fa9c4 55%,#12506c)',
    preview: '/themes/winter-sea.webp',
    alwaysAvailable: true,
    appearance: { background: 'icy', substrate: 'white-sand', lighting: 'soft', bubbles: 'some' },
  },
  {
    id: 'sunken-city',
    name: 'Sunken City',
    description: 'Temples and statues in blue water',
    emoji: '🏺',
    gradient: 'linear-gradient(145deg,#d8cba8,#3d8fb5 50%,#0a2f55)',
    preview: '/themes/sunken-city.webp',
    alwaysAvailable: true,
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
    // The current hums between the columns.
    ambience: { sound: { humHz: 270, hum: 0.8, bubbles: 6, bubbleHz: 780 } },
  },
  {
    id: 'glowing-reef',
    name: 'Glowing Reef',
    description: 'Corals that light up the night',
    emoji: '🌟',
    gradient: 'linear-gradient(145deg,#ffb15c,#3d63d8 50%,#0b0f33)',
    preview: '/themes/glowing-reef.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'soft',
      bubbles: 'some',
    },
    // Dark by day already, so the evening takes away less.
    ambience: {
      sound: { bubbles: 8, bubbleHz: 1200 },
      evening: { high: '#b9b2c4', low: '#77749a' },
    },
  },
  {
    id: 'reef-cave',
    name: 'Reef Cave',
    description: 'Look out of a cave at a sunny reef',
    emoji: '🪨',
    gradient: 'radial-gradient(circle at 50% 55%,#8fe3e6,#2b8ea3 38%,#1b2126 72%)',
    preview: '/themes/reef-cave.webp',
    alwaysAvailable: true,
    appearance: { background: 'cave', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
  },
  {
    id: 'sunken-castle',
    name: 'Sunken Castle',
    description: 'A castle where a sea dragon lives',
    emoji: '🏰',
    gradient: 'linear-gradient(145deg,#9fc7b4,#2f8579 50%,#0b3a40)',
    preview: '/themes/sunken-castle.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'kelp-forest',
      substrate: 'sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
    // The water hums in the empty halls, and in the evening their windows light up.
    ambience: {
      sound: { humHz: 250, hum: 0.8, bubbles: 6, bubbleHz: 820 },
      evening: { glow: 3.6 },
    },
  },
  {
    id: 'whale-bay',
    name: 'Whale Bay',
    description: 'A whale and her calf in the distance',
    emoji: '🐋',
    gradient: 'linear-gradient(145deg,#5fb2dc,#17609b 55%,#06264a)',
    preview: '/themes/whale-bay.webp',
    alwaysAvailable: true,
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'sunny', bubbles: 'some' },
    // Wide open water.
    ambience: { sound: { humHz: 230, hum: 0.85, bubbles: 6, bubbleHz: 780 } },
  },
  {
    id: 'dolphin-lagoon',
    name: 'Dolphin Lagoon',
    description: 'Dolphins and manta rays swim by',
    emoji: '🐬',
    gradient: 'linear-gradient(145deg,#7fe3dc,#1f9fb5 55%,#0a5573)',
    preview: '/themes/dolphin-lagoon.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'coral',
      substrate: 'white-sand',
      lighting: 'sunny',
      bubbles: 'some',
    },
  },
  {
    id: 'twilight-deep',
    name: 'Twilight Deep',
    description: 'A giant whale among glowing jellyfish',
    emoji: '🪼',
    gradient: 'linear-gradient(145deg,#7fa8ff,#2b3f8c 50%,#050d26)',
    preview: '/themes/twilight-deep.webp',
    alwaysAvailable: true,
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'soft',
      bubbles: 'some',
    },
    // Dark by day already, so the evening takes away less.
    ambience: {
      sound: { humHz: 180, hum: 0.95, bubbles: 3, bubbleHz: 600 },
      evening: { high: '#b9b2c4', low: '#77749a' },
    },
  },
];

// Preserve hand-placed decorations when applying a theme. Theme selection
// changes the environment only; kids never lose their creations accidentally.
export function applyAquariumTheme(
  current: AquariumCustomization,
  theme: AquariumTheme,
): AquariumCustomization {
  return { ...current, ...theme.appearance, themeId: theme.id };
}

// Explicit theme IDs persist independently of the individual environment settings.
// Legacy appearances without themeId retain their Sunny Reef scenery if they
// exactly match the original preset. An explicit null disables theme scenery.
export function isAquariumThemeSelected(
  appearance: AquariumCustomization,
  theme: AquariumTheme,
): boolean {
  if (appearance.themeId !== undefined) return appearance.themeId === theme.id;
  return Object.entries(theme.appearance).every(
    ([key, setting]) => appearance[key as keyof typeof theme.appearance] === setting,
  );
}

export function getAquariumThemeScenery(appearance: AquariumCustomization): ThemeSceneryInstance[] {
  const published = getPublishedThemeScenery(appearance.themeId);
  if (published) return published;

  const themeId =
    appearance.themeId === undefined
      ? isAquariumThemeSelected(appearance, AQUARIUM_THEMES[0])
        ? 'sunny-reef'
        : null
      : appearance.themeId;
  return (themeId && THEME_SCENERY[themeId]) || [];
}
