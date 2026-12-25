import { z } from 'zod';

const colorSchema = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Must be a valid hex color');

export const speciesSchema = z.enum([
  'classic',
  'angelfish',
  'guppy',
  'clownfish',
  'blue-tang',
  'betta',
  'goldfish',
  'neon-tetras',
  'shark',
  'stingray',
  'octopus',
  'turtle',
  'jellyfish',
  'seahorse',
  'sea-dragon',
  'lionfish',
  'pufferfish',
  'finny',
  'drawn',
]);

// The apps offer 0.5 to 2. Smaller fish would let hundreds into one aquarium.
const sizeSchema = z.number().min(0.5).max(5);

/** An empty name means nobody said who made the fish. */
const artistSchema = z
  .string()
  .trim()
  .max(30)
  .nullable()
  .transform((name) => name || null);

const headDirectionSchema = z.enum(['left', 'right']);

export const fishIdParamsSchema = z.strictObject({
  id: z.string().min(1, 'Fish ID is required'),
});

export const shareCodeParamsSchema = z.strictObject({
  code: z.string().regex(/^[A-Za-z0-9_-]{16}$/),
});

export const createFishSchema = z.strictObject({
  name: z.string().trim().min(1).max(100),
  species: speciesSchema.optional(),
  bodyColor: colorSchema.optional(),
  finColor: colorSchema.optional(),
  headDirection: headDirectionSchema.optional(),
  size: sizeSchema.optional(),
  artist: artistSchema.optional(),
  aquariumId: z.string().min(1).optional(),
});

/** Form fields next to a guest's drawing, so numbers arrive as text. The sizes are the editor's. */
export const guestFishSchema = z.object({
  name: z.string().trim().min(1).max(30),
  headDirection: headDirectionSchema.optional(),
  size: z.coerce.number().min(0.6).max(1.4),
  artist: artistSchema.optional(),
});

export const updateFishSchema = z
  .strictObject({
    name: z.string().trim().min(1).max(100).optional(),
    species: speciesSchema.optional(),
    bodyColor: colorSchema.optional(),
    finColor: colorSchema.optional(),
    headDirection: headDirectionSchema.optional(),
    size: sizeSchema.optional(),
    artist: artistSchema.optional(),
    aquariumId: z.string().min(1).nullable().optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one field is required');
