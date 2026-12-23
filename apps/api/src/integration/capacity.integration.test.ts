import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: vi.fn(),
  disconnectGuests: vi.fn(),
}));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Capacity integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { aquariumRoutes } = await import('../routes/aquariums.js');
const { fishRoutes } = await import('../routes/fish.js');
const { removeExpiredTvRows } = await import('../services/cleanup.service.js');

let app: ReturnType<typeof Fastify>;
let ownerId: string;
let full: string;
let other: string;

const fishIn = (aquariumId: string) => prisma.fish.count({ where: { aquariumId } });
const addFish = (aquariumId: string, count: number, size = 1) =>
  prisma.fish.createMany({
    data: Array.from({ length: count }, (_, i) => ({ name: `F${i}`, size, ownerId, aquariumId })),
  });
const create = (aquariumId: string, size = 1) =>
  app.inject({ method: 'POST', url: '/fish', payload: { name: 'New', size, aquariumId } });

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(aquariumRoutes);
  await app.register(fishRoutes);
});

beforeEach(async () => {
  const user = await prisma.user.create({ data: { email: `space-${randomUUID()}@example.test` } });
  ownerId = user.id;
  mocks.user.mockResolvedValue(user);
  full = (await prisma.aquarium.create({ data: { ownerId, isDefault: true } })).id;
  other = (await prisma.aquarium.create({ data: { ownerId } })).id;
});

afterEach(() => prisma.user.delete({ where: { id: ownerId } }));

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('aquarium space', () => {
  it('refuses a fish that does not fit', async () => {
    await addFish(full, 29);
    expect((await create(full, 1.1)).statusCode).toBe(409);
    expect((await create(full, 1)).statusCode).toBe(201);
    expect((await create(full, 0.6)).statusCode).toBe(409);
  });

  it('gives the last space to one of many simultaneous saves', async () => {
    await addFish(full, 29);
    const codes = (await Promise.all(Array.from({ length: 6 }, () => create(full)))).map(
      (response) => response.statusCode,
    );
    expect(codes.sort()).toEqual([201, 409, 409, 409, 409, 409]);
    expect(await fishIn(full)).toBe(30);
  });

  it('refuses moving or growing a fish into space that is not there', async () => {
    await addFish(full, 30);
    await addFish(other, 1);
    const visitor = await prisma.fish.findFirstOrThrow({ where: { aquariumId: other } });
    const resident = await prisma.fish.findFirstOrThrow({ where: { aquariumId: full } });
    const patch = (id: string, payload: object) =>
      app.inject({ method: 'PATCH', url: `/fish/${id}`, payload });

    expect((await patch(visitor.id, { aquariumId: full })).statusCode).toBe(409);
    expect((await patch(resident.id, { size: 1.4 })).statusCode).toBe(409);
    expect((await patch(resident.id, { size: 0.8 })).statusCode).toBe(200);
    expect((await patch(resident.id, { aquariumId: other })).statusCode).toBe(200);
  });

  it('still lets people edit an aquarium that is already too full', async () => {
    await addFish(full, 35);
    const fish = await prisma.fish.findFirstOrThrow({ where: { aquariumId: full } });
    const rename = await app.inject({
      method: 'PATCH',
      url: `/fish/${fish.id}`,
      payload: { name: 'Renamed', size: 1, aquariumId: full },
    });
    expect(rename.statusCode).toBe(200);
  });

  it('keeps an aquarium whose fish do not fit in the other one', async () => {
    await addFish(full, 20);
    await addFish(other, 20);
    const response = await app.inject({
      method: 'DELETE',
      url: `/aquariums/${full}`,
      payload: { destinationAquariumId: other },
    });
    expect(response.statusCode).toBe(409);
    expect(await fishIn(full)).toBe(20);
  });
});

describe('expired TV rows', () => {
  it('removes only rows that can no longer be used', async () => {
    const day = 24 * 60 * 60 * 1000;
    const at = (days: number) => new Date(Date.now() + days * day);
    const pairing = (expiresAt: Date) =>
      prisma.tvPairingSession.create({ data: { codeHash: randomUUID(), expiresAt } });
    const display = (expiresAt: Date, revokedAt: Date | null = null) =>
      prisma.tvDisplaySession.create({
        data: { tokenHash: randomUUID(), aquariumId: full, ownerId, expiresAt, revokedAt },
      });
    const oldCode = await pairing(at(-2));
    const freshCode = await pairing(at(0.001));
    const oldTv = await display(at(-31));
    const revokedTv = await display(at(5), at(-31));
    const liveTv = await display(at(5));

    await removeExpiredTvRows();

    const codes = await prisma.tvPairingSession.findMany({
      where: { id: { in: [oldCode.id, freshCode.id] } },
    });
    const tvs = await prisma.tvDisplaySession.findMany({
      where: { id: { in: [oldTv.id, revokedTv.id, liveTv.id] } },
    });
    expect(codes.map((row) => row.id)).toEqual([freshCode.id]);
    expect(tvs.map((row) => row.id)).toEqual([liveTv.id]);
    await prisma.tvPairingSession.delete({ where: { id: freshCode.id } });
    await prisma.tvDisplaySession.delete({ where: { id: liveTv.id } });
  });
});
