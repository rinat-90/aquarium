import { describe, expect, it } from 'vitest';
import { alignTemplate, type Bitmap } from '../lib/image-processing/alignTemplate';

const SIZE = 200;

function bitmap(size: number, isSet: (x: number, y: number) => boolean): Bitmap {
  const data = new Uint8Array(size * size);
  for (let i = 0; i < data.length; i += 1) data[i] = isSet(i % size, Math.floor(i / size)) ? 1 : 0;
  return { width: size, height: size, data };
}

// A round body with its head on the left, and a tail.
const inFish = (x: number, y: number) =>
  ((x - 85) / 60) ** 2 + ((y - 100) / 38) ** 2 <= 1 ||
  (x >= 135 && x <= 180 && Math.abs(y - 100) <= (x - 130) * 0.7);
const onEdge = (x: number, y: number) =>
  inFish(x, y) &&
  !(inFish(x - 2, y) && inFish(x + 2, y) && inFish(x, y - 2) && inFish(x, y + 2)) &&
  (x + y) % 9 < 5;

const mask = bitmap(SIZE, inFish);
const outline = bitmap(SIZE, onEdge);

// The page in the photo is larger, moved and turned.
const PHOTO = 420;
const toPage = (x: number, y: number): [number, number] => {
  const dx = (x - 215) / 1.7;
  const dy = (y - 205) / 1.7;
  return [
    100 + dx * Math.cos(0.1) + dy * Math.sin(0.1),
    100 - dx * Math.sin(0.1) + dy * Math.cos(0.1),
  ];
};
const photoLines = bitmap(PHOTO, (x, y) =>
  onEdge(...(toPage(x, y).map(Math.round) as [number, number])),
);

const share = (page: ReturnType<typeof alignTemplate>) => {
  let same = 0;
  let either = 0;
  for (let y = 0; y < PHOTO; y += 1) {
    for (let x = 0; x < PHOTO; x += 1) {
      const expected = inFish(...toPage(x, y));
      const actual = page?.contains(x, y) ?? false;
      if (expected && actual) same += 1;
      if (expected || actual) either += 1;
    }
  }
  return same / either;
};

describe('alignTemplate', () => {
  it('finds the whole fish when its head was left white', () => {
    const colored = bitmap(PHOTO, (x, y) => {
      const [u, v] = toPage(x, y);
      return u > 90 && inFish(u, v);
    });
    const page = alignTemplate(photoLines, colored, outline, mask);
    expect(share(page)).toBeGreaterThan(0.93);
  });

  it('ignores a name written in crayon at the top of the sheet', () => {
    const colored = bitmap(
      PHOTO,
      (x, y) => inFish(...toPage(x, y)) || (x > 90 && x < 150 && y > 20 && y < 32),
    );
    expect(share(alignTemplate(photoLines, colored, outline, mask))).toBeGreaterThan(0.93);
  });

  it('gives up when the photo does not show the chosen page', () => {
    const square = bitmap(PHOTO, (x, y) => x > 100 && x < 300 && y > 120 && y < 280);
    const noLines = bitmap(PHOTO, () => false);
    expect(alignTemplate(noLines, square, outline, mask)).toBeNull();
  });
});
