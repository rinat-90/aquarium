import { z } from 'zod';

export const contentTypeSchema = z.enum(['THEME', 'FISH_SPECIES', 'DECORATION']);
export const contentStatusSchema = z.enum(['DRAFT', 'PUBLISHED', 'ARCHIVED']);

const appearanceSchema = z.strictObject({
  background: z.enum([
    'ocean',
    'coral',
    'deep-sea',
    'fantasy',
    'freshwater',
    'kelp-forest',
    'icy',
    'cave',
  ]),
  substrate: z.enum(['sand', 'pebbles', 'dark-gravel', 'white-sand']),
  lighting: z.enum(['sunny', 'soft', 'night']),
  bubbles: z.enum(['none', 'some', 'lots']),
});

/**
 * Every object that can stand on the seabed, in a theme or placed by hand.
 * The web draws the same list: see features/aquarium-customization/reefAssets.ts.
 */
export const reefAssetSchema = z.enum([
  'rocks',
  'seaweed',
  'coral',
  'brain-coral',
  'tube-sponge',
  'sea-fan',
  'anemone',
  'plate-coral',
  'finger-coral',
  'starfish',
  'ruin-column',
  'ruin-arch',
  'reef-fan',
  'reef-arch',
  'living-reef',
  'coral-tower',
  'shipwreck',
  'treasure-chest',
  'broad-plant',
  'stem-plant',
  'moss-carpet',
  'driftwood',
  'kelp',
  'seagrass',
  'glow-plant',
  'glow-mushroom',
  'forest-kelp',
  'frosty-rocks',
  'anchor-ice',
  'sea-urchin',
  'crab',
  'submarine',
  'diver',
  'anchor',
  'step-temple',
  'temple',
  'statue',
  'starlight-coral',
  'starlight-fingers',
  'castle',
  'castle-tower',
]);

export type ReefAssetId = z.infer<typeof reefAssetSchema>;

/** Themes an aquarium can use. */
export const themeIdSchema = z.enum([
  'sunny-reef',
  'ocean-garden',
  'midnight-sea',
  'magic-lagoon',
  'coral-garden',
  'anemone-reef',
  'sunken-ruins',
  'sunken-ship',
  'planted-garden',
  'coral-canyon',
  'kelp-forest',
  'winter-sea',
  'sunken-city',
  'glowing-reef',
  'reef-cave',
  'sunken-castle',
]);

export const themeSceneryInstanceSchema = z.strictObject({
  id: z.string().min(1),
  assetId: reefAssetSchema,
  x: z.number().min(0).max(1),
  depth: z.number().min(0).max(1),
  scale: z.number().positive().max(5),
  rotation: z.number().finite(),
  color: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/)
    .optional(),
});

const themeBaseSchema = {
  id: z.string().min(1),
  name: z.string().min(1),
  emoji: z.string().min(1),
  appearance: appearanceSchema,
};

export const themeDefinitionSchema = z.discriminatedUnion('schemaVersion', [
  z.strictObject({
    schemaVersion: z.literal(1),
    ...themeBaseSchema,
  }),
  z.strictObject({
    schemaVersion: z.literal(2),
    ...themeBaseSchema,
    scenery: z.array(themeSceneryInstanceSchema).max(30),
  }),
]);

export const fishSpeciesDefinitionSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  rendererId: z.string().min(1),
});

export const decorationDefinitionSchema = z.strictObject({
  schemaVersion: z.literal(1),
  id: z.string().min(1),
  name: z.string().min(1),
  rendererId: z.string().min(1),
});

export const contentDefinitionSchema = z.discriminatedUnion('type', [
  z.strictObject({ type: z.literal('THEME'), data: themeDefinitionSchema }),
  z.strictObject({ type: z.literal('FISH_SPECIES'), data: fishSpeciesDefinitionSchema }),
  z.strictObject({ type: z.literal('DECORATION'), data: decorationDefinitionSchema }),
]);

export type ThemeDefinition = z.infer<typeof themeDefinitionSchema>;
export type ContentDefinition = z.infer<typeof contentDefinitionSchema>;
