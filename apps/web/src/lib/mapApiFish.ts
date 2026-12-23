import { fishApi, type ApiFish } from '../lib/aquarium-api';
import type { CreatedFish } from '../types/fish';
import { loadFishTexture } from './fishTextures';
import { reportError } from './report-error';

// 'classic', and any species this client does not know yet, use the basic model.
export function modelForSpecies(species: string): 'basic' | 'angelfish' | 'guppy' | 'finny' {
  return species === 'angelfish' || species === 'guppy' || species === 'finny' ? species : 'basic';
}

export async function mapApiFish(item: ApiFish): Promise<CreatedFish> {
  let texture: string | undefined;

  if (item.paintKey) {
    texture = await loadFishTexture(item.paintKey, () => fishApi.getTexture(item.id));
  }

  if (item.species === 'drawn') {
    return {
      id: item.id,
      type: 'drawn',
      image: texture ?? '',
      size: item.size,
      name: item.name,
      createdAt: item.createdAt,
      headDirection: item.headDirection,
    };
  }

  return {
    id: item.id,
    type: '3d',
    model: modelForSpecies(item.species),
    bodyColor: item.bodyColor,
    finColor: item.finColor,
    paintImage: texture,
    size: item.size,
    name: item.name,
    createdAt: item.createdAt,
  };
}

/** Map a whole aquarium. One drawing that fails to load must not hide the others. */
export async function mapAquariumFish(items: ApiFish[]): Promise<CreatedFish[]> {
  const mapped = await Promise.all(
    items.map((item) =>
      mapApiFish(item).catch((error: unknown) => {
        console.error('Failed to load fish drawing', { fishId: item.id, error });
        reportError(error);
        return null;
      }),
    ),
  );
  return mapped.filter((fish): fish is CreatedFish => fish !== null);
}
