import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

/** A goldfish-like fish: deep body, forked tail. Forward is +X. */
const CLASSIC: FishKind = {
  body: {
    halfLength: 1.5,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.16, 0.16, 0.05],
      [-0.85, 0.2, 0.19, 0.09],
      [-0.6, 0.37, 0.33, 0.18],
      [-0.3, 0.61, 0.57, 0.31],
      [0, 0.76, 0.74, 0.41],
      [0.28, 0.75, 0.77, 0.45],
      [0.52, 0.64, 0.68, 0.42],
      [0.74, 0.48, 0.53, 0.35],
      [0.9, 0.35, 0.38, 0.27],
      [1, 0.27, 0.28, 0.21],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1.32, 0.16],
        [-1.36, 0],
        [-1.32, -0.16],
      ],
      edge: [
        [-2.42, 0.86],
        [-2.36, 0.5],
        [-2.02, 0],
        [-2.36, -0.5],
        [-2.42, -0.86],
      ],
      bow: 0.1,
    },
    // Back
    {
      root: [
        [0.42, 0.68],
        [0, 0.7],
        [-0.45, 0.56],
        [-0.85, 0.32],
      ],
      edge: [
        [0.2, 0.98],
        [-0.2, 1.24],
        [-0.72, 1.02],
        [-1.16, 0.54],
      ],
      wave: 0.55,
    },
    // Belly, near the tail
    {
      root: [
        [-0.42, -0.5],
        [-0.65, -0.38],
        [-0.92, -0.24],
      ],
      edge: [
        [-0.72, -0.94],
        [-0.96, -0.8],
        [-1.18, -0.46],
      ],
      wave: 0.6,
    },
    // Side fins
    {
      root: [
        [0.6, -0.2],
        [0.58, -0.28],
        [0.6, -0.36],
      ],
      edge: [
        [0.22, -0.12],
        [0, -0.22],
        [-0.06, -0.38],
        [0.04, -0.52],
        [0.26, -0.56],
      ],
      pairAt: 0.41,
    },
    // Belly pair
    {
      root: [
        [0.2, -0.7],
        [0.1, -0.72],
        [0, -0.72],
      ],
      edge: [
        [-0.06, -1.06],
        [-0.22, -1.04],
        [-0.34, -0.9],
      ],
      pairAt: 0.13,
    },
  ],
  skin: { scales: [30, 15] },
  finRays: 15,
  finClear: 0.36,
  finRootMix: 0.7,
  eye: { place: 0.71, height: 0.15, radius: 0.13, iris: '#d9a441' },
  stroke: 1,
  ripple: 0.13,
};

export const createFish3DModel = () => createRealisticFish(CLASSIC);
