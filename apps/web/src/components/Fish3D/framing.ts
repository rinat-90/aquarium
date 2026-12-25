import type { FishSpeciesId } from '../../config/fishSpecies';

type Framing = { preview: number; picture: number };

const FISH: Framing = { preview: 1.35, picture: 1.32 };

// Kinds that fill the sphere around them less, or have to be turned less, get closer.
const CLOSER: Partial<Record<FishSpeciesId, Framing>> = {
  guppy: { preview: 1.14, picture: 1.22 },
  betta: { preview: 1.08, picture: 1.02 },
  goldfish: { preview: 1.12, picture: 1.04 },
  'neon-tetras': { preview: 1.04, picture: 1 },
  shark: { preview: 1, picture: 0.94 },
  stingray: { preview: 0.96, picture: 0.9 },
  octopus: { preview: 0.9, picture: 0.82 },
  turtle: { preview: 0.88, picture: 0.88 },
  jellyfish: { preview: 1.08, picture: 1.08 },
  seahorse: { preview: 1.08, picture: 1.08 },
  'sea-dragon': { preview: 0.98, picture: 0.98 },
  lionfish: { preview: 1, picture: 0.96 },
  pufferfish: { preview: 1.12, picture: 1 },
};

/** How much larger than the animal's bounding sphere the view around it is. */
export const framingOf = (species: FishSpeciesId): Framing => CLOSER[species] ?? FISH;
