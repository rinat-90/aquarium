import { createPetSchool, type SchoolPlace } from './realistic/createPetSchool';
import type { FishKind } from './realistic/createRealisticFish';
import { smooth } from './realistic/fishTextures';

/** The bright stripe from the eye to the small back fin, the red below it, and silver around them. */
function neonTones(x: number, y: number) {
  const middle = 0.385 + 0.03 * smooth(0.5, 0.95, x);
  const half = 0.08 * smooth(0.12, 0.3, x);
  const stripe = 1 - smooth(half - 0.012, half + 0.012, Math.abs(y - middle));
  const below = middle + half;
  const red =
    smooth(below - 0.012, below + 0.012, y) *
    (1 - smooth(0.66, 0.78, y)) *
    (1 - smooth(0.46, 0.56, x + (y - 0.5) * 0.35));
  // An olive back over silver sides, both a little see-through.
  const back = 1 - smooth(middle - half - 0.03, middle - half + 0.01, y);
  const plain = (1 - stripe) * (1 - red);
  return { pale: plain * (0.86 - 0.12 * back), accent: red, dark: plain * (0.3 + 0.4 * back) };
}

/** A neon tetra: slim, half see-through, with a shining stripe. Forward is +X. */
const NEON_TETRA: FishKind = {
  body: {
    halfLength: 1.4,
    paintLayout: 'sphere',
    detail: 0.5,
    sections: [
      [-1, 0.12, 0.12, 0.04],
      [-0.78, 0.15, 0.15, 0.08],
      [-0.4, 0.27, 0.3, 0.15],
      [0, 0.38, 0.43, 0.21],
      [0.3, 0.41, 0.45, 0.24],
      [0.55, 0.37, 0.39, 0.24],
      [0.76, 0.29, 0.31, 0.21],
      [0.9, 0.21, 0.23, 0.17],
      [1, 0.15, 0.17, 0.13],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1.24, 0.12],
        [-1.28, 0],
        [-1.24, -0.12],
      ],
      edge: [
        [-2, 0.5],
        [-1.8, 0.24],
        [-1.62, 0],
        [-1.8, -0.24],
        [-2, -0.5],
      ],
      bow: 0.05,
    },
    // Back, and the small one behind it
    {
      root: [
        [0.18, 0.38],
        [0.04, 0.37],
        [-0.12, 0.34],
      ],
      edge: [
        [-0.08, 0.84],
        [-0.26, 0.84],
        [-0.34, 0.56],
      ],
      wave: 0.4,
    },
    {
      root: [
        [-0.72, 0.21],
        [-0.76, 0.2],
        [-0.8, 0.19],
      ],
      edge: [
        [-0.84, 0.32],
        [-0.92, 0.32],
        [-0.94, 0.25],
      ],
      wave: 0.2,
    },
    // Belly, near the tail
    {
      root: [
        [-0.18, -0.37],
        [-0.5, -0.27],
        [-0.86, -0.18],
      ],
      edge: [
        [-0.34, -0.74],
        [-0.72, -0.52],
        [-1.02, -0.36],
      ],
      wave: 0.4,
    },
    // Side fins
    {
      root: [
        [0.64, -0.12],
        [0.62, -0.17],
        [0.64, -0.22],
      ],
      edge: [
        [0.34, -0.1],
        [0.2, -0.18],
        [0.24, -0.32],
        [0.4, -0.38],
      ],
      pairAt: 0.23,
    },
  ],
  skin: { scales: [38, 13], belly: 0.7, tones: neonTones },
  finRays: 11,
  finClear: 0.82,
  finRootMix: 0,
  eye: { place: 0.76, height: 0.08, radius: 0.12, iris: '#9fd8e8' },
  stroke: 0.9,
  ripple: 0.1,
};

/** Where they swim around the one in the middle, and how large each is. */
const PLACES: SchoolPlace[] = [
  { x: 0.05, y: 0.04, z: 0.1, size: 0.46 },
  { x: 1.2, y: 0.44, z: -0.45, size: 0.43 },
  { x: 0.95, y: -0.56, z: 0.5, size: 0.45 },
  { x: -0.3, y: 0.84, z: 0.35, size: 0.42 },
  { x: -1.25, y: 0.34, z: -0.4, size: 0.44 },
  { x: -0.45, y: -0.82, z: -0.35, size: 0.43 },
  { x: -1.4, y: -0.44, z: 0.45, size: 0.41 },
];

export const createNeonTetras3DModel = () => createPetSchool(NEON_TETRA, PLACES);
