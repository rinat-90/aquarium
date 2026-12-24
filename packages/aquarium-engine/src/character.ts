/**
 * Every fish has one character for life. It depends on the fish alone, so the
 * phone and the TV agree without storing or sending anything.
 */
export type FishCharacter = 'shy' | 'playful' | 'dreamy' | 'brave' | 'curious' | 'foodie';

// The first two dart away from a touch.
const CHARACTERS: readonly FishCharacter[] = [
  'shy',
  'playful',
  'dreamy',
  'brave',
  'curious',
  'foodie',
];

export const CHARACTER_INFO: Record<FishCharacter, { name: string; about: string }> = {
  shy: {
    name: 'Shy',
    about: 'Stays behind the others, darts away from a touch and lets them eat first.',
  },
  playful: {
    name: 'Playful',
    about: 'Plays tag with the other fish. Touch it and it runs away, then comes back.',
  },
  dreamy: { name: 'Dreamy', about: 'Swims slowly and often stops to float.' },
  brave: { name: 'Brave', about: 'Swims in front and comes to the glass when you touch it.' },
  curious: { name: 'Curious', about: 'Comes to the glass now and then to look at you.' },
  foodie: { name: 'Snack lover', about: 'First at the food and quick to take another bite.' },
};

export function hashString(value: string): number {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);

    hash = Math.imul(hash, 16777619);
  }

  return hash >>> 0;
}

/** From 0 up to 1, always the same for one seed. */
export function seededRandom(seed: number): number {
  let value = seed + 0x6d2b79f5;

  value = Math.imul(value ^ (value >>> 15), value | 1);

  value ^= value + Math.imul(value ^ (value >>> 7), value | 61);

  return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
}

export function fishCharacter(id: string): FishCharacter {
  return CHARACTERS[Math.floor(seededRandom(hashString(id) + 83) * CHARACTERS.length)];
}
