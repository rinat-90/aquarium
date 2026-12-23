import type { FastifyBaseLogger } from 'fastify';
import sharp from 'sharp';

import { readTexture } from './texture-storage.js';

/** A drawing as it is sent to a screen. The PNG that was uploaded is never changed. */
export type LightTexture = { data: Buffer; type: 'image/webp' | 'image/png' };

// A small file can unpack into a huge picture. Such a drawing is sent as it is.
const LIMITS = { limitInputPixels: 16_000_000 };

type Original = () => Promise<Buffer | null>;
type Make = (original: Buffer) => Promise<LightTexture>;

/**
 * Makes each copy once and remembers the last ones used. A paint key never gets
 * new contents, so a copy never goes stale.
 */
function rememberCopies(make: Make, max: number) {
  const remembered = new Map<string, Promise<LightTexture | null>>();

  return (key: string, original: Original): Promise<LightTexture | null> => {
    const known = remembered.get(key);
    if (known) {
      // Move it to the end, so the one unused for longest is dropped first.
      remembered.delete(key);
      remembered.set(key, known);
      return known;
    }

    const making = original().then((data) => (data ? make(data) : null));
    remembered.set(key, making);

    // A drawing that is missing or cannot be read may be fine next time.
    const forget = () => {
      if (remembered.get(key) === making) remembered.delete(key);
    };
    making.then((copy) => {
      if (!copy) forget();
    }, forget);

    if (remembered.size > max) {
      const oldest = remembered.keys().next().value;
      if (oldest !== undefined) remembered.delete(oldest);
    }

    return making;
  };
}

/**
 * Small enough for a card, about 20 KB. The widest fish on a card is about 235
 * points, so 480 pixels stay sharp on a dense screen.
 */
export const smallTexture = rememberCopies(
  async (original) => ({
    data: await sharp(original, LIMITS)
      .resize({ width: 480, withoutEnlargement: true })
      .webp({ quality: 85, alphaQuality: 90 })
      .toBuffer(),
    type: 'image/webp',
  }),
  500,
);

/**
 * For the aquarium and TVs: the same width and height, about a fifth of the
 * size. The quality is high enough to keep pencil strokes, and smartSubsample
 * keeps thin colored lines sharp. A higher effort saves little and takes longer.
 */
export const displayTexture = rememberCopies(async (original) => {
  const data = await sharp(original, LIMITS)
    .webp({ quality: 92, alphaQuality: 100, smartSubsample: true, effort: 2 })
    .toBuffer();
  // A flat drawing can already be smaller as a PNG.
  return data.length < original.length
    ? { data, type: 'image/webp' }
    : { data: original, type: 'image/png' };
}, 300);

/** Read a drawing for a screen: the lighter copy, or the original if none can be made. */
export async function readForDisplay(
  key: string,
  log: FastifyBaseLogger,
): Promise<LightTexture | null> {
  try {
    return await displayTexture(key, () => readTexture(key));
  } catch (error) {
    log.warn({ err: error }, 'Could not make a lighter fish texture');
    const data = await readTexture(key);
    return data && { data, type: 'image/png' };
  }
}
