import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, beforeAll, beforeEach, afterEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ user: vi.fn() }));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.user }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: vi.fn(),
  disconnectGuests: vi.fn(),
}));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('This integration test requires the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { aquariumRoutes } = await import('../routes/aquariums.js');
const { fishRoutes } = await import('../routes/fish.js');

let app: ReturnType<typeof Fastify>;
let ownerId: string;
let id: string;

const lastUsedAt = async () =>
  (await prisma.aquarium.findUniqueOrThrow({ where: { id } })).lastUsedAt;

beforeAll(async () => {
  app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(aquariumRoutes);
  await app.register(fishRoutes);
});

beforeEach(async () => {
  const user = await prisma.user.create({ data: { email: `used-${randomUUID()}@example.test` } });
  ownerId = user.id;
  mocks.user.mockResolvedValue(user);
  id = (await prisma.aquarium.create({ data: { ownerId, isDefault: true } })).id;
});

afterEach(() => prisma.user.delete({ where: { id: ownerId } }));

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('the aquarium used last', () => {
  it('is remembered when the owner opens it, but not when it is only read', async () => {
    await app.inject({ url: '/aquariums' });
    await app.inject({ url: `/aquariums/${id}` });
    expect(await lastUsedAt()).toBeNull();

    const opened = await app.inject({ method: 'POST', url: `/aquariums/${id}/opened` });
    expect(opened.statusCode).toBe(204);
    expect(await lastUsedAt()).toBeInstanceOf(Date);
  });

  it.each([
    ['renaming it', 'PATCH', (): string => `/aquariums/${id}`, (): object => ({ name: 'Reef' })],
    [
      'adding a fish',
      'POST',
      (): string => '/fish',
      (): object => ({ name: 'Bubbles', aquariumId: id }),
    ],
  ] as const)('is remembered after %s', async (_, method, url, payload) => {
    await app.inject({ method, url: url(), payload: payload() });
    expect(await lastUsedAt()).toBeInstanceOf(Date);
  });

  it('does not change for letting guests in', async () => {
    await app.inject({ method: 'PUT', url: `/aquariums/${id}/guests`, payload: { open: true } });
    expect(await lastUsedAt()).toBeNull();
  });

  it('cannot be set by a stranger', async () => {
    const stranger = await prisma.user.create({ data: { email: `${randomUUID()}@example.test` } });
    mocks.user.mockResolvedValue(stranger);
    const response = await app.inject({ method: 'POST', url: `/aquariums/${id}/opened` });
    expect(response.statusCode).toBe(404);
    expect(await lastUsedAt()).toBeNull();
    await prisma.user.delete({ where: { id: stranger.id } });
  });
});
