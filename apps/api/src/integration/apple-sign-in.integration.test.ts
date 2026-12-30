import { createHash, generateKeyPairSync, randomBytes, randomUUID, sign } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/mailer.js', () => ({ sendEmail: vi.fn(async () => undefined) }));
vi.mock('../realtime/socket.js', () => ({ disconnectAccount: vi.fn() }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Apple sign-in integration tests require the aquarium_test database');
}
const ourKey = generateKeyPairSync('ec', { namedCurve: 'P-256' });
process.env.APPLE_SERVICES_ID = 'app.drawarium.web';
process.env.APPLE_KEY_ID = 'KEY1234567';
// The way some hosts keep a file with several lines.
process.env.APPLE_PRIVATE_KEY = String(
  ourKey.privateKey.export({ type: 'pkcs8', format: 'pem' }),
).replace(/\n/g, '\\n');

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const { appleProvider } = await import('../lib/apple-sign-in.js');
const { accountRoutes } = await import('../routes/account.js');
const { appSignInRoutes } = await import('../routes/app-sign-in.js');

const BUNDLE_ID = 'com.ribroff.finny';
const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const web = 'http://localhost:5173';
const appleKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const strangerKey = generateKeyPairSync('rsa', { modulusLength: 2048 });
const emails: string[] = [];
let app: ReturnType<typeof Fastify>;
/** What we sent to Apple, by path. */
let sent: { path: string; body: URLSearchParams }[] = [];
let answerOf: (path: string) => Response | undefined;

const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
const now = () => Math.floor(Date.now() / 1000);

function identityToken(claims: object, key = appleKey.privateKey) {
  const text = `${part({ alg: 'RS256', kid: 'apple-1' })}.${part({
    iss: 'https://appleid.apple.com',
    iat: now(),
    exp: now() + 600,
    email_verified: 'true',
    ...claims,
  })}`;
  return `${text}.${sign('sha256', Buffer.from(text), key).toString('base64url')}`;
}

function newEmail() {
  const email = `apple-${randomUUID()}@example.test`;
  emails.push(email);
  return email;
}

const cookiesOf = (values: string[]) => values.map((value) => value.split(';', 1)[0]).join('; ');
const findUser = (email: string) =>
  prisma.user.findUnique({ where: { email }, include: { accounts: true } });
const revoked = () => sent.filter(({ path }) => path === '/auth/revoke').map(({ body }) => body);

function askInApp(email: string, change: object = {}, claims: object = {}, key?: typeof appleKey) {
  const secret = randomBytes(32).toString('base64url');
  const nonce = createHash('sha256').update(secret).digest('base64url');
  const token = { aud: BUNDLE_ID, sub: randomUUID(), email, nonce, ...claims };
  return app.inject({
    method: 'POST',
    url: '/api/app-sign-in/apple',
    payload: { identityToken: identityToken(token, key?.privateKey), secret, code: 'c', ...change },
  });
}

/** The website: to Apple, and back with the form that Apple sends. */
async function signInOnTheWeb(email: string) {
  const start = await auth.handler(
    new Request(`${baseURL}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { origin: web, 'content-type': 'application/json' },
      body: JSON.stringify({ provider: 'apple', callbackURL: `${web}/aquariums` }),
    }),
  );
  const { url } = (await start.json()) as { url: string };
  const id = identityToken({ aud: 'app.drawarium.web', sub: randomUUID(), email });
  answerOf = (path) =>
    path === '/auth/token'
      ? Response.json({ id_token: id, access_token: 'a', refresh_token: 'web-refresh' })
      : undefined;
  // A form from another site comes without our cookies.
  const form = await auth.handler(
    new Request(`${baseURL}/api/auth/callback/apple`, {
      method: 'POST',
      headers: {
        origin: 'https://appleid.apple.com',
        'content-type': 'application/x-www-form-urlencoded',
        'sec-fetch-site': 'cross-site',
        'sec-fetch-mode': 'navigate',
        'sec-fetch-dest': 'document',
      },
      body: new URLSearchParams({
        code: 'code',
        state: new URL(url).searchParams.get('state')!,
        user: JSON.stringify({ name: { firstName: 'Ann', lastName: 'Lee' }, email }),
      }).toString(),
    }),
  );
  const next = new URL(form.headers.get('location')!, baseURL);
  const back = await auth.handler(
    new Request(next, { headers: { cookie: cookiesOf(start.headers.getSetCookie()) } }),
  );
  return { url: new URL(url), back, cookie: cookiesOf(back.headers.getSetCookie()) };
}

const remove = (cookie: string) =>
  app.inject({ method: 'POST', url: '/api/account/delete', headers: { cookie }, payload: {} });

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(appSignInRoutes);
  await app.register(accountRoutes);
});

beforeEach(() => {
  sent = [];
  answerOf = (path) =>
    path === '/auth/token' ? Response.json({ refresh_token: 'app-refresh' }) : undefined;
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const url = new URL(input instanceof Request ? input.url : String(input));
    if (url.origin !== 'https://appleid.apple.com') throw new Error(`Unexpected ${url}`);
    if (url.pathname === '/auth/keys') {
      const jwk = appleKey.publicKey.export({ format: 'jwk' });
      return Response.json({ keys: [{ ...jwk, kid: 'apple-1', alg: 'RS256', use: 'sig' }] });
    }
    sent.push({ path: url.pathname, body: new URLSearchParams(String(init?.body ?? '')) });
    return answerOf(url.pathname) ?? new Response(null, { status: 200 });
  });
});

afterEach(async () => {
  vi.restoreAllMocks();
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('Sign in with Apple on the website', () => {
  it('signs in, and ends the sign-in at Apple when the account is deleted', async () => {
    const email = newEmail();
    const { url, back, cookie } = await signInOnTheWeb(email);
    expect(url.searchParams.get('client_id')).toBe('app.drawarium.web');
    expect(url.searchParams.get('redirect_uri')).toBe(`${baseURL}/api/auth/callback/apple`);
    expect(back.headers.get('location')).toBe(`${web}/aquariums`);

    const user = await findUser(email);
    expect(user).toMatchObject({ name: 'Ann Lee', emailVerified: true });
    expect(user?.accounts[0]).toMatchObject({
      providerId: 'apple',
      refreshToken: 'web-refresh',
      accessToken: null,
      idToken: null,
    });

    expect((await remove(cookie)).statusCode).toBe(204);
    expect(await findUser(email)).toBeNull();
    // Whether the key came from the website or the app is not kept, so both are tried.
    expect(revoked().map((body) => [body.get('client_id'), body.get('token')])).toEqual([
      ['app.drawarium.web', 'web-refresh'],
      [BUNDLE_ID, 'web-refresh'],
    ]);
  });

  it('deletes the account even when Apple does not answer', async () => {
    const email = newEmail();
    const { cookie } = await signInOnTheWeb(email);
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answerOf = () => new Response(null, { status: 503 });
    expect((await remove(cookie)).statusCode).toBe(204);
    expect(await findUser(email)).toBeNull();
  });

  it('hides the button instead of stopping the server when the key is wrong', () => {
    const log = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const env = { APPLE_SERVICES_ID: 'a', APPLE_KEY_ID: 'b', APPLE_PRIVATE_KEY: 'not a key' };
    expect(appleProvider(env)).toBeUndefined();
    expect(appleProvider({})).toBeUndefined();
    expect(log).toHaveBeenCalledOnce();
  });
});

describe('Sign in with Apple in the iPhone app', () => {
  it('signs in with what the iPhone got, and keeps the key for later', async () => {
    const email = newEmail();
    const answer = await askInApp(email, { firstName: 'Ann', lastName: 'Lee' });
    expect(answer.statusCode).toBe(204);
    const cookie = cookiesOf([answer.headers['set-cookie']].flat().map(String));
    const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
    expect(session?.user).toMatchObject({ email, name: 'Ann Lee' });
    expect((await findUser(email))?.accounts[0]?.refreshToken).toBe('app-refresh');
    expect(sent[0]?.body.get('client_id')).toBe(BUNDLE_ID);

    const check = await app.inject({ url: '/api/account/deletion', headers: { cookie } });
    expect(check.json()).toEqual({
      needsPassword: false,
      needsSignIn: false,
      signIns: ['apple'],
    });
  });

  it('gives a name to somebody who hides theirs', async () => {
    const email = newEmail();
    expect((await askInApp(email)).statusCode).toBe(204);
    expect((await findUser(email))?.name).toBe('Aquarium User');
  });

  it('signs in even when Apple gives no key for later', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    answerOf = () => new Response(null, { status: 400 });
    const email = newEmail();
    expect((await askInApp(email)).statusCode).toBe(204);
    expect((await findUser(email))?.accounts[0]?.refreshToken).toBeNull();
  });

  it('refuses an answer for another app, another question, or not from Apple', async () => {
    const email = newEmail();
    const answers = await Promise.all([
      askInApp(email, {}, { aud: 'com.somebody.else' }),
      askInApp(email, { secret: randomBytes(32).toString('base64url') }),
      askInApp(email, {}, { exp: now() - 60 }),
      askInApp(email, {}, {}, strangerKey),
    ]);
    expect(answers.map(({ statusCode }) => statusCode)).toEqual([403, 403, 403, 403]);
    expect(await findUser(email)).toBeNull();
  });
});
