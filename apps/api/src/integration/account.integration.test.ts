import { randomUUID } from 'node:crypto';
import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({
  sendEmail: vi.fn(async (_email: { to: string; subject: string }) => undefined),
  disconnectAccount: vi.fn(),
}));
vi.mock('../lib/mailer.js', () => ({ sendEmail: mocks.sendEmail }));
vi.mock('../realtime/socket.js', () => ({ disconnectAccount: mocks.disconnectAccount }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Account integration tests require the aquarium_test database');
}

const storage = await mkdtemp(join(tmpdir(), 'account-drawings-'));
process.env.STORAGE_DIR = storage;
process.env.GOOGLE_CLIENT_ID = 'test-client';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const { accountRoutes } = await import('../routes/account.js');

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const web = 'http://localhost:5173';
const PASSWORD = 'SecureTestPassword123!';
const emails: string[] = [];
let app: ReturnType<typeof Fastify>;

function newEmail() {
  const email = `account-${randomUUID()}@example.test`;
  emails.push(email);
  return email;
}

function authRequest(path: string, body?: unknown, cookie = '') {
  return auth.handler(
    new Request(new URL(`/api/auth/${path}`, baseURL), {
      method: body ? 'POST' : 'GET',
      headers: { origin: web, cookie, ...(body ? { 'content-type': 'application/json' } : {}) },
      body: body ? JSON.stringify(body) : undefined,
    }),
  );
}

const cookies = (response: Response) =>
  response.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .join('; ');

/** What Google answers when the person comes back from its page. */
function answerFromGoogle(profile: object) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const realFetch = globalThis.fetch;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = input instanceof Request ? input.url : String(input);
    if (!url.startsWith('https://oauth2.googleapis.com/token')) return realFetch(input, init);
    return Response.json({
      access_token: 'google-access-token',
      refresh_token: 'google-refresh-token',
      expires_in: 3600,
      scope: 'openid email profile',
      token_type: 'Bearer',
      id_token: `${part({ alg: 'RS256' })}.${part(profile)}.signature`,
    });
  });
}

async function signInWithGoogle(
  email: string,
  { sub = randomUUID() as string, verified = true } = {},
) {
  answerFromGoogle({
    sub,
    email,
    email_verified: verified,
    name: 'Google Parent',
    picture: 'https://example.test/me.jpg',
  });
  const start = await authRequest('sign-in/social', {
    provider: 'google',
    callbackURL: `${web}/tv/pair/abc`,
    errorCallbackURL: `${web}/login?redirect=%2Ftv%2Fpair%2Fabc`,
  });
  const { url } = (await start.json()) as { url: string };
  const state = new URL(url).searchParams.get('state')!;
  const back = await authRequest(
    `callback/google?code=code&state=${state}`,
    undefined,
    cookies(start),
  );
  return { url: new URL(url), location: back.headers.get('location'), cookie: cookies(back) };
}

async function signUp(email: string, confirmed = true) {
  await authRequest('sign-up/email', { email, password: PASSWORD, name: 'Parent' });
  if (!confirmed) return '';
  await prisma.user.update({ where: { email }, data: { emailVerified: true } });
  return cookies(await authRequest('sign-in/email', { email, password: PASSWORD }));
}

const findUser = (email: string) =>
  prisma.user.findUnique({ where: { email }, include: { accounts: true, sessions: true } });

const check = (cookie: string) =>
  app.inject({ method: 'GET', url: '/api/account/deletion', headers: { cookie } });
const remove = (cookie: string, payload: object = {}) =>
  app.inject({ method: 'POST', url: '/api/account/delete', headers: { cookie }, payload });

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(accountRoutes);
});

afterEach(async () => {
  vi.restoreAllMocks();
  mocks.sendEmail.mockClear();
  mocks.disconnectAccount.mockClear();
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
  await rm(storage, { recursive: true });
});

