import type { Meals } from '@aquarium/aquarium-engine/growth';
import type { FishSpeciesId } from '../config/fishSpecies';

type DrawnFish = Meals & {
  id: string;
  type: 'drawn';
  image: string;
  size: number;
  name: string;
  createdAt: string;
  headDirection?: 'left' | 'right' | null;
  fromGuest?: boolean;
  artist?: string | null;
};

type ThreeDFish = Meals & {
  id: string;
  type: '3d';
  /** The native app says 'basic' for the classic fish. */
  model?: FishSpeciesId | 'basic';
  bodyColor: string;
  finColor: string;
  paintImage?: string;
  size: number;
  name: string;
  createdAt: string;
  artist?: string | null;
};

export type CreatedFish = DrawnFish | ThreeDFish;
