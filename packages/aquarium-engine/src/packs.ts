import type { ReefAssetId, themeIdSchema } from './content.js';
import type { z } from 'zod';

type ThemeId = z.infer<typeof themeIdSchema>;

export type PackId = 'lost-worlds' | 'night-glow' | 'big-reef';

export type Pack = {
  id: PackId;
  name: string;
  /** In US cents, before tax. */
  price: number;
  themes: readonly ThemeId[];
  /** Kinds of 3D animals. Drawing any animal by hand is always free. */
  species: readonly string[];
  decorations: readonly ReefAssetId[];
};

/** Everything that is not listed here is free. The web and the API both read this list. */
export const PACKS: readonly Pack[] = [
  {
    id: 'lost-worlds',
    name: 'Lost Worlds',
    price: 499,
    themes: ['sunken-city', 'sunken-ruins'],
    species: ['octopus'],
    decorations: ['temple', 'statue', 'step-temple', 'ruin-column', 'ruin-arch'],
  },
  {
    id: 'night-glow',
    name: 'Night Glow',
    price: 499,
    themes: ['glowing-reef', 'midnight-sea'],
    species: ['jellyfish'],
    decorations: ['starlight-coral', 'starlight-fingers', 'glow-mushroom', 'glow-plant'],
  },
  {
    id: 'big-reef',
    name: 'Big Reef',
    price: 499,
    themes: ['coral-canyon', 'reef-cave'],
    species: ['shark', 'stingray'],
    decorations: ['coral-tower', 'reef-arch', 'plate-coral', 'tube-sponge'],
  },
];

export const findPack = (id: string | null | undefined) => PACKS.find((pack) => pack.id === id);

const includes = (list: readonly string[], id: string | null | undefined) =>
  id != null && list.includes(id);

export const packOfTheme = (id: string | null | undefined) =>
  PACKS.find((pack) => includes(pack.themes, id));
export const packOfSpecies = (id: string | null | undefined) =>
  PACKS.find((pack) => includes(pack.species, id));
export const packOfDecoration = (id: string) =>
  PACKS.find((pack) => includes(pack.decorations, id));

/** The parts of an aquarium's look that can come from a pack. */
type Look = {
  themeId?: string | null;
  decorationInstances?: readonly { id: string; assetId: string }[];
};

/**
 * Packs that this look needs and the person does not have. What the aquarium
 * already has stays allowed, so moving something into a pack takes nothing away.
 */
export function missingPacks(next: Look, saved: Look, owned: readonly string[]): Pack[] {
  const needed = new Set<Pack>();

  const themePack = packOfTheme(next.themeId);
  if (themePack && next.themeId !== saved.themeId) needed.add(themePack);

  const before = new Map(saved.decorationInstances?.map((item) => [item.id, item.assetId]));
  for (const { id, assetId } of next.decorationInstances ?? []) {
    const pack = packOfDecoration(assetId);
    if (pack && before.get(id) !== assetId) needed.add(pack);
  }

  return [...needed].filter((pack) => !owned.includes(pack.id));
}
