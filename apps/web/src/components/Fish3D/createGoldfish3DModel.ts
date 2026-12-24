import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

/** A fantail goldfish: round as an egg, with large scales and a double tail. Forward is +X. */
const GOLDFISH: FishKind = {
  body: {
    halfLength: 1.25,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.17, 0.17, 0.07],
      [-0.84, 0.23, 0.24, 0.13],
      [-0.6, 0.42, 0.45, 0.26],
      [-0.3, 0.63, 0.7, 0.42],
      [0, 0.73, 0.82, 0.5],
      [0.28, 0.69, 0.78, 0.51],
      [0.54, 0.55, 0.62, 0.45],
      [0.75, 0.4, 0.45, 0.36],
      [0.9, 0.28, 0.31, 0.26],
      [1, 0.2, 0.22, 0.2],
    ],
  },
  fins: [
    // Two tails side by side, forked and trailing
    {
      root: [
        [-1.08, 0.17],
        [-1.14, 0.02],
        [-1.08, -0.15],
      ],
      edge: [
        [-1.94, 0.92],
        [-2.36, 0.72],
        [-2.3, 0.3],
        [-2.06, -0.06],
        [-2.4, -0.46],
        [-2.5, -0.94],
        [-2.02, -1.1],
      ],
      bow: 0.08,
      wave: 1,
      splay: 0.42,
    },
    // Back
    {
      root: [
        [0.3, 0.67],
        [-0.05, 0.71],
        [-0.45, 0.52],
        [-0.8, 0.28],
      ],
      edge: [
        [0.02, 1.36],
        [-0.42, 1.38],
        [-0.88, 1.04],
        [-1.18, 0.58],
      ],
      wave: 0.5,
    },
    // Belly, near the tail
    {
      root: [
        [-0.55, -0.48],
        [-0.72, -0.36],
        [-0.9, -0.25],
      ],
      edge: [
        [-0.92, -0.94],
        [-1.18, -0.92],
        [-1.26, -0.58],
      ],
      wave: 0.6,
      splay: 0.14,
    },
    // Side fins
    {
      root: [
        [0.52, -0.2],
        [0.48, -0.29],
        [0.5, -0.38],
      ],
      edge: [
        [0.18, -0.1],
        [-0.02, -0.2],
        [-0.06, -0.38],
        [0.04, -0.55],
        [0.26, -0.6],
      ],
      pairAt: 0.44,
    },
    // Belly pair
    {
      root: [
        [0.24, -0.76],
        [0.1, -0.79],
        [-0.04, -0.79],
      ],
      edge: [
        [0, -1.24],
        [-0.22, -1.3],
        [-0.34, -1.08],
      ],
      pairAt: 0.18,
    },
  ],
  skin: { scales: [23, 13], belly: 0.5 },
  finRays: 18,
  finClear: 0.3,
  finRootMix: 0.8,
  eye: { place: 0.74, height: 0.09, radius: 0.13, iris: '#e0a63a' },
  stroke: 0.95,
  ripple: 0.2,
};

export const createGoldfish3DModel = () => createRealisticFish(GOLDFISH);
