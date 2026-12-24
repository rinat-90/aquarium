/** The picture somebody painted on a fish, or null when it cannot be loaded. */
export function loadPaint(url: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => {
      console.error('Failed to load fish paint image.');
      resolve(null);
    };
    image.src = url;
  });
}
