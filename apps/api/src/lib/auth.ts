import { betterAuth } from 'better-auth';
import { APIError } from 'better-auth/api';
import { prismaAdapter } from 'better-auth/adapters/prisma';
import { oneTimeToken } from 'better-auth/plugins/one-time-token';
import { prisma } from '@aquarium/database';
import { reportServerError } from './error-alerts.js';
import { appleProvider } from './apple-sign-in.js';
import { googleProvider } from './google-sign-in.js';
import { verificationReturnUrl } from './verification-return-url.js';
import { claimWaitingFish } from '../services/waiting-fish.service.js';
import {
  sendAccountExistsEmail,
  sendWelcomeEmail,
  sendPasswordResetEmail,
  sendVerificationEmail,
} from './auth-emails.js';

const isProduction = process.env.NODE_ENV === 'production';

const trustedOrigins = [
  process.env.WEB_URL ?? 'http://localhost:5173',

  ...(!isProduction
    ? [
        'http://localhost:5173',
        'http://127.0.0.1:5173',
        'http://localhost:5174',

        // HTTPS tunnel for testing the guided fish scanner.
        process.env.WEB_HTTPS ?? '',
      ]
    : []),
]
  .flatMap((value) => value.split(','))
  .map((value) => value.trim())
  .filter((value, index, origins) => value.length > 0 && origins.indexOf(value) === index);

// The normal first-account verification invokes both callbacks. Email-change
// verification invokes only afterEmailVerification. Track the current request
// so welcome mail is never sent when someone changes their email.
const firstVerificationRequests = new WeakSet<object>();

async function welcome(user: { email: string; name: string }) {
  try {
    await sendWelcomeEmail(user.email, user.name);
  } catch (error) {
    // A welcome email failure must never prevent signing in.
    console.error('Failed to send Drawarium welcome email:', error);
  }
}

// In the link of the confirmation email: the fish made before signing up.
const FISH_PARAM = 'waitingFish';

async function bringFish(userId: string, request: Request) {
  const code = new URL(request.url).searchParams.get(FISH_PARAM);
  if (!code) return;
  try {
    await claimWaitingFish(code, userId);
  } catch (error) {
    // The fish still waits in the browser that made it.
    reportServerError(error, 'handing over a waiting fish');
  }
}

/**
 * Signing up twice looks like a normal sign-up, so that strangers can't find out
 * who has an account. Without an email its owner would wait for one forever.
 */
async function answerRepeatedSignUp(
  user: { email: string; name: string; emailVerified: boolean },
  request?: Request,
): Promise<void> {
  if (user.emailVerified) {
    const loginUrl = new URL('/login', process.env.WEB_APP_URL ?? 'http://localhost:5173');
    await sendAccountExistsEmail(user.email, user.name, loginUrl.toString());
    return;
  }
  const body: unknown = await request?.json().catch(() => null);
  const callbackURL =
    body && typeof body === 'object' && 'callbackURL' in body ? body.callbackURL : null;
  await auth.api.sendVerificationEmail({
    body: {
      email: user.email,
      callbackURL: typeof callbackURL === 'string' ? callbackURL : undefined,
    },
  });
}

const google = googleProvider();
const apple = appleProvider();

export const auth = betterAuth({
  baseURL: process.env.BETTER_AUTH_URL ?? 'http://localhost:3001',

  database: prismaAdapter(prisma, {
    provider: 'postgresql',
  }),

  emailAndPassword: {
    enabled: true,
    requireEmailVerification: true,
    resetPasswordTokenExpiresIn: 60 * 60,
    onExistingUserSignUp: ({ user }, request): Promise<void> => answerRepeatedSignUp(user, request),

    sendResetPassword: async ({ user, token }) => {
      const webUrl = (process.env.WEB_APP_URL ?? 'http://localhost:5173').replace(/\/$/, '');

      const resetUrl = new URL('/reset-password', webUrl);
      resetUrl.searchParams.set('token', token);

      await sendPasswordResetEmail(user.email, user.name, resetUrl.toString());
    },
  },

  socialProviders: { ...(google && { google }), ...(apple && { apple }) },

  // The keys to someone's profile are used once, at sign-in, and not stored. Only Apple's
  // refresh token is: it opens nothing, but Apple wants it back when the account is deleted.
  account: { updateAccountOnSignIn: false },
  databaseHooks: {
    account: {
      create: {
        before: async (account) => ({
          data: {
            ...account,
            accessToken: null,
            refreshToken: account.providerId === 'apple' ? (account.refreshToken ?? null) : null,
            idToken: null,
          },
        }),
      },
    },
    session: {
      create: {
        // Every way to sign in ends here.
        before: async ({ userId }) => {
          const blocked = await prisma.user.count({
            where: { id: userId, blockedAt: { not: null } },
          });
          if (blocked === 0) return;
          throw new APIError('FORBIDDEN', {
            code: 'ACCOUNT_BLOCKED',
            message:
              'This account is blocked. If you think this is a mistake, write to us at drawarium.app/feedback.',
          });
        },
      },
    },
    user: {
      create: {
        // Google and Apple have confirmed the email already. Other sign-ups get this after confirming theirs.
        after: async (user) => {
          if (user.emailVerified) void welcome(user);
        },
      },
    },
  },

  // Where a Google or Apple sign-in that went wrong ends when nothing says where it began.
  onAPIError: {
    errorURL: new URL('/login', process.env.WEB_APP_URL ?? 'http://localhost:5173').toString(),
  },

  user: {
    changeEmail: {
      enabled: true,
      updateEmailWithoutVerification: false,
    },
  },

  emailVerification: {
    beforeEmailVerification: async (_user, request) => {
      if (request) firstVerificationRequests.add(request);
    },
    afterEmailVerification: async (user, request) => {
      if (!request || !firstVerificationRequests.has(request)) return;
      firstVerificationRequests.delete(request);
      await bringFish(user.id, request);
      await welcome(user);
    },
    sendOnSignUp: true,
    autoSignInAfterVerification: true,
    sendVerificationEmail: async ({ user, url }) => {
      const verificationUrl = new URL(url);

      const returnUrl = new URL(
        verificationReturnUrl(
          verificationUrl.searchParams.get('callbackURL'),
          process.env.WEB_APP_URL ?? 'http://localhost:5173',
        ),
      );

      // Used while confirming, and left out of the address of the page after it.
      const fish = returnUrl.searchParams.get(FISH_PARAM);
      if (fish) {
        returnUrl.searchParams.delete(FISH_PARAM);
        verificationUrl.searchParams.set(FISH_PARAM, fish);
      }
      verificationUrl.searchParams.set('callbackURL', returnUrl.toString());

      await sendVerificationEmail(user.email, user.name, verificationUrl.toString());
    },
  },

  trustedOrigins,

  // Only lib/app-sign-in.ts uses these, which also checks that the app is the one asking.
  plugins: [oneTimeToken({ storeToken: 'hashed' })],
  disabledPaths: ['/one-time-token/generate', '/one-time-token/verify'],

  rateLimit: {
    // Every sign-up sends an email.
    customRules: { '/sign-up/email': { window: 10 * 60, max: 10 } },
  },

  advanced: {
    // Set by server.ts, never taken from the visitor.
    ipAddress: { ipAddressHeaders: ['x-client-ip'] },
    defaultCookieAttributes: {
      sameSite: 'lax',
      secure: isProduction || process.env.BETTER_AUTH_URL?.startsWith('https://') === true,
      httpOnly: true,
    },
  },
});
