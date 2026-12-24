import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ changed: vi.fn(), disconnect: vi.fn() }));
vi.mock('../lib/mailer.js', () => ({ sendEmail: async () => undefined }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: mocks.changed,
  disconnectAccount: mocks.disconnect,
}));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Admin integration tests require the aquarium_test database');
}

const storage = await mkdtemp(join(tmpdir(), 'admin-drawings-'));
process.env.STORAGE_DIR = storage;

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const { adminRoutes } = await import('../routes/admin.js');
const { shareRoutes } = await import('../routes/share.js');
const { findGuestAquarium, newGuestCode } = await import('../services/guest.service.js');
const { FakeStripe } = await import('./fake-stripe.js');

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const PASSWORD = 'SecureTestPassword123!';
const PNG = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);
const emails: string[] = [];
type Method = 'GET' | 'POST' | 'DELETE';

const app = Fastify();

const authRequest = (path: string, body: object) =>
  auth.handler(
    new Request(new URL(`/api/auth/${path}`, baseURL), {
      method: 'POST',
      headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    }),
  );
const signIn = (email: string) => authRequest('sign-in/email', { email, password: PASSWORD });

async function person(name = 'Parent') {
  const email = `admin-${randomUUID()}@example.test`;
  emails.push(email);
  await authRequest('sign-up/email', { email, password: PASSWORD, name });
  const { id } = await prisma.user.update({ where: { email }, data: { emailVerified: true } });
  const cookie = (await signIn(email)).headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .join('; ');
  const send = (method: Method, url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, payload });
  return { id, email, send };
}

/** A family with an aquarium, a TV and a shared drawing in it. */
async function family(name?: string) {
  const { id: ownerId, email, send } = await person(name);
  const guestCode = newGuestCode();
  const shareCode = newGuestCode();
  const paintKey = `${randomUUID()}.png`;
  await writeFile(join(storage, paintKey), PNG);
  const aquarium = await prisma.aquarium.create({
    data: { ownerId, name: 'Reef', guestCode, lastUsedAt: new Date() },
  });
  const fish = await prisma.fish.create({
    data: {
      name: 'Bubbles',
      species: 'drawn',
      ownerId,
      aquariumId: aquarium.id,
      paintKey,
      shareCode,
    },
  });
  const display = await prisma.tvDisplaySession.create({
    data: {
      tokenHash: randomUUID(),
      aquariumId: aquarium.id,
      ownerId,
      expiresAt: new Date(Date.now() + 60_000),
    },
  });
  return { id: ownerId, email, send, aquarium, fish, display, guestCode, shareCode };
}

let owner: Awaited<ReturnType<typeof person>>;

/** Every admin address there is, so that a new one cannot be forgotten in the test. */
const adminAddresses: { method: Method; address: string }[] = [];

beforeAll(async () => {
  app.addHook('onRoute', ({ method, url: address }) => {
    if (method === 'GET' || method === 'POST' || method === 'DELETE') {
      if (address.startsWith('/api/admin/'))
        adminAddresses.push({ method: method as Method, address });
    }
  });
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(adminRoutes);
  await app.register(shareRoutes);
});
beforeEach(async () => {
  owner = await person('Owner');
  vi.stubEnv('OWNER_EMAIL', owner.email);
});
afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
});
afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
  await rm(storage, { recursive: true });
});

describe('who may use the admin area', () => {
  it('does not exist for a family, for nobody, or with an unconfirmed address', async () => {
    const mia = await family();
    expect(adminAddresses.length).toBeGreaterThan(10);
    for (const { method, address } of adminAddresses) {
      const url = address.replace(':id', address.includes('/fish/') ? mia.fish.id : owner.id);
      const payload = method === 'POST' ? { password: PASSWORD } : undefined;
      expect((await mia.send(method, url, payload)).statusCode, url).toBe(404);
      expect((await app.inject({ method, url, payload })).statusCode, url).toBe(404);
    }
    await prisma.user.update({ where: { id: owner.id }, data: { emailVerified: false } });
    expect((await owner.send('GET', '/api/admin/shared-fish')).statusCode).toBe(404);
    expect(await prisma.fish.count({ where: { id: mia.fish.id } })).toBe(1);
  });
});

