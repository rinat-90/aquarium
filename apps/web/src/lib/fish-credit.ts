import type { CreatedFish } from '../types/fish';

/** Who made this fish, in words, or null when nobody said. */
export function fishCredit(fish: CreatedFish): string | null {
  if (fish.type === 'drawn') {
    if (fish.artist) return `Drawn by ${fish.artist}`;
    return fish.fromGuest ? 'Drawn by a guest' : null;
  }
  if (!fish.artist) return null;
  return `${fish.paintImage ? 'Painted' : 'Made'} by ${fish.artist}`;
}
