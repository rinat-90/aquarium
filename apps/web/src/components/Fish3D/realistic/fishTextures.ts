import * as THREE from 'three';
import { pictureSize } from './fishDetail';

export const clamp01 = (value: number) => Math.min(1, Math.max(0, value));
export const smooth = (from: number, to: number, value: number) => {
  const t = clamp01((value - from) / (to - from));
  return t * t * (3 - 2 * t);
};
export const noise = (x: number, y: number) => {
  const value = Math.sin(x * 127.1 + y * 311.7) * 43758.5453;
  return value - Math.floor(value);
};

export type SkinPattern = {
  /** Scales from nose to tail, and from back to belly. Without them the skin is smooth, with no gill cover or lips. */
  scales?: [number, number];
  /** Dark bars across the body: place from tail to nose, width, darkness. */
  bars?: [number, number, number][];
  /** White bands with black borders: place, half the width, how far the middle leans to the nose. */
  bands?: [number, number, number][];
  /** A black marking of any shape: how black it is, from 0 to 1, at a place and a height. */
  marking?: (x: number, y: number) => number;
  /** Silver skin, skin in the color of the fins, and shade, each from 0 to 1, at a place and a height. */
  tones?: (x: number, y: number) => { pale: number; accent: number; dark: number };
  /** How pale the belly is, from 0 to 1. */
  belly?: number;
  /** Dark spots: how many, and how dark. */
  spots?: [number, number];
  /** Patches in the color of the fins: place, height (0 back, 1 belly), length, width. */
  patches?: [number, number, number, number][];
};

