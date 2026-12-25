import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Visit integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { visitRoutes } = await import('../routes/visits.js');
const { addOne, visitReport } = await import('../services/visits.service.js');

const OWNER = { email: 'Owner@example.test', emailVerified: true };
const app = Fastify();
const count = (name: string) =>
  app.inject({ method: 'POST', url: '/api/visits', payload: { name } });

beforeAll(async () => {
  vi.stubEnv('OWNER_EMAIL', 'owner@example.test');
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(visitRoutes);
});

beforeEach(async () => {
  await prisma.dailyCount.deleteMany();
  mocks.user.mockResolvedValue(OWNER);
});

afterAll(async () => {
  await prisma.dailyCount.deleteMany();
  await app.close();
  await prisma.$disconnect();
});

describe('visitor numbers', () => {
  it('adds up visits that arrive at the same moment', async () => {
    const answers = await Promise.all(Array.from({ length: 12 }, () => count('shared.visit')));
    expect(new Set(answers.map((answer) => answer.statusCode))).toEqual(new Set([204]));
    expect(await prisma.dailyCount.findMany()).toMatchObject([{ name: 'shared.visit', count: 12 }]);
  });

  it('counts nothing but the names it knows', async () => {
    for (const name of ['mia@example.test', 'share', 'home']) {
      expect((await count(name)).statusCode).not.toBe(204);
    }
    expect(await prisma.dailyCount.count()).toBe(0);
  });

  it('shows the numbers only to the owner with a confirmed address', async () => {
    const see = async (user: unknown) => {
      mocks.user.mockResolvedValue(user);
      const allowed = (await app.inject('/api/admin/access')).json().allowed as boolean;
      return [(await app.inject('/api/admin/visitors?days=7')).statusCode, allowed];
    };
    expect(await see(OWNER)).toEqual([200, true]);
    expect(await see(null)).toEqual([404, false]);
    expect(await see({ ...OWNER, emailVerified: false })).toEqual([404, false]);
    expect(await see({ ...OWNER, email: 'mia@example.test' })).toEqual([404, false]);
    vi.stubEnv('OWNER_EMAIL', '');
    vi.stubEnv('ERROR_ALERT_EMAIL', '');
    expect(await see({ ...OWNER, email: '' })).toEqual([404, false]);
    vi.stubEnv('OWNER_EMAIL', 'owner@example.test');
  });

  it('reports the chosen days, and accounts that came some other way', async () => {
    // A day long ago, so that other tests' accounts are not in it.
    const now = Date.UTC(2001, 5, 20, 12);
    const day = 24 * 60 * 60 * 1000;
    await addOne('home.visit', now - 9 * day);
    await addOne('shared.visit', now - 2 * day);
    await addOne('shared.visit', now);
    await addOne('shared.account', now);
    await addOne('print', now);

    const before = await prisma.user.count();
    const user = await prisma.user.create({ data: { email: `visits-${randomUUID()}@a.test` } });
    const report = await visitReport(7, now);
    await prisma.user.delete({ where: { id: user.id } });

    expect(report).toMatchObject({ since: '2001-06-11', printed: 1, shared: 0 });
    expect(report.perDay.map((item) => item.visits)).toEqual([0, 0, 0, 0, 1, 0, 1]);
    expect(report.perDay.at(-1)?.day).toBe('2001-06-20');
    const row = (source: string) => report.sources.find((item) => item.source === source);
    expect(row('home')).toMatchObject({ visits: 0 });
    expect(row('shared')).toMatchObject({ visits: 2, fish: 0, accounts: 1 });
    expect(row('other')).toMatchObject({ visits: 0, accounts: before });
  });
});
