import { randomBytes, randomUUID } from 'node:crypto';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import sharp from 'sharp';

import { prisma } from '@aquarium/database';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { readForDisplay } from '../lib/light-texture.js';
import { createLimit } from '../lib/rate-limit.js';
import {
  readTexture,
  removeTextures,
  saveTexture,
  TEXTURE_KEY_PATTERN,
} from '../lib/texture-storage.js';
import { fishIdParamsSchema, shareCodeParamsSchema } from '../schemas/fish.schema.js';
import { lockOwner } from '../services/capacity.service.js';
import { addOne } from '../services/visits.service.js';

const NOT_SHARED = 'This fish is not shared.';
const MAX_PICTURE_BYTES = 3 * 1024 * 1024;

/** The shape that messengers and social networks show in full. */
const PICTURE = { width: 1200, height: 630 };

/** Written again by us, so whatever is served to strangers is a plain picture. */
async function toPreview(file: Buffer) {
  try {
    return await sharp(file, { limitInputPixels: 8_000_000 })
      .resize({ ...PICTURE, fit: 'cover' })
      .jpeg({ quality: 82 })
      .toBuffer();
  } catch {
    return null;
  }
}

/**
 * One fish that its owner shows to anyone with the link. Nothing about the
 * owner, the artist or the aquarium is given away.
 */
export async function shareRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  // Start sharing, or bring the picture up to date. The link stays the same.
  api.post(
    '/fish/:id/share',
    { ...createLimit, schema: { params: fishIdParamsSchema } },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: 'Unauthorized' });
      const mine = { id: request.params.id, ownerId: user.id };

      if (!request.isMultipart()) {
        return reply.code(415).send({ error: 'Expected multipart/form-data' });
      }
      const file = await request.file({ limits: { fileSize: MAX_PICTURE_BYTES } });
      const picture = file?.fieldname === 'picture' ? await toPreview(await file.toBuffer()) : null;
      if (!picture) return reply.code(400).send({ error: 'Invalid picture' });

      const sharePictureKey = `${randomUUID()}.jpg`;
      await saveTexture(sharePictureKey, picture, request.log);

      const shared = await prisma
        .$transaction(async (tx) => {
          // Two taps at once must end up with one link.
          await lockOwner(tx, user.id);
          const fish = await tx.fish.findFirst({
            where: mine,
            select: { shareCode: true, sharePictureKey: true },
          });
          if (!fish) return null;
          const shareCode = fish.shareCode ?? randomBytes(12).toString('base64url');
          await tx.fish.updateMany({ where: mine, data: { shareCode, sharePictureKey } });
          return { shareCode, oldPictureKey: fish.sharePictureKey, isNew: !fish.shareCode };
        })
        .catch(async (error: unknown) => {
          // An error can also arrive after the change was saved.
          const inUse = await prisma.fish.count({ where: { sharePictureKey } }).catch(() => null);
          if (inUse === 0) await removeTextures([sharePictureKey], request.log);
          throw error;
        });

      if (!shared) {
        await removeTextures([sharePictureKey], request.log);
        return reply.code(404).send({ error: 'Fish not found' });
      }

      if (shared.isNew) {
        // Only for the visitor numbers, so it must not get in the way of the link.
        addOne('share').catch((error: unknown) => request.log.warn(error, 'Could not count'));
      }

      await removeTextures([shared.oldPictureKey], request.log);
      return { shareCode: shared.shareCode };
    },
  );

  // Stop sharing. The old link never works again.
  api.delete(
    '/fish/:id/share',
    { schema: { params: fishIdParamsSchema } },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);
      if (!user) return reply.code(401).send({ error: 'Unauthorized' });
      const mine = { id: request.params.id, ownerId: user.id };

      const fish = await prisma.$transaction(async (tx) => {
        await lockOwner(tx, user.id);
        const found = await tx.fish.findFirst({ where: mine, select: { sharePictureKey: true } });
        await tx.fish.updateMany({
          where: mine,
          data: { shareCode: null, sharePictureKey: null },
        });
        return found;
      });
      if (!fish) return reply.code(404).send({ error: 'Fish not found' });

      await removeTextures([fish.sharePictureKey], request.log);
      return reply.code(204).send();
    },
  );

  api.get(
    '/api/shared/:code',
    { schema: { params: shareCodeParamsSchema } },
    async (request, reply) => {
      const fish = await prisma.fish.findUnique({
        where: { shareCode: request.params.code },
        select: {
          name: true,
          species: true,
          bodyColor: true,
          finColor: true,
          paintKey: true,
          headDirection: true,
          size: true,
          createdAt: true,
        },
      });
      if (!fish) return reply.code(404).send({ error: NOT_SHARED });
      return reply.header('Cache-Control', 'private, no-store').send(fish);
    },
  );

  api.get(
    '/api/shared/:code/texture',
    { schema: { params: shareCodeParamsSchema } },
    async (request, reply) => {
      const fish = await prisma.fish.findUnique({
        where: { shareCode: request.params.code },
        select: { paintKey: true },
      });
      const drawing =
        fish?.paintKey && TEXTURE_KEY_PATTERN.test(fish.paintKey)
          ? await readForDisplay(fish.paintKey, request.log)
          : null;
      if (!drawing) return reply.code(404).send({ error: 'Drawing not found' });
      return reply
        .type(drawing.type)
        .header('Cache-Control', 'private, no-store')
        .send(drawing.data);
    },
  );

  // Fetched by messengers, which keep their own copy.
  api.get(
    '/api/shared/:code/picture.jpg',
    { schema: { params: shareCodeParamsSchema } },
    async (request, reply) => {
      const fish = await prisma.fish.findUnique({
        where: { shareCode: request.params.code },
        select: { sharePictureKey: true },
      });
      const key = fish?.sharePictureKey;
      const picture = key && TEXTURE_KEY_PATTERN.test(key) ? await readTexture(key) : null;
      if (!picture) return reply.code(404).send({ error: 'Picture not found' });
      return reply
        .type('image/jpeg')
        .header('Cache-Control', 'no-cache')
        .header('X-Robots-Tag', 'noindex')
        .send(picture);
    },
  );
}
