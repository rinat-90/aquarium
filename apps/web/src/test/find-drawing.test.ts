import { describe, expect, it } from 'vitest';
import { findDrawing, type Photo } from '../lib/image-processing/findDrawing';

const WIDTH = 480;
const HEIGHT = 360;
type Color = [number, number, number];

const PAPER: Color = [244, 243, 240];
const WOOD: Color = [165, 112, 66];

// A round body with its head on the left, and a tail.
const inFish = (x: number, y: number) =>
  ((x - 215) / 75) ** 2 + ((y - 180) / 48) ** 2 <= 1 ||
  (x >= 280 && x <= 335 && Math.abs(y - 180) <= (x - 272) * 0.7);
const onOutline = (x: number, y: number) =>
  inFish(x, y) && !(inFish(x - 3, y) && inFish(x + 3, y) && inFish(x, y - 3) && inFish(x, y + 3));
// The sheet is turned a little on the table.
const onSheet = (x: number, y: number) =>
  Math.abs(x - 240 + (y - 180) * 0.08) < 190 && Math.abs(y - 180 - (x - 240) * 0.08) < 130;

function takePhoto(
  colorAt: (x: number, y: number) => Color,
  light: (x: number, y: number) => number = () => 1,
): Photo {
  const data = new Uint8ClampedArray(WIDTH * HEIGHT * 4);
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const i = (y * WIDTH + x) * 4;
      const color = colorAt(x, y);
      for (let k = 0; k < 3; k += 1) data[i + k] = color[k] * light(x, y);
      data[i + 3] = 255;
    }
  }
  return { width: WIDTH, height: HEIGHT, data };
}

const drawing = (x: number, y: number): Color => {
  if (onOutline(x, y)) return [50, 50, 58];
  if (inFish(x, y) && x > 215) return [240, 130, 60];
  return PAPER;
};
const onTable =
  (table: Color) =>
  (x: number, y: number): Color => {
    if (onSheet(x, y)) return drawing(x, y);
    const grain = Math.sin(y / 3 + Math.sin(x / 40)) * 12;
    return table === PAPER ? table : (table.map((value) => value + grain) as Color);
  };

/** How well the result matches the fish: 1 is a perfect match. */
function match(photo: Photo): number {
  const found = findDrawing(photo);
  if (!found) return 0;
  let same = 0;
  let either = 0;
  for (let y = 0; y < HEIGHT; y += 1) {
    for (let x = 0; x < WIDTH; x += 1) {
      const fx = x - found.x;
      const fy = y - found.y;
      const isKept =
        fx >= 0 &&
        fy >= 0 &&
        fx < found.width &&
        fy < found.height &&
        found.data[(fy * found.width + fx) * 4 + 3] > 127;
      if (isKept && inFish(x, y)) same += 1;
      if (isKept || inFish(x, y)) either += 1;
    }
  }
  return same / either;
}

describe('findDrawing', () => {
  it('leaves the sheet and the table out', () => {
    expect(match(takePhoto(onTable(WOOD)))).toBeGreaterThan(0.88);
  });

  it('works when the sheet fills the photo', () => {
    expect(match(takePhoto(drawing))).toBeGreaterThan(0.88);
  });

  it('works on a table as white as the paper', () => {
    const shadowed = (x: number, y: number): Color =>
      onSheet(x, y) || !onSheet(x - 3, y - 3) ? onTable(PAPER)(x, y) : [190, 190, 190];
    expect(match(takePhoto(shadowed))).toBeGreaterThan(0.88);
  });

  it('does not take a shadow for a part of the drawing', () => {
    const shadow = (x: number) => 1 - 0.4 / (1 + Math.exp((250 - x) / 14));
    expect(match(takePhoto(onTable(WOOD), shadow))).toBeGreaterThan(0.88);
  });

  it('shows the paper as white in warm light, and keeps the head that was left white', () => {
    const warm = takePhoto((x, y) => {
      const [r, g, b] = onTable(WOOD)(x, y);
      return [r, g * 0.86, b * 0.66];
    });
    const found = findDrawing(warm)!;
    const head = ((180 - found.y) * found.width + 180 - found.x) * 4;
    expect(found.data[head + 3]).toBe(255);
    expect(Math.min(...found.data.slice(head, head + 3))).toBeGreaterThan(235);
  });

  it('finds nothing on an empty sheet', () => {
    expect(findDrawing(takePhoto((x, y) => (onSheet(x, y) ? PAPER : WOOD)))).toBeNull();
    expect(findDrawing(takePhoto(() => PAPER))).toBeNull();
  });
});
