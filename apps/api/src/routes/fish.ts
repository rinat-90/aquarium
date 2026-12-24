import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { prisma } from '@aquarium/database';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import { createLimit } from '../lib/rate-limit.js';
import { removeTextures } from '../lib/texture-storage.js';

import { moveToAlbum } from '../services/album.service.js';
import { hasRoom, lockOwner, MAX_FISH_PER_USER, NO_ROOM } from '../services/capacity.service.js';
import { speciesPackProblem } from '../services/pack.service.js';
import { fishIdParamsSchema, createFishSchema, updateFishSchema } from '../schemas/fish.schema.js';

export async function fishRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  // List fish belonging to the signed-in user.
  api.get('/fish', async (request, reply) => {
    const user = await getAuthenticatedUser(request);

    if (!user) {
      return reply.code(401).send({
        error: 'Unauthorized',
      });
    }

    return prisma.fish.findMany({
      where: {
        ownerId: user.id,
      },
      orderBy: {
        createdAt: 'asc',
      },
    });
  });

  // Create a fish.
  api.post(
    '/fish',
    {
      ...createLimit,
      schema: {
        body: createFishSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const { name, species, bodyColor, finColor, size, aquariumId, headDirection, artist } =
        request.body;

      const problem = await speciesPackProblem(user, species);
      if (problem) return reply.code(403).send({ error: problem });

      const result = await prisma.$transaction(async (tx) => {
        await lockOwner(tx, user.id);

        if (aquariumId) {
          const aquarium = await tx.aquarium.findFirst({
            where: { id: aquariumId, ownerId: user.id },
            select: { id: true },
          });

          if (!aquarium) return { status: 404 as const, error: 'Aquarium not found' };

          if (!(await hasRoom(tx, aquariumId, [size ?? 1]))) {
            return { status: 409 as const, error: NO_ROOM };
          }
        }

        if ((await tx.fish.count({ where: { ownerId: user.id } })) >= MAX_FISH_PER_USER) {
          return {
            status: 409 as const,
            error: `Your album is full with ${MAX_FISH_PER_USER} fish. Delete some there first.`,
          };
        }

        const fish = await tx.fish.create({
          data: {
            name,
            species: species ?? 'classic',
            ...(bodyColor !== undefined && { bodyColor }),
            ...(finColor !== undefined && { finColor }),
            ...(size !== undefined && { size }),
            ...(headDirection !== undefined && { headDirection }),
            ...(artist !== undefined && { artist }),
            ...(aquariumId !== undefined && { aquariumId }),
            ownerId: user.id,
          },
        });

        if (aquariumId) {
          await tx.aquarium.updateMany({
            where: { id: aquariumId, ownerId: user.id },
            data: { lastUsedAt: new Date() },
          });
        }

        return { status: 201 as const, fish };
      });

      if (result.status !== 201) {
        return reply.code(result.status).send({ error: result.error });
      }

      const { fish } = result;

      // Notify connected displays after saving.
      if (fish.aquariumId) {
        notifyAquariumChanged(fish.aquariumId);
      }

      return reply.code(201).send(fish);
    },
  );

  // Get a fish owned by the signed-in user.
  api.get(
    '/fish/:id',
    {
      schema: {
        params: fishIdParamsSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const fish = await prisma.fish.findFirst({
        where: {
          id: request.params.id,
          ownerId: user.id,
        },
      });

      if (!fish) {
        return reply.code(404).send({
          error: 'Fish not found',
        });
      }

      return fish;
    },
  );

  // Update or move a fish.
  api.patch(
    '/fish/:id',
    {
      schema: {
        params: fishIdParamsSchema,
        body: updateFishSchema,
      },
    },
    async (request, reply) => {
      const user = await getAuthenticatedUser(request);

      if (!user) {
        return reply.code(401).send({
          error: 'Unauthorized',
        });
      }

      const { name, species, bodyColor, finColor, size, aquariumId, headDirection, artist } =
        request.body;

      const result = await prisma.$transaction(async (tx) => {
        await lockOwner(tx, user.id);

        // Verify ownership before assigning an aquarium.
        if (aquariumId) {
          const aquarium = await tx.aquarium.findFirst({
            where: { id: aquariumId, ownerId: user.id },
            select: { id: true },
          });

          if (!aquarium) return { status: 404 as const, error: 'Aquarium not found' };
        }

        const previousFish = await tx.fish.findFirst({
          where: { id: request.params.id, ownerId: user.id },
          select: { aquariumId: true, size: true, species: true },
        });

        if (!previousFish) return { status: 404 as const, error: 'Fish not found' };

        if (species !== previousFish.species) {
          const problem = await speciesPackProblem(user, species);
          if (problem) return { status: 403 as const, error: problem };
        }

        // Check only when the fish needs more space than it has now, so an
        // aquarium that is already too full can still be edited.
        const home = aquariumId === undefined ? previousFish.aquariumId : aquariumId;
        const newSize = size ?? previousFish.size;
        const needsRoom = home !== previousFish.aquariumId || newSize > previousFish.size;

        if (home && needsRoom && !(await hasRoom(tx, home, [newSize], request.params.id))) {
          return { status: 409 as const, error: NO_ROOM };
        }

        const updated = await tx.fish.updateMany({
          where: { id: request.params.id, ownerId: user.id },
          data: {
            ...(name !== undefined && { name }),
            ...(species !== undefined && { species }),
            ...(bodyColor !== undefined && { bodyColor }),
            ...(finColor !== undefined && { finColor }),
            ...(size !== undefined && { size }),
            ...(headDirection !== undefined && { headDirection }),
            ...(artist !== undefined && { artist }),
            ...(aquariumId !== undefined && { aquariumId }),
          },
        });

        const updatedFish =
          updated.count === 0
            ? null
            : await tx.fish.findFirst({ where: { id: request.params.id, ownerId: user.id } });

        // Deleted in the meantime.
        if (!updatedFish) return { status: 404 as const, error: 'Fish not found' };

        return { status: 200 as const, previousFish, updatedFish };
      });

      if (result.status !== 200) {
        return reply.code(result.status).send({ error: result.error });
      }

      const { previousFish, updatedFish } = result;

      // Notify both aquariums if the fish was moved.
      const affectedAquariums = new Set([previousFish.aquariumId, updatedFish.aquariumId]);

      for (const id of affectedAquariums) {
        if (id) {
          notifyAquariumChanged(id);
        }
      }

      return updatedFish;
    },
  );

  // Release a fish: it leaves its aquarium and stays in the owner's album.
  api.delete(
    '/fish/:id',
    {
      schema: {
        params: fishIdParamsSchema,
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

      const released = await prisma.$transaction(async (tx) => {
        const fish = await tx.fish.findFirst({ where: mine, select: { aquariumId: true } });
        return fish && (await moveToAlbum(tx, mine)) ? fish : null;
      });

      if (!released) {
        return reply.code(404).send({
          error: 'Fish not found',
        });
      }

      if (released.aquariumId) {
        notifyAquariumChanged(released.aquariumId);
      }

      return reply.code(204).send();
    },
  );

  // Delete a fish and its drawing for good.
  api.delete(
    '/fish/:id/permanent',
    {
      schema: {
        params: fishIdParamsSchema,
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

      const fish = await prisma.fish.findFirst({
        where: mine,
        select: { aquariumId: true, paintKey: true, sharePictureKey: true },
      });

      if (!fish || (await prisma.fish.deleteMany({ where: mine })).count === 0) {
        return reply.code(404).send({
          error: 'Fish not found',
        });
      }

      await removeTextures([fish.paintKey, fish.sharePictureKey], request.log);

      if (fish.aquariumId) {
        notifyAquariumChanged(fish.aquariumId);
      }

      return reply.code(204).send();
    },
  );
}
