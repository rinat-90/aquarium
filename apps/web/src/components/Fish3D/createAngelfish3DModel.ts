import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

/** A freshwater angelfish: a tall flat disc with long fins and dark bars. Forward is +X. */
const ANGELFISH: FishKind = {
  body: {
    halfLength: 1.12,
    paintLayout: 'rings',
    sections: [
      [-1, 0.15, 0.15, 0.04],
      [-0.86, 0.24, 0.24, 0.07],
      [-0.64, 0.6, 0.58, 0.13],
      [-0.34, 0.95, 0.94, 0.2],
      [0, 1.04, 1.04, 0.25],
      [0.3, 0.9, 0.92, 0.26],
      [0.56, 0.64, 0.68, 0.23],
      [0.76, 0.43, 0.47, 0.19],
      [0.9, 0.29, 0.31, 0.15],
      [1, 0.21, 0.22, 0.11],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1, 0.15],
        [-1.03, 0],
        [-1, -0.15],
      ],
      edge: [
        [-1.98, 0.6],
        [-1.82, 0.32],
        [-1.76, 0],
        [-1.82, -0.32],
        [-1.98, -0.6],
      ],
      bow: 0.06,
    },
    // Back
    {
      root: [
        [0.2, 0.92],
        [-0.15, 0.98],
        [-0.5, 0.72],
        [-0.86, 0.26],
      ],
      edge: [
        [-0.42, 1.62],
        [-1.12, 2.3],
        [-1.18, 1.4],
        [-1.26, 0.56],
      ],
      wave: 0.9,
    },
    // Belly, near the tail
    {
      root: [
        [0.05, -0.98],
        [-0.25, -0.92],
        [-0.55, -0.66],
        [-0.86, -0.26],
      ],
      edge: [
        [-0.5, -1.66],
        [-1.14, -2.32],
        [-1.18, -1.4],
        [-1.26, -0.56],
      ],
      wave: 0.9,
    },
    // Side fins
    {
      root: [
        [0.44, -0.06],
        [0.42, -0.13],
        [0.44, -0.2],
      ],
      edge: [
        [0.14, 0.06],
        [-0.04, 0],
        [-0.1, -0.15],
        [-0.02, -0.29],
        [0.18, -0.36],
      ],
      pairAt: 0.235,
    },
    // Long feelers under the belly
    {
      root: [
        [0.38, -0.82],
        [0.34, -0.85],
        [0.3, -0.87],
      ],
      edge: [
        [-0.2, -1.9],
        [-0.3, -2.06],
        [-0.34, -1.92],
      ],
      pairAt: 0.06,
    },
  ],
  skin: {
    scales: [38, 24],
    bars: [
      [0.83, 0.03, 0.72],
      [0.55, 0.05, 0.74],
      [0.2, 0.055, 0.72],
    ],
  },
  finRays: 17,
  finClear: 0.4,
  finRootMix: 0.8,
  eye: { place: 0.66, height: 0.13, radius: 0.115, iris: '#d8662c' },
  stroke: 0.6,
  ripple: 0.17,
};

export const createAngelfish3DModel = () => createRealisticFish(ANGELFISH);
