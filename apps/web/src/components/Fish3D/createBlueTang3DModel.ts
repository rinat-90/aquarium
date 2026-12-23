import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';

const step = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The black palette shape: from the eye along the back to the tail, around an oval of body color. */
function paletteMarking(x: number, y: number) {
  const top = 0.17 + 0.2 * step(0.62, 0.84, x);
  const bottom = 0.44 + 0.13 * step(0.8, 0.5, x) - 0.05 * step(0.4, 0.08, x);
  const band = step(top - 0.012, top + 0.012, y) * (1 - step(bottom - 0.012, bottom + 0.012, y));
  const length = step(0.86, 0.835, x);
  const oval = Math.hypot((x - 0.47) / 0.165, (y - 0.4 + (x - 0.47) * 0.12) / 0.092);
  return band * length * step(0.93, 1.05, oval);
}

/** A blue tang: flat oval body with a black palette on it and a bright tail. Forward is +X. */
const BLUE_TANG: FishKind = {
  body: {
    halfLength: 1.4,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.13, 0.13, 0.04],
      [-0.86, 0.17, 0.17, 0.07],
      [-0.64, 0.4, 0.4, 0.13],
      [-0.34, 0.68, 0.68, 0.2],
      [0, 0.82, 0.82, 0.25],
      [0.3, 0.79, 0.8, 0.27],
      [0.56, 0.65, 0.66, 0.25],
      [0.76, 0.47, 0.47, 0.21],
      [0.9, 0.3, 0.31, 0.16],
      [1, 0.2, 0.21, 0.12],
    ],
  },
  fins: [
    // Tail
    {
      root: [
        [-1.22, 0.13],
        [-1.27, 0],
        [-1.22, -0.13],
      ],
      edge: [
        [-2.12, 0.72],
        [-1.98, 0.38],
        [-1.9, 0],
        [-1.98, -0.38],
        [-2.12, -0.72],
      ],
      bow: 0.08,
      blackSides: 1,
    },
    // Back
    {
      root: [
        [0.62, 0.64],
        [0.2, 0.8],
        [-0.3, 0.7],
        [-0.72, 0.42],
        [-1.02, 0.2],
      ],
      edge: [
        [0.5, 0.8],
        [0.1, 1.06],
        [-0.44, 1.02],
        [-0.96, 0.76],
        [-1.24, 0.42],
      ],
      wave: 0.4,
      bodyColor: 1,
      blackEdge: 1,
    },
    // Belly, near the tail
    {
      root: [
        [0.14, -0.8],
        [-0.3, -0.7],
        [-0.72, -0.42],
        [-1.02, -0.2],
      ],
      edge: [
        [0, -0.98],
        [-0.44, -1],
        [-0.96, -0.74],
        [-1.24, -0.42],
      ],
      wave: 0.4,
      bodyColor: 1,
      blackEdge: 1,
    },
    // Side fins
    {
      root: [
        [0.62, -0.04],
        [0.6, -0.12],
        [0.62, -0.2],
      ],
      edge: [
        [0.26, 0.12],
        [0.04, 0.04],
        [-0.02, -0.12],
        [0.08, -0.28],
        [0.32, -0.36],
      ],
      pairAt: 0.255,
    },
    // Belly pair
    {
      root: [
        [0.46, -0.68],
        [0.36, -0.73],
        [0.26, -0.76],
      ],
      edge: [
        [0.22, -1.02],
        [0.08, -1.04],
        [0, -0.92],
      ],
      pairAt: 0.08,
      bodyColor: 1,
    },
  ],
  skin: { scales: [58, 34], belly: 0.12, marking: paletteMarking },
  finRays: 19,
  finClear: 0.2,
  finRootMix: 0,
  eye: { place: 0.75, height: 0.15, radius: 0.105, iris: '#8a6a3a' },
  stroke: 0.7,
  ripple: 0.1,
};

export const createBlueTang3DModel = () => createRealisticFish(BLUE_TANG);
