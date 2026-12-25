import { prisma } from '@aquarium/database';
import { missingPacks, packOf } from '@aquarium/aquarium-engine/packs';
import { isSiteOwner } from '../lib/site-owner.js';
import { FIRST_AQUARIUM_APPEARANCE } from './aquarium.service.js';
import { lockOwner, type Transaction } from './capacity.service.js';
import { allPacks, findPack, type CatalogPack } from './pack-catalog.service.js';

type Account = { id: string; email: string; emailVerified: boolean };
type Appearance = Parameters<typeof missingPacks>[1];

/**
 * Who sees the packs. Until they go on sale, only the person who runs the site
 * does. For everyone else all of it is free, as if there were no packs.
 */
export const hasShop = (user: Account | null) => isSiteOwner(user);

export async function ownedPacks(userId: string): Promise<string[]> {
  const rows = await prisma.packOwnership.findMany({
    where: { userId },
    orderBy: { createdAt: 'asc' },
  });
  return rows.map((row) => row.packId);
}

function problem(pack: CatalogPack | undefined) {
  if (!pack) return undefined;
  return pack.published ? `This needs the ${pack.name} pack.` : 'This is not available yet.';
}

/**
 * What the shop shows this person: the packs on sale and the ones they have.
 * What is in the other packs is only named, so that the apps can leave it out.
 */
export async function shopFor(userId: string) {
  const [all, owned] = await Promise.all([allPacks(), ownedPacks(userId)]);
  const isShown = (pack: CatalogPack) => pack.published || owned.includes(pack.id);
  const rest = all.filter((pack) => !isShown(pack));
  return {
    owned,
    packs: all.filter(isShown).map(({ published: _, ...pack }) => pack),
    hidden: {
      themes: rest.flatMap((pack) => pack.themes),
      species: rest.flatMap((pack) => pack.species),
      decorations: rest.flatMap((pack) => pack.decorations),
    },
  };
}

/** Why this look cannot be saved, if it uses a pack the person does not have. */
export async function appearancePackProblem(user: Account, aquariumId: string, next: Appearance) {
  if (!hasShop(user)) return undefined;
  const [packs, saved, owned] = await Promise.all([
    allPacks(),
    prisma.aquarium.findFirst({
      where: { id: aquariumId, ownerId: user.id },
      select: { appearance: true },
    }),
    ownedPacks(user.id),
  ]);
  return problem(missingPacks(packs, next, (saved?.appearance ?? {}) as Appearance, owned)[0]);
}

/** Why the person cannot make this kind of animal, if it is in a pack they do not have. */
export async function speciesPackProblem(user: Account, species: string | undefined) {
  if (!species || !hasShop(user)) return undefined;
  const pack = packOf(await allPacks(), 'species', species);
  if (!pack) return undefined;
  return (await ownedPacks(user.id)).includes(pack.id) ? undefined : problem(pack);
}

export async function addPack(userId: string, packId: string, tx: Transaction = prisma) {
  await tx.packOwnership.upsert({
    where: { userId_packId: { userId, packId } },
    create: { userId, packId },
    update: {},
  });
}

/**
 * Takes a pack back. Aquariums that use one of its themes get the first theme
 * again. Animals and decorations stay where they are.
 *
 * Returns the aquariums that changed, or null if the person did not have the pack.
 */
export async function removePack(userId: string, packId: string): Promise<string[] | null> {
  return prisma.$transaction(async (tx) => {
    await lockOwner(tx, userId);
    return removePackIn(tx, userId, packId);
  });
}

/** The same inside a transaction that has locked the person. */
export async function removePackIn(
  tx: Transaction,
  userId: string,
  packId: string,
): Promise<string[] | null> {
  const removed = await tx.packOwnership.deleteMany({ where: { userId, packId } });
  if (removed.count === 0) return null;

  const pack = await findPack(packId, tx);
  const { themeId, background, substrate, lighting, bubbles } = FIRST_AQUARIUM_APPEARANCE;
  const changed: string[] = [];
  const aquariums = await tx.aquarium.findMany({
    where: { ownerId: userId },
    select: { id: true, appearance: true },
  });
  for (const { id, appearance } of aquariums) {
    const look = appearance as Record<string, never> & Appearance;
    if (!pack || !packOf([pack], 'themes', look.themeId)) continue;
    await tx.aquarium.update({
      where: { id },
      data: { appearance: { ...look, themeId, background, substrate, lighting, bubbles } },
    });
    changed.push(id);
  }
  return changed;
}
