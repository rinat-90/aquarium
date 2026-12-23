import type { ApiAquarium } from '../../lib/aquarium-api';

/**
 * Put the aquarium the owner used last in front. The others keep their places,
 * so people find them where they were. Before anything was used, the aquarium
 * that new fish go to comes first.
 */
export function lastUsedFirst<T extends Pick<ApiAquarium, 'lastUsedAt' | 'isDefault'>>(
  aquariums: readonly T[],
): T[] {
  const usedAt = (aquarium: T) => (aquarium.lastUsedAt ? Date.parse(aquarium.lastUsedAt) : 0);
  const [first] = [...aquariums].sort(
    (a, b) => usedAt(b) - usedAt(a) || Number(b.isDefault) - Number(a.isDefault),
  );
  return first ? [first, ...aquariums.filter((aquarium) => aquarium !== first)] : [];
}
