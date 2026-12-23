const MAX_TEXTURES = 150;

// Drawings are private, so they stay in memory and are never written to the
// browser cache. Every upload gets a new paint key, so a key never goes stale.
const textures = new Map<string, Promise<string>>();

function toDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = () => reject(new Error('Failed to read fish texture'));
    reader.readAsDataURL(blob);
  });
}

/**
 * A drawing small enough for a card. The full one is used instead when it is
 * already here.
 */
export function loadSmallFishTexture(
  paintKey: string,
  download: () => Promise<Blob>,
): Promise<string> {
  return textures.get(paintKey) ?? loadFishTexture(`${paintKey}:small`, download);
}

/** Download a drawing once, then reuse it while the page stays open. */
export function loadFishTexture(paintKey: string, download: () => Promise<Blob>): Promise<string> {
  const known = textures.get(paintKey);
  if (known) {
    // Move it to the end, so the oldest unused drawing is dropped first.
    textures.delete(paintKey);
    textures.set(paintKey, known);
    return known;
  }

  const loading = download().then(toDataUrl);
  textures.set(paintKey, loading);
  // A failed download must not be remembered.
  loading.catch(() => {
    if (textures.get(paintKey) === loading) textures.delete(paintKey);
  });

  if (textures.size > MAX_TEXTURES) {
    const oldest = textures.keys().next().value;
    if (oldest !== undefined) textures.delete(oldest);
  }

  return loading;
}
