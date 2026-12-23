import { fitsInAquarium } from '@aquarium/aquarium-engine/capacity';
import type { ApiAquarium, ApiFish } from './aquarium-api';
import { lastUsedFirst } from './last-used-first';

export type AlbumMonth<T> = { title: string; fish: T[] };

/** The album's pages: the newest month first, and the newest fish first in it. */
export function byMonth<T extends Pick<ApiFish, 'createdAt'>>(fish: readonly T[]): AlbumMonth<T>[] {
  const months: AlbumMonth<T>[] = [];
  const newestFirst = [...fish].sort((a, b) => Date.parse(b.createdAt) - Date.parse(a.createdAt));

  for (const item of newestFirst) {
    const title = new Date(item.createdAt).toLocaleDateString(undefined, {
      month: 'long',
      year: 'numeric',
    });
    const current = months.at(-1);
    if (current?.title === title) current.fish.push(item);
    else months.push({ title, fish: [item] });
  }

  return months;
}

/** Aquariums this fish fits into, the one used last in front. */
export function aquariumsWithRoom(aquariums: readonly ApiAquarium[], size: number): ApiAquarium[] {
  return lastUsedFirst(aquariums).filter((aquarium) =>
    fitsInAquarium([...aquarium.fish.map((fish) => fish.size), size]),
  );
}
