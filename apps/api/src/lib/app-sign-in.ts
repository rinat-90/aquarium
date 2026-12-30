import { createHash } from 'node:crypto';
import { z } from 'zod';
import { prisma } from '@aquarium/database';
import { appleRefreshToken } from './apple-sign-in.js';
import { auth } from './auth.js';

/**
 * Google does not allow its sign-in inside an app's own window, and Apple's works
 * better outside it. So the phone app
 * opens the browser for it, and the browser hands the sign-in over with a code
 * that works once:
 *
 * 1. The page in the app makes a secret and sends only its hash to `start`.
 * 2. After Google or Apple, `finish` opens the app again with a code tied to that hash.
 * 3. The page sends the code with the secret, and gets the sign-in cookie.
 *
 * Another app that catches the code cannot use it, because it has no secret.
 */
const APP_ADDRESS = 'drawarium://signed-in';
const CODE_LIFETIME_MS = 2 * 60 * 1000;
const START_LIFETIME_SECONDS = 10 * 60;
const START_COOKIE = 'drawarium-app-sign-in';
const COOKIE_PATH = '/api/app-sign-in';

const webAddress = () => process.env.WEB_APP_URL ?? 'http://localhost:5173';
const isSecure = () => webAddress().startsWith('https://');

const hash = (text: string) => createHash('sha256').update(text).digest('base64url');

/** A SHA-256 hash in base64url. */
export const challengeSchema = z.string().regex(/^[A-Za-z0-9_-]{43}$/);

const cookie = (name: string, value: string, path: string, maxAge: number) =>
  [
    `${name}=${value}`,
    `Path=${path}`,
    `Max-Age=${maxAge}`,
    'HttpOnly',
    'SameSite=Lax',
    ...(isSecure() ? ['Secure'] : []),
  ].join('; ');

const appAddress = (params: Record<string, string>) =>
  `${APP_ADDRESS}?${new URLSearchParams(params)}`;

/** Where to send the browser, and the cookies that the answer is checked against. */
export async function startAppSignIn(
  provider: 'google' | 'apple',
  challenge: string,
  email?: string,
) {
  const finish = new URL(`${COOKIE_PATH}/finish`, webAddress());

  const { headers, response } = await auth.api.signInSocial({
    body: {
      provider,
      callbackURL: finish.toString(),
      errorCallbackURL: finish.toString(),
      loginHint: email,
    },
    returnHeaders: true,
  });
  if (!response.url) throw new Error(`No address to open for ${provider}.`);

  return {
    url: response.url,
    cookies: [
      ...headers.getSetCookie(),
      cookie(START_COOKIE, `${challenge}.${Date.now()}`, COOKIE_PATH, START_LIFETIME_SECONDS),
    ],
  };
}

function readStart(cookies: string) {
  const match = new RegExp(`(?:^|;\\s*)${START_COOKIE}=([A-Za-z0-9_-]{43})\\.(\\d+)(?:;|$)`).exec(
    cookies,
  );
  return match && { challenge: match[1]!, startedAt: Number(match[2]) };
}

/** The address that opens the app again, with a code or with what went wrong. */
export async function finishAppSignIn(cookies: string, error?: string) {
  const forgetStart = cookie(START_COOKIE, '', COOKIE_PATH, 0);
  const failed = (reason: string) => ({
    url: appAddress({ error: reason }),
    cookies: [forgetStart],
  });

  if (error) return failed(error);
  const start = readStart(cookies);
  if (!start) return failed('expired');

  const headers = new Headers({ cookie: cookies });
  const current = await auth.api.getSession({ headers });
  // Only a sign-in that was just made for the app. Somebody who was signed in to this
  // browser before has not agreed to give that to an app.
  if (!current || new Date(current.session.createdAt).getTime() < start.startedAt) {
    return failed('expired');
  }

  const { token } = await auth.api.generateOneTimeToken({ headers });
  await prisma.verification.create({
    data: {
      id: crypto.randomUUID(),
      identifier: `app-sign-in:${hash(token)}`,
      value: start.challenge,
      expiresAt: new Date(Date.now() + CODE_LIFETIME_MS),
    },
  });

  // The sign-in now belongs to the app, so it does not stay behind in the browser.
  const { sessionToken } = (await auth.$context).authCookies;
  return {
    url: appAddress({ code: token }),
    cookies: [forgetStart, cookie(sessionToken.name, '', '/', 0)],
  };
}

/** The cookies that sign the app in, or null when the code is wrong, old or used. */
export async function exchangeAppCode(code: string, secret: string): Promise<string[] | null> {
  // Deleting it is what makes the code work once, also for two requests at a time.
  const { count } = await prisma.verification.deleteMany({
    where: {
      identifier: `app-sign-in:${hash(code)}`,
      value: hash(secret),
      expiresAt: { gt: new Date() },
    },
  });
  if (count === 0) return null;
  const { headers } = await auth.api.verifyOneTimeToken({
    body: { token: code },
    returnHeaders: true,
  });
  return headers.getSetCookie();
}

type AppleAnswer = {
  identityToken: string;
  /** Its hash went to Apple as the nonce, which ties the answer to this one question. */
  secret: string;
  code: string;
  firstName?: string;
  lastName?: string;
};

/**
 * An iPhone asks for an Apple sign-in itself, without a browser. Better Auth checks
 * that Apple signed the answer, for our app and this secret. Returns the cookies.
 */
export async function signInWithAppleAnswer(answer: AppleAnswer): Promise<string[]> {
  const { headers, response } = await auth.api.signInSocial({
    body: {
      provider: 'apple',
      idToken: {
        token: answer.identityToken,
        nonce: hash(answer.secret),
        user: { name: { firstName: answer.firstName, lastName: answer.lastName } },
      },
    },
    returnHeaders: true,
  });
  const refreshToken = await appleRefreshToken(answer.code);
  if (refreshToken && 'user' in response && response.user) {
    await prisma.account.updateMany({
      where: { userId: response.user.id, providerId: 'apple' },
      data: { refreshToken },
    });
  }
  return headers.getSetCookie();
}
