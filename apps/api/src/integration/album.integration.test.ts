import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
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
  throw new Error('Album integration tests require the aquarium_test database');
}

const storage = await mkdtemp(join(tmpdir(), 'album-drawings-'));
process.env.STORAGE_DIR = storage;

const { prisma } = await import('@aquarium/database');
const { aquariumRoutes } = await import('../routes/aquariums.js');
const { fishRoutes } = await import('../routes/fish.js');
const { fishTextureRoutes } = await import('../routes/fish-textures.js');

let app: ReturnType<typeof Fastify>;
let ownerId: string;
let home: string;
let other: string;

async function drawFish(data: { fromGuest?: boolean; size?: number } = {}) {
  const paintKey = `${randomUUID()}.png`;
  await writeFile(join(storage, paintKey), 'a drawing');
  return prisma.fish.create({
    data: { name: 'Bubbles', species: 'drawn', paintKey, ownerId, aquariumId: home, ...data },
  });
}

const send = (method: 'GET' | 'DELETE', url: string) => app.inject({ method, url });
const album = async () =>
  (await send('GET', '/fish')).json() as { id: string; aquariumId: string | null }[];
const swimming = async (id: string) =>
  ((await send('GET', `/aquariums/${id}`)).json().fish as { id: string }[]).map((fish) => fish.id);

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(aquariumRoutes);
  await app.register(fishRoutes);
  await app.register(fishTextureRoutes);
});

beforeEach(async () => {
  const user = await prisma.user.create({ data: { email: `album-${randomUUID()}@example.test` } });
  ownerId = user.id;
  mocks.user.mockResolvedValue(user);
  home = (await prisma.aquarium.create({ data: { ownerId, isDefault: true } })).id;
  other = (await prisma.aquarium.create({ data: { ownerId } })).id;
});

afterEach(() => prisma.user.delete({ where: { id: ownerId } }));

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
  await rm(storage, { recursive: true });
});

describe('the album', () => {
  it.each([
    ['its fish is released', (fish: string) => `/fish/${fish}`],
    ['all fish are released', () => `/aquariums/${home}/fish`],
    ['the aquarium is deleted', () => `/aquariums/${home}/permanent`],
  ])('keeps a drawing after %s', async (_name, url) => {
    const mine = await drawFish();
    const { statusCode } = await send('DELETE', url(mine.id));

    expect(statusCode).toBe(204);
    expect(await album()).toMatchObject([{ id: mine.id, aquariumId: null }]);
    expect((await send('GET', `/fish/${mine.id}/texture`)).body).toBe('a drawing');
  });

  it('keeps a guest’s drawing too', async () => {
    const fish = await drawFish({ fromGuest: true });
    await send('DELETE', `/fish/${fish.id}`);
    expect(await album()).toMatchObject([{ id: fish.id, fromGuest: true }]);
  });

  it('stays safe when the same release is sent twice', async () => {
    const fish = await drawFish();
    await send('DELETE', `/fish/${fish.id}`);
    expect((await send('DELETE', `/fish/${fish.id}`)).statusCode).toBe(204);
    expect(await album()).toHaveLength(1);
  });

  it('brings a fish back, if there is room', async () => {
    const fish = await drawFish({ size: 2.5 });
    await send('DELETE', `/fish/${fish.id}`);
    expect(await swimming(home)).toEqual([]);

    const putIn = () =>
      app.inject({ method: 'PATCH', url: `/fish/${fish.id}`, payload: { aquariumId: other } });

    const big = await prisma.fish.create({
      data: { name: 'Whale', size: 5, ownerId, aquariumId: other },
    });
    expect((await putIn()).statusCode).toBe(409);

    await send('DELETE', `/fish/${big.id}`);
    expect((await putIn()).statusCode).toBe(200);
    expect(await swimming(other)).toEqual([fish.id]);
  });

  it('deletes for good only when asked to, with the drawing', async () => {
    const fish = await drawFish();
    await send('DELETE', `/fish/${fish.id}`);
    expect(await readdir(storage)).toContain(fish.paintKey);

    expect((await send('DELETE', `/fish/${fish.id}/permanent`)).statusCode).toBe(204);
    expect(await album()).toEqual([]);
    expect(await readdir(storage)).not.toContain(fish.paintKey);
  });

  it('does not keep a drawn fish whose drawing never arrived', async () => {
    const fish = await prisma.fish.create({
      data: { name: 'Empty', species: 'drawn', ownerId, aquariumId: home },
    });
    expect((await send('DELETE', `/fish/${fish.id}`)).statusCode).toBe(204);
    expect(await album()).toEqual([]);
  });
});
