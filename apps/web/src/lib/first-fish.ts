import type { FishCreation } from '../components/FishDrawing/FishDrawingCanvas';

export type FirstFish = Extract<FishCreation, { type: 'drawn' }> & {
  /** Names the copy that the server keeps for the new account. */
  code?: string;
  /** This is that copy, and the fish was made on another device. */
  id?: string;
};

// Drawn on the landing page, before there is an account to save it in.
const FIRST_FISH_KEY = 'drawarium-first-fish';

/** Returns false when the browser cannot keep it, such as in private browsing. */
export function saveFirstFish(fish: FirstFish): boolean {
  try {
    localStorage.setItem(FIRST_FISH_KEY, JSON.stringify(fish));
    return true;
  } catch {
    return false;
  }
}

export function readFirstFish(): FirstFish | null {
  try {
    const fish = JSON.parse(localStorage.getItem(FIRST_FISH_KEY) ?? 'null') as FirstFish | null;
    const usable =
      fish?.type === 'drawn' &&
      typeof fish.image === 'string' &&
      fish.image.startsWith('data:image/') &&
      Number.isFinite(fish.size);
    return usable ? fish : null;
  } catch {
    return null;
  }
}

export function forgetFirstFish() {
  try {
    localStorage.removeItem(FIRST_FISH_KEY);
  } catch {
    // Nothing was kept, so there is nothing to forget.
  }
}

/** What to call it in a sentence. */
export function firstFishName(fish: FirstFish): string {
  return fish.name?.trim() || 'Your fish';
}
