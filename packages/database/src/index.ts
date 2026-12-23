import 'dotenv/config';

import { PrismaClient } from './generated/prisma/client.js';
import { PrismaPg } from '@prisma/adapter-pg';

const connectionString = process.env.DATABASE_URL;

if (!connectionString) {
  throw new Error('DATABASE_URL is not configured');
}

const adapter = new PrismaPg({
  connectionString,
  // Saves return before the database's disk confirms them. In production that
  // disk can take seconds. A database crash can lose the last few saves, but it
  // never leaves half-written data. Remove this line to wait for the disk again.
  options: '-c synchronous_commit=off',
});

export const prisma = new PrismaClient({
  adapter,
  log: process.env.NODE_ENV === 'development' ? ['query', 'warn', 'error'] : ['error'],
});

export { PrismaClient };
export * from './generated/prisma/enums.js';
export * from './generated/prisma/models.js';
