import type { ApiAquarium } from './aquarium-api';
import { lastUsedFirst } from './last-used-first';

type Choice = Pick<ApiAquarium, 'id' | 'isDefault' | 'lastUsedAt'>;

/**
 * The aquarium a new fish goes to until someone picks another one: the one used
 * last, which is also the big one on the dashboard.
 */
export function chooseAquarium(aquariums: readonly Choice[], requestedId: string | null): string {
  const requested = aquariums.find((aquarium) => aquarium.id === requestedId);
  return (requested ?? lastUsedFirst(aquariums)[0])?.id ?? '';
}
