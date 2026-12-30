import 'dotenv/config';

import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify from 'fastify';

import { initializeSocket, closeSocket } from './realtime/socket.js';

import {
  hasZodFastifySchemaValidationErrors,
  serializerCompiler,
  validatorCompiler,
} from 'fastify-type-provider-zod';

import { prisma } from '@aquarium/database';

import { auth } from './lib/auth.js';
import { clientIp } from './lib/client-ip.js';
import { registerRateLimit } from './lib/rate-limit.js';
import { startCleanup } from './services/cleanup.service.js';
import { flushErrorAlerts, reportServerError, startErrorAlerts } from './lib/error-alerts.js';
import { sendEmail } from './lib/mailer.js';
import { startDrawingSync } from './lib/sync-drawings.js';
import { accountRoutes } from './routes/account.js';
import { appSignInRoutes } from './routes/app-sign-in.js';
import { adminRoutes } from './routes/admin.js';
import { aquariumRoutes } from './routes/aquariums.js';
import { errorReportRoutes } from './routes/error-reports.js';
import { feedbackRoutes } from './routes/feedback.js';
import { fishRoutes } from './routes/fish.js';
import { fishTextureRoutes } from './routes/fish-textures.js';
import { guestRoutes } from './routes/guests.js';
import { adminPackRoutes } from './routes/admin-packs.js';
import { packRoutes } from './routes/packs.js';
import { stripeWebhookRoutes } from './routes/stripe-webhook.js';
import { checkPaymentSettings } from './lib/stripe.js';
import { shareRoutes } from './routes/share.js';
import { tvPairingRoutes } from './routes/tv-pairing.js';
import { contentRoutes } from './routes/content.js';
import { onboardingRoutes } from './routes/onboarding.js';
import { visitRoutes } from './routes/visits.js';
import { waitingFishRoutes } from './routes/waiting-fish.js';

const app = Fastify({
  logger: true,
});

// Without ERROR_ALERT_EMAIL, problems only go to the log.
const alertEmail = process.env.ERROR_ALERT_EMAIL;
startErrorAlerts({
  send: alertEmail ? (email) => sendEmail({ to: alertEmail, ...email }) : undefined,
  log: (details, message) => app.log.warn(details, message),
});

// Allowed frontend origins.
// WEB_URL can contain comma-separated origins, such as your computer's home
// network address for testing on a TV or phone.
const allowedOrigins = [
  process.env.WEB_URL ?? 'http://localhost:5173',
  ...(process.env.NODE_ENV !== 'production'
    ? ['http://localhost:5173', 'http://127.0.0.1:5173', 'http://localhost:5174']
    : []),
]
  .flatMap((value) => value.split(','))
  .map((value) => value.trim())
  .filter((value, index, array) => value.length > 0 && array.indexOf(value) === index);

// Zod request validation and response serialization.
app.setValidatorCompiler(validatorCompiler);
app.setSerializerCompiler(serializerCompiler);

// Consistent API error responses.
app.setErrorHandler((error, request, reply) => {
  if (hasZodFastifySchemaValidationErrors(error)) {
    return reply.code(400).send({
      error: 'Validation failed',
      details: error.validation.map((issue) => ({
        path: issue.instancePath,
        message: issue.message,
      })),
    });
  }

  const statusCode =
    error !== null &&
    typeof error === 'object' &&
    'statusCode' in error &&
    typeof error.statusCode === 'number' &&
    error.statusCode >= 400 &&
    error.statusCode <= 599
      ? error.statusCode
      : 500;

  const message = error instanceof Error ? error.message : 'Unexpected error';

  if (statusCode >= 500) {
    request.log.error(error);
    reportServerError(error, `${request.method} ${request.routeOptions.url ?? 'unknown address'}`);
  } else {
    request.log.warn({ err: error }, 'Request failed');
  }

  return reply.code(statusCode).send({
    error: statusCode >= 500 ? 'Internal server error' : message,
  });
});

