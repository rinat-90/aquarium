import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { createServer, type Server as HttpServer } from 'node:http';
import { once } from 'node:events';
import { io as connectClient, type Socket as ClientSocket } from 'socket.io-client';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

// No real email delivery during integration tests.
vi.mock('../lib/mailer.js', () => ({ sendEmail: vi.fn(async () => undefined) }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Socket integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const {
  initializeSocket,
  closeSocket,
  notifyAquariumChanged,
  switchTvDisplayAquarium,
  disconnectTvDisplaySession,
  disconnectAccount,
  disconnectGuests,
  setTvDisplayPaused,
} = await import('../realtime/socket.js');
const { countMeal } = await import('../services/growth.service.js');

const authBase = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const createdEmails: string[] = [];
const clients: ClientSocket[] = [];
let httpServer: HttpServer;
let socketURL: string;

async function createParent() {
  const email = `socket-test-${randomUUID()}@example.test`;
  createdEmails.push(email);
  const response = await auth.handler(
    new Request(new URL('/api/auth/sign-up/email', authBase), {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: new URL(authBase).origin },
      body: JSON.stringify({ email, password: 'SocketTestPassword123!', name: 'Socket Parent' }),
    }),
  );
  expect(response.status).toBe(200);
  // Create a verified test fixture; email-link behavior has separate coverage.
  await prisma.user.update({ where: { email }, data: { emailVerified: true } });
  const login = await auth.handler(
    new Request(new URL('/api/auth/sign-in/email', authBase), {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: new URL(authBase).origin },
      body: JSON.stringify({ email, password: 'SocketTestPassword123!' }),
    }),
  );
  expect(login.status).toBe(200);
  const cookie = login.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .find((value) => value.includes('session_token='));
  expect(cookie).toBeDefined();
  const user = await prisma.user.findUniqueOrThrow({ where: { email } });
  return { user, cookie: cookie! };
}

async function createAquarium(ownerId: string) {
  return prisma.aquarium.create({ data: { ownerId, name: 'Socket test aquarium' } });
}

async function createDisplay(ownerId: string, aquariumId: string, paused = false) {
  const token = randomBytes(32).toString('base64url');
  const session = await prisma.tvDisplaySession.create({
    data: {
      ownerId,
      aquariumId,
      tokenHash: createHash('sha256').update(token).digest('hex'),
      expiresAt: new Date(Date.now() + 60_000),
      pausedAt: paused ? new Date() : null,
    },
  });
  return { token, session };
}

async function connect(
  options: { cookie?: string; displayToken?: string; guestCode?: string } = {},
) {
  const socket = connectClient(socketURL, {
    transports: ['websocket'],
    reconnection: false,
    timeout: 3000,
    extraHeaders: options.cookie ? { cookie: options.cookie } : undefined,
    auth: { displayToken: options.displayToken, guestCode: options.guestCode },
    autoConnect: false,
  });
  clients.push(socket);
  const connected = new Promise<void>((resolve, reject) => {
    socket.once('connect', () => resolve());
    socket.once('connect_error', reject);
  });
  socket.connect();
  await connected;
  return socket;
}

async function join(socket: ClientSocket, event: 'tv:join' | 'aquarium:join', aquariumId?: string) {
  return event === 'tv:join'
    ? (socket.timeout(2000).emitWithAck(event) as Promise<{ ok: boolean }>)
    : (socket.timeout(2000).emitWithAck(event, aquariumId) as Promise<{ ok: boolean }>);
}

function waitForEvent<T>(socket: ClientSocket, event: string, timeoutMs = 1500): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(event, handler);
      reject(new Error(`Timed out waiting for ${event}`));
    }, timeoutMs);
    const handler = (value: T) => {
      clearTimeout(timer);
      resolve(value);
    };
    socket.once(event, handler);
  });
}

beforeAll(async () => {
  await prisma.$connect();
  httpServer = createServer((_req, res) => {
    res.writeHead(404);
    res.end();
  });
  initializeSocket(httpServer, '*');
  httpServer.listen(0, '127.0.0.1');
  await once(httpServer, 'listening');
  const address = httpServer.address();
  if (!address || typeof address === 'string') throw new Error('Expected TCP listener');
  socketURL = `http://127.0.0.1:${address.port}`;
});

