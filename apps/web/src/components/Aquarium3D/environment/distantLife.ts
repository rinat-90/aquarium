import type { DistantAnimalId } from './distantAnimals';

export type Range = readonly [min: number, max: number];

type Swimmer = {
  /** Units behind the first one. */
  behind: number;
  up: number;
  /** Units farther from the glass than the first one. */
  beyond: number;
  size: number;
};

type Common = {
  animal: DistantAnimalId;
  /** Where on the screen, from 0 at the top to 1 at the bottom. */
  height: Range;
  /** The last fish of the aquarium turns at -5, and small fish swim from -8 to -21. */
  z: Range;
  /** How much of the haze is left out, so that it can still be recognized. */
  clear: number;
};

/** A group that swims by, stays away for a while and comes back from the other side. */
export type Passing = Common & {
  way: 'pass';
  members: readonly Swimmer[];
  /** Seconds from one side of the screen to the other, all of them. */
  crossing: number;
  /** Seconds that nobody is there. */
  away: Range;
  /** How much of the first crossing is over when the aquarium opens. */
  start: number;
  /** It rises and sinks this much on the way, over this distance. */
  weave: { height: number; length: number };
  /** Leans to the glass, in radians, to show its back or its belly. */
  lean?: number;
};

/** Animals that hang in the water and hardly get anywhere. */
export type Drifting = Common & {
  way: 'drift';
  /** x is 0 in the middle of the screen, and -1 and 1 at its sides. */
  members: readonly { x: number; y: number; beyond: number; size: number }[];
};

export type DistantGroup = Passing | Drifting;

/** Themes with large animals far behind the tank. */
export const THEME_DISTANT_LIFE: Record<string, readonly DistantGroup[]> = {
  'whale-bay': [
    {
      way: 'pass',
      animal: 'humpback',
      members: [
        { behind: 0, up: 0, beyond: 0, size: 15 },
        // The calf stays beside its mother, a little above her.
        { behind: 6.4, up: 2.9, beyond: -1, size: 5.6 },
      ],
      height: [0.3, 0.42],
      z: [-26, -24],
      clear: 0.38,
      crossing: 80,
      away: [10, 22],
      start: 0.34,
      weave: { height: 0.9, length: 34 },
      lean: 0.2,
    },
  ],
  'dolphin-lagoon': [
    {
      way: 'pass',
      animal: 'dolphin',
      members: [
        { behind: 0, up: 0, beyond: 0, size: 4.2 },
        { behind: 2.6, up: 1.2, beyond: 1.4, size: 3.9 },
        { behind: 4.4, up: -0.9, beyond: -0.6, size: 4.1 },
        { behind: 6.6, up: 0.6, beyond: 0.8, size: 2.6 },
        { behind: 7.6, up: 1.7, beyond: 1.8, size: 4 },
      ],
      height: [0.24, 0.4],
      z: [-15.6, -14],
      clear: 0.2,
      crossing: 24,
      away: [8, 18],
      start: 0.45,
      weave: { height: 0.55, length: 9.5 },
    },
    {
      way: 'pass',
      animal: 'manta',
      members: [
        { behind: 0, up: 0, beyond: 0, size: 6.4 },
        { behind: 7.5, up: 1.4, beyond: 2, size: 5.4 },
      ],
      height: [0.36, 0.48],
      z: [-25, -23.5],
      clear: 0.38,
      crossing: 62,
      away: [6, 16],
      start: 0.32,
      weave: { height: 0.8, length: 22 },
      lean: 0.62,
    },
  ],
  'twilight-deep': [
    {
      way: 'pass',
      animal: 'sperm-whale',
      members: [{ behind: 0, up: 0, beyond: 0, size: 17 }],
      height: [0.26, 0.4],
      z: [-26, -24],
      clear: 0.36,
      crossing: 84,
      away: [12, 26],
      start: 0.37,
      weave: { height: 1.4, length: 40 },
      lean: 0.16,
    },
    {
      way: 'drift',
      animal: 'jellyfish',
      members: [
        { x: -0.72, y: 0.3, beyond: 0, size: 2.7 },
        { x: -0.4, y: 0.52, beyond: 2.2, size: 1.7 },
        { x: 0.1, y: 0.2, beyond: 2.6, size: 1.6 },
        { x: 0.38, y: 0.42, beyond: 0.6, size: 2.3 },
        { x: 0.6, y: 0.16, beyond: 2, size: 1.7 },
        { x: 0.86, y: 0.36, beyond: -0.4, size: 2.8 },
      ],
      height: [0.12, 0.62],
      z: [-15.5, -13.5],
      clear: 0.35,
    },
  ],
};
