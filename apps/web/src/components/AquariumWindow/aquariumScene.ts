import type { ApiAquarium } from '../../lib/aquarium-api';
import { AQUARIUM_THEMES } from '../../features/aquarium-customization/themeRegistry';

/** Themes for looks saved before themes had names. */
const THEME_BACKGROUNDS: Record<string, string> = {
  coral: 'sunny-reef',
  ocean: 'ocean-garden',
  'deep-sea': 'midnight-sea',
  fantasy: 'magic-lagoon',
};

export type AquariumScene = { small: string; large: string };

/** A still picture of the aquarium's theme, or null when it has no scenery. */
export function aquariumScene(
  aquarium: Pick<ApiAquarium, 'appearance' | 'themeId'>,
): AquariumScene | null {
  const { appearance } = aquarium;
  const explicit = appearance?.themeId ?? aquarium.themeId;
  // The 3D scene shows no scenery for these, so the picture must not promise any.
  if (!explicit && (!appearance?.background || appearance.themeId === null)) return null;

  const known = AQUARIUM_THEMES.some((theme) => theme.id === explicit);
  const id = known
    ? explicit
    : ((appearance?.background && THEME_BACKGROUNDS[appearance.background]) ?? 'sunny-reef');
  const small = AQUARIUM_THEMES.find((theme) => theme.id === id)?.preview;

  return small ? { small, large: `/scenes/${id}.webp` } : null;
}