describe('Google sign-in', () => {
  it('creates an account that is ready to use, and keeps nothing it does not need', async () => {
    const email = newEmail();
    const { url, location, cookie } = await signInWithGoogle(email);

    expect(url.host).toBe('accounts.google.com');
    expect(url.searchParams.get('redirect_uri')).toBe(`${baseURL}/api/auth/callback/google`);
    expect(location).toBe(`${web}/tv/pair/abc`);
    expect(cookie).toContain('session_token=');
    expect(await findUser(email)).toMatchObject({
      name: 'Google Parent',
      emailVerified: true,
      image: null,
      accounts: [{ providerId: 'google', accessToken: null, refreshToken: null, idToken: null }],
    });
    expect(mocks.sendEmail.mock.calls.map(([sent]) => sent.subject)).toEqual([
      'Welcome to Drawarium! 🐠',
    ]);
  });

  it('opens the account that already has this email', async () => {
    const email = newEmail();
    await signUp(email);
    const before = await findUser(email);
    const sub = randomUUID();
    await signInWithGoogle(email, { sub });
    await signInWithGoogle(email, { sub });

    const after = await findUser(email);
    expect(after?.id).toBe(before?.id);
    expect(after?.accounts.map((account) => account.providerId).sort()).toEqual([
      'credential',
      'google',
    ]);
    expect(after?.accounts.some((account) => account.accessToken || account.idToken)).toBe(false);
    expect(await signInStatus(email)).toBe(200);
  });

  it('does not let a stranger who signed up with this email first keep a password', async () => {
    const email = newEmail();
    await signUp(email, false);
    const { location } = await signInWithGoogle(email);

    expect(location).toBe(`${web}/tv/pair/abc`);
    expect((await findUser(email))?.accounts).toMatchObject([{ providerId: 'google' }]);
    expect(await signInStatus(email)).toBe(401);
  });

  it('does not trust an address that Google has not confirmed', async () => {
    const email = newEmail();
    await signUp(email);
    const { location, cookie } = await signInWithGoogle(email, { verified: false });
    expect(location).toContain('/login?redirect=%2Ftv%2Fpair%2Fabc&error=account_not_linked');
    expect(cookie).not.toContain('session_token=');
  });

  it('does not open a blocked account, and says why', async () => {
    const email = newEmail();
    const sub = randomUUID();
    await signInWithGoogle(email, { sub });
    await prisma.user.update({ where: { email }, data: { blockedAt: new Date() } });
    const { location, cookie } = await signInWithGoogle(email, { sub });
    expect(location).toContain('/login?redirect=%2Ftv%2Fpair%2Fabc&error=ACCOUNT_BLOCKED');
    expect(cookie).not.toContain('session_token=');
  });

  it('is offered only when its keys are set', async () => {
    const options = async () =>
      (await app.inject({ method: 'GET', url: '/api/sign-in-options' })).json();
    expect(await options()).toEqual({ google: true, apple: false });
    vi.stubEnv('GOOGLE_CLIENT_SECRET', '');
    expect(await options()).toEqual({ google: false, apple: false });
    vi.unstubAllEnvs();
  });

  const signInStatus = async (email: string) =>
    (await authRequest('sign-in/email', { email, password: PASSWORD })).status;
});

