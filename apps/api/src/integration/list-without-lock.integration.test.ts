import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('This integration test requires the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { ensureDefaultAquarium } = await import('../services/aquarium.service.js');
const { aquariumAppearanceSchema } = await import('../schemas/aquarium.schema.js');

let ownerId: string;

beforeAll(async () => {
  const owner = await prisma.user.create({ data: { email: `list-${randomUUID()}@example.test` } });
  ownerId = owner.id;
});

afterAll(async () => {
  await prisma.user.delete({ where: { id: ownerId } });
  await prisma.$disconnect();
});

describe('ensureDefaultAquarium', () => {
  it('gives a new account an aquarium that is already decorated', async () => {
    const { appearance } = await ensureDefaultAquarium(ownerId);

    expect(aquariumAppearanceSchema.parse(appearance).themeId).toBe('sunken-ship');
  });

  it('does not wait for the user lock once the default exists', async () => {
    const created = await ensureDefaultAquarium(ownerId);

    const found = await prisma.$transaction(async (tx) => {
      // Another change holds the lock. Reading the default must still finish.
      await tx.$queryRaw`SELECT id FROM "User" WHERE id = ${ownerId} FOR UPDATE`;
      return Promise.race([
        ensureDefaultAquarium(ownerId),
        new Promise<null>((resolve) => setTimeout(() => resolve(null), 1500)),
      ]);
    });

    expect(found?.id).toBe(created.id);
  });
});
