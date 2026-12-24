import { z } from 'zod';
import { prisma } from '@aquarium/database';
import { reefAssetSchema, themeIdSchema } from '@aquarium/aquarium-engine/content';
import { ALWAYS_FREE, PACK_PRICE, packOf, type Pack } from '@aquarium/aquarium-engine/packs';
import { speciesSchema } from '../schemas/fish.schema.js';
import type { Transaction } from './capacity.service.js';

/** A pack with what only the server and the owner of the site know. */
export type CatalogPack = Pack & { published: boolean };

const listOf = <T extends z.ZodType<string>>(item: T) =>
  z
    .array(item)
    .max(100)
    .transform((ids) => [...new Set(ids)]);

export const packSchema = z.strictObject({
  name: z.string().trim().min(1).max(40),
  price: z.number().int().min(PACK_PRICE.min).max(PACK_PRICE.max),
  themes: listOf(themeIdSchema.exclude([...ALWAYS_FREE.themes])),
  species: listOf(speciesSchema.exclude(['drawn', 'finny', ...ALWAYS_FREE.species])),
  decorations: listOf(reefAssetSchema),
  /** Whether the pack is in the shop. */
  published: z.boolean(),
});
export const packChangeSchema = packSchema.partial();

type PackInput = z.infer<typeof packSchema>;
type PackRow = NonNullable<Awaited<ReturnType<typeof prisma.pack.findUnique>>>;

const KINDS = ['themes', 'species', 'decorations'] as const;

function toPack({ publishedAt, createdAt: _, ...row }: PackRow): CatalogPack {
  // Only packSchema lets ids in.
  return { ...(row as Pack), published: publishedAt !== null };
}

/** Every pack, the hidden ones too. */
export async function allPacks(tx: Transaction = prisma): Promise<CatalogPack[]> {
  return (await tx.pack.findMany({ orderBy: [{ createdAt: 'asc' }, { id: 'asc' }] })).map(toPack);
}

export async function findPack(id: string, tx: Transaction = prisma): Promise<CatalogPack | null> {
  const row = await tx.pack.findUnique({ where: { id } });
  return row && toPack(row);
}

/** Why a change to the packs is refused, in words for the owner of the site. */
export class PackRefused extends Error {}

/** One change at a time, so that nothing lands in two packs. */
const change = <T>(run: (tx: Transaction) => Promise<T>) =>
  prisma.$transaction(async (tx) => {
    await tx.$executeRaw`LOCK TABLE "Pack" IN SHARE ROW EXCLUSIVE MODE`;
    return run(tx);
  });

async function refuseShared(tx: Transaction, id: string | null, things: Partial<PackInput>) {
  const others = (await allPacks(tx)).filter((pack) => pack.id !== id);
  for (const kind of KINDS) {
    for (const thing of things[kind] ?? []) {
      const other = packOf(others, kind, thing);
      if (other) throw new PackRefused(`${thing} is in the ${other.name} pack already.`);
    }
  }
}

const isEmpty = (things: Record<(typeof KINDS)[number], readonly string[]>) =>
  KINDS.every((kind) => things[kind].length === 0);
const EMPTY_IN_SHOP = 'Put something in the pack before it goes to the shop.';

export const createPack = ({ published, ...input }: PackInput) =>
  change(async (tx) => {
    await refuseShared(tx, null, input);
    if (published && isEmpty(input)) throw new PackRefused(EMPTY_IN_SHOP);
    const base =
      input.name
        .toLowerCase()
        .normalize('NFKD')
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'pack';
    // An old payment or refund must never mean a new pack with the same name.
    const taken = async (id: string) =>
      (await tx.pack.count({ where: { id } })) +
      (await tx.packPurchase.count({ where: { packId: id } }));
    let id = base;
    for (let next = 2; (await taken(id)) > 0; next++) id = `${base}-${next}`;
    return toPack(
      await tx.pack.create({ data: { id, ...input, publishedAt: published ? new Date() : null } }),
    );
  });

export const changePack = (id: string, input: z.infer<typeof packChangeSchema>) =>
  change(async (tx) => {
    const saved = await tx.pack.findUnique({ where: { id } });
    if (!saved) return null;
    await refuseShared(tx, id, input);

    const { published = saved.publishedAt !== null, ...data } = input;
    const next = { ...saved, ...data };
    if (published && isEmpty(next)) throw new PackRefused(EMPTY_IN_SHOP);
    const loses = KINDS.some((kind) =>
      saved[kind].some((thing) => !(next[kind] as string[]).includes(thing)),
    );
    if (loses && (await tx.packOwnership.count({ where: { packId: id } })) > 0) {
      throw new PackRefused('Somebody has this pack, so you can add things but not take them out.');
    }
    const publishedAt = published ? (saved.publishedAt ?? new Date()) : null;
    return toPack(await tx.pack.update({ where: { id }, data: { ...data, publishedAt } }));
  });

export const deletePack = (id: string) =>
  change(async (tx) => {
    if ((await tx.packOwnership.count({ where: { packId: id } })) > 0) {
      throw new PackRefused('Somebody has this pack. You can hide it instead.');
    }
    return (await tx.pack.deleteMany({ where: { id } })).count > 0;
  });

/** All packs with how many people have each, for the admin area. */
export async function packReport() {
  const [packs, owners] = await Promise.all([
    allPacks(),
    prisma.packOwnership.groupBy({ by: ['packId'], _count: true }),
  ]);
  const count = new Map(owners.map((row) => [row.packId, row._count]));
  return packs.map((pack) => ({ ...pack, owners: count.get(pack.id) ?? 0 }));
}
