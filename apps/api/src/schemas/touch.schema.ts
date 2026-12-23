import { z } from 'zod';

/** Where on the screen, from the top left corner. */
const screenShare = z.number().min(0).max(1);

/** The same as AquariumTouch in the web app. */
export const aquariumTouchSchema = z.strictObject({
  aquariumId: z.string().min(1).max(64),
  touch: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('water'), x: screenShare, y: screenShare }),
    z.strictObject({ kind: z.literal('fish'), fishId: z.string().min(1).max(64) }),
  ]),
});
