import type { ApiAquarium } from './aquarium-api';

type Choice = Pick<ApiAquarium, 'id' | 'isDefault'>;

/** The aquarium a new fish goes to until someone picks another one. */
export function chooseAquarium(aquariums: readonly Choice[], requestedId: string | null): string {
  const chosen =
    aquariums.find((aquarium) => aquarium.id === requestedId) ??
    aquariums.find((aquarium) => aquarium.isDefault) ??
    aquariums[0];

  return chosen?.id ?? '';
}
