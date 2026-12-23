import type { AquariumCustomization } from '../../features/aquarium-customization/types';
import { DEFAULT_AQUARIUM_CUSTOMIZATION } from '../../features/aquarium-customization/types';
import { AQUARIUM_THEMES } from '../../features/aquarium-customization/themeRegistry';
import type { FirstFish } from '../../lib/first-fish';
import type { CreatedFish } from '../../types/fish';

export const WELCOME_THEME = AQUARIUM_THEMES.find((theme) => theme.id === 'sunken-ship')!;

export const WELCOME_APPEARANCE: AquariumCustomization = {
  ...DEFAULT_AQUARIUM_CUSTOMIZATION,
  ...WELCOME_THEME.appearance,
  themeId: WELCOME_THEME.id,
};

const BORN = '2026-01-01T00:00:00.000Z';

/** The fish that live in the aquarium a visitor meets. The drawn one shows what this is about. */
export const RESIDENTS: CreatedFish[] = [
  {
    id: 'landing-crayon',
    type: 'drawn',
    name: 'Crayon',
    image: '/scenes/crayon-fish.webp',
    size: 1.15,
    headDirection: 'right',
    createdAt: BORN,
  },
  {
    id: 'landing-clownfish',
    type: '3d',
    name: 'Clownfish',
    model: 'clownfish',
    bodyColor: '#ff6a13',
    finColor: '#ff7d1f',
    size: 0.95,
    createdAt: BORN,
  },
  {
    id: 'landing-blue-tang',
    type: '3d',
    name: 'Blue tang',
    model: 'blue-tang',
    bodyColor: '#1f5cff',
    finColor: '#ffd21f',
    size: 1,
    createdAt: BORN,
  },
  {
    id: 'landing-angelfish',
    type: '3d',
    name: 'Angelfish',
    model: 'angelfish',
    bodyColor: '#ffd84d',
    finColor: '#f4f1e4',
    size: 1.05,
    createdAt: BORN,
  },
];

export function visitorFish(fish: FirstFish): CreatedFish {
  return {
    // A new drawing is a new fish, so it makes its entrance again.
    id: `visitor-${fish.image.length}-${fish.image.slice(-24)}`,
    type: 'drawn',
    name: fish.name ?? '',
    image: fish.image,
    size: fish.size,
    headDirection: fish.headDirection,
    createdAt: BORN,
  };
}
