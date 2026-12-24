import { randomUUID } from 'node:crypto';
import type { FastifyInstance, FastifyRequest } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import type { MultipartFields } from '@fastify/multipart';

import { prisma } from '@aquarium/database';
import { getAuthenticatedUser } from '../lib/get-authenticated-user.js';
import { createLimit } from '../lib/rate-limit.js';
import { removeTextures, saveTexture, TEXTURE_KEY_PATTERN } from '../lib/texture-storage.js';
import { readForDisplay } from '../lib/light-texture.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import { fishIdParamsSchema, guestFishSchema } from '../schemas/fish.schema.js';
import { hasRoom, lockOwner, MAX_FISH_PER_USER, NO_ROOM } from '../services/capacity.service.js';
import { findGuestAquarium } from '../services/guest.service.js';

const CLOSED = 'This aquarium is not open to guests.';

// The drawing page is 600 x 400. A small file can still unpack into a picture
// large enough to freeze the TV, so its real size is checked too.
const MAX_DRAWING_BYTES = 2 * 1024 * 1024;
const MAX_DRAWING_SIDE = 1024;
const PNG_START = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]);

function isSmallPng(file: Buffer) {
  if (file.length < 24 || !file.subarray(0, 16).equals(PNG_START)) return false;
  const width = file.readUInt32BE(16);
  const height = file.readUInt32BE(20);
  return width > 0 && height > 0 && width <= MAX_DRAWING_SIDE && height <= MAX_DRAWING_SIDE;
}

/** The code travels in a header, because addresses end up in logs. */
function guestAquarium(request: FastifyRequest) {
  const authorization = request.headers.authorization;
  return findGuestAquarium(
    authorization?.startsWith('Bearer ') ? authorization.slice(7) : undefined,
  );
}

function textFields(fields: MultipartFields) {
  return Object.fromEntries(
    Object.entries(fields).flatMap(([name, field]) =>
      field && !Array.isArray(field) && field.type === 'field' ? [[name, field.value]] : [],
    ),
  );
}

/**
 * What someone without an account can do with one aquarium: watch it and add a
 * drawn fish. Touches go through the live connection. Nothing here changes or
 * removes what is already there.
 */
export async function guestRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();

  api.get('/api/guest/aquarium', async (request, reply) => {
    const aquarium = await guestAquarium(request);
    if (!aquarium) return reply.code(404).send({ error: CLOSED });

    // The owner who scans the code on their own TV gets their usual page.
    const user = request.headers.cookie ? await getAuthenticatedUser(request) : null;

    const fish = await prisma.fish.findMany({
      where: { aquariumId: aquarium.id, ownerId: aquarium.ownerId },
      orderBy: { createdAt: 'asc' },
      select: {
        id: true,
        name: true,
        species: true,
        bodyColor: true,
        finColor: true,
        paintKey: true,
        headDirection: true,
        size: true,
        meals: true,
        createdAt: true,
      },
    });

    return {
      id: aquarium.id,
      name: aquarium.name,
      appearance: aquarium.appearance,
      eveningMode: aquarium.eveningMode,
      isOwner: user?.id === aquarium.ownerId,
      fish,
    };
  });

  api.get(
    '/api/guest/fish/:id/texture',
    { schema: { params: fishIdParamsSchema } },
    async (request, reply) => {
      const aquarium = await guestAquarium(request);
      if (!aquarium) return reply.code(404).send({ error: CLOSED });

      const fish = await prisma.fish.findFirst({
        where: { id: request.params.id, aquariumId: aquarium.id, ownerId: aquarium.ownerId },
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

  // The fish and its drawing arrive together, so a lost connection cannot leave
  // a fish without a picture in someone else's aquarium.
  api.post('/api/guest/fish', createLimit, async (request, reply) => {
    const aquarium = await guestAquarium(request);
    if (!aquarium) return reply.code(404).send({ error: CLOSED });

    if (!request.isMultipart()) {
      return reply.code(415).send({ error: 'Expected multipart/form-data' });
    }
    const file = await request.file({ limits: { fileSize: MAX_DRAWING_BYTES } });
    if (!file) return reply.code(400).send({ error: 'No drawing uploaded' });

    const drawing = await file.toBuffer();
    if (file.fieldname !== 'texture' || !isSmallPng(drawing)) {
      return reply.code(400).send({ error: 'Invalid drawing' });
    }
    const details = guestFishSchema.safeParse(textFields(file.fields));
    if (!details.success) return reply.code(400).send({ error: 'Invalid fish' });

    const paintKey = `${randomUUID()}.png`;
    await saveTexture(paintKey, drawing, request.log);

    const result = await prisma
      .$transaction(async (tx) => {
        await lockOwner(tx, aquarium.ownerId);

        // The owner may have closed or deleted the aquarium during the upload.
        const open = await tx.aquarium.count({
          where: { id: aquarium.id, guestCode: aquarium.guestCode },
        });
        if (!open) return { status: 404 as const, error: CLOSED };

        const total = await tx.fish.count({ where: { ownerId: aquarium.ownerId } });
        if (total >= MAX_FISH_PER_USER || !(await hasRoom(tx, aquarium.id, [details.data.size]))) {
          return { status: 409 as const, error: NO_ROOM };
        }

        const fish = await tx.fish.create({
          data: {
            ...details.data,
            species: 'drawn',
            paintKey,
            fromGuest: true,
            ownerId: aquarium.ownerId,
            aquariumId: aquarium.id,
          },
          select: { id: true },
        });
        return { status: 201 as const, fish };
      })
      .catch(async (error: unknown) => {
        // An error can also arrive after the fish was saved.
        const inUse = await prisma.fish.count({ where: { paintKey } }).catch(() => null);
        if (inUse === 0) await removeTextures([paintKey], request.log);
        throw error;
      });

    if (result.status !== 201) {
      await removeTextures([paintKey], request.log);
      return reply.code(result.status).send({ error: result.error });
    }

    notifyAquariumChanged(aquarium.id);
    return reply.code(201).send(result.fish);
  });
}