describe('families', () => {
  it('are found by a part of the name or the address, in any case', async () => {
    const word = randomUUID().slice(0, 8);
    const mia = await family(`Mia ${word}`);
    const find = async (search: string) =>
      (await owner.send('POST', '/api/admin/families', { search })).json();

    expect(await find(`MIA ${word}`)).toMatchObject({
      total: 1,
      items: [{ id: mia.id, email: mia.email, fishCount: 1, aquariumCount: 1, blockedAt: null }],
    });
    expect((await find(mia.email.toUpperCase())).items[0].lastUsedAt).not.toBeNull();
    // A percent sign is a letter like any other here.
    expect((await find(`${word}%`)).total).toBe(0);
    expect(JSON.stringify(await find(word))).not.toMatch(/Bubbles|password/i);
  });

  it('show the account, and the fish only when asked', async () => {
    const mia = await family();
    const details = await owner.send('GET', `/api/admin/families/${mia.id}`);
    expect(details.json()).toMatchObject({
      isYou: false,
      signsInWith: ['credential'],
      purchases: [],
    });
    expect(details.body).not.toContain('Bubbles');
    expect(details.headers['cache-control']).toBe('private, no-store');
    expect((await owner.send('GET', `/api/admin/families/${owner.id}`)).json().isYou).toBe(true);
    expect((await owner.send('GET', '/api/admin/families/nobody')).statusCode).toBe(404);

    const fish = (await owner.send('GET', `/api/admin/families/${mia.id}/fish`)).json();
    expect(fish).toMatchObject([{ name: 'Bubbles', aquariumName: 'Reef' }]);
    const drawing = await owner.send('GET', `/api/admin/fish/${mia.fish.id}/texture`);
    expect([drawing.statusCode, drawing.headers['cache-control']]).toEqual([
      200,
      'private, no-store',
    ]);
  });

  it('stay out while blocked, lose nothing, and come back', async () => {
    const mia = await family();
    const other = await family();
    const shared = async (code: string) => (await app.inject(`/api/shared/${code}`)).statusCode;

    expect((await owner.send('POST', `/api/admin/families/${mia.id}/block`)).statusCode).toBe(204);
    expect(mocks.disconnect).toHaveBeenCalledWith({
      userId: mia.id,
      aquariumIds: [mia.aquarium.id],
      displaySessionIds: [mia.display.id],
    });
    expect(await prisma.session.count({ where: { userId: mia.id } })).toBe(0);
    expect(await prisma.tvDisplaySession.count({ where: { ownerId: mia.id } })).toBe(0);
    const refused = await signIn(mia.email);
    expect([refused.status, (await refused.json()).code]).toEqual([403, 'ACCOUNT_BLOCKED']);
    expect(await prisma.session.count({ where: { userId: mia.id } })).toBe(0);
    expect([await shared(mia.shareCode), await findGuestAquarium(mia.guestCode)]).toEqual([
      404,
      null,
    ]);
    expect([await shared(other.shareCode), (await signIn(other.email)).status]).toEqual([200, 200]);

    expect((await owner.send('POST', `/api/admin/families/${mia.id}/unblock`)).statusCode).toBe(
      204,
    );
    expect((await signIn(mia.email)).status).toBe(200);
    expect(await shared(mia.shareCode)).toBe(200);
    expect(await findGuestAquarium(mia.guestCode)).toMatchObject({ id: mia.aquarium.id });
  });

  it('are deleted only with the password of the owner of the site', async () => {
    const mia = await family();
    const remove = async (id: string, password?: string) =>
      (await owner.send('POST', `/api/admin/families/${id}/delete`, { password })).statusCode;

    expect(await remove(mia.id)).toBe(403);
    expect(await remove(mia.id, 'wrong')).toBe(403);
    expect(await prisma.user.count({ where: { id: mia.id } })).toBe(1);
    expect(await remove(mia.id, PASSWORD)).toBe(204);
    expect(await prisma.user.count({ where: { id: mia.id } })).toBe(0);
    expect(await readdir(storage)).not.toContain(mia.fish.paintKey);
    expect(await remove(mia.id, PASSWORD)).toBe(404);
  });

  it('do not include yourself', async () => {
    const own = `/api/admin/families/${owner.id}`;
    expect((await owner.send('POST', `${own}/block`)).statusCode).toBe(409);
    expect((await owner.send('POST', `${own}/delete`, { password: PASSWORD })).statusCode).toBe(
      409,
    );
    expect((await owner.send('GET', own)).statusCode).toBe(200);
  });

  it('need a new sign-in when the owner has no password', async () => {
    const mia = await family();
    await prisma.account.updateMany({ where: { userId: owner.id }, data: { password: null } });
    const remove = async () =>
      (await owner.send('POST', `/api/admin/families/${mia.id}/delete`, {})).statusCode;
    const anHourAgo = new Date(Date.now() - 60 * 60_000);
    await prisma.session.updateMany({
      where: { userId: owner.id },
      data: { createdAt: anHourAgo },
    });
    expect(await remove()).toBe(403);
    await prisma.session.updateMany({
      where: { userId: owner.id },
      data: { createdAt: new Date() },
    });
    expect(await remove()).toBe(204);
  });
});

