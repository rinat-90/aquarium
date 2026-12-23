import { afterAll, describe, expect, it } from 'vitest';

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('This integration test requires the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');

afterAll(() => prisma.$disconnect());

describe('database connection', () => {
  it('does not wait for the disk when saving', async () => {
    const rows = await prisma.$queryRaw<Array<{ synchronous_commit: string }>>`
      SHOW synchronous_commit
    `;
    expect(rows[0]?.synchronous_commit).toBe('off');
  });
});
