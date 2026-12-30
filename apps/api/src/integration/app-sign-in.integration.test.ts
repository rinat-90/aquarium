import { createHash, randomBytes, randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('../lib/mailer.js', () => ({ sendEmail: vi.fn(async () => undefined) }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('App sign-in integration tests require the aquarium_test database');
}
process.env.GOOGLE_CLIENT_ID = 'test-client';
process.env.GOOGLE_CLIENT_SECRET = 'test-secret';

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const { appSignInRoutes } = await import('../routes/app-sign-in.js');

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const emails: string[] = [];
let app: ReturnType<typeof Fastify>;

const newSecret = () => {
  const secret = randomBytes(32).toString('base64url');
  return { secret, challenge: createHash('sha256').update(secret).digest('base64url') };
};

/** A browser that keeps cookies, including the ones it is told to forget. */
function newBrowser() {
  const jar = new Map<string, string>();
  return {
    has: (part: string) => [...jar.keys()].some((name) => name.includes(part)),
    cookie: () => [...jar].map(([name, value]) => `${name}=${value}`).join('; '),
    keep(values: string[]) {
      for (const value of values) {
        const [pair = ''] = value.split(';', 1);
        const name = pair.slice(0, pair.indexOf('='));
        if (/max-age=0/i.test(value)) jar.delete(name);
        else jar.set(name, pair.slice(name.length + 1));
      }
    },
  };
}
type Browser = ReturnType<typeof newBrowser>;

const setCookies = (header: string | string[] | number | undefined) =>
  Array.isArray(header) ? header : header ? [String(header)] : [];

async function open(browser: Browser, url: string) {
  const response = await app.inject({ url, headers: { cookie: browser.cookie() } });
  browser.keep(setCookies(response.headers['set-cookie']));
  return response;
}

/** What Google answers when the person comes back from its page. */
async function comeBackFromGoogle(browser: Browser, googleUrl: string, email: string) {
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  vi.spyOn(globalThis, 'fetch').mockImplementation(async () =>
    Response.json({
      access_token: 'token',
      expires_in: 3600,
      token_type: 'Bearer',
      id_token: `${part({ alg: 'RS256' })}.${part({ sub: randomUUID(), email, email_verified: true, name: 'Parent' })}.x`,
    }),
  );
  const state = new URL(googleUrl).searchParams.get('state')!;
  const back = await auth.handler(
    new Request(`${baseURL}/api/auth/callback/google?code=code&state=${state}`, {
      headers: { cookie: browser.cookie() },
    }),
  );
  browser.keep(back.headers.getSetCookie());
  return new URL(back.headers.get('location')!);
}

function newEmail() {
  const email = `app-${randomUUID()}@example.test`;
  emails.push(email);
  return email;
}

async function signInForApp(challenge: string, browser = newBrowser()) {
  const start = await open(browser, `/api/app-sign-in/start?challenge=${challenge}`);
  const finish = await comeBackFromGoogle(browser, String(start.headers.location), newEmail());
  const end = await open(browser, finish.pathname + finish.search);
  return { browser, back: new URL(String(end.headers.location)) };
}

const exchange = (code: string, secret: string) =>
  app.inject({ method: 'POST', url: '/api/app-sign-in/exchange', payload: { code, secret } });

const userOf = (cookies: string[]) =>
  auth.api.getSession({
    headers: new Headers({ cookie: cookies.map((value) => value.split(';', 1)[0]).join('; ') }),
  });

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(appSignInRoutes);
});

afterEach(async () => {
  vi.restoreAllMocks();
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('Google sign-in from the phone app', () => {
  it('signs the app in and leaves nothing in the browser', async () => {
    const { secret, challenge } = newSecret();
    const { browser, back } = await signInForApp(challenge);
    expect(`${back.protocol}//${back.host}`).toBe('drawarium://signed-in');
    expect(browser.has('session_token')).toBe(false);

    const answer = await exchange(back.searchParams.get('code')!, secret);
    expect(answer.statusCode).toBe(204);
    const session = await userOf(setCookies(answer.headers['set-cookie']));
    expect(emails).toContain(session?.user.email);
  });

  it('accepts a code only with the secret of the app that asked, and once', async () => {
    const { secret, challenge } = newSecret();
    const { back } = await signInForApp(challenge);
    const code = back.searchParams.get('code')!;
    expect((await exchange(code, newSecret().secret)).statusCode).toBe(400);
    expect((await exchange(code, secret)).statusCode).toBe(204);
    expect((await exchange(code, secret)).statusCode).toBe(400);
  });

  it('refuses a code that is too old', async () => {
    const { secret, challenge } = newSecret();
    const { back } = await signInForApp(challenge);
    await prisma.verification.updateMany({
      where: { value: challenge },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
    expect((await exchange(back.searchParams.get('code')!, secret)).statusCode).toBe(400);
  });

  it('gives no code for a sign-in that was in the browser before', async () => {
    const browser = newBrowser();
    const google = await auth.api.signInSocial({
      body: { provider: 'google', callbackURL: 'http://localhost:5173/aquariums' },
      returnHeaders: true,
    });
    browser.keep(google.headers.getSetCookie());
    await comeBackFromGoogle(browser, google.response.url!, newEmail());
    expect(browser.has('session_token')).toBe(true);

    await new Promise((resolve) => setTimeout(resolve, 5));
    await open(browser, `/api/app-sign-in/start?challenge=${newSecret().challenge}`);
    const end = await open(browser, '/api/app-sign-in/finish');
    expect(end.headers.location).toBe('drawarium://signed-in?error=expired');
    expect(browser.has('session_token')).toBe(true);
  });

  it('tells the app what went wrong at Google', async () => {
    const end = await open(newBrowser(), '/api/app-sign-in/finish?error=access_denied');
    expect(end.headers.location).toBe('drawarium://signed-in?error=access_denied');
  });

  it('does not offer the code by any other address', async () => {
    for (const path of ['one-time-token/generate', 'one-time-token/verify']) {
      const answer = await auth.handler(
        new Request(`${baseURL}/api/auth/${path}`, {
          method: path.endsWith('verify') ? 'POST' : 'GET',
          headers: { 'content-type': 'application/json', origin: 'http://localhost:5173' },
          body: path.endsWith('verify') ? '{"token":"abc"}' : undefined,
        }),
      );
      expect(answer.status).toBe(404);
    }
  });
});