describe('deleting an account', () => {
  async function fill(email: string) {
    const { id: ownerId } = (await findUser(email))!;
    const [paintKey, sharePictureKey] = [`${randomUUID()}.png`, `${randomUUID()}.jpg`];
    await writeFile(join(storage, paintKey), 'a drawing');
    await writeFile(join(storage, sharePictureKey), 'a picture');
    const aquarium = await prisma.aquarium.create({ data: { ownerId } });
    // One swims, one is only in the album.
    await prisma.fish.create({
      data: { name: 'A', ownerId, aquariumId: aquarium.id, paintKey, sharePictureKey },
    });
    await prisma.fish.create({ data: { name: 'B', ownerId } });
    const expiresAt = new Date(Date.now() + 60_000);
    const display = await prisma.tvDisplaySession.create({
      data: { tokenHash: randomUUID(), aquariumId: aquarium.id, ownerId, expiresAt },
    });
    await prisma.tvPairingSession.create({
      data: { codeHash: randomUUID(), approvedByUserId: ownerId, expiresAt },
    });
    await prisma.verification.create({
      data: { id: randomUUID(), identifier: 'reset-password:x', value: ownerId, expiresAt },
    });
    return { ownerId, aquariumId: aquarium.id, displayId: display.id };
  }

  const leftovers = async (ownerId: string) =>
    Promise.all([
      prisma.user.count({ where: { id: ownerId } }),
      prisma.account.count({ where: { userId: ownerId } }),
      prisma.session.count({ where: { userId: ownerId } }),
      prisma.aquarium.count({ where: { ownerId } }),
      prisma.fish.count({ where: { ownerId } }),
      prisma.tvDisplaySession.count({ where: { ownerId } }),
      prisma.tvPairingSession.count({ where: { approvedByUserId: ownerId } }),
      prisma.verification.count({ where: { value: ownerId } }),
    ]);

  it('leaves nothing of this person and everything of others', async () => {
    const [email, otherEmail] = [newEmail(), newEmail()];
    const cookie = await signUp(email);
    await signUp(otherEmail);
    const mine = await fill(email);
    const other = await fill(otherEmail);

    expect((await check(cookie)).json()).toEqual({
      needsPassword: true,
      needsSignIn: false,
      signIns: [],
    });
    const response = await remove(cookie, { password: PASSWORD });

    expect(response.statusCode).toBe(204);
    expect(String(response.headers['set-cookie'])).toMatch(/session_token=;.*Max-Age=0/);
    expect(await leftovers(mine.ownerId)).toEqual([0, 0, 0, 0, 0, 0, 0, 0]);
    expect(await leftovers(other.ownerId)).toEqual([1, 1, 1, 1, 2, 1, 1, 1]);
    expect(await readdir(storage)).toHaveLength(2);
    expect(mocks.disconnectAccount).toHaveBeenCalledWith({
      userId: mine.ownerId,
      aquariumIds: [mine.aquariumId],
      displaySessionIds: [mine.displayId],
    });
    expect((await check(cookie)).statusCode).toBe(401);
  });

  it('refuses without the right password', async () => {
    const email = newEmail();
    const cookie = await signUp(email);
    expect((await remove(cookie)).statusCode).toBe(403);
    const wrong = await remove(cookie, { password: 'not-the-password' });
    expect(wrong.statusCode).toBe(403);
    expect(wrong.json().error).toBe('That is not your password. Try again.');
    expect((await remove('')).statusCode).toBe(401);
    expect(await findUser(email)).not.toBeNull();
  });

  it('asks a person without a password to have signed in just now', async () => {
    const email = newEmail();
    const { cookie } = await signInWithGoogle(email);
    expect((await check(cookie)).json()).toEqual({
      needsPassword: false,
      needsSignIn: false,
      signIns: ['google'],
    });

    const { id: userId } = (await findUser(email))!;
    const anHourAgo = new Date(Date.now() - 60 * 60 * 1000);
    await prisma.session.updateMany({ where: { userId }, data: { createdAt: anHourAgo } });
    expect((await check(cookie)).json()).toEqual({
      needsPassword: false,
      needsSignIn: true,
      signIns: ['google'],
    });
    expect((await remove(cookie)).statusCode).toBe(403);

    const again = await signInWithGoogle(email, { sub: (await subOf(userId))! });
    expect((await remove(again.cookie)).statusCode).toBe(204);
    expect(await findUser(email)).toBeNull();
  });

  const subOf = async (userId: string) =>
    (await prisma.account.findFirst({ where: { userId } }))?.accountId;
});
