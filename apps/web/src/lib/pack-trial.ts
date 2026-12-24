import type { AquariumCustomization } from '../features/aquarium-customization/types';

// Signing in with Google leaves the page. What the person was trying waits here.
const KEY = 'drawarium:pack-trial';

type Trial = { aquariumId: string; appearance: AquariumCustomization };

export function keepTrial(trial: Trial) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(trial));
  } catch {
    // They can pick the theme again.
  }
}

/** Only for the same aquarium, and only once. */
export function takeTrial(aquariumId: string): AquariumCustomization | null {
  try {
    const kept = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as Trial | null;
    sessionStorage.removeItem(KEY);
    return kept?.aquariumId === aquariumId ? kept.appearance : null;
  } catch {
    return null;
  }
}
