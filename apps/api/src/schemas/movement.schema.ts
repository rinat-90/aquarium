import { z } from 'zod';

const amount = z.number().min(-100_000_000).max(100_000_000);
const key = z.string().min(1).max(64);

/** The same as SharedMovement in the web app. Nothing of it is stored. */
export const aquariumMovementSchema = z.strictObject({
  aquariumId: key,
  movement: z.strictObject({
    time: amount,
    aquarium: z.strictObject({
      halfWidth: z.number().positive().max(1000),
      pace: z.number().min(0).max(1),
      fish: z
        .array(z.tuple([key, amount, amount, amount, amount, amount, amount, z.int().min(0)]))
        .max(200),
      food: z.array(z.tuple([key, amount, amount, amount])).max(60),
    }),
    scenery: z.strictObject({
      schools: z.array(z.array(amount).max(16)).max(8),
      movers: z.record(key, z.array(amount).max(8)),
    }),
  }),
});

/** The shape of the screen: its width divided by its height. */
export const aquariumWatchSchema = z.strictObject({
  aquariumId: key,
  aspect: z.number().positive().max(100),
});
