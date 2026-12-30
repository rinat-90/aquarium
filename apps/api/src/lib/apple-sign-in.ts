import { createPrivateKey, sign } from 'node:crypto';
import { reportServerError } from './error-alerts.js';
import { removeUnconfirmedSignUp } from './unconfirmed-sign-up.js';

/** Both are public: they are inside every copy of the app. */
const TEAM_ID = 'CT74URJQTW';
const BUNDLE_ID = 'com.ribroff.finny';

const APPLE = 'https://appleid.apple.com';
const TIMEOUT_MS = 8000;
/** Apple allows at most six months. */
const SECRET_LIFETIME_SECONDS = 180 * 24 * 60 * 60;

type AppleProfile = { email?: string; email_verified?: boolean | string; name?: string };

/** What the owner of the site gets from Apple's developer pages, or undefined while it is not set. */
function appleKeys(env: NodeJS.ProcessEnv = process.env) {
  const { APPLE_SERVICES_ID: servicesId, APPLE_KEY_ID: keyId, APPLE_PRIVATE_KEY: key } = env;
  if (!servicesId || !keyId || !key) return undefined;
  try {
    // A host may keep the line breaks of the file as two characters.
    return { servicesId, keyId, privateKey: createPrivateKey(key.replace(/\\n/g, '\n')) };
  } catch {
    // A mistake here must not stop the whole server. The button stays hidden instead.
    console.error('APPLE_PRIVATE_KEY is not a key. Paste the whole .p8 file.');
    return undefined;
  }
}
type AppleKeys = NonNullable<ReturnType<typeof appleKeys>>;

/** Apple's "client secret": a note that says who we are, signed with our key. */
function clientSecret({ keyId, privateKey }: AppleKeys, clientId: string): string {
  const now = Math.floor(Date.now() / 1000);
  const part = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url');
  const text = [
    part({ alg: 'ES256', kid: keyId }),
    part({
      iss: TEAM_ID,
      iat: now,
      exp: now + SECRET_LIFETIME_SECONDS,
      aud: APPLE,
      sub: clientId,
    }),
  ].join('.');
  const signature = sign('sha256', Buffer.from(text), {
    key: privateKey,
    dsaEncoding: 'ieee-p1363',
  });
  return `${text}.${signature.toString('base64url')}`;
}

/**
 * Sign in with Apple, or undefined while its keys are not set. The website has an id
 * of its own at Apple, and the iPhone app is known by its bundle id.
 */
export function appleProvider(env: NodeJS.ProcessEnv = process.env) {
  const keys = appleKeys(env);
  if (!keys) return undefined;
  return {
    clientId: keys.servicesId,
    // Made once per start of the server, which is far more often than it runs out.
    clientSecret: clientSecret(keys, keys.servicesId),
    audience: [keys.servicesId, BUNDLE_ID],
    mapProfileToUser: async (profile: AppleProfile) => {
      if (String(profile.email_verified) === 'true' && profile.email) {
        await removeUnconfirmedSignUp(profile.email);
      }
      // Apple tells the name only the first time, and only if the person agrees.
      return { image: undefined, name: profile.name || 'Aquarium User' };
    },
  };
}

const post = (path: string, body: Record<string, string>) =>
  fetch(`${APPLE}${path}`, {
    method: 'POST',
    body: new URLSearchParams(body),
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });

/** The key that ends an Apple sign-in later, for the code that the iPhone app got. */
export async function appleRefreshToken(code: string): Promise<string | null> {
  const keys = appleKeys();
  if (!keys) return null;
  try {
    const response = await post('/auth/token', {
      client_id: BUNDLE_ID,
      client_secret: clientSecret(keys, BUNDLE_ID),
      code,
      grant_type: 'authorization_code',
    });
    if (!response.ok) throw new Error(`Apple answered ${response.status}`);
    const { refresh_token: token } = (await response.json()) as { refresh_token?: string };
    return token ?? null;
  } catch (error) {
    // The person is who they say. Only ending it at Apple would be left to them.
    reportServerError(error, 'getting a key from Apple');
    return null;
  }
}

/**
 * Tells Apple that an account is gone, which Apple asks of every app. The key may
 * come from the website or from the app, and each has to be ended under its own id.
 */
export async function endAppleSignIns(tokens: string[]) {
  const keys = appleKeys();
  if (!keys) return;
  const requests = tokens.flatMap((token) =>
    [keys.servicesId, BUNDLE_ID].map(async (clientId) => {
      const response = await post('/auth/revoke', {
        client_id: clientId,
        client_secret: clientSecret(keys, clientId),
        token,
        token_type_hint: 'refresh_token',
      });
      return response.ok;
    }),
  );
  const results = await Promise.allSettled(requests);
  const ended = results.some((result) => result.status === 'fulfilled' && result.value);
  if (tokens.length > 0 && !ended) {
    reportServerError(new Error('Apple did not end a sign-in'), 'deleting an account');
  }
}
