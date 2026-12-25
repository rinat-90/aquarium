import type { Meals } from '@aquarium/aquarium-engine/growth';
import { fishApi, type ApiFish } from '../lib/aquarium-api';
import type { CreatedFish } from '../types/fish';
import { toFishSpecies } from '../config/fishSpecies';
import { loadFishTexture } from './fishTextures';
import { reportError } from './report-error';

/** What it takes to show a fish. Guests get no more than this. */
export type VisibleFish = Pick<
  ApiFish,
  | 'id'
  | 'name'
  | 'species'
  | 'bodyColor'
  | 'finColor'
  | 'paintKey'
  | 'size'
  | 'headDirection'
  | 'createdAt'
> &
  Meals & { fromGuest?: boolean; artist?: string | null };

export type GetTexture = (fishId: string) => Promise<Blob>;

export async function mapApiFish(
  item: VisibleFish,
  getTexture: GetTexture = fishApi.getTexture,
): Promise<CreatedFish> {
  let texture: string | undefined;

  if (item.paintKey) {
    texture = await loadFishTexture(item.paintKey, () => getTexture(item.id));
  }

  if (item.species === 'drawn') {
    return {
      id: item.id,
      type: 'drawn',
      image: texture ?? '',
      size: item.size,
      meals: item.meals,
      lastMealAt: item.lastMealAt,
      name: item.name,
      createdAt: item.createdAt,
      headDirection: item.headDirection,
      fromGuest: item.fromGuest,
      artist: item.artist,
    };
  }

  return {
    id: item.id,
    type: '3d',
    model: toFishSpecies(item.species),
    bodyColor: item.bodyColor,
    finColor: item.finColor,
    paintImage: texture,
    size: item.size,
    meals: item.meals,
    lastMealAt: item.lastMealAt,
    name: item.name,
    createdAt: item.createdAt,
    artist: item.artist,
  };
}

/** Map a whole aquarium. One drawing that fails to load must not hide the others. */
export async function mapAquariumFish(
  items: VisibleFish[],
  getTexture?: GetTexture,
): Promise<CreatedFish[]> {
  const mapped = await Promise.all(
    items.map((item) =>
      mapApiFish(item, getTexture).catch((error: unknown) => {
        console.error('Failed to load fish drawing', { fishId: item.id, error });
        reportError(error);
        return null;
      }),
    ),
  );
  return mapped.filter((fish): fish is CreatedFish => fish !== null);
}
