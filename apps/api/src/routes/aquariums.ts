import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { prisma } from '@aquarium/database';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { disconnectGuests, notifyAquariumChanged } from '../realtime/socket.js';
import { createLimit } from '../lib/rate-limit.js';
import { ensureDefaultAquarium } from '../services/aquarium.service.js';
import { moveToAlbum } from '../services/album.service.js';
import { newGuestCode } from '../services/guest.service.js';
import { appearancePackProblem } from '../services/pack.service.js';
import { MAX_AQUARIUMS_PER_USER } from '../services/capacity.service.js';
import {
  aquariumIdParamsSchema,
  createAquariumSchema,
  guestAccessSchema,
  updateAquariumSchema,
} from '../schemas/aquarium.schema.js';

export async function aquariumRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  // List the signed-in user's aquariums.
  api.get('/aquariums', async (request, reply) => {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return reply.code(401).send({
        error: 'Unauthorized',
      });
    }

    await ensureDefaultAquarium(user.id);

    return prisma.aquarium.findMany({
      where: {
        ownerId: user.id,
      },
      include: {
        fish: true,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  });

  // Get one aquarium.
  api.get(
    '/aquariums/:id',
    {
      schema: {
        params: aquariumIdParamsSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const aquarium = await prisma.aquarium.findFirst({
        where: {
          id: request.params.id,
          ownerId: user.id,
        },
        include: {
          fish: true,
        },
      });

      if (!aquarium) {
        return reply.code(404).send({
          error: 'Aquarium not found',
        });
      }

      return aquarium;
    },
  );

  // Create an aquarium.
  api.post(
    '/aquariums',
    {
      ...createLimit,
      schema: {
        body: createAquariumSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      // Ensure the user's initial default exists first.
      await ensureDefaultAquarium(user.id);

      if (
        (await prisma.aquarium.count({ where: { ownerId: user.id } })) >= MAX_AQUARIUMS_PER_USER
      ) {
        return reply.code(409).send({
          error: `You can have up to ${MAX_AQUARIUMS_PER_USER} aquariums.`,
        });
      }

      const aquarium = await prisma.aquarium.create({
        data: {
          name: request.body.name ?? 'My Aquarium',
          ownerId: user.id,
        },
      });

      // No clients are subscribed to a newly created aquarium yet.
      // The aquarium list can be refreshed separately when needed.
      return reply.code(201).send(aquarium);
    },
  );

  // Remember that the owner opened this aquarium. This is its own request, so
  // that reading an aquarium never waits for a disk write.
  api.post(
    '/aquariums/:id/opened',
    {
      schema: {
        params: aquariumIdParamsSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const opened = await prisma.aquarium.updateMany({
        where: { id: request.params.id, ownerId: user.id },
        data: { lastUsedAt: new Date() },
      });

      if (opened.count === 0) {
        return reply.code(404).send({
          error: 'Aquarium not found',
        });
      }

      return reply.code(204).send();
    },
  );

  // Update the name, the appearance, evening mode or the TV's sound.
  api.patch(
    '/aquariums/:id',
    {
      schema: {
        params: aquariumIdParamsSchema,
        body: updateAquariumSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const { appearance } = request.body;
      const problem =
        appearance && (await appearancePackProblem(user, request.params.id, appearance));
      if (problem) return reply.code(403).send({ error: problem });

      const result = await prisma.aquarium.updateMany({
        where: {
          id: request.params.id,
          ownerId: user.id,
        },
        data: {
          // Prisma leaves out what is undefined.
          ...request.body,
          lastUsedAt: new Date(),
        },
      });

      if (result.count === 0) {
        return reply.code(404).send({
          error: 'Aquarium not found',
        });
      }

      const updatedAquarium = await prisma.aquarium.findFirst({
        where: {
          id: request.params.id,
          ownerId: user.id,
        },
      });

      notifyAquariumChanged(request.params.id);

      return updatedAquarium;
    },
  );

  // Let guests in, or send them away. Opening again makes a new code, so an old
  // photo of the TV never works twice.
  api.put(
    '/aquariums/:id/guests',
    {
      schema: {
        params: aquariumIdParamsSchema,
        body: guestAccessSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const mine = { id: request.params.id, ownerId: user.id };

      // Opening twice, such as on two phones, keeps the code that is already on the TV.
      const changed = await prisma.aquarium.updateMany({
        where: request.body.open ? { ...mine, guestCode: null } : mine,
        data: { guestCode: request.body.open ? newGuestCode() : null },
      });

      const aquarium = await prisma.aquarium.findFirst({
        where: mine,
        select: { guestCode: true },
      });

      if (!aquarium) {
        return reply.code(404).send({
          error: 'Aquarium not found',
        });
      }

      if (!request.body.open) disconnectGuests(mine.id);
      if (changed.count > 0) notifyAquariumChanged(mine.id);

      return aquarium;
    },
  );

  // Permanently delete an aquarium. Its fish stay in the owner's album.
  api.delete(
    '/aquariums/:id/permanent',
    {
      schema: {
        params: aquariumIdParamsSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const aquariumId = request.params.id;

      const result = await prisma.$transaction(async (tx) => {
        // Serialize aquarium changes for this owner.
        await tx.$queryRaw`
            SELECT id
            FROM "User"
            WHERE id = ${user.id}
                FOR UPDATE
        `;

        const aquariums = await tx.aquarium.findMany({
          where: { ownerId: user.id },
          orderBy: [{ createdAt: 'asc' }, { id: 'asc' }],
        });

        const source = aquariums.find((item) => item.id === aquariumId);

        if (!source) {
          return { status: 404 as const, error: 'Aquarium not found' };
        }

        const nextDefault = aquariums.find((item) => item.id !== aquariumId);

        if (!nextDefault) {
          return { status: 409 as const, error: 'You cannot delete your last aquarium.' };
        }

        // A paused TV still holds a valid session for this aquarium.
        const pairedTvs = await tx.tvDisplaySession.count({
          where: {
            aquariumId,
            ownerId: user.id,
            revokedAt: null,
            expiresAt: { gt: new Date() },
          },
        });

        if (pairedTvs > 0) {
          return {
            status: 409 as const,
            error: 'Disconnect the paired TV before deleting this aquarium.',
          };
        }

        await moveToAlbum(tx, { aquariumId, ownerId: user.id });
        await tx.aquarium.deleteMany({ where: { id: aquariumId, ownerId: user.id } });

        if (source.isDefault) {
          await tx.aquarium.updateMany({
            where: { id: nextDefault.id, ownerId: user.id },
            data: { isDefault: true },
          });
        }

        return { status: 204 as const };
      });

      if (result.status !== 204) {
        return reply.code(result.status).send({ error: result.error });
      }

      disconnectGuests(aquariumId);

      // Notify any remaining clients viewing the deleted aquarium.
      notifyAquariumChanged(aquariumId);

      return reply.code(204).send();
    },
  );

  // Set the signed-in user's default aquarium.
  api.patch(
    '/aquariums/:id/default',
    {
      schema: {
        params: aquariumIdParamsSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const { id } = request.params;

      try {
        const aquarium = await prisma.$transaction(async (tx) => {
          // Serialize default changes for this owner.
          await tx.$queryRaw`
                SELECT id
                FROM "User"
                WHERE id = ${user.id}
                    FOR UPDATE
            `;

          const target = await tx.aquarium.findFirst({
            where: {
              id,
              ownerId: user.id,
            },
          });

          if (!target) {
            return null;
          }

          if (target.isDefault) {
            return target;
          }

          // Clear the old default first to satisfy
          // the partial unique index.
          await tx.aquarium.updateMany({
            where: {
              ownerId: user.id,
              isDefault: true,
            },
            data: {
              isDefault: false,
            },
          });

          return tx.aquarium.update({
            where: {
              id: target.id,
            },
            data: {
              isDefault: true,
            },
          });
        });

        if (!aquarium) {
          return reply.code(404).send({
            error: 'Aquarium not found',
          });
        }

        notifyAquariumChanged(aquarium.id);

        return aquarium;
      } catch (error) {
        request.log.error(error, 'Failed to set default aquarium');

        return reply.code(500).send({
          error: 'Failed to set default aquarium',
        });
      }
    },
  );

  // Release every fish of an aquarium into the owner's album.
  api.delete(
    '/aquariums/:id/fish',
    {
      schema: {
        params: aquariumIdParamsSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const aquariumId = request.params.id;

      const result = await prisma.$transaction(async (tx) => {
        const aquarium = await tx.aquarium.findFirst({
          where: {
            id: aquariumId,
            ownerId: user.id,
          },
          select: { id: true },
        });

        if (!aquarium) return null;

        await moveToAlbum(tx, { aquariumId, ownerId: user.id });

        return aquarium;
      });

      if (!result) {
        return reply.code(404).send({
          error: 'Aquarium not found',
        });
      }

      // Existing realtime mechanism.
      // Connected TV clients should refresh their fish.
      notifyAquariumChanged(aquariumId);

      return reply.code(204).send();
    },
  );
}
