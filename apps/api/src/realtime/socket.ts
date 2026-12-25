import { createHash, randomUUID } from 'node:crypto';
import type { Server as HttpServer } from 'node:http';
import { Server } from 'socket.io';
import { prisma } from '@aquarium/database';
import { auth } from '../lib/auth.js';
import { clientIp } from '../lib/client-ip.js';
import { createCounter } from '../lib/rate-limit.js';
import { aquariumAppearanceSchema } from '../schemas/aquarium.schema.js';
import { countMeal } from '../services/growth.service.js';
import { findGuestAquarium } from '../services/guest.service.js';
import { aquariumTouchSchema } from '../schemas/touch.schema.js';
import { aquariumMovementSchema, aquariumWatchSchema } from '../schemas/movement.schema.js';
import { createSharedMovement } from './shared-movement.js';
import { reportServerError } from '../lib/error-alerts.js';

const FEED_COOLDOWN_MS = 3_000;

// The largest valid message, a preview with 30 decorations, is about 6 KB.
const MAX_MESSAGE_BYTES = 64 * 1024;
const CONNECTIONS_PER_MINUTE = 120;
// Moving a slider in the editor sends up to eight previews a second.
const EVENTS_PER_TEN_SECONDS = 150;

const lastFeedByAquarium = new Map<string, number>();

// Children tap the water many times a second. Looking for hungry fish once in a while is enough.
const mayCountMeal = createCounter(1, 5_000);

/** Food reached this aquarium. Nobody waits for the fish to grow. */
function growFish(aquariumId: string) {
  if (!mayCountMeal(aquariumId)) return;
  countMeal(aquariumId)
    .then((grew) => {
      if (grew) notifyAquariumChanged(aquariumId);
    })
    .catch((error: unknown) => {
      console.error('[Socket] Failed to count a meal:', error);
      reportServerError(error, 'live connection: growing');
    });
}

let io: Server | undefined;
const aquariumRoom = (id: string) => `aquarium:${id}`;
const sharedMovement = createSharedMovement(aquariumRoom);
const hashToken = (token: string) => createHash('sha256').update(token).digest('hex');
type JoinResult = { ok: boolean };
/** The web app stops trying to connect when it reads this. */
const GUESTS_CLOSED = 'Guests are not allowed';

export function getOnlineTvDisplaySessionIds(): Set<string> {
  const onlineSessionIds = new Set<string>();

  if (!io) {
    return onlineSessionIds;
  }

  for (const socket of io.sockets.sockets.values()) {
    if (!socket.connected) continue;

    const sessionId = socket.data.displaySessionId as string | null;

    if (sessionId) {
      onlineSessionIds.add(sessionId);
    }
  }

  return onlineSessionIds;
}

export function disconnectTvDisplaySession(sessionId: string) {
  // Disconnect every connected socket associated with this display session.
  // In a multi-instance deployment, use the Socket.IO Redis adapter and
  // serverSideEmit (or a shared pub/sub channel) to propagate revocations.
  const server = io;
  if (!server) return;
  for (const socket of server.sockets.sockets.values()) {
    if (socket.data.displaySessionId === sessionId) {
      socket.emit('tv:session-revoked');
      socket.disconnect(true);
    }
  }
}

export function switchTvDisplayAquarium(sessionId: string, aquariumId: string) {
  const server = io;
  if (!server) return;

  for (const socket of server.sockets.sockets.values()) {
    if (socket.data.displaySessionId !== sessionId) continue;

    const previousAquariumId = socket.data.displayAquariumId as string | null;

    if (previousAquariumId) {
      socket.leave(aquariumRoom(previousAquariumId));
    }

    socket.data.displayAquariumId = aquariumId;
    if (socket.data.displayPaused !== true) {
      void socket.join(aquariumRoom(aquariumId));
    }

    socket.emit('tv:aquarium-switched', { aquariumId });
  }
}

