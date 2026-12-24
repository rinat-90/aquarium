import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import sharp from 'sharp';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));
vi.mock('../realtime/socket.js', () => ({ notifyAquariumChanged: vi.fn() }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Share integration tests require the aquarium_test database');
}

const storage = await mkdtemp(join(tmpdir(), 'shared-fish-'));
process.env.STORAGE_DIR = storage;

const { prisma } = await import('@aquarium/database');
const { fishRoutes } = await import('../routes/fish.js');
const { fishTextureRoutes } = await import('../routes/fish-textures.js');
const { shareRoutes } = await import('../routes/share.js');

let app: ReturnType<typeof Fastify>;
let ownerId: string;
let fishId: string;
let picture: Buffer;

async function send(url: string, field: string, data: Buffer) {
  const form = new FormData();
  form.append(field, new Blob([new Uint8Array(data)], { type: 'image/png' }), 'file.png');
  const request = new Request('http://localhost', { method: 'POST', body: form });
  return app.inject({
    method: 'POST',
    url,
    headers: { 'content-type': request.headers.get('content-type')! },
    payload: Buffer.from(await request.arrayBuffer()),
  });
}
const share = (data = picture, id = fishId) => send(`/fish/${id}/share`, 'picture', data);
const code = async () => (await share()).json().shareCode as string;

beforeAll(async () => {
  picture = await sharp({
    create: { width: 1600, height: 900, channels: 3, background: '#1478a8' },
  })
    .png()
    .toBuffer();
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(multipart);
  await app.register(fishRoutes);
  await app.register(fishTextureRoutes);
  await app.register(shareRoutes);
});

beforeEach(async () => {
  const user = await prisma.user.create({ data: { email: `share-${randomUUID()}@example.test` } });
  ownerId = user.id;
  mocks.user.mockResolvedValue(user);
  const fish = await prisma.fish.create({
    data: { ownerId, name: 'Bubbles', species: 'drawn', artist: 'Anya' },
  });
  fishId = fish.id;
});

afterEach(() => prisma.user.delete({ where: { id: ownerId } }));

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
  await rm(storage, { recursive: true });
});

describe('sharing a fish', () => {
  it('shows strangers the fish, but not whose it is or who drew it', async () => {
    await send(`/fish/${fishId}/texture`, 'texture', picture);
    const link = await code();
    mocks.user.mockResolvedValue(null);

    const seen = await app.inject(`/api/shared/${link}`);
    expect(seen.json()).toMatchObject({ name: 'Bubbles', species: 'drawn' });
    expect(seen.body).not.toMatch(/Anya|artist|owner|aquarium|"id"/);
    expect(seen.body).not.toContain(fishId);
    expect((await app.inject(`/api/shared/${link}/texture`)).statusCode).toBe(200);
  });

  it('keeps the link when shared again, and only the newest picture', async () => {
    const before = (await readdir(storage)).length;
    const [first, second] = await Promise.all([code(), code()]);
    expect(second).toBe(first);
    expect((await readdir(storage)).length).toBe(before + 1);

    const preview = await app.inject(`/api/shared/${first}/picture.jpg`);
    expect(preview.headers['content-type']).toBe('image/jpeg');
    const { width, height, format } = await sharp(preview.rawPayload).metadata();
    expect({ width, height, format }).toEqual({ width: 1200, height: 630, format: 'jpeg' });
  });

  it('ends the link for good when the owner stops sharing', async () => {
    const old = await code();
    const files = (await readdir(storage)).length;
    const stopped = await app.inject({ method: 'DELETE', url: `/fish/${fishId}/share` });
    expect(stopped.statusCode).toBe(204);
    for (const path of ['', '/texture', '/picture.jpg']) {
      expect((await app.inject(`/api/shared/${old}${path}`)).statusCode).toBe(404);
    }
    expect((await readdir(storage)).length).toBe(files - 1);
    expect(await code()).not.toBe(old);
  });

  it('goes away together with a deleted fish', async () => {
    const link = await code();
    const files = (await readdir(storage)).length;
    await app.inject({ method: 'DELETE', url: `/fish/${fishId}/permanent` });
    expect((await app.inject(`/api/shared/${link}`)).statusCode).toBe(404);
    expect((await readdir(storage)).length).toBe(files - 1);
  });

  it('only listens to the owner, and only takes pictures', async () => {
    expect((await share(Buffer.from('<script>'))).statusCode).toBe(400);
    const link = await code();

    const stranger = await prisma.user.create({ data: { email: `${randomUUID()}@example.test` } });
    mocks.user.mockResolvedValue(stranger);
    expect((await share()).statusCode).toBe(404);
    const stop = await app.inject({ method: 'DELETE', url: `/fish/${fishId}/share` });
    expect(stop.statusCode).toBe(404);
    expect((await app.inject(`/api/shared/${link}`)).statusCode).toBe(200);
    await prisma.user.delete({ where: { id: stranger.id } });

    mocks.user.mockResolvedValue(null);
    expect((await share()).statusCode).toBe(401);
  });
});
