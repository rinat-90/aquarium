import { createRealisticFish, type FishKind } from './realistic/createRealisticFish';
import { smooth } from './realistic/fishTextures';

const line = (distance: number, half: number) => 1 - smooth(half * 0.5, half, Math.abs(distance));

/** A white belly, five gill slits, a nostril and a mouth that turns up at its corner. */
function sharkTones(x: number, y: number) {
  const edge = 0.53 + 0.025 * Math.sin(x * 11) + 0.05 * smooth(0.75, 0.95, x);
  const belly = smooth(edge - 0.015, edge + 0.03, y);
  // The pale streak along the flank of a reef shark.
  const streak = line(y - (0.5 - (x - 0.2) * 0.2), 0.05) * smooth(0.12, 0.3, x) * line(x, 0.62);

  let dark = 0;
  for (let i = 0; i < 5; i += 1) {
    const slit = 0.64 + i * 0.017 - 0.012 * Math.sin((y - 0.3) * 9);
    dark = Math.max(dark, 0.75 * line(x - slit, 0.0045) * line(y - 0.45, 0.17));
  }
  const lip = 0.615 + (x - 0.79) * 1.5 - (x - 0.79) ** 2 * 3;
  dark = Math.max(dark, 0.8 * line(y - lip, 0.022) * smooth(0.785, 0.795, x));
  dark = Math.max(dark, 0.7 * line(Math.hypot((x - 0.952) * 2.4, y - 0.56), 0.035));
  return { pale: Math.max(belly * 0.95, streak * 0.45), accent: 0, dark };
}

/** A blacktip reef shark: a smooth, strong body, stiff fins and a tall tail. Forward is +X. */
const SHARK: FishKind = {
  body: {
    halfLength: 1.65,
    paintLayout: 'sphere',
    sections: [
      [-1, 0.07, 0.07, 0.05],
      [-0.82, 0.1, 0.1, 0.08],
      [-0.5, 0.2, 0.19, 0.16],
      [-0.15, 0.34, 0.31, 0.28],
      [0.15, 0.41, 0.37, 0.35],
      [0.4, 0.4, 0.37, 0.36],
      [0.62, 0.34, 0.33, 0.33],
      [0.8, 0.26, 0.26, 0.28],
      [0.92, 0.19, 0.18, 0.22],
      [1, 0.13, 0.11, 0.16],
    ],
  },
  fins: [
    // Tail, with the longer half on top
    {
      root: [
        [-1.46, 0.09],
        [-1.6, 0],
        [-1.46, -0.09],
      ],
      edge: [
        [-2.42, 1.02],
        [-2.34, 0.78],
        [-1.98, 0.22],
        [-1.88, -0.04],
        [-1.98, -0.34],
        [-2.1, -0.64],
      ],
      wave: 0.15,
      blackEdge: 1,
    },
    // Back
    {
      root: [
        [0.36, 0.39],
        [0.06, 0.39],
        [-0.26, 0.31],
      ],
      edge: [
        [-0.16, 1.04],
        [-0.28, 1.03],
        [-0.29, 0.72],
        [-0.42, 0.36],
      ],
      wave: 0.08,
      blackEdge: 1,
    },
    {
      root: [
        [-0.94, 0.16],
        [-1.06, 0.14],
        [-1.18, 0.12],
      ],
      edge: [
        [-1.13, 0.37],
        [-1.2, 0.37],
        [-1.32, 0.16],
      ],
      wave: 0.08,
      blackEdge: 1,
    },
    // Belly, near the tail
    {
      root: [
        [-0.98, -0.14],
        [-1.1, -0.12],
        [-1.2, -0.11],
      ],
      edge: [
        [-1.18, -0.36],
        [-1.25, -0.36],
        [-1.34, -0.14],
      ],
      wave: 0.08,
      blackEdge: 1,
    },
    // Wings behind the gills
    {
      root: [
        [0.62, 0],
        [0.44, 0],
        [0.26, 0],
      ],
      edge: [
        [0.06, 1.02],
        [-0.08, 1.05],
        [-0.04, 0.6],
        [0.08, 0.12],
      ],
      wing: { height: -0.19, middle: 0.27, droop: 0.5 },
      blackEdge: 1,
    },
    // Belly pair
    {
      root: [
        [-0.44, 0],
        [-0.56, 0],
        [-0.68, 0],
      ],
      edge: [
        [-0.72, 0.34],
        [-0.8, 0.34],
        [-0.86, 0.08],
      ],
      wing: { height: -0.17, middle: 0.09, droop: 0.75 },
    },
  ],
  skin: { belly: 0, tones: sharkTones },
  finRays: 0,
  finClear: 0,
  finRootMix: 1,
  eye: { place: 0.8, height: 0.075, radius: 0.075, iris: '#d8d2b4' },
  stroke: 0.6,
  ripple: 0.05,
};

export const createShark3DModel = () => createRealisticFish(SHARK);
