import type { Fish, Vector3 } from '@aquarium/types';

/** A place behind a decoration. Heights are those of the sand there. */
export type HidingPlace = {
  /** Where nearly all of the animal is out of sight. */
  hidden: Vector3;
  /** Beside it, where about half of the animal shows. */
  peek: Vector3;
};

/** Where animals can stay on the floor of the aquarium. */
export type RestingPlaces = {
  hiding: HidingPlace[];
  /** Free sand in plain view. */
  sand: Vector3[];
};

/** One leg of a stay: where to go and how many seconds to wait there. */
export type StayStep = { at: Vector3; seconds: number; brisk?: boolean };

/** It comes from above, so it does not swim through the decoration. */
const ABOVE = 1.5;

/** Slips behind a decoration, looks out twice and leaves the way it came. */
export function planHiding({ hidden, peek }: HidingPlace, lift: number): StayStep[] {
  const raise = (point: Vector3, by: number) => ({ ...point, y: point.y + by });
  const [inside, outside] = [raise(hidden, lift), raise(peek, lift)];
  return [
    { at: raise(outside, ABOVE), seconds: 0, brisk: true },
    { at: outside, seconds: 0.4, brisk: true },
    { at: inside, seconds: 3 },
    { at: outside, seconds: 4.5 },
    { at: inside, seconds: 2 },
    { at: outside, seconds: 5 },
    { at: raise(outside, ABOVE), seconds: 0 },
  ];
}

/** Glides down to the sand and lies there. */
export function planRest(place: Vector3, lift: number): StayStep[] {
  return [
    { at: { ...place, y: place.y + lift + 0.7 }, seconds: 0, brisk: true },
    { at: { ...place, y: place.y + lift }, seconds: 12 },
  ];
}

/** How far around a shark of size 1 small fish leave room. */
const ROOM = 2.9;
/** They look this many seconds ahead. */
const LOOK_AHEAD = 1.2;

/**
 * The way out of the path of a big animal: aside, never away in a hurry. The
 * length goes from 0, when it is far off, to 1, when it is right here.
 */
export function wayAside(fish: Fish, big: Fish): Vector3 {
  const { position: at, velocity } = big;
  const ahead = {
    x: at.x + velocity.x * LOOK_AHEAD,
    y: at.y + velocity.y * LOOK_AHEAD,
    z: at.z + velocity.z * LOOK_AHEAD,
  };
  const x = fish.position.x - ahead.x;
  const y = fish.position.y - ahead.y;
  const z = fish.position.z - ahead.z;
  const room = ROOM * big.size;
  const distance = Math.hypot(x, y, z);
  if (distance >= room) return { x: 0, y: 0, z: 0 };

  const speed = Math.hypot(velocity.x, velocity.y, velocity.z);
  const heading =
    speed > 0.05
      ? { x: velocity.x / speed, y: velocity.y / speed, z: velocity.z / speed }
      : { x: 0, y: 0, z: 0 };
  const along = x * heading.x + y * heading.y + z * heading.z;
  const side = { x: x - along * heading.x, y: y - along * heading.y, z: z - along * heading.z };
  let length = Math.hypot(side.x, side.y, side.z);
  if (length < 0.05) {
    // Exactly in its path: over or under it.
    side.y += fish.position.y >= at.y ? 0.1 : -0.1;
    length = Math.hypot(side.x, side.y, side.z);
  }

  const strength = (1 - distance / room) / length;
  return { x: side.x * strength, y: side.y * strength, z: side.z * strength };
}
