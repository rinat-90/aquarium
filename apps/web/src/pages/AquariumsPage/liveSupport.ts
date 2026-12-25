import {
  GRAPHICS_LEVELS,
  readGraphicsLevel,
} from '../../components/Aquarium3D/createGraphicsQualityController';
import { isTvBrowser } from '../../lib/tv-browser';

let gaveUp = false;

/** Keep still pictures until the page is loaded again. */
export function giveUpLiveCards() {
  gaveUp = true;
}

/** Whether this person and this connection want a moving aquarium. */
function wantsMotion(): boolean {
  if (gaveUp) return false;
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return false;

  // Not in every browser, and so not in the standard types.
  const { connection } = navigator as Navigator & { connection?: { saveData?: boolean } };
  return !connection?.saveData;
}

/** Whether moving aquariums suit this screen, also several small ones on one page. */
export function canShowLiveCards(): boolean {
  // The full aquarium already needed the lowest quality here.
  return wantsMotion() && GRAPHICS_LEVELS[readGraphicsLevel()]?.quality !== 'low';
}

/** Whether the large aquarium that welcomes a visitor can move. A TV draws it the way /tv does. */
export function canShowLiveTank(): boolean {
  return isTvBrowser() ? wantsMotion() : canShowLiveCards();
}
