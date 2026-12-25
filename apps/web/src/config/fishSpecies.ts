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
  | 'sea-dragon'
  | 'lionfish'
  | 'pufferfish'
  | 'finny';

export type FishSpeciesDefinition = {
  id: FishSpeciesId;
  name: string;
  /** The colors a new fish has until the person picks others. */
  bodyColor: string;
  finColor: string;
  /** What the two colors are for, when the animal is not shaped like a fish. */
  bodyLabel?: string;
  finLabel?: string;
  previewOnly?: boolean;
};

/** The 3D fish a person can make, in the order the editor shows them. The API lists them too. */
export const FISH_SPECIES: Record<FishSpeciesId, FishSpeciesDefinition> = {
  classic: {
    id: 'classic',
    name: 'Classic',
    bodyColor: '#ff8a3d',
    finColor: '#ffb347',
  },
  angelfish: {
    id: 'angelfish',
    name: 'Angelfish',
    bodyColor: '#ff8a3d',
    finColor: '#ffb347',
  },
  guppy: {
    id: 'guppy',
    name: 'Guppy',
    bodyColor: '#0aa5ee',
    finColor: '#ffb347',
  },
  clownfish: {
    id: 'clownfish',
    name: 'Clownfish',
    bodyColor: '#ff6a13',
    finColor: '#ff7d1f',
  },
  'blue-tang': {
    id: 'blue-tang',
    name: 'Blue tang',
    bodyColor: '#1f5cff',
    finColor: '#ffd21f',
  },
  betta: {
    id: 'betta',
    name: 'Betta',
    bodyColor: '#2f45e0',
    finColor: '#e5274d',
  },
  goldfish: {
    id: 'goldfish',
    name: 'Goldfish',
    bodyColor: '#ff7414',
    finColor: '#ff8a24',
  },
  'neon-tetras': {
    id: 'neon-tetras',
    name: 'Neon tetras',
    bodyColor: '#009dff',
    finColor: '#f01832',
    bodyLabel: 'Stripe',
    finLabel: 'Tail and fins',
  },
  shark: {
    id: 'shark',
    name: 'Shark',
    bodyColor: '#7f97a8',
    finColor: '#7f97a8',
  },
  stingray: {
    id: 'stingray',
    name: 'Stingray',
    bodyColor: '#d9a04e',
    finColor: '#1f8bff',
    finLabel: 'Spots',
  },
  octopus: {
    id: 'octopus',
    name: 'Octopus',
    bodyColor: '#e0401a',
    finColor: '#f0672f',
    finLabel: 'Arms',
  },
  turtle: {
    id: 'turtle',
    name: 'Sea turtle',
    bodyColor: '#96591f',
    finColor: '#8ba653',
    bodyLabel: 'Shell',
    finLabel: 'Head and flippers',
  },
  jellyfish: {
    id: 'jellyfish',
    name: 'Jellyfish',
    bodyColor: '#a9c8ff',
    finColor: '#ff8fcb',
    bodyLabel: 'Bell',
    finLabel: 'Arms and tentacles',
  },
  seahorse: {
    id: 'seahorse',
    name: 'Seahorse',
    bodyColor: '#f5a21f',
    finColor: '#ffd98a',
    finLabel: 'Fins',
  },
  'sea-dragon': {
    id: 'sea-dragon',
    name: 'Sea dragon',
    bodyColor: '#d9a63a',
    finColor: '#8fae3c',
    finLabel: 'Leaves',
  },
  lionfish: {
    id: 'lionfish',
    name: 'Lionfish',
    bodyColor: '#9a2f1a',
    finColor: '#f0c9a6',
  },
  pufferfish: {
    id: 'pufferfish',
    name: 'Pufferfish',
    bodyColor: '#c99a4a',
    finColor: '#e6bf6a',
  },
  finny: {
    id: 'finny',
    name: 'Finny',
    bodyColor: '#ff8a3d',
    finColor: '#ffb347',
    previewOnly: true,
  },
};

export const FISH_SPECIES_LIST = Object.values(FISH_SPECIES);

/** Older clients say 'basic' for the classic fish, and a newer one may send a fish unknown here. */
export function toFishSpecies(species: string | undefined): FishSpeciesId {
  return species && Object.hasOwn(FISH_SPECIES, species) ? (species as FishSpeciesId) : 'classic';
}
