export type FishSpeciesId =
  | 'classic'
  | 'angelfish'
  | 'guppy'
  | 'clownfish'
  | 'blue-tang'
  | 'betta'
  | 'goldfish'
  | 'neon-tetras'
  | 'shark'
  | 'stingray'
  | 'octopus'
  | 'turtle'
  | 'jellyfish'
  | 'seahorse'
  | 'finny';

export type FishAccess = 'free' | 'premium';

export type FishSpeciesDefinition = {
  id: FishSpeciesId;
  name: string;
  /** The colors a new fish has until the person picks others. */
  bodyColor: string;
  finColor: string;
  /** What the two colors are for, when the animal is not shaped like a fish. */
  bodyLabel?: string;
  finLabel?: string;
  access: FishAccess;
  packId?: string;
  previewOnly?: boolean;
};

/** The 3D fish a person can make, in the order the editor shows them. The API lists them too. */
export const FISH_SPECIES: Record<FishSpeciesId, FishSpeciesDefinition> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    bodyColor: '#ff8a3d',
    finColor: '#ffb347',
    access: 'free',
  },
  angelfish: {
    id: 'angelfish',
    name: 'Angelfish',
    bodyColor: '#ff8a3d',
    finColor: '#ffb347',
    access: 'free',
  },
  guppy: {
    id: 'guppy',
    name: 'Guppy',
    bodyColor: '#0aa5ee',
    finColor: '#ffb347',
    access: 'premium',
    packId: 'colorful-fish-pack',
  },
  clownfish: {
    id: 'clownfish',
    name: 'Clownfish',
    bodyColor: '#ff6a13',
    finColor: '#ff7d1f',
    access: 'free',
  },
  'blue-tang': {
    id: 'blue-tang',
    name: 'Blue tang',
    bodyColor: '#1f5cff',
    finColor: '#ffd21f',
    access: 'free',
  },
  betta: {
    id: 'betta',
    name: 'Betta',
    bodyColor: '#2f45e0',
    finColor: '#e5274d',
    access: 'free',
  },
  goldfish: {
    id: 'goldfish',
    name: 'Goldfish',
    bodyColor: '#ff7414',
    finColor: '#ff8a24',
    access: 'free',
  },
  'neon-tetras': {
    id: 'neon-tetras',
    name: 'Neon tetras',
    bodyColor: '#009dff',
    finColor: '#f01832',
    bodyLabel: 'Stripe',
    finLabel: 'Tail and fins',
    access: 'free',
  },
  shark: {
    id: 'shark',
    name: 'Shark',
    bodyColor: '#7f97a8',
    finColor: '#7f97a8',
    access: 'free',
  },
  stingray: {
    id: 'stingray',
    name: 'Stingray',
    bodyColor: '#d9a04e',
    finColor: '#1f8bff',
    finLabel: 'Spots',
    access: 'free',
  },
  octopus: {
    id: 'octopus',
    name: 'Octopus',
    bodyColor: '#e0401a',
    finColor: '#f0672f',
    finLabel: 'Arms',
    access: 'free',
  },
  turtle: {
    id: 'turtle',
    name: 'Sea turtle',
    bodyColor: '#96591f',
    finColor: '#8ba653',
    bodyLabel: 'Shell',
    finLabel: 'Head and flippers',
    access: 'free',
  },
  jellyfish: {
    id: 'jellyfish',
    name: 'Jellyfish',
    bodyColor: '#a9c8ff',
    finColor: '#ff8fcb',
    bodyLabel: 'Bell',
    finLabel: 'Arms and tentacles',
    access: 'free',
  },
  seahorse: {
    id: 'seahorse',
    name: 'Seahorse',
    bodyColor: '#f5a21f',
    finColor: '#ffd98a',
    finLabel: 'Fins',
    access: 'free',
  },
  finny: {
    id: 'finny',
    name: 'Finny',
    bodyColor: '#ff8a3d',
    finColor: '#ffb347',
    access: 'free',
    previewOnly: true,
  },
};

export const FISH_SPECIES_LIST = Object.values(FISH_SPECIES);

/** Older clients say 'basic' for the classic fish, and a newer one may send a fish unknown here. */
export function toFishSpecies(species: string | undefined): FishSpeciesId {
  return species && Object.hasOwn(FISH_SPECIES, species) ? (species as FishSpeciesId) : 'classic';
}
