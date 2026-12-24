import * as THREE from 'three';

/** Smooth noise between 0 and 1 that repeats after `period` steps. */
function noise(x: number, y: number, period: number, seed: number): number {
  const value = (ix: number, iy: number) => {
    const wrap = (n: number) => ((n % period) + period) % period;
    let h = Math.imul(wrap(ix) + 374761393 * seed, 668265263) ^ Math.imul(wrap(iy), 2147483647);
    h = Math.imul(h ^ (h >>> 13), 1274126177);
    return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
  };
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const smooth = (t: number) => t * t * (3 - 2 * t);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const top = value(ix, iy) * (1 - fx) + value(ix + 1, iy) * fx;
  const bottom = value(ix, iy + 1) * (1 - fx) + value(ix + 1, iy + 1) * fx;
  return top * (1 - fy) + bottom * fy;
}

export function makeCanvas(width: number, height: number) {
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  return { canvas, context: canvas.getContext('2d', { willReadFrequently: true })! };
}

function paint(
  width: number,
  height: number,
  color: (x: number, y: number) => [number, number, number, number],
) {
  const { canvas, context } = makeCanvas(width, height);
  const image = context.createImageData(width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) image.data.set(color(x, y), (y * width + x) * 4);
  }
  context.putImageData(image, 0, 0);
  return canvas;
}

export function toTexture(canvas: HTMLCanvasElement) {
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = 16;
  return texture;
}

/** Boards with the grain running from left to right. */
export function woodTexture(light: [number, number, number], dark: [number, number, number]) {
  const size = 2048;
  const boards = 5;
  return toTexture(
    paint(size, size, (x, y) => {
      const board = Math.floor((y / size) * boards);
      const inBoard = ((y / size) * boards) % 1;
      const bend = noise(x / 256, y / 128, 8, 3 + board) * 46;
      const rings = noise(x / 512, (y + bend) / 9, 1024, 11 + board);
      const pores = noise(x / 42, y / 1.6, 1280, 5);
      const cloud = noise(x / 400, y / 200, 12, 23 + board);
      const seam = Math.min(1, Math.min(inBoard, 1 - inBoard) * 90);
      const tone =
        0.5 * rings + 0.18 * pores + 0.32 * cloud + (((board * 37) % 10) / 10 - 0.5) * 0.2;
      const mix = (i: number) => (dark[i] + (light[i] - dark[i]) * tone) * (0.35 + 0.65 * seam);
      return [mix(0), mix(1), mix(2), 255];
    }),
  );
}

/** Wax only sticks to the high points of the paper. `cover` says how much of it. */
export function waxTile(color: string, cover: number) {
  const { r, g, b } = new THREE.Color(color).convertLinearToSRGB();
  return paint(512, 512, (x, y) => {
    const grain = noise(x / 2.6, y / 2.6, 197, 2) * 0.62 + noise(x / 7, y / 7, 73, 9) * 0.38;
    const edge = (cover - grain) * 5 + 0.5;
    const shade = 0.9 + noise(x / 4, y / 4, 128, 31) * 0.2;
    return [
      Math.min(255, r * 255 * shade),
      Math.min(255, g * 255 * shade),
      Math.min(255, b * 255 * shade),
      255 * Math.max(0, Math.min(1, edge)),
    ];
  });
}

export const ease = (t: number) => {
  const x = Math.max(0, Math.min(1, t));
  return x * x * (3 - 2 * x);
};
export const between = (time: number, from: number, to: number) =>
  ease((time - from) / (to - from));
