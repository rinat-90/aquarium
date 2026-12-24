import type { ApiFish } from './aquarium-api';
import type { CreatedFish } from '../types/fish';
import { t } from '../i18n';

type Credited = {
  drawn: boolean;
  painted: boolean;
  artist?: string | null;
  fromGuest?: boolean;
};

function credit({ drawn, painted, artist, fromGuest }: Credited): string | null {
  if (artist) {
    if (drawn) return t('Drawn by {artist}', { artist });
    return painted ? t('Painted by {artist}', { artist }) : t('Made by {artist}', { artist });
  }
  return drawn && fromGuest ? t('Drawn by a guest') : null;
}

/** Who made this fish, in words, or null when nobody said. */
export function fishCredit(fish: CreatedFish): string | null {
  return fish.type === 'drawn'
    ? credit({ ...fish, drawn: true, painted: false })
    : credit({ artist: fish.artist, drawn: false, painted: Boolean(fish.paintImage) });
}

/** The same for a fish whose picture is not loaded yet. */
export function apiFishCredit(
  fish: Pick<ApiFish, 'species' | 'paintKey' | 'artist' | 'fromGuest'>,
): string | null {
  return credit({ ...fish, drawn: fish.species === 'drawn', painted: Boolean(fish.paintKey) });
}