async function start() {
  try {
    // Socket.IO receives the same allowed origins.
    initializeSocket(app.server, allowedOrigins);

    // Register CORS before all routes, including Better Auth.
    await app.register(cors, {
      origin: allowedOrigins,
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Content-Type', 'Authorization'],
    });

    // Before the routes, and after CORS so that browsers can read the refusal.
    await registerRateLimit(app);

    // Multipart uploads for fish PNG textures.
    await app.register(multipart, {
      limits: {
        fileSize: 5 * 1024 * 1024,
        files: 1,
      },
    });

    // Better Auth routes.
    // Better Auth handles its own request validation.
    await app.register(async (signIn) => {
      // Apple sends people back with a form. Only here, so no other route accepts forms.
      signIn.addContentTypeParser(
        'application/x-www-form-urlencoded',
        { parseAs: 'string' },
        (_request, body, done) => done(null, body),
      );
      signIn.route({
        method: ['GET', 'POST'],
        url: '/api/auth/*',

        handler: async (request, reply) => {
          const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';

          const url = new URL(request.url, baseURL);

          const headers = new Headers();

          for (const [key, value] of Object.entries(request.headers)) {
            if (value !== undefined) {
              headers.set(key, Array.isArray(value) ? value.join(', ') : value);
            }
          }

          // Better Auth limits sign-in attempts by this address.
          headers.set('x-client-ip', clientIp(request.headers, request.socket.remoteAddress));
          headers.delete('x-proxy-secret');

          const hasBody = request.method !== 'GET' && request.method !== 'HEAD';

          const body = hasBody
            ? typeof request.body === 'string'
              ? request.body
              : request.body == null
                ? undefined
                : JSON.stringify(request.body)
            : undefined;

          const webRequest = new Request(url, {
            method: request.method,
            headers,
            body,
          });

          const response = await auth.handler(webRequest);

          // Better Auth answers with 500 instead of throwing.
          if (response.status >= 500) {
            reportServerError(
              new Error(`Sign-in service answered ${response.status}`),
              `${request.method} ${url.pathname}`,
            );
          }

          reply.code(response.status);

          // Forward response headers except Set-Cookie,
          // which must preserve multiple values.
          for (const [key, value] of response.headers) {
            if (key !== 'set-cookie') {
              reply.header(key, value);
            }
          }

          const cookies = response.headers.getSetCookie();

          if (cookies.length > 0) {
            reply.header('set-cookie', cookies);
          }

          return reply.send(Buffer.from(await response.arrayBuffer()));
        },
      });
    });

    // Database health check.
    app.get('/health', async () => {
      await prisma.$queryRaw`SELECT 1`;

      return {
        status: 'ok',
        database: 'connected',
        timestamp: new Date().toISOString(),
      };
    });

    // Application routes.
    await app.register(accountRoutes);
    await app.register(appSignInRoutes);
    await app.register(adminRoutes);
    await app.register(aquariumRoutes);
    await app.register(fishRoutes);
    await app.register(fishTextureRoutes);
    await app.register(tvPairingRoutes);
    await app.register(guestRoutes);
    await app.register(shareRoutes);
    await app.register(contentRoutes);
    await app.register(onboardingRoutes);
    await app.register(errorReportRoutes);
    await app.register(visitRoutes);
    await app.register(waitingFishRoutes);
    await app.register(feedbackRoutes);
    await app.register(packRoutes);
    await app.register(adminPackRoutes);
    await app.register(stripeWebhookRoutes);

    // Start API server.
    await app.listen({
      port: Number(process.env.PORT ?? 3001),
      host: process.env.HOST ?? '0.0.0.0',
    });

    app.log.info({ allowedOrigins }, 'Aquarium API is running');

    checkPaymentSettings(app.log);

    if (process.env.NODE_ENV === 'production' && !process.env.PROXY_SECRET) {
      app.log.warn('PROXY_SECRET is not set: everyone using the website shares one rate limit');
    }

    stopCleanup = startCleanup(app.log);
    startDrawingSync(app.log);
  } catch (error) {
    app.log.error(error);
    reportServerError(error, 'server start');
    process.exitCode = 1;

    await shutdown();
  }
}

let shuttingDown = false;
let stopCleanup: (() => void) | undefined;

async function shutdown() {
  if (shuttingDown) {
    return;
  }

  shuttingDown = true;
  stopCleanup?.();

  try {
    await closeSocket();
    await app.close();
  } catch (error) {
    app.log.error(error, 'Failed to close Fastify');
    process.exitCode = 1;
  } finally {
    await flushErrorAlerts();
    await prisma.$disconnect();
  }
}

process.once('SIGINT', () => {
  void shutdown();
});

process.once('SIGTERM', () => {
  void shutdown();
});

// The server cannot be trusted after this, so it still stops, but not silently.
process.on('uncaughtException', (error) => {
  app.log.fatal(error);
  reportServerError(error, 'server crash');
  void flushErrorAlerts().finally(() => process.exit(1));
});

void start();
