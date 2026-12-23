import { getPublishedThemeScenery } from './publishedScenery';
import { THEME_SCENERY, type ThemeSceneryInstance } from '@aquarium/aquarium-engine/theme-scenery';
import type { AquariumCustomization } from './types';

export type { ThemeSceneryInstance };

// Themes are content definitions, not rendering logic. Future packs can be
// delivered through the same registry without changing the editor UI.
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
  packId: string;
  access: 'free' | 'premium';
  appearance: Pick<AquariumCustomization, 'background' | 'substrate' | 'lighting' | 'bubbles'>;
};

export const AQUARIUM_THEMES: readonly AquariumTheme[] = [
  {
    id: 'sunny-reef',
    name: 'Sunny Reef',
    description: 'Bright and bubbly',
    emoji: '🐠',
    gradient: 'linear-gradient(145deg,#3ed6d0,#0871a7 65%,#073e70)',
    preview: '/themes/sunny-reef.webp',
    packId: 'starter',
    access: 'free',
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
    packId: 'starter',
    access: 'free',
    appearance: { background: 'ocean', substrate: 'sand', lighting: 'soft', bubbles: 'some' },
  },
  {
    id: 'midnight-sea',
    name: 'Midnight Sea',
    description: 'A magical night',
    emoji: '🌙',
    gradient: 'linear-gradient(145deg,#374f9d,#152651 55%,#030b21)',
    preview: '/themes/midnight-sea.webp',
    packId: 'starter',
    access: 'free',
    appearance: {
      background: 'deep-sea',
      substrate: 'dark-gravel',
      lighting: 'night',
      bubbles: 'some',
    },
  },
  {
    id: 'magic-lagoon',
    name: 'Magic Lagoon',
    description: 'A dreamy underwater world',
    emoji: '✨',
    gradient: 'linear-gradient(145deg,#c287ee,#694cb8 55%,#1d1c61)',
    preview: '/themes/magic-lagoon.webp',
    packId: 'starter',
    access: 'free',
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
    packId: 'starter',
    access: 'free',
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
    packId: 'starter',
    access: 'free',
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
    packId: 'starter',
    access: 'free',
    appearance: { background: 'coral', substrate: 'sand', lighting: 'soft', bubbles: 'some' },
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
