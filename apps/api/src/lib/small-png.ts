// The drawing page is 600 x 400. A small file can still unpack into a picture
// large enough to freeze the TV, so its real size is checked too.
export const MAX_DRAWING_BYTES = 2 * 1024 * 1024;
const MAX_DRAWING_SIDE = 1024;
const PNG_START = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);

/** For drawings that arrive from someone without an account. */
export function isSmallPng(file: Buffer) {
  if (file.length < 24 || !file.subarray(0, 16).equals(PNG_START)) return false;
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  return width > 0 && height > 0 && width <= MAX_DRAWING_SIDE && height <= MAX_DRAWING_SIDE;
}
