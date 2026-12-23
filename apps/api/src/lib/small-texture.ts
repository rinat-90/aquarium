import sharp from 'sharp';

// The widest fish on a card is about 235 points, so this stays sharp on a dense screen.
const SMALL_WIDTH = 480;
// About 20 KB each.
const MAX_REMEMBERED = 500;

const remembered = new Map<string, Promise<Buffer | null>>();

/** A drawing small enough for a card. A key never gets new contents, so it is made once. */
export function smallTexture(
  key: string,
  original: () => Promise<Buffer | null>,
): Promise<Buffer | null> {
  const known = remembered.get(key);
  if (known) {
    // Move it to the end, so the one unused for longest is dropped first.
    remembered.delete(key);
    remembered.set(key, known);
    return known;
  }

  const making = original().then((data) =>
    data
      ? sharp(data)
          .resize({ width: SMALL_WIDTH, withoutEnlargement: true })
          .webp({ quality: 85, alphaQuality: 90 })
          .toBuffer()
      : null,
  );
  remembered.set(key, making);

  // A drawing that is missing or cannot be read may be fine next time.
  const forget = () => {
    if (remembered.get(key) === making) remembered.delete(key);
  };
  making.then((small) => {
    if (!small) forget();
  }, forget);

  if (remembered.size > MAX_REMEMBERED) {
    const oldest = remembered.keys().next().value;
    if (oldest !== undefined) remembered.delete(oldest);
  }

  return making;
}