afterEach(async () => {
  for (const client of clients.splice(0)) {
    client.disconnect();
    client.removeAllListeners();
  }
  await prisma.user.deleteMany({ where: { email: { in: createdEmails } } });
  createdEmails.length = 0;
});

afterAll(async () => {
  await closeSocket();
  if (httpServer?.listening) {
    await new Promise<void>((resolve, reject) => {
      httpServer.close((error) => (error ? reject(error) : resolve()));
    });
  }
  await prisma.$disconnect();
});

describe('Socket.IO with real PostgreSQL and Better Auth', () => {
  it('rejects an invalid TV display token during connection', async () => {
    await expect(connect({ displayToken: randomBytes(32).toString('base64url') })).rejects.toThrow(
      'Display session expired or revoked',
    );
  });

  it('does not allow anonymous clients to join an aquarium', async () => {
    const parent = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const socket = await connect();
    expect(await join(socket, 'aquarium:join', aquarium.id)).toEqual({ ok: false });
    expect(await join(socket, 'tv:join')).toEqual({ ok: false });
  });

  it('allows the owner to join but rejects a different owner', async () => {
    const parent = await createParent();
    const other = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const ownerSocket = await connect({ cookie: parent.cookie });
    const otherSocket = await connect({ cookie: other.cookie });
    expect(await join(ownerSocket, 'aquarium:join', aquarium.id)).toEqual({ ok: true });
    expect(await join(otherSocket, 'aquarium:join', aquarium.id)).toEqual({ ok: false });
  });

  it('delivers aquarium changes to the paired TV room', async () => {
    const parent = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, aquarium.id);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });
    const received = waitForEvent<{ aquariumId: string }>(tv, 'aquarium:changed');
    notifyAquariumChanged(aquarium.id);
    expect(await received).toEqual({ aquariumId: aquarium.id });
  });

  it('switches a TV between aquarium rooms', async () => {
    const parent = await createParent();
    const first = await createAquarium(parent.user.id);
    const second = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, first.id);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });
    await prisma.tvDisplaySession.update({
      where: { id: display.session.id },
      data: { aquariumId: second.id },
    });
    const switched = waitForEvent<{ aquariumId: string }>(tv, 'tv:aquarium-switched');
    switchTvDisplayAquarium(display.session.id, second.id);
    expect(await switched).toEqual({ aquariumId: second.id });
    const changed = waitForEvent<{ aquariumId: string }>(tv, 'aquarium:changed');
    notifyAquariumChanged(second.id);
    expect(await changed).toEqual({ aquariumId: second.id });
  });

  it('disconnects the TV when its session is revoked', async () => {
    const parent = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, aquarium.id);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });
    await prisma.tvDisplaySession.update({
      where: { id: display.session.id },
      data: { revokedAt: new Date() },
    });
    const revoked = waitForEvent<void>(tv, 'tv:session-revoked');
    disconnectTvDisplaySession(display.session.id);
    await revoked;
    expect(tv.connected).toBe(false);
  });

  it('notifies a connected TV when paused and resumed', async () => {
    const parent = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, aquarium.id);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });
    const paused = waitForEvent<{ paused: boolean }>(tv, 'tv:broadcast-status');
    setTvDisplayPaused(display.session.id, true);
    expect(await paused).toMatchObject({ paused: true });
    const resumed = waitForEvent<{ paused: boolean }>(tv, 'tv:broadcast-status');
    setTvDisplayPaused(display.session.id, false);
    expect(await resumed).toMatchObject({ paused: false });
  });

  it('keeps a paused TV out of the new aquarium room until resumed (regression)', async () => {
    const parent = await createParent();
    const first = await createAquarium(parent.user.id);
    const second = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, first.id);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });

    await prisma.tvDisplaySession.update({
      where: { id: display.session.id },
      data: { pausedAt: new Date() },
    });
    const paused = waitForEvent<{ paused: boolean }>(tv, 'tv:broadcast-status');
    setTvDisplayPaused(display.session.id, true);
    expect(await paused).toMatchObject({ paused: true });

    await prisma.tvDisplaySession.update({
      where: { id: display.session.id },
      data: { aquariumId: second.id },
    });
    const switched = waitForEvent<{ aquariumId: string }>(tv, 'tv:aquarium-switched');
    switchTvDisplayAquarium(display.session.id, second.id);
    expect(await switched).toEqual({ aquariumId: second.id });

    const changes: string[] = [];
    tv.on('aquarium:changed', (payload: { aquariumId: string }) => {
      changes.push(payload.aquariumId);
    });
    notifyAquariumChanged(first.id);
    notifyAquariumChanged(second.id);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(changes).toEqual([]);

    await prisma.tvDisplaySession.update({
      where: { id: display.session.id },
      data: { pausedAt: null },
    });
    const resumed = waitForEvent<{ paused: boolean; aquariumId: string }>(
      tv,
      'tv:broadcast-status',
    );
    setTvDisplayPaused(display.session.id, false);
    expect(await resumed).toMatchObject({ paused: false, aquariumId: second.id });

    const changed = waitForEvent<{ aquariumId: string }>(tv, 'aquarium:changed');
    notifyAquariumChanged(second.id);
    expect(await changed).toEqual({ aquariumId: second.id });
  });

  it('keeps a TV connected while switching aquariums if it connected paused', async () => {
    const parent = await createParent();
    const first = await createAquarium(parent.user.id);
    const second = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, first.id, true);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: false });

    await prisma.tvDisplaySession.update({
      where: { id: display.session.id },
      data: { aquariumId: second.id },
    });
    const switched = waitForEvent<{ aquariumId: string }>(tv, 'tv:aquarium-switched');
    switchTvDisplayAquarium(display.session.id, second.id);
    expect(await switched).toEqual({ aquariumId: second.id });

    const changes: string[] = [];
    tv.on('aquarium:changed', (payload: { aquariumId: string }) => {
      changes.push(payload.aquariumId);
    });
    notifyAquariumChanged(second.id);
    await new Promise((resolve) => setTimeout(resolve, 100));
    expect(changes).toEqual([]);
    expect(tv.connected).toBe(true);
  });

  it('does not let a paused TV rejoin its aquarium room after reconnecting (regression)', async () => {
    const parent = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, aquarium.id, true);
    const tv = await connect({ displayToken: display.token });
    // This should be false until the owner resumes the TV session.
    // Expected to fail against the current tv:join implementation.
    expect(await join(tv, 'tv:join')).toEqual({ ok: false });
  });

  it('tells a TV that reloads while paused that the broadcast is paused', async () => {
    const parent = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, aquarium.id, true);
    const tv = await connect({ displayToken: display.token });
    const status = waitForEvent<{ paused: boolean; aquariumId: string }>(tv, 'tv:broadcast-status');
    expect(await join(tv, 'tv:join')).toEqual({ ok: false });
    expect(await status).toEqual({ paused: true, aquariumId: aquarium.id });
  });

  it('shows a TV only previews that could also be saved', async () => {
    const { user, cookie } = await createParent();
    const aquarium = await createAquarium(user.id);
    const { token } = await createDisplay(user.id, aquarium.id);
    const tv = await connect({ displayToken: token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });
    const phone = await connect({ cookie });
    const received: unknown[] = [];
    tv.on('aquarium:appearance-preview', (event) => received.push(event));
    const preview = (appearance: unknown) =>
      phone
        .timeout(2000)
        .emitWithAck('aquarium:appearance-preview', { aquariumId: aquarium.id, appearance });
    const valid = {
      themeId: null,
      background: 'ocean',
      substrate: 'sand',
      decorations: [],
      decorationInstances: [],
      lighting: 'soft',
      bubbles: 'some',
    };

    expect(await preview({ ...valid, background: 'lava' })).toEqual({ ok: false });
    expect(await preview({ ...valid, script: 'x' })).toEqual({ ok: false });
    expect(await preview(valid)).toEqual({ ok: true });
    await vi.waitFor(() =>
      expect(received).toEqual([{ aquariumId: aquarium.id, appearance: valid }]),
    );
  });

  it('shows touches on the TV, but only from the owner', async () => {
    const parent = await createParent();
    const stranger = await createParent();
    const aquarium = await createAquarium(parent.user.id);
    const { token } = await createDisplay(parent.user.id, aquarium.id);
    const tv = await connect({ displayToken: token });
    const phone = await connect({ cookie: parent.cookie });
    const other = await connect({ cookie: stranger.cookie });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });
    expect(await join(phone, 'aquarium:join', aquarium.id)).toEqual({ ok: true });
    expect(await join(other, 'aquarium:join', aquarium.id)).toEqual({ ok: false });

    const onTv: unknown[] = [];
    const onPhone: unknown[] = [];
    tv.on('aquarium:touch', (event) => onTv.push(event));
    phone.on('aquarium:touch', (event) => onPhone.push(event));

    const water = { aquariumId: aquarium.id, touch: { kind: 'water', x: 0.2, y: 0.4 } };
    const fish = { aquariumId: aquarium.id, touch: { kind: 'fish', fishId: 'nemo' } };
    other.emit('aquarium:touch', water);
    // A TV only shows touches.
    tv.emit('aquarium:touch', water);
    phone.emit('aquarium:touch', { ...water, touch: { ...water.touch, x: 7 } });
    // Both were handled before the valid touches below arrive.
    await join(other, 'aquarium:join', aquarium.id);
    await join(tv, 'tv:join');
    phone.emit('aquarium:touch', water);
    phone.emit('aquarium:touch', fish);

    await vi.waitFor(() => expect(onTv).toEqual([water, fish]));
    expect(onPhone).toEqual([]);
  });

  describe('the same movement on all screens', () => {
    const movementAt = (aquariumId: string, time: number) => ({
      aquariumId,
      movement: {
        time,
        aquarium: {
          halfWidth: 8.8,
          pace: 1,
          fish: [['1a2b', 0.5, 1, -2, 0.7, 0, 0.1, 1]],
          food: [['p0', 0.1, 1, 1]],
        },
        scenery: { schools: [[0.1, 1, -9]], movers: { chest: [4] } },
      },
    });
    /** Joins, shows the aquarium and keeps what the server says. */
    async function show(
      aquariumId: string,
      aspect: number,
      options: Parameters<typeof connect>[0],
      joinEvent: 'tv:join' | 'aquarium:join' | 'guest:join' = 'aquarium:join',
    ) {
      const socket = await connect(options);
      const roles: string[] = [];
      const news: unknown[] = [];
      socket.on('aquarium:movement-role', ({ role }) => roles.push(role));
      socket.on('aquarium:movement', (event) => news.push(event));
      const watch = () =>
        socket.timeout(2000).emitWithAck('aquarium:watch', { aquariumId, aspect });
      const refused = await watch();
      if (joinEvent === 'aquarium:join') await socket.emitWithAck(joinEvent, aquariumId);
      else await socket.emitWithAck(joinEvent);
      return { socket, roles, news, refused, answer: await watch() };
    }

    it('lets the widest screen lead, once it knows where the fish are', async () => {
      const parent = await createParent();
      const aquarium = await createAquarium(parent.user.id);
      const { token } = await createDisplay(parent.user.id, aquarium.id);
      const phone = await show(aquarium.id, 0.46, { cookie: parent.cookie });
      expect(phone.refused).toEqual({ ok: false });
      expect(phone.answer).toEqual({ ok: true });
      await vi.waitFor(() => expect(phone.roles).toEqual(['alone']));

      const tv = await show(aquarium.id, 1.78, { displayToken: token }, 'tv:join');
      await vi.waitFor(() => expect(phone.roles.at(-1)).toBe('lead'));
      expect(tv.roles).toEqual(['follow']);

      const first = movementAt(aquarium.id, 1);
      phone.socket.emit('aquarium:movement', first);
      await vi.waitFor(() => expect(tv.roles.at(-1)).toBe('lead'));
      expect(tv.news).toEqual([first]);
      expect(phone.roles.at(-1)).toBe('follow');

      // Only the leading screen is heard, and only when it makes sense.
      phone.socket.emit('aquarium:movement', movementAt(aquarium.id, 2));
      tv.socket.emit('aquarium:movement', { aquariumId: aquarium.id, movement: { time: 'x' } });
      const second = movementAt(aquarium.id, 3);
      tv.socket.emit('aquarium:movement', second);
      await vi.waitFor(() => expect(phone.news).toEqual([second]));
      expect(tv.news).toEqual([first]);

      tv.socket.disconnect();
      await vi.waitFor(() => expect(phone.roles.at(-1)).toBe('alone'));
    });

    it('chooses another screen when the leading one falls silent or is paused', async () => {
      const parent = await createParent();
      const aquarium = await createAquarium(parent.user.id);
      const { token, session } = await createDisplay(parent.user.id, aquarium.id);
      const tv = await show(aquarium.id, 1.78, { displayToken: token }, 'tv:join');
      const laptop = await show(aquarium.id, 1.6, { cookie: parent.cookie });
      await vi.waitFor(() => expect(tv.roles.at(-1)).toBe('lead'));
      expect(laptop.roles.at(-1)).toBe('follow');
      await vi.waitFor(() => expect(laptop.roles.at(-1)).toBe('lead'), 3000);
      expect(tv.roles.at(-1)).toBe('follow');

      setTvDisplayPaused(session.id, true);
      laptop.socket.emit('aquarium:movement', movementAt(aquarium.id, 1));
      await vi.waitFor(() => expect(laptop.roles.at(-1)).toBe('alone'));
      expect(tv.news).toEqual([]);
    });

    it('never lets a guest or a stranger move the fish of others', async () => {
      const parent = await createParent();
      const stranger = await createParent();
      const aquarium = await createAquarium(parent.user.id);
      const guestCode = randomBytes(12).toString('base64url');
      await prisma.aquarium.update({
        where: { id: aquarium.id },
        data: { guestCode },
      });
      const guest = await show(aquarium.id, 1.78, { guestCode }, 'guest:join');
      const phone = await show(aquarium.id, 0.46, { cookie: parent.cookie });
      const other = await show(aquarium.id, 1.78, { cookie: stranger.cookie });
      expect(other.answer).toEqual({ ok: false });
      await vi.waitFor(() => expect(phone.roles.at(-1)).toBe('lead'));

      guest.socket.emit('aquarium:movement', movementAt(aquarium.id, 1));
      other.socket.emit('aquarium:movement', movementAt(aquarium.id, 2));
      const real = movementAt(aquarium.id, 3);
      phone.socket.emit('aquarium:movement', real);
      await vi.waitFor(() => expect(guest.news).toEqual([real]));
      expect(guest.roles.at(-1)).toBe('follow');
      expect(phone.news).toEqual([]);
      expect(other.news).toEqual([]);
    });
  });

  it('lets the fish of a fed aquarium grow once a day', async () => {
    const { user, cookie } = await createParent();
    const aquarium = await createAquarium(user.id);
    const other = await createAquarium(user.id);
    const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
    const addFish = (name: string, aquariumId: string, lastMealAt: Date | null) =>
      prisma.fish.create({ data: { name, aquariumId, ownerId: user.id, lastMealAt, meals: 2 } });
    await addFish('new', aquarium.id, null);
    await addFish('yesterday', aquarium.id, hoursAgo(20));
    await addFish('today', aquarium.id, hoursAgo(3));
    await addFish('elsewhere', other.id, null);
    const meals = async () =>
      Object.fromEntries(
        (await prisma.fish.findMany({ where: { ownerId: user.id } })).map((fish) => [
          fish.name,
          fish.meals,
        ]),
      );

    const { token } = await createDisplay(user.id, aquarium.id);
    const tv = await connect({ displayToken: token });
    const phone = await connect({ cookie });
    await join(tv, 'tv:join');
    await join(phone, 'aquarium:join', aquarium.id);

    // Saying hello to a fish is not food.
    phone.emit('aquarium:touch', {
      aquariumId: aquarium.id,
      touch: { kind: 'fish', fishId: 'nemo' },
    });
    await join(phone, 'aquarium:join', aquarium.id);
    expect(await meals()).toEqual({ new: 2, yesterday: 2, today: 2, elsewhere: 2 });

    const changed = waitForEvent(tv, 'aquarium:changed');
    const water = { aquariumId: aquarium.id, touch: { kind: 'water', x: 0.2, y: 0.4 } };
    phone.emit('aquarium:touch', water);
    phone.emit('aquarium:touch', water);
    await changed;
    const grown = { new: 3, yesterday: 3, today: 2, elsewhere: 2 };
    expect(await meals()).toEqual(grown);
    expect(await countMeal(aquarium.id)).toBe(false);
    expect(await meals()).toEqual(grown);

    // The button counts like a touch.
    const otherPhone = await connect({ cookie });
    await otherPhone.timeout(2000).emitWithAck('aquarium:feed', other.id);
    await vi.waitFor(async () => expect((await meals()).elsewhere).toBe(3));
  });

  it('answers but ignores a flood of events from one connection', async () => {
    const { user, cookie } = await createParent();
    const aquarium = await createAquarium(user.id);
    const phone = await connect({ cookie });
    const results = await Promise.all(
      Array.from({ length: 160 }, () => join(phone, 'aquarium:join', aquarium.id)),
    );
    expect(results.filter((result) => result.ok)).toHaveLength(150);
  });

  it('lets a guest touch only the aquarium of the code, and nothing more', async () => {
    const parent = await createParent();
    const guestCode = randomBytes(12).toString('base64url');
    const aquarium = await prisma.aquarium.create({
      data: { ownerId: parent.user.id, guestCode },
    });
    const other = await createAquarium(parent.user.id);
    const display = await createDisplay(parent.user.id, aquarium.id);
    const tv = await connect({ displayToken: display.token });
    expect(await join(tv, 'tv:join')).toEqual({ ok: true });

    // Even the owner's own browser is only a guest with a guest code.
    const guest = await connect({ guestCode, cookie: parent.cookie });
    expect(await guest.timeout(2000).emitWithAck('guest:join')).toEqual({ ok: true });
    expect(await join(guest, 'aquarium:join', other.id)).toEqual({ ok: false });
    expect(await guest.timeout(2000).emitWithAck('aquarium:feed', aquarium.id)).toEqual({
      ok: false,
    });

    const touched = waitForEvent<{ touch: object }>(tv, 'aquarium:touch');
    const touch = { kind: 'water', x: 0.5, y: 0.5 };
    guest.emit('aquarium:touch', { aquariumId: other.id, touch: { ...touch, x: 0.1 } });
    guest.emit('aquarium:touch', { aquariumId: aquarium.id, touch });
    expect((await touched).touch).toEqual(touch);
  });

  it('sends guests away and refuses their code once the owner closes', async () => {
    const parent = await createParent();
    const guestCode = randomBytes(12).toString('base64url');
    const aquarium = await prisma.aquarium.create({
      data: { ownerId: parent.user.id, guestCode },
    });
    const guest = await connect({ guestCode });
    const late = await connect({ guestCode });
    expect(await guest.timeout(2000).emitWithAck('guest:join')).toEqual({ ok: true });

    await prisma.aquarium.update({ where: { id: aquarium.id }, data: { guestCode: null } });
    expect(await late.timeout(2000).emitWithAck('guest:join')).toEqual({ ok: false });

    const closed = waitForEvent<void>(guest, 'guest:closed');
    disconnectGuests(aquarium.id);
    await closed;
    await vi.waitFor(() => expect(guest.connected).toBe(false));
    await expect(connect({ guestCode })).rejects.toThrow('Guests are not allowed');
  });

  it('disconnects everything that showed a deleted account, and nothing else', async () => {
    const [parent, neighbour] = [await createParent(), await createParent()];
    const guestCode = randomBytes(12).toString('base64url');
    const aquarium = await prisma.aquarium.create({
      data: { ownerId: parent.user.id, guestCode },
    });
    const { token, session } = await createDisplay(parent.user.id, aquarium.id);
    const phone = await connect({ cookie: parent.cookie });
    const tv = await connect({ displayToken: token });
    const guest = await connect({ guestCode });
    const other = await connect({ cookie: neighbour.cookie });

    const revoked = waitForEvent<void>(tv, 'tv:session-revoked');
    disconnectAccount({
      userId: parent.user.id,
      aquariumIds: [aquarium.id],
      displaySessionIds: [session.id],
    });
    await revoked;
    await vi.waitFor(() =>
      expect([phone, tv, guest].map((socket) => socket.connected)).toEqual([false, false, false]),
    );
    expect(other.connected).toBe(true);
  });
});
