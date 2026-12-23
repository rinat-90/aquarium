import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn(), notify: vi.fn(), disconnect: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: mocks.notify,
  disconnectGuests: mocks.disconnect,
}));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Guest integration tests require the aquarium_test database');
}

const storage = await mkdtemp(join(tmpdir(), 'guest-drawings-'));
process.env.STORAGE_DIR = storage;

const { prisma } = await import('@aquarium/database');
const { aquariumRoutes } = await import('../routes/aquariums.js');
const { guestRoutes } = await import('../routes/guests.js');

let app: ReturnType<typeof Fastify>;
let ownerId: string;
let home: string;
let other: string;

function png(width = 500, height = 300) {
  const file = Buffer.alloc(40);
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10, 0, 0, 0, 13, 73, 72, 68, 82]).copy(file);
  file.writeUInt32BE(width, 16);
  file.writeUInt32BE(height, 20);
  return file;
}

const setGuests = (open: boolean, id = home) =>
  app.inject({ method: 'PUT', url: `/aquariums/${id}/guests`, payload: { open } });
const letGuestsIn = async () => (await setGuests(true)).json().guestCode as string;
const as = (code: string) => ({ authorization: `Bearer ${code}` });
const look = (code: string, headers = {}) =>
  app.inject({ url: '/api/guest/aquarium', headers: { ...as(code), ...headers } });

async function addFish(code: string, fields: Record<string, string> = {}, drawing = png()) {
  const form = new FormData();
  for (const [name, value] of Object.entries({ name: 'Bubbles', size: '1', ...fields })) {
    form.append(name, value);
  }
  form.append('texture', new Blob([drawing], { type: 'image/png' }), 'fish.png');
  const request = new Request('http://localhost', { method: 'POST', body: form });
  return app.inject({
    method: 'POST',
    url: '/api/guest/fish',
    headers: { ...as(code), 'content-type': request.headers.get('content-type')! },
    payload: Buffer.from(await request.arrayBuffer()),
  });
}

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(multipart);
  await app.register(aquariumRoutes);
  await app.register(guestRoutes);
});

beforeEach(async () => {
  vi.clearAllMocks();
  const user = await prisma.user.create({ data: { email: `guests-${randomUUID()}@example.test` } });
  ownerId = user.id;
  mocks.user.mockResolvedValue(user);
  home = (await prisma.aquarium.create({ data: { ownerId, name: 'Party', isDefault: true } })).id;
  other = (await prisma.aquarium.create({ data: { ownerId } })).id;
});

afterEach(() => prisma.user.delete({ where: { id: ownerId } }));

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
  await rm(storage, { recursive: true });
});

describe('letting guests in', () => {
  it('is off until the owner opens it, and keeps one code while open', async () => {
    expect((await prisma.aquarium.findUniqueOrThrow({ where: { id: home } })).guestCode).toBeNull();
    const code = await letGuestsIn();
    expect(await letGuestsIn()).toBe(code);
    expect((await look(code)).statusCode).toBe(200);
  });

  it('sends guests away when closed, and never accepts the old code again', async () => {
    const old = await letGuestsIn();
    expect((await setGuests(false)).json()).toEqual({ guestCode: null });
    expect(mocks.disconnect).toHaveBeenCalledWith(home);
    expect((await look(old)).statusCode).toBe(404);
    expect(await letGuestsIn()).not.toBe(old);
    expect((await look(old)).statusCode).toBe(404);
    expect((await addFish(old)).statusCode).toBe(404);
  });

  it('only listens to the owner', async () => {
    const stranger = await prisma.user.create({ data: { email: `${randomUUID()}@example.test` } });
    mocks.user.mockResolvedValue(stranger);
    expect((await setGuests(true)).statusCode).toBe(404);
    mocks.user.mockResolvedValue(null);
    expect((await setGuests(true)).statusCode).toBe(401);
    await prisma.user.delete({ where: { id: stranger.id } });
  });

  it.each(['', 'short', 'x'.repeat(16), 'null'])('refuses the code %j', async (code) => {
    expect((await look(code)).statusCode).toBe(404);
  });
});

