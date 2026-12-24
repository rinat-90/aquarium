import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Waiting fish integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { waitingFishRoutes } = await import('../routes/waiting-fish.js');
const { claimWaitingFish, removeExpiredWaitingFish } =
  await import('../services/waiting-fish.service.js');

let app: ReturnType<typeof Fastify>;
let userId: string;
let strangerId: string;

function png(width = 500, height = 300) {
  const file = Buffer.alloc(40);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]).copy(file);
  file.writeUInt32BE(width, 16);
  file.writeUInt32BE(height, 20);
  return `data:image/png;base64,${file.toString('base64')}`;
}

const newCode = () => randomUUID().replaceAll('-', '');
const as = (code?: string) => (code ? { authorization: `Bearer ${code}` } : {});
const keep = (code: string, fish = {}) =>
  app.inject({
    method: 'PUT',
    url: '/api/waiting-fish',
    headers: as(code),
    payload: { name: 'Ruby', size: 1, headDirection: 'left', image: png(), ...fish },
  });
const look = async (code?: string) =>
  (await app.inject({ url: '/api/waiting-fish', headers: as(code) })).json();
const settle = (payload: { id?: string }, code?: string) =>
  app.inject({ method: 'POST', url: '/api/waiting-fish/settle', headers: as(code), payload });

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(waitingFishRoutes);
});
beforeEach(async () => {
  const create = () =>
    prisma.user.create({ data: { email: `waiting-${randomUUID()}@example.test` } });
  userId = (await create()).id;
  strangerId = (await create()).id;
  mocks.user.mockResolvedValue({ id: userId });
});
afterEach(async () => {
  await prisma.waitingFish.deleteMany();
  await prisma.user.deleteMany({ where: { id: { in: [userId, strangerId] } } });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('a fish made before signing up', () => {
  it('waits for the account that confirmed the email, and nobody else', async () => {
    const code = newCode();
    expect((await keep(code)).statusCode).toBe(204);
    expect(await look()).toEqual({ settled: false, fish: null });

    await claimWaitingFish(code, userId);
    expect((await look()).fish).toMatchObject({
      name: 'Ruby',
      headDirection: 'left',
      image: png(),
    });

    // The link opened again by someone else changes nothing.
    await claimWaitingFish(code, strangerId);
    mocks.user.mockResolvedValue({ id: strangerId });
    expect((await look()).fish).toBeNull();
    mocks.user.mockResolvedValue(null);
    expect((await app.inject({ url: '/api/waiting-fish' })).statusCode).toBe(401);
  });

  it('is kept once, however often it is sent', async () => {
    const code = newCode();
    await Promise.all([keep(code), keep(code), keep(code)]);
    await keep(code);
    expect(await prisma.waitingFish.count()).toBe(1);
  });

  it('is not offered again by the first device after it moved in on another one', async () => {
    const code = newCode();
    await keep(code);
    await claimWaitingFish(code, userId);
    const { fish, settled } = await look(code);
    expect(settled).toBe(false);

    expect((await settle({ id: fish.id })).statusCode).toBe(204);
    expect(await look(code)).toEqual({ settled: true, fish: null });
    // The drawing itself is gone.
    expect(await prisma.waitingFish.findFirst()).toMatchObject({ image: null, name: null });
    // Signing up again with the same fish does not bring it back.
    await keep(code);
    await claimWaitingFish(code, userId);
    expect(await look(code)).toEqual({ settled: true, fish: null });
  });

  it('can be settled with its code, but not by a stranger once it has an owner', async () => {
    const code = newCode();
    await keep(code);
    await claimWaitingFish(code, userId);
    const { fish } = await look();
    mocks.user.mockResolvedValue({ id: strangerId });
    await settle({ id: fish.id });
    await settle({}, code);
    mocks.user.mockResolvedValue({ id: userId });
    expect((await look(code)).settled).toBe(false);
    await settle({}, code);
    expect(await look(code)).toEqual({ settled: true, fish: null });
  });

  it('refuses what is not a small drawing', async () => {
    expect((await keep('short')).statusCode).toBe(400);
    expect((await keep(newCode(), { image: png(5000, 300) })).statusCode).toBe(400);
    expect((await keep(newCode(), { image: 'https://example.test/a.png' })).statusCode).toBe(400);
    expect(await prisma.waitingFish.count()).toBe(0);
  });

  it('is deleted when nobody comes for it, or with the account', async () => {
    await keep(newCode());
    const code = newCode();
    await keep(code);
    await claimWaitingFish(code, userId);
    expect(await removeExpiredWaitingFish(Date.now() + 8 * 24 * 60 * 60 * 1000)).toBe(1);
    await prisma.user.delete({ where: { id: userId } });
    expect(await prisma.waitingFish.count()).toBe(0);
  });
});
