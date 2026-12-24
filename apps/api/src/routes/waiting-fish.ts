import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { waitingFishLimit } from '../lib/rate-limit.js';
import { isSmallPng, MAX_DRAWING_BYTES } from '../lib/small-png.js';
import { guestFishSchema } from '../schemas/fish.schema.js';
import {
  findWaitingFish,
  isFishCode,
  isSettled,
  keepWaitingFish,
  settleWaitingFish,
} from '../services/waiting-fish.service.js';

const PNG_ADDRESS = 'data:image/png;base64,';

const waitingFishSchema = guestFishSchema.extend({
  name: guestFishSchema.shape.name.optional(),
  image: z.string().startsWith(PNG_ADDRESS),
});
const settleSchema = z.object({ id: z.string().max(64).optional() });

/** The code travels in a header, because addresses end up in logs. */
function fishCode(request: FastifyRequest) {
  const code = request.headers.authorization?.replace(/^Bearer /, '');
  return isFishCode(code) ? code : null;
}

/**
 * A fish made before signing up. It is left here with a code when the account is
 * created, and the link in the confirmation email hands it to that account.
 */
export async function waitingFishRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.put(
    '/api/waiting-fish',
    {
      ...waitingFishLimit,
      // The picture travels as text, which is a third longer.
      bodyLimit: Math.ceil(MAX_DRAWING_BYTES * 1.4),
      schema: { body: waitingFishSchema },
    },
    async (request, reply) => {
      const code = fishCode(request);
      if (!code) return reply.code(400).send({ error: 'Invalid code' });
      const { image, ...details } = request.body;
      const drawing = Buffer.from(image.slice(PNG_ADDRESS.length), 'base64');
      if (drawing.length > MAX_DRAWING_BYTES || !isSmallPng(drawing)) {
        return reply.code(400).send({ error: 'Invalid drawing' });
      }
      if (!(await keepWaitingFish(code, { ...details, image: drawing }))) {
        request.log.warn('No room for more waiting fish');
        return reply.code(503).send({ error: 'There is no room for this fish right now.' });
      }
      return reply.code(204).send();
    },
  );

  // A browser that still has its own copy sends the code to hear whether it is settled.
  api.get('/api/waiting-fish', async (request, reply) => {
    const user = await getAuthenticatedUser(request);
    if (!user) return reply.code(401).send({ error: 'Unauthorized' });
    const code = fishCode(request);
    const [fish, settled] = await Promise.all([
      findWaitingFish(user.id),
      code ? isSettled(code) : false,
    ]);
    return reply.header('Cache-Control', 'private, no-store').send({
      settled,
      fish: fish?.image
        ? { ...fish, image: PNG_ADDRESS + Buffer.from(fish.image).toString('base64') }
        : null,
    });
  });

  // It moved into an aquarium, or its owner did not want it.
  api.post(
    '/api/waiting-fish/settle',
    { schema: { body: settleSchema } },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: 'Unauthorized' });
      const { id } = request.body;
      const code = fishCode(request);
      if (id) await settleWaitingFish(user.id, { id });
      else if (code) await settleWaitingFish(user.id, { code });
      else return reply.code(400).send({ error: 'Which fish?' });
      return reply.code(204).send();
    },
  );
}
