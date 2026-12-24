import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn(), notify: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));
vi.mock('../realtime/socket.js', () => ({ notifyAquariumChanged: mocks.notify }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Onboarding integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { onboardingRoutes } = await import('../routes/onboarding.js');
const app = Fastify({ logger: false });
const createdUserIds: string[] = [];

beforeAll(async () => {
  await prisma.$connect();
  await app.register(onboardingRoutes);
  await app.ready();
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: createdUserIds } } });
  await app.close();
  await prisma.$disconnect();
});

describe('onboarding status', () => {
  it('requires authentication for read and completion', async () => {
    mocks.user.mockResolvedValue(null);
    expect((await app.inject({ method: 'GET', url: '/api/onboarding' })).statusCode).toBe(401);
    expect((await app.inject({ method: 'POST', url: '/api/onboarding/complete' })).statusCode).toBe(
      401,
    );
  });

  it('defaults to incomplete and persists completion idempotently', async () => {
    const account = await prisma.user.create({
      data: { email: `onboarding-${randomUUID()}@example.test` },
    });
    createdUserIds.push(account.id);
    mocks.user.mockResolvedValue({ id: account.id });
    const initial = await app.inject({ method: 'GET', url: '/api/onboarding' });
    expect(initial.statusCode).toBe(200);
    expect(initial.json()).toEqual({ onboardingCompleted: false });
    for (let i = 0; i < 2; i++) {
      const result = await app.inject({ method: 'POST', url: '/api/onboarding/complete' });
      expect(result.statusCode).toBe(200);
      expect(result.json()).toEqual({ onboardingCompleted: true });
    }
    expect((await app.inject({ method: 'GET', url: '/api/onboarding' })).json()).toEqual({
      onboardingCompleted: true,
    });
  });

  it('does not expose another user’s status', async () => {
    const first = await prisma.user.create({
      data: { email: `first-${randomUUID()}@example.test` },
    });
    const second = await prisma.user.create({
      data: { email: `second-${randomUUID()}@example.test` },
    });
    createdUserIds.push(first.id, second.id);
    mocks.user.mockResolvedValue({ id: first.id });
    await app.inject({ method: 'POST', url: '/api/onboarding/complete' });
    mocks.user.mockResolvedValue({ id: second.id });
    expect((await app.inject({ method: 'GET', url: '/api/onboarding' })).json()).toEqual({
      onboardingCompleted: false,
    });
  });

  describe('starter fish', () => {
    async function finish({ tanks, fish }: { tanks: number; fish: number }) {
      const { id: ownerId } = await prisma.user.create({
        data: { email: `starter-${randomUUID()}@example.test` },
      });
      createdUserIds.push(ownerId);
      const ids: string[] = [];
      for (let i = 0; i < tanks; i++) {
        ids.push((await prisma.aquarium.create({ data: { ownerId, isDefault: i === 0 } })).id);
      }
      for (let i = 0; i < fish; i++) {
        await prisma.fish.create({ data: { name: 'Mine', ownerId, aquariumId: ids[0] } });
      }
      mocks.user.mockResolvedValue({ id: ownerId });
      mocks.notify.mockClear();
      // Two screens can finish at the same moment.
      await Promise.all(
        [1, 2].map(() => app.inject({ method: 'POST', url: '/api/onboarding/complete' })),
      );
      const names = await prisma.fish.findMany({ where: { ownerId }, select: { name: true } });
      return { names: names.map(({ name }) => name).sort(), aquariumId: ids[0] };
    }

    it('join the first fish of a new account, once', async () => {
      const { names, aquariumId } = await finish({ tanks: 1, fish: 1 });
      expect(names).toEqual(['Dot', 'Mine', 'Pip']);
      expect(mocks.notify).toHaveBeenCalledExactlyOnceWith(aquariumId);
    });

    it('move in when the introduction is skipped', async () => {
      expect((await finish({ tanks: 1, fish: 0 })).names).toEqual(['Dot', 'Pip']);
    });

    it('stay away from an account that is in use already', async () => {
      expect((await finish({ tanks: 1, fish: 2 })).names).toEqual(['Mine', 'Mine']);
      expect((await finish({ tanks: 2, fish: 1 })).names).toEqual(['Mine']);
      expect(mocks.notify).not.toHaveBeenCalled();
    });
  });
});
