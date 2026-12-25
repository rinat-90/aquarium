import { hashString } from './character';

/**
 * One screen moves the animals and tells the others where they are. This is what
 * it says about one animal, kept short because it is sent several times a second:
 * key, x, y, z, velocity x, y, z, and flags.
 *
 * Screens have the same height of water and different widths, so x is a share:
 * -1 at the left end, 1 at the right. The rest is in units of the tank.
 */
export type FishMovement = [
  key: string,
  x: number,
  y: number,
  z: number,
  velocityX: number,
  velocityY: number,
  velocityZ: number,
  flags: number,
];

/** Id, x as a share of the screen, y and z. */
export type FoodMovement = [id: string, x: number, y: number, z: number];

export type AquariumMovement = {
  /** Half of the visible width in the middle of the tank of the screen that tells. */
  halfWidth: number;
  /** Seconds that pass in its water in one real second: less than 1 on a slow screen. */
  pace: number;
  fish: FishMovement[];
  food: FoodMovement[];
};

export const MOVEMENT_FLAGS = {
  facesRight: 1,
  settled: 2,
  puffed: 4,
  nibbling: 8,
  /** x is a share of the whole screen, as for decorations and food. */
  byScreen: 16,
};

/** Without news for this long, the animals swim by themselves again. */
export const FOLLOWING_SECONDS = 1.3;
/** Between two messages an animal keeps going, but not for longer than this. */
export const LONGEST_GUESS_SECONDS = 0.6;
/** How fast an animal gets back to where it should be, and the most it makes up in a second. */
export const CATCH_UP_RATE = 5;
export const CATCH_UP_SPEED = 3.5;

/** Ids are long and every screen knows them, so a short form is enough. */
export const movementKey = (id: string) => hashString(id).toString(36);

export const rounded = (value: number) => Math.round(value * 1000) / 1000;