export function initializeSocket(httpServer: HttpServer, webOrigin: string | string[]) {
  const allowConnection = createCounter(CONNECTIONS_PER_MINUTE, 60_000);

  io = new Server(httpServer, {
    maxHttpBufferSize: MAX_MESSAGE_BYTES,
    cors: {
      origin: webOrigin,
      credentials: true,
    },
  });

  io.use(async (socket, next) => {
    const { headers, address } = socket.handshake;
    // Before any database query.
    if (!allowConnection(clientIp(headers, address))) {
      return next(new Error('Too many connections'));
    }

    try {
      socket.data.userId = null;
      socket.data.guestAquariumId = null;
      socket.data.displaySessionId = null;
      socket.data.displayAquariumId = null;
      socket.data.displayExpiresAt = null;
      socket.data.displayPaused = false;

      const displayToken = socket.handshake.auth?.displayToken;
      if (displayToken !== undefined) {
        if (
          typeof displayToken !== 'string' ||
          displayToken.length < 32 ||
          displayToken.length > 512
        ) {
          return next(new Error('Invalid display token'));
        }
        const session = await prisma.tvDisplaySession.findUnique({
          where: { tokenHash: hashToken(displayToken) },
        });
        if (!session || session.revokedAt || session.expiresAt <= new Date()) {
          return next(new Error('Display session expired or revoked'));
        }
        const aquarium = await prisma.aquarium.findFirst({
          where: { id: session.aquariumId, ownerId: session.ownerId },
          select: { id: true },
        });
        if (!aquarium) return next(new Error('Display access revoked'));
        socket.data.displaySessionId = session.id;
        socket.data.displayAquariumId = aquarium.id;
        socket.data.displayExpiresAt = session.expiresAt.getTime();
        socket.data.displayPaused = session.pausedAt !== null;
        return next();
      }

      // A guest stays a guest here, even when this browser is also signed in.
      const guestCode: unknown = socket.handshake.auth?.guestCode;
      if (guestCode !== undefined) {
        const aquarium = await findGuestAquarium(guestCode);
        if (!aquarium) return next(new Error(GUESTS_CLOSED));
        socket.data.guestAquariumId = aquarium.id;
        return next();
      }

      const cookie = socket.handshake.headers.cookie;
      if (!cookie) return next();
      const session = await auth.api.getSession({ headers: new Headers({ cookie }) });
      if (session?.user?.id) socket.data.userId = session.user.id;
      next();
    } catch (error) {
      console.error('Socket authentication failed:', error);
      reportServerError(error, 'live connection: sign-in');
      next(new Error('Socket authentication failed'));
    }
  });

  io.on('connection', (socket) => {
    const allowEvent = createCounter(EVENTS_PER_TEN_SECONDS, 10_000);
    socket.use((packet, next) => {
      if (allowEvent(socket.id)) return next();
      // Drop the event, but answer, so that the sender does not wait forever.
      const acknowledge: unknown = packet[packet.length - 1];
      if (typeof acknowledge === 'function') acknowledge({ ok: false });
    });

    const expiresAt = socket.data.displayExpiresAt as number | null;
    let expiryTimer: ReturnType<typeof setTimeout> | undefined;
    if (expiresAt !== null && Number.isFinite(expiresAt)) {
      const remaining = expiresAt - Date.now();
      if (remaining <= 0) {
        socket.disconnect(true);
        return;
      }
      // setTimeout is limited to 2^31-1 milliseconds (~24.8 days).
      // Reschedule until expiration (display sessions can last 30 days).
      const scheduleExpiry = () => {
        const wait = expiresAt - Date.now();
        if (wait <= 0) {
          socket.emit('tv:session-expired');
          socket.disconnect(true);
          return;
        }
        expiryTimer = setTimeout(scheduleExpiry, Math.min(wait, 2_147_483_647));
      };
      scheduleExpiry();
    }
    socket.on('disconnect', () => {
      if (expiryTimer) clearTimeout(expiryTimer);
      sharedMovement.leave(socket);
    });

    socket.on(
      'aquarium:join',
      async (aquariumId: unknown, acknowledge?: (result: JoinResult) => void) => {
        if (typeof aquariumId !== 'string' || !socket.data.userId) {
          acknowledge?.({ ok: false });
          return;
        }
        try {
          const aquarium = await prisma.aquarium.findFirst({
            where: { id: aquariumId, ownerId: socket.data.userId },
            select: { id: true },
          });
          if (!aquarium || !socket.connected) return acknowledge?.({ ok: false });
          await socket.join(aquariumRoom(aquariumId));
          acknowledge?.({ ok: true });
        } catch (error) {
          reportServerError(error, 'live connection: join');
          acknowledge?.({ ok: false });
        }
      },
    );

    socket.on('guest:join', async (acknowledge?: (result: JoinResult) => void) => {
      const answer = typeof acknowledge === 'function' ? acknowledge : undefined;
      const aquariumId = socket.data.guestAquariumId as string | null;
      if (!aquariumId) return answer?.({ ok: false });
      try {
        // The owner may have closed the aquarium to guests since the connection started.
        const aquarium = await findGuestAquarium(socket.handshake.auth.guestCode);
        if (aquarium?.id !== aquariumId || !socket.connected) return answer?.({ ok: false });
        await socket.join(aquariumRoom(aquariumId));
        answer?.({ ok: true });
      } catch (error) {
        reportServerError(error, 'live connection: guest join');
        answer?.({ ok: false });
      }
    });

    socket.on('tv:join', async (acknowledge?: (result: JoinResult) => void) => {
      const sessionId = socket.data.displaySessionId as string | null;
      const aquariumId = socket.data.displayAquariumId as string | null;
      if (!sessionId || !aquariumId) return acknowledge?.({ ok: false });
      try {
        const session = await prisma.tvDisplaySession.findUnique({ where: { id: sessionId } });
        if (
          !session ||
          session.revokedAt ||
          session.expiresAt <= new Date() ||
          session.aquariumId !== aquariumId
        ) {
          return acknowledge?.({ ok: false });
        }
        if (session.pausedAt !== null) {
          // A TV that reloads while paused has no other way to learn why it cannot join.
          socket.emit('tv:broadcast-status', { paused: true, aquariumId });
          return acknowledge?.({ ok: false });
        }
        const aquarium = await prisma.aquarium.findFirst({
          where: { id: aquariumId, ownerId: session.ownerId },
          select: { id: true },
        });
        if (!aquarium || !socket.connected) return acknowledge?.({ ok: false });
        await socket.join(aquariumRoom(aquariumId));
        // A revoke might have happened while the database queries ran.
        const stillValid = await prisma.tvDisplaySession.findFirst({
          where: {
            id: sessionId,
            revokedAt: null,
            pausedAt: null,
            expiresAt: { gt: new Date() },
          },
          select: {
            id: true,
            aquariumId: true,
          },
        });

        if (!stillValid) {
          socket.leave(aquariumRoom(aquariumId));
          socket.disconnect(true);
          return acknowledge?.({ ok: false });
        }

        // The aquarium may have changed while tv:join was running.
        if (stillValid.aquariumId !== aquariumId || socket.data.displayAquariumId !== aquariumId) {
          socket.leave(aquariumRoom(aquariumId));

          // Tell the TV to synchronize with its current session.
          if (socket.connected) {
            socket.emit('tv:aquarium-switched', {
              aquariumId: stillValid.aquariumId,
            });
          }

          return acknowledge?.({ ok: false });
        }

        acknowledge?.({ ok: true });
      } catch (error) {
        reportServerError(error, 'live connection: TV join');
        acknowledge?.({ ok: false });
      }
    });

    socket.on(
      'aquarium:feed',
      async (
        aquariumId: unknown,
        acknowledge?: (result: { ok: boolean; retryAfterMs?: number }) => void,
      ) => {
        const userId = socket.data.userId as string | null;

        if (typeof aquariumId !== 'string' || !aquariumId || !userId) {
          acknowledge?.({ ok: false });
          return;
        }

        try {
          const aquarium = await prisma.aquarium.findFirst({
            where: {
              id: aquariumId,
              ownerId: userId,
            },
            select: { id: true },
          });

          if (!aquarium || !socket.connected) {
            acknowledge?.({ ok: false });
            return;
          }

          const now = Date.now();
          const lastFeed = lastFeedByAquarium.get(aquariumId) ?? 0;

          const remainingMs = FEED_COOLDOWN_MS - (now - lastFeed);

          if (remainingMs > 0) {
            acknowledge?.({
              ok: false,
              retryAfterMs: remainingMs,
            });
            return;
          }

          lastFeedByAquarium.set(aquariumId, now);

          io?.to(aquariumRoom(aquariumId)).emit('aquarium:feed', {
            aquariumId,
            eventId: randomUUID(),
          });
          growFish(aquariumId);

          acknowledge?.({ ok: true });
        } catch (error) {
          console.error('[Socket] Failed to feed aquarium:', error);
          reportServerError(error, 'live connection: feeding');
          acknowledge?.({ ok: false });
        }
      },
    );
    socket.on(
      'aquarium:appearance-preview',
      async (payload: unknown, acknowledge?: (result: { ok: boolean }) => void) => {
        const userId = socket.data.userId as string | null;

        if (
          !userId ||
          !payload ||
          typeof payload !== 'object' ||
          !('aquariumId' in payload) ||
          !('appearance' in payload)
        ) {
          acknowledge?.({ ok: false });
          return;
        }

        const { aquariumId, appearance } = payload as {
          aquariumId: unknown;
          appearance: unknown;
        };

        if (
          typeof aquariumId !== 'string' ||
          // The same rules as for saving, so a TV never draws something that could not be saved.
          !aquariumAppearanceSchema.safeParse(appearance).success
        ) {
          acknowledge?.({ ok: false });
          return;
        }

        try {
          const aquarium = await prisma.aquarium.findFirst({
            where: {
              id: aquariumId,
              ownerId: userId,
            },
            select: { id: true },
          });

          if (!aquarium || !socket.connected) {
            acknowledge?.({ ok: false });
            return;
          }

          // Forward the live preview to the TV.
          // Do not persist it to PostgreSQL.
          socket.to(aquariumRoom(aquariumId)).emit('aquarium:appearance-preview', {
            aquariumId,
            appearance,
          });

          acknowledge?.({ ok: true });
        } catch (error) {
          console.error('[Socket] Appearance preview failed:', error);
          reportServerError(error, 'live connection: appearance preview');
          acknowledge?.({ ok: false });
        }
      },
    );
    // Touches come fast, so access needs no database query: only the owner and
    // the guests the owner let in can have joined this room.
    socket.on('aquarium:touch', (payload: unknown) => {
      const parsed = aquariumTouchSchema.safeParse(payload);
      if (!parsed.success || !(socket.data.userId || socket.data.guestAquariumId)) return;
      const room = aquariumRoom(parsed.data.aquariumId);
      if (!socket.rooms.has(room)) return;
      // The sender has already shown it.
      socket.to(room).emit('aquarium:touch', parsed.data);
      if (parsed.data.touch.kind === 'water') growFish(parsed.data.aquariumId);
    });
    // All screens that show an aquarium show the same movement. Joining the room
    // was the check of access, as for touches.
    socket.on('aquarium:watch', (payload: unknown, acknowledge?: unknown) => {
      const parsed = aquariumWatchSchema.safeParse(payload);
      const ok =
        parsed.success && sharedMovement.watch(socket, parsed.data.aquariumId, parsed.data.aspect);
      if (typeof acknowledge === 'function') acknowledge({ ok });
    });
    socket.on('aquarium:unwatch', (aquariumId: unknown) => {
      if (typeof aquariumId === 'string') sharedMovement.unwatch(socket, aquariumId);
    });
    socket.on('aquarium:movement', (payload: unknown) => {
      const parsed = aquariumMovementSchema.safeParse(payload);
      if (!parsed.success) return;
      sharedMovement.pass(socket, parsed.data.aquariumId, parsed.data.movement);
    });
    socket.on('aquarium:leave', (aquariumId: unknown) => {
      if (typeof aquariumId === 'string' && socket.data.userId) {
        sharedMovement.unwatch(socket, aquariumId);
        void socket.leave(aquariumRoom(aquariumId));
      }
    });
  });
  return io;
}

