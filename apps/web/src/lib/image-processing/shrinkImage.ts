/** The same picture with its longer side at most this many pixels. */
export async function shrinkImage(source: string, longest: number): Promise<string> {
  const image = new Image();
  image.src = source;
  await image.decode();
  const scale = longest / Math.max(image.naturalWidth, image.naturalHeight);
  if (scale >= 1) return source;
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d');
  if (!context) return source;
  context.imageSmoothingQuality = 'high';
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/png');
}