export function toTexture(data: Uint8Array, width: number, height: number) {
  const texture = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

const SKIN_WIDTH = 1024;
const SKIN_HEIGHT = 384;

/**
 * One side of a fish, from tail to nose and from back to belly. It holds shading
 * and pattern but no color, so all fish of a kind share it.
 */
export function drawSkin({
  scales,
  bars = [],
  bands = [],
  marking,
  tones,
  belly = 0.48,
  spots,
  patches = [],
}: SkinPattern) {
  const columns = pictureSize(SKIN_WIDTH);
  const rows = pictureSize(SKIN_HEIGHT);
  const data = new Uint8Array(columns * rows * 4);
  const [along, around] = scales ?? [1, 1];
  const scaled = scales ? 1 : 0;
  const dots = Array.from({ length: spots?.[0] ?? 0 }, (_, i) => ({
    x: 0.08 + noise(i, 1) * 0.68,
    y: 0.2 + noise(i, 2) * 0.5,
    size: 0.006 + noise(i, 3) * 0.013,
  }));

  for (let py = 0; py < rows; py += 1) {
    const y = (py + 0.5) / rows;
    for (let px = 0; px < columns; px += 1) {
      const x = (px + 0.5) / columns;

      // Each scale is a disc that covers the next one towards the tail, so only
      // its round rear edge shows. Every other column is shifted by half a scale.
      const gridX = x * along * 2;
      const gridY = y * around;
      let height = 1;
      let tint = 0.5;
      for (let column = Math.ceil(gridX) + 1; column >= gridX - 2; column -= 1) {
        const shift = Math.abs(column % 2) * 0.5;
        const row = Math.round(gridY - shift) + shift;
        const reach = Math.hypot((gridX - column) / 1.35, (gridY - row) / 0.62);
        if (reach < 1) {
          height = 1 - smooth(0.62, 1, reach);
          tint = noise(column, row * 2);
          break;
        }
      }
      // The head and the belly are smooth.
      const scaly =
        scaled * (1 - smooth(0.68, 0.77, x)) * (1 - smooth(0.82, 0.97, y)) * smooth(0, 0.05, y);
      const scale = 1 - (1 - height) * scaly;

      let dark = 1 - 0.42 * (1 - smooth(0.02, 0.42, y));
      dark *= 1 - (1 - scale) * 0.36 - (1 - scaly) * 0.1 * (1 - smooth(0.6, 0.9, y));
      dark *= 1 - (tint - 0.5) * 0.16 * scaly;
      // Line along the flank, and the edge of the gill cover.
      const flank = 0.44 + 0.05 * Math.sin(x * 3);
      dark *= 1 - 0.22 * scaly * (1 - smooth(0.004, 0.012, Math.abs(y - flank)));
      const gill = 0.735 + 0.055 * Math.sin((y - 0.12) * Math.PI * 1.15);
      const onGill = scaled * smooth(0.2, 0.3, y) * (1 - smooth(0.82, 0.92, y));
      dark *= 1 - 0.5 * onGill * smooth(-0.022, 0, x - gill) * (1 - smooth(0, 0.006, x - gill));
      const cheek = 0.835 + 0.02 * Math.sin(y * Math.PI);
      dark *= 1 - 0.13 * onGill * (1 - smooth(0.002, 0.01, Math.abs(x - cheek)));
      // The mouth, a little below the tip of the nose.
      const lip = 0.62 - (1 - x) * 0.7;
      dark *=
        1 - scaled * 0.7 * smooth(0.945, 0.955, x) * (1 - smooth(0.012, 0.035, Math.abs(y - lip)));

      for (const [place, width, amount] of bars) {
        const edge = Math.abs(x - place - 0.02 * Math.sin(y * Math.PI)) / width;
        dark *= 1 - amount * (1 - smooth(0.65, 1.1, edge + (tint - 0.5) * 0.12));
      }
      for (const dot of dots) {
        const reach = Math.hypot(x - dot.x, (y - dot.y) * 0.5) / dot.size;
        if (reach < 1.2) dark *= 1 - (spots?.[1] ?? 0) * (1 - smooth(0.7, 1.2, reach));
      }

      let accent = 0;
      for (const [place, level, length, width] of patches) {
        const reach = Math.hypot((x - place) / length, (y - level) / width);
        accent = Math.max(accent, 1 - smooth(0.6, 1.05, reach + (tint - 0.5) * 0.15));
      }

      let pale = smooth(0.5, 0.92, y) * belly;
      if (tones) {
        const tone = tones(x, y);
        accent = Math.max(accent, tone.accent);
        dark *= 1 - tone.dark;
        pale = Math.max(pale * (1 - tone.accent), tone.pale);
      }
      for (const [place, width, lean] of bands) {
        const middle = place + lean * Math.exp(-(((y - 0.46) / 0.2) ** 2));
        const reach = Math.abs(x - middle) + (tint - 0.5) * 0.004;
        const white = 1 - smooth(width - 0.004, width + 0.002, reach);
        const border = (1 - white) * (1 - smooth(width + 0.013, width + 0.021, reach));
        // White skin takes less of the shade on the back.
        dark = (dark + (1 - dark) * 0.4 * white) * (1 - 0.93 * border);
        pale = Math.max(pale * (1 - border), white * 0.97);
      }
      if (marking) {
        const black = clamp01(marking(x, y));
        dark *= 1 - 0.95 * black;
        pale *= 1 - black;
      }

      const i = (py * columns + px) * 4;
      data[i] = Math.round(clamp01(dark) * 255);
      data[i + 1] = Math.round(clamp01(pale) * 255);
      data[i + 2] = Math.round(clamp01(scale) * 255);
      data[i + 3] = Math.round(clamp01(accent) * 255);
    }
  }
  return toTexture(data, columns, rows);
}

const FIN_SIZE = 256;

/**
 * Rays run from the root (v = 0) to the edge (v = 1) and fork on the way. With no rays
 * it is a smooth fin of a shark. The edge is `clear` by that much. With a `notch` the skin
 * ends early between the rays, so their tips stand free, and `bands` cross them.
 */
export function drawFin(rays: number, spots: number, clear: number, notch = 0, bands = 0) {
  const size = pictureSize(FIN_SIZE);
  const data = new Uint8Array(size * size * 4);
  const dots = Array.from({ length: spots }, (_, i) => ({
    x: 0.04 + noise(i, 7) * 0.92,
    y: 0.25 + noise(i, 8) * 0.68,
    size: 0.012 + noise(i, 9) * 0.022,
  }));
  for (let py = 0; py < size; py += 1) {
    const v = (py + 0.5) / size;
    for (let px = 0; px < size; px += 1) {
      const u = (px + 0.5) / size;
      const ray = u * rays;
      const index = Math.floor(ray);
      const fork = notch ? 0 : smooth(0.4, 0.95, v) * 0.22;
      const off = Math.abs(ray - index - 0.5);
      const line = rays === 0 ? 0 : 1 - smooth(0.05, 0.17, Math.abs(off - fork));
      // The skin is worn a little between the tips of the rays.
      const edge =
        rays === 0
          ? 0.99
          : 0.99 -
            0.016 * smooth(0.2, 0.5, off) -
            noise(index, 4) * 0.012 -
            notch * smooth(0.09, 0.4, off) ** 0.6;

      let dark = 1 - 0.36 * line * (notch ? 0.3 : 1);
      // Bands do not quite meet from one ray to the next.
      const wave = Math.sin((v + noise(index, 5) * 0.03) * bands * Math.PI * 2);
      const band = smooth(-0.1, 0.35, wave);
      let solid = 0.97 - clear * smooth(0.1, notch ? 0.4 : 0.95, v) + 0.25 * line * v;
      if (notch) solid += clear * line;
      for (const dot of dots) {
        const reach = Math.hypot(u - dot.x, (v - dot.y) * 1.4) / dot.size;
        if (reach < 1.2) {
          const inside = 1 - smooth(0.6, 1.2, reach);
          dark *= 1 - 0.8 * inside;
          solid = Math.max(solid, 0.95 * inside);
        }
      }
      solid *= 1 - smooth(edge - 0.03, edge + 0.008, v);
      const i = (py * size + px) * 4;
      data[i] = Math.round(clamp01(dark) * 255);
      data[i + 1] = Math.round(clamp01(solid) * 255);
      data[i + 2] = Math.round(band * 0.92 * 255);
      data[i + 3] = 255;
    }
  }
  return toTexture(data, size, size);
}
