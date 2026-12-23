import {
  GRAPHICS_LEVELS,
  readGraphicsLevel,
} from '../../components/Aquarium3D/createGraphicsQualityController';

let gaveUp = false;

/** Keep still pictures until the page is loaded again. */
export function giveUpLiveCards() {
  gaveUp = true;
}

/** Whether a moving aquarium suits this screen and this person. */
export function canShowLiveCards(): boolean {
  if (gaveUp) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;

  // Not in every browser, and so not in the standard types.
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  if (connection?.saveData) return false;

  // The full aquarium already needed the lowest quality here.
  return GRAPHICS_LEVELS[readGraphicsLevel()]?.quality !== 'low';
}
