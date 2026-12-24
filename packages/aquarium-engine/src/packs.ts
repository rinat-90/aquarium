import type { ReefAssetId, themeIdSchema } from './content.js';
import type { z } from 'zod';

type ThemeId = z.infer<typeof themeIdSchema>;

export type PackThings = {
  /** The first one is the picture of the pack. */
  themes: readonly ThemeId[];
  /** Kinds of 3D animals. Drawing any animal by hand is always free. */
  species: readonly string[];
  decorations: readonly ReefAssetId[];
};

/** Made and published in the admin area. What is in no pack is free. */
export type Pack = PackThings & {
  id: string;
  name: string;
  /** In US cents, tax included. */
  price: number;
};

export const PACK_PRICE = { min: 99, max: 9999 };

/** New aquariums, first fish and refunds rely on these, so no pack can have them. */
export const ALWAYS_FREE = {
  themes: ['sunny-reef', 'sunken-ship'],
  species: ['classic', 'clownfish', 'blue-tang'],
} as const satisfies { themes: readonly ThemeId[]; species: readonly string[] };

const includes = (list: readonly string[], id: string | null | undefined) =>
  id != null && list.includes(id);

type Kind = keyof PackThings;

/** The pack that a theme, an animal or a decoration is in. Each is in one at most. */
export const packOf = <P extends PackThings>(
  packs: readonly P[],
  kind: Kind,
  id: string | null | undefined,
): P | undefined => packs.find((pack) => includes(pack[kind], id));

/** The parts of an aquarium's look that can come from a pack. */
type Look = {
  themeId?: string | null;
  decorationInstances?: readonly { id: string; assetId: string }[];
};

/**
 * Packs that this look needs and the person does not have. What the aquarium
 * already has stays allowed, so moving something into a pack takes nothing away.
 */
export function missingPacks<P extends Pack>(
  packs: readonly P[],
  next: Look,
  saved: Look,
  owned: readonly string[],
): P[] {
  const needed = new Set<P>();

  const themePack = packOf(packs, 'themes', next.themeId);
  if (themePack && next.themeId !== saved.themeId) needed.add(themePack);

  const before = new Map(saved.decorationInstances?.map((item) => [item.id, item.assetId]));
  for (const { id, assetId } of next.decorationInstances ?? []) {
    const pack = packOf(packs, 'decorations', assetId);
    if (pack && before.get(id) !== assetId) needed.add(pack);
  }

  return [...needed].filter((pack) => !owned.includes(pack.id));
}
