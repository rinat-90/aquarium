import { findPack } from '@aquarium/aquarium-engine/packs';
import type { FishCreation } from '../components/FishDrawing/FishDrawingCanvas';
import type { AquariumCustomization } from '../features/aquarium-customization/types';

// Paying, and signing in with Google, leave the page. What the person was trying waits here.
const KEY = 'drawarium:pack-trial';

/** A 3D fish that is not finished yet. */
export type TriedFish = Pick<
  Extract<FishCreation, { type: '3d' }>,
  'model' | 'bodyColor' | 'finColor' | 'paintImage'
>;

type Trial = { aquariumId: string; look?: AquariumCustomization; fish?: TriedFish };

export function keepTrial(trial: Trial) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trial));
  } catch {
    // They can pick the theme or the fish again.
  }
}

/** Only for the same aquarium. */
export function readTrial(aquariumId: string | null): Omit<Trial, 'aquariumId'> {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Trial | null;
    return kept && kept.aquariumId === aquariumId ? kept : {};
  } catch {
    return {};
  }
}

/** What the address says when Stripe or Google sends the person back to a pack. */
export const readPackReturn = (params: URLSearchParams) => ({
  pack: findPack(params.get('pack')),
  /** What Google answered, if something went wrong there. */
  error: params.get('error'),
  /** Stripe's number of the payment, or "canceled". */
  checkout: params.get('checkout'),
});

export type PackReturn = ReturnType<typeof readPackReturn>;

/** The address without them, for when the pack is closed. */
export function withoutPackReturn(params: URLSearchParams) {
  const next = new URLSearchParams(params);
  for (const name of ['pack', 'error', 'checkout']) next.delete(name);
  return next;
}