describe('fish', () => {
  it('that are shared are listed, and a link can be ended without losing the fish', async () => {
    const mia = await family();
    const listed = async () =>
      (await owner.send('GET', '/api/admin/shared-fish'))
        .json()
        .items.some((item: { id: string; owner: { id: string } }) => item.owner.id === mia.id);

    expect(await listed()).toBe(true);
    const ended = await owner.send('DELETE', `/api/admin/fish/${mia.fish.id}/share`);
    expect(ended.statusCode).toBe(204);
    expect(await listed()).toBe(false);
    expect((await app.inject(`/api/shared/${mia.shareCode}`)).statusCode).toBe(404);
    expect(await prisma.fish.count({ where: { id: mia.fish.id } })).toBe(1);
  });

  it('are deleted with their drawing, and the aquarium shows it', async () => {
    const mia = await family();
    const remove = async () =>
      (await owner.send('DELETE', `/api/admin/fish/${mia.fish.id}`)).statusCode;
    expect(await remove()).toBe(204);
    expect(await readdir(storage)).not.toContain(mia.fish.paintKey);
    expect(mocks.changed).toHaveBeenCalledWith(mia.aquarium.id);
    expect(await remove()).toBe(404);
  });
});

describe('payments', () => {
  async function pay(userId: string, createdAt = new Date()) {
    const id = `cs_test_${randomUUID().replaceAll('-', '')}`;
    await prisma.packOwnership.create({ data: { userId, packId: 'big-reef' } });
    return prisma.packPurchase.create({
      data: {
        id,
        userId,
        packId: 'big-reef',
        packName: 'Big Reef',
        amount: 499,
        paymentId: `pi_${id}`,
        createdAt,
      },
    });
  }
  const refund = async (id: string) =>
    (await owner.send('POST', `/api/admin/purchases/${id}/refund`)).statusCode;

  it('are sent back once, together with the pack', async () => {
    const refunds: string[] = [];
    vi.stubGlobal('fetch', async (_url: string, init: RequestInit) => {
      refunds.push(String(init.body));
      return Response.json({ id: 're_1', object: 'refund', status: 'succeeded' });
    });
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', new FakeStripe().webhookSecret);
    const mia = await family();
    const purchase = await pay(mia.id);
    const mine = async () =>
      (await owner.send('GET', '/api/admin/purchases'))
        .json()
        .items.find((item: { id: string }) => item.id === purchase.id);

    expect(await mine()).toMatchObject({
      canRefund: true,
      refundedAt: null,
      user: { email: mia.email },
    });
    expect(await refund(purchase.id)).toBe(204);
    expect(refunds).toEqual([`payment_intent=${purchase.paymentId}`]);
    expect(await prisma.packOwnership.count({ where: { userId: mia.id } })).toBe(0);
    expect(await mine()).toMatchObject({ canRefund: false });
    expect(await refund(purchase.id)).toBe(409);
    expect(refunds).toHaveLength(1);
    expect(await refund('cs_unknown')).toBe(404);
  });

  it('stay as they are after 14 days, or while payments are off', async () => {
    const mia = await family();
    const old = await pay(mia.id, new Date(Date.now() - 15 * 24 * 60 * 60_000));
    expect(await refund(old.id)).toBe(409);
    vi.stubEnv('STRIPE_SECRET_KEY', 'sk_test_fake');
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', 'whsec_fake');
    expect(await refund(old.id)).toBe(409);
    expect(await prisma.packOwnership.count({ where: { userId: mia.id } })).toBe(1);
  });
});
