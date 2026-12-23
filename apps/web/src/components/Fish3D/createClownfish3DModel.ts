import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

/** A clownfish: round body, three white bands, rounded fins with black edges. Forward is +X. */
const CLOWNFISH: FishKind = {
  body: {
    halfLength: 1.4,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.21, 0.21, 0.06],
      [-0.84, 0.25, 0.25, 0.11],
      [-0.6, 0.4, 0.38, 0.19],
      [-0.3, 0.58, 0.56, 0.29],
      [0, 0.67, 0.67, 0.36],
      [0.28, 0.67, 0.68, 0.39],
      [0.54, 0.59, 0.6, 0.37],
      [0.75, 0.46, 0.47, 0.32],
      [0.9, 0.35, 0.35, 0.26],
      [1, 0.27, 0.26, 0.2],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1.22, 0.2],
        [-1.27, 0],
        [-1.22, -0.2],
      ],
      edge: [
        [-1.78, 0.5],
        [-2.08, 0.32],
        [-2.17, 0],
        [-2.08, -0.32],
        [-1.78, -0.5],
      ],
      bow: 0.07,
      blackEdge: 1,
    },
    // Back, a long front part and a rounder rear part
    {
      root: [
        [0.5, 0.56],
        [0.22, 0.63],
        [-0.06, 0.62],
        [-0.24, 0.57],
      ],
      edge: [
        [0.34, 0.82],
        [0.12, 0.95],
        [-0.16, 0.92],
        [-0.38, 0.72],
      ],
      wave: 0.35,
      blackEdge: 1,
    },
    {
      root: [
        [-0.2, 0.58],
        [-0.5, 0.44],
        [-0.82, 0.29],
      ],
      edge: [
        [-0.34, 0.92],
        [-0.66, 1.06],
        [-0.98, 0.88],
        [-1.1, 0.48],
      ],
      wave: 0.6,
      blackEdge: 1,
    },
    // Belly, near the tail
    {
      root: [
        [-0.24, -0.56],
        [-0.5, -0.43],
        [-0.82, -0.29],
      ],
      edge: [
        [-0.4, -0.9],
        [-0.7, -1],
        [-0.98, -0.84],
        [-1.08, -0.48],
      ],
      wave: 0.6,
      blackEdge: 1,
    },
    // Side fins
    {
      root: [
        [0.42, -0.06],
        [0.39, -0.17],
        [0.42, -0.28],
      ],
      edge: [
        [0.1, 0.13],
        [-0.14, 0.04],
        [-0.22, -0.17],
        [-0.13, -0.38],
        [0.12, -0.47],
      ],
      pairAt: 0.38,
      blackEdge: 1,
    },
    // Belly pair
    {
      root: [
        [0.34, -0.61],
        [0.22, -0.63],
        [0.1, -0.63],
      ],
      edge: [
        [0.16, -0.98],
        [-0.02, -1.04],
        [-0.18, -0.9],
      ],
      pairAt: 0.12,
      blackEdge: 1,
    },
  ],
  skin: {
    scales: [34, 17],
    belly: 0.1,
    bands: [
      [0.735, 0.034, 0.012],
      [0.45, 0.045, 0.055],
      [0.115, 0.022, 0.008],
    ],
  },
  finRays: 14,
  finClear: 0.14,
  finRootMix: 0,
  eye: { place: 0.73, height: 0.14, radius: 0.12, iris: '#c8641e' },
  stroke: 0.95,
  ripple: 0.12,
};

export const createClownfish3DModel = () => createRealisticFish(CLOWNFISH);
