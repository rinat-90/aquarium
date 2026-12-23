import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

/** The body color a guppy has until the person picks another one. */
export const GUPPY_BODY_COLOR = '#0aa5ee';

/** A male guppy: slim body, colored flank, and a wide spotted tail. Forward is +X. */
const GUPPY: FishKind = {
  body: {
    halfLength: 1.4,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.13, 0.13, 0.045],
      [-0.7, 0.18, 0.18, 0.09],
      [-0.35, 0.27, 0.3, 0.17],
      [0, 0.35, 0.42, 0.245],
      [0.3, 0.37, 0.44, 0.27],
      [0.55, 0.33, 0.38, 0.26],
      [0.76, 0.26, 0.29, 0.22],
      [0.9, 0.19, 0.21, 0.17],
      [1, 0.14, 0.15, 0.13],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1.23, 0.13],
        [-1.27, 0],
        [-1.23, -0.13],
      ],
      edge: [
        [-2.72, 1.26],
        [-3.04, 0.72],
        [-3.12, 0],
        [-3.04, -0.72],
        [-2.72, -1.26],
      ],
      bow: 0.22,
      wave: 1.15,
    },
    // Back
    {
      root: [
        [0.02, 0.33],
        [-0.2, 0.28],
        [-0.42, 0.22],
      ],
      edge: [
        [-0.62, 1.02],
        [-1.05, 0.98],
        [-1.12, 0.56],
      ],
    },
    // Belly, near the tail
    {
      root: [
        [-0.2, -0.32],
        [-0.34, -0.28],
        [-0.48, -0.23],
      ],
      edge: [
        [-0.6, -0.72],
        [-0.8, -0.68],
        [-0.86, -0.46],
      ],
      wave: 0.5,
    },
    // Side fins
    {
      root: [
        [0.62, -0.03],
        [0.6, -0.09],
        [0.62, -0.15],
      ],
      edge: [
        [0.32, 0.04],
        [0.16, 0],
        [0.11, -0.12],
        [0.18, -0.23],
        [0.36, -0.28],
      ],
      pairAt: 0.25,
    },
  ],
  skin: {
    scales: [30, 11],
    spots: [16, 0.72],
    patches: [
      [0.5, 0.52, 0.17, 0.13],
      [0.16, 0.45, 0.12, 0.17],
    ],
  },
  finRays: 21,
  finSpots: 70,
  finClear: 0.2,
  finRootMix: 0.9,
  eye: { place: 0.75, height: 0.07, radius: 0.095, iris: '#e5d7a0' },
  stroke: 0.85,
  ripple: 0.24,
};

export const createGuppy3DModel = () => createRealisticFish(GUPPY);
