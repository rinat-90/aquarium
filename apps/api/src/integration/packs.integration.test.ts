import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ changed: vi.fn() }));
vi.mock('../lib/mailer.js', () => ({ sendEmail: async () => undefined }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: mocks.changed,
  disconnectGuests: vi.fn(),
}));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Pack integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const { aquariumRoutes } = await import('../routes/aquariums.js');
const { fishRoutes } = await import('../routes/fish.js');
const { packRoutes } = await import('../routes/packs.js');

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const PASSWORD = 'SecureTestPassword123!';
const emails: string[] = [];
const app = Fastify();

const LOOK = {
  background: 'ocean',
  substrate: 'sand',
  decorations: [],
  lighting: 'sunny',
  bubbles: 'some',
};
const statue = (id: string) => ({
  id,
  assetId: 'statue',
  x: 0.5,
  depth: 0.5,
  scale: 1,
  rotation: 0,
});

/** Signs up and in. The person who runs the site is the only one who sees packs. */
async function person({ runsSite = true } = {}) {
  const email = `packs-${randomUUID()}@example.test`;
  emails.push(email);
  if (runsSite) vi.stubEnv('OWNER_EMAIL', email);
  const authRequest = (path: string, body: object) =>
    auth.handler(
      new Request(new URL(`/api/auth/${path}`, baseURL), {
        method: 'POST',
        headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
  await authRequest('sign-up/email', { email, password: PASSWORD, name: 'Parent' });
  const { id } = await prisma.user.update({ where: { email }, data: { emailVerified: true } });
  const signedIn = await authRequest('sign-in/email', { email, password: PASSWORD });
  const cookie = signedIn.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .join('; ');
  const send = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, payload });
  const tank = async (appearance: object = LOOK) =>
    (await prisma.aquarium.create({ data: { ownerId: id, appearance } })).id;
  return {
    id,
    send,
    tank,
    access: async () => (await send('GET', '/api/packs')).json(),
    get: async (pack: string, password?: string) =>
      (await send('POST', `/api/packs/${pack}`, { password })).statusCode,
    save: async (aquarium: string, appearance: object) =>
      (await send('PATCH', `/aquariums/${aquarium}`, { appearance: { ...LOOK, ...appearance } }))
        .statusCode,
  };
}

beforeAll(async () => {
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(aquariumRoutes);
  await app.register(fishRoutes);
  await app.register(packRoutes);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  mocks.changed.mockClear();
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('packs', () => {
  it('changes nothing for families: they see no packs and everything is free', async () => {
    const family = await person({ runsSite: false });
    const tank = await family.tank();

    expect(await family.access()).toEqual({ open: false, owned: [], proof: 'nothing' });
    expect(await family.get('lost-worlds', PASSWORD)).toBe(404);
    expect(await family.save(tank, { themeId: 'sunken-city' })).toBe(200);
    const fish = await family.send('POST', '/fish', { name: 'Ink', species: 'octopus' });
    expect(fish.statusCode).toBe(201);
  });

  it('saves pack themes, decorations and animals only after getting the pack', async () => {
    const owner = await person();
    const tank = await owner.tank();
    const theme = { themeId: 'sunken-city' };
    const decoration = { themeId: 'sunny-reef', decorationInstances: [statue('new')] };
    const octopus = { name: 'Ink', species: 'octopus' };

    const refused = await owner.send('PATCH', `/aquariums/${tank}`, {
      appearance: { ...LOOK, ...theme },
    });
    expect([refused.statusCode, refused.json().error]).toEqual([
      403,
      'This needs the Lost Worlds pack.',
    ]);
    expect(await owner.save(tank, decoration)).toBe(403);
    expect((await owner.send('POST', '/fish', octopus)).statusCode).toBe(403);
    // A free fish cannot turn into a paid one either.
    const plain = (await owner.send('POST', '/fish', { name: 'Pip' })).json();
    expect((await owner.send('PATCH', `/fish/${plain.id}`, octopus)).statusCode).toBe(403);
    expect((await owner.send('POST', '/fish', { name: 'A', species: 'drawn' })).statusCode).toBe(
      201,
    );

    expect(await owner.get('lost-worlds', PASSWORD)).toBe(204);
    expect(await owner.access()).toMatchObject({ open: true, owned: ['lost-worlds'] });
    expect(await owner.save(tank, theme)).toBe(200);
    expect(await owner.save(tank, decoration)).toBe(200);
    expect((await owner.send('POST', '/fish', octopus)).statusCode).toBe(201);
    // The other packs are still locked.
    expect(await owner.save(tank, { themeId: 'reef-cave' })).toBe(403);
  });

  it('keeps what was in an aquarium before', async () => {
    const owner = await person();
    const before = { themeId: 'sunken-city', decorationInstances: [statue('old')] };
    const tank = await owner.tank({ ...LOOK, ...before });

    const moved = { ...before, bubbles: 'lots', decorationInstances: [{ ...statue('old'), x: 1 }] };
    expect(await owner.save(tank, moved)).toBe(200);
    expect(
      await owner.save(tank, { ...before, decorationInstances: [statue('old'), statue('new')] }),
    ).toBe(403);
  });

  it('asks for the password every time', async () => {
    const owner = await person();
    expect((await owner.access()).proof).toBe('password');
    expect(await owner.get('night-glow')).toBe(403);
    expect(await owner.get('night-glow', 'wrong')).toBe(403);
    expect(await owner.get('night-glow', PASSWORD)).toBe(204);
    expect(await owner.get('big-reef')).toBe(403);
    expect(await owner.get('no-such-pack', PASSWORD)).toBe(400);
    expect((await owner.access()).owned).toEqual(['night-glow']);
  });

  it('wants a new Google sign-in for each pack when there is no password', async () => {
    const owner = await person();
    await prisma.account.updateMany({ where: { userId: owner.id }, data: { password: null } });
    const signedInAt = (createdAt: Date) =>
      prisma.session.updateMany({ where: { userId: owner.id }, data: { createdAt } });

    await signedInAt(new Date(Date.now() - 6 * 60_000));
    expect((await owner.access()).proof).toBe('sign-in');
    expect(await owner.get('night-glow')).toBe(403);

    await signedInAt(new Date(Date.now() - 1000));
    expect((await owner.access()).proof).toBe('nothing');
    expect(await owner.get('night-glow')).toBe(204);
    expect(await owner.get('big-reef')).toBe(403);
  });

  it('takes a pack back: the theme goes, animals and decorations stay', async () => {
    const owner = await person();
    await owner.get('lost-worlds', PASSWORD);
    const themed = await owner.tank({
      ...LOOK,
      themeId: 'sunken-ruins',
      decorationInstances: [statue('mine')],
    });
    const other = await owner.tank({ ...LOOK, themeId: 'reef-cave' });
    await owner.send('POST', '/fish', { name: 'Ink', species: 'octopus', aquariumId: themed });
    mocks.changed.mockClear();

    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(204);

    const look = async (id: string) =>
      (await prisma.aquarium.findUniqueOrThrow({ where: { id } })).appearance;
    expect(await look(themed)).toMatchObject({
      themeId: 'sunken-ship',
      decorationInstances: [statue('mine')],
    });
    expect(await look(other)).toMatchObject({ themeId: 'reef-cave' });
    expect(await prisma.fish.count({ where: { aquariumId: themed, species: 'octopus' } })).toBe(1);
    expect(mocks.changed.mock.calls).toEqual([[themed]]);
    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(404);
  });

  it('disappears together with the account', async () => {
    const owner = await person();
    await owner.get('lost-worlds', PASSWORD);
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.packOwnership.count({ where: { userId: owner.id } })).toBe(0);
  });
});