/** Guests keep nothing after the owner closes the aquarium to them. */
export function disconnectGuests(aquariumId: string) {
  if (!io) return;
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.guestAquariumId !== aquariumId) continue;
    socket.emit('guest:closed');
    socket.disconnect(true);
  }
}

/** After an account is deleted, nothing that showed its aquariums stays connected. */
export function disconnectAccount(account: {
  userId: string;
  aquariumIds: string[];
  displaySessionIds: string[];
}) {
  account.displaySessionIds.forEach(disconnectTvDisplaySession);
  account.aquariumIds.forEach(disconnectGuests);
  if (!io) return;
  for (const socket of io.sockets.sockets.values()) {
    if (socket.data.userId === account.userId) socket.disconnect(true);
  }
}

export function notifyAquariumChanged(aquariumId: string) {
  io?.to(aquariumRoom(aquariumId)).emit('aquarium:changed', { aquariumId });
}

export async function closeSocket() {
  if (!io) return;
  const server = io;
  io = undefined;
  await new Promise<void>((resolve) => server.close(() => resolve()));
}

export function setTvDisplayPaused(sessionId: string, paused: boolean) {
  const server = io;
  if (!server) return;

  for (const socket of server.sockets.sockets.values()) {
    if (socket.data.displaySessionId !== sessionId) {
      continue;
    }

    const aquariumId = socket.data.displayAquariumId as string | null;

    socket.data.displayPaused = paused;

    if (paused && aquariumId) {
      void socket.leave(aquariumRoom(aquariumId));
    }

    if (!paused && aquariumId) {
      void socket.join(aquariumRoom(aquariumId));
    }

    socket.emit('tv:broadcast-status', {
      paused,
      aquariumId,
    });
  }
}
