import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

/** A male betta: a slim body that carries fins like long skirts. Forward is +X. */
const BETTA: FishKind = {
  body: {
    halfLength: 1.3,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.17, 0.17, 0.05],
      [-0.75, 0.21, 0.21, 0.1],
      [-0.4, 0.28, 0.3, 0.17],
      [0, 0.33, 0.37, 0.23],
      [0.3, 0.34, 0.38, 0.26],
      [0.55, 0.32, 0.34, 0.26],
      [0.76, 0.27, 0.27, 0.22],
      [0.9, 0.2, 0.2, 0.17],
      [1, 0.14, 0.15, 0.13],
    ],
  },
  fins: [
    // Tail, almost a half circle that hangs a little
    {
      root: [
        [-1.12, 0.17],
        [-1.18, 0],
        [-1.12, -0.17],
      ],
      edge: [
        [-1.62, 1.34],
        [-2.36, 1.2],
        [-2.88, 0.56],
        [-3, -0.22],
        [-2.76, -1.02],
        [-2.2, -1.56],
        [-1.6, -1.6],
      ],
      bow: 0.1,
      wave: 1.2,
    },
    // Back
    {
      root: [
        [0.02, 0.31],
        [-0.32, 0.28],
        [-0.72, 0.21],
      ],
      edge: [
        [-0.16, 1.02],
        [-0.62, 1.42],
        [-1.22, 1.36],
        [-1.62, 0.78],
      ],
      wave: 0.9,
    },
    // Belly, all the way to the tail
    {
      root: [
        [0.34, -0.35],
        [-0.1, -0.33],
        [-0.6, -0.25],
        [-1.04, -0.17],
      ],
      edge: [
        [0.16, -0.86],
        [-0.42, -1.38],
        [-1.12, -1.74],
        [-1.66, -1.52],
      ],
      wave: 0.95,
    },
    // Side fins
    {
      root: [
        [0.52, -0.02],
        [0.5, -0.09],
        [0.52, -0.16],
      ],
      edge: [
        [0.2, 0.12],
        [0.02, 0.04],
        [-0.02, -0.11],
        [0.07, -0.25],
        [0.27, -0.3],
      ],
      pairAt: 0.25,
    },
    // Two long ribbons under the chest
    {
      root: [
        [0.56, -0.31],
        [0.48, -0.33],
        [0.4, -0.35],
      ],
      edge: [
        [0.3, -1.16],
        [0.14, -1.36],
        [0.1, -1.12],
      ],
      pairAt: 0.07,
    },
  ],
  skin: { scales: [36, 13], belly: 0.08 },
  finRays: 30,
  finClear: 0.2,
  finRootMix: 0.75,
  eye: { place: 0.77, height: 0.06, radius: 0.09, iris: '#c9b26a' },
  stroke: 0.65,
  ripple: 0.3,
};

export const createBetta3DModel = () => createRealisticFish(BETTA);