describe('what a guest sees', () => {
  it('follows evening mode, which the owner saves without touching the rest', async () => {
    const code = await letGuestsIn();
    const save = (payload: object) =>
      app.inject({ method: 'PATCH', url: `/aquariums/${home}`, payload });
    expect((await look(code)).json().eveningMode).toBe(false);

    expect((await save({ eveningMode: true })).statusCode).toBe(200);
    expect(mocks.notify).toHaveBeenCalledWith(home);
    expect((await look(code)).json()).toMatchObject({ name: 'Party', eveningMode: true });

    expect((await save({ eveningMode: 'yes' })).statusCode).toBe(400);
    expect((await save({})).statusCode).toBe(400);
  });

  it('shows this aquarium only, without the owner', async () => {
    const code = await letGuestsIn();
    await prisma.fish.createMany({
      data: [
        { name: 'Here', ownerId, aquariumId: home },
        { name: 'Elsewhere', ownerId, aquariumId: other },
      ],
    });
    const response = await look(code);
    expect(response.json()).toMatchObject({ id: home, name: 'Party', isOwner: false });
    expect(response.json().fish.map((fish: { name: string }) => fish.name)).toEqual(['Here']);
    expect(response.body).not.toContain(ownerId);
  });

  it('recognizes the owner and nobody else', async () => {
    const code = await letGuestsIn();
    expect((await look(code, { cookie: 'session' })).json().isOwner).toBe(true);
    mocks.user.mockResolvedValue({ id: 'someone-else' });
    expect((await look(code, { cookie: 'session' })).json().isOwner).toBe(false);
  });

  it('hands out drawings from this aquarium only', async () => {
    const code = await letGuestsIn();
    const { id } = (await addFish(code)).json();
    const url = `/api/guest/fish/${id}/texture`;
    const drawing = await app.inject({ url, headers: as(code) });
    expect(drawing.rawPayload.equals(png())).toBe(true);
    await prisma.fish.update({ where: { id }, data: { aquariumId: other } });
    expect((await app.inject({ url, headers: as(code) })).statusCode).toBe(404);
  });
});

describe('a fish from a guest', () => {
  it('joins the aquarium, marked as a guest fish', async () => {
    const code = await letGuestsIn();
    mocks.notify.mockClear();
    const response = await addFish(code, { headDirection: 'left', size: '1.2' });
    expect(response.statusCode).toBe(201);
    expect(await prisma.fish.findFirstOrThrow({ where: { aquariumId: home } })).toMatchObject({
      name: 'Bubbles',
      species: 'drawn',
      size: 1.2,
      headDirection: 'left',
      fromGuest: true,
      ownerId,
    });
    expect(mocks.notify).toHaveBeenCalledWith(home);
  });

  it('can say who drew it, which other guests do not see', async () => {
    const code = await letGuestsIn();
    expect((await addFish(code, { artist: ' Anya ' })).statusCode).toBe(201);
    expect((await addFish(code, { artist: ' ' })).statusCode).toBe(201);
    expect((await addFish(code, { artist: 'x'.repeat(31) })).statusCode).toBe(400);
    const artists = await prisma.fish.findMany({
      where: { ownerId },
      orderBy: { createdAt: 'asc' },
      select: { artist: true },
    });
    expect(artists).toEqual([{ artist: 'Anya' }, { artist: null }]);
    expect((await look(code)).body).not.toContain('Anya');
  });

  it('cannot be huge, nameless or something other than a small picture', async () => {
    const code = await letGuestsIn();
    expect((await addFish(code, { size: '5' })).statusCode).toBe(400);
    expect((await addFish(code, { name: ' ' })).statusCode).toBe(400);
    expect((await addFish(code, {}, Buffer.from('<svg/>'))).statusCode).toBe(400);
    expect((await addFish(code, {}, png(30_000, 30_000))).statusCode).toBe(400);
    expect(await prisma.fish.count({ where: { ownerId } })).toBe(0);
  });

  it('gives the last space to one of several guests and keeps no spare drawings', async () => {
    const code = await letGuestsIn();
    await prisma.fish.createMany({
      data: Array.from({ length: 29 }, (_, i) => ({ name: `F${i}`, ownerId, aquariumId: home })),
    });
    const before = (await readdir(storage)).length;
    const codes = (await Promise.all([1, 2, 3, 4].map(() => addFish(code)))).map(
      (response) => response.statusCode,
    );
    expect(codes.sort()).toEqual([201, 409, 409, 409]);
    expect((await readdir(storage)).length).toBe(before + 1);
  });
});
