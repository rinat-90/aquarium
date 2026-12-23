import { mkdtemp, readdir, rm, writeFile } from 'node:fs/promises';
import { createServer, type Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { FastifyBaseLogger } from 'fastify';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ findMany: vi.fn(), count: vi.fn(), alert: vi.fn() }));

vi.mock('@aquarium/database', () => ({
  prisma: { fish: { findMany: mocks.findMany, count: mocks.count } },
}));

vi.mock('../lib/error-alerts.js', () => ({ reportServerError: mocks.alert }));

const key = '11111111-1111-4111-8111-111111111111.png';
const otherKey = '22222222-2222-4222-8222-222222222222.png';
const drawnFish = (paintKey: string, createdAt = new Date('2026-12-01')) => ({
  id: 'fish-1',
  createdAt,
  paintKey,
});
const drawing = Buffer.from('a drawing');
const log = { info: vi.fn(), warn: vi.fn(), error: vi.fn() };
const logger = log as unknown as FastifyBaseLogger;

// A stand-in for the bucket that keeps objects in memory.
const objects = new Map<string, Buffer>();
let failing = false;
let server: Server;
let directory: string;

async function load() {
  vi.resetModules();
  return {
    ...(await import('../lib/texture-storage.js')),
    ...(await import('../lib/sync-drawings.js')),
  };
}

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.count.mockResolvedValue(1);
  objects.clear();
  failing = false;
  directory = await mkdtemp(join(tmpdir(), 'drawings-'));

  server = createServer((request, response) => {
    const chunks: Buffer[] = [];
    request.on('data', (chunk: Buffer) => chunks.push(chunk));
    request.on('end', () => {
      const name = request.url!.replace('/fish-drawings/', '');
      if (failing || !request.headers.authorization?.startsWith('AWS4-HMAC-SHA256')) {
        return response.writeHead(403).end();
      }
      if (request.method === 'PUT') {
        objects.set(name, Buffer.concat(chunks));
        return response.writeHead(200).end();
      }
      if (request.method === 'DELETE') {
        objects.delete(name);
        return response.writeHead(204).end();
      }
      const found = objects.get(name);
      return found ? response.writeHead(200).end(found) : response.writeHead(404).end();
    });
  });
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve));

  vi.stubEnv('STORAGE_DIR', directory);
  vi.stubEnv(
    'DRAWINGS_BUCKET_ENDPOINT',
    `http://127.0.0.1:${(server.address() as AddressInfo).port}`,
  );
  vi.stubEnv('DRAWINGS_BUCKET_NAME', 'fish-drawings');
  vi.stubEnv('DRAWINGS_BUCKET_ACCESS_KEY_ID', 'id');
  vi.stubEnv('DRAWINGS_BUCKET_SECRET_ACCESS_KEY', 'secret');
  vi.stubEnv('DRAWINGS_BUCKET_URL_STYLE', 'path');
});

afterEach(async () => {
  vi.unstubAllEnvs();
  server.closeAllConnections();
  await new Promise((resolve) => server.close(resolve));
  await rm(directory, { recursive: true });
});

describe('two copies of every drawing', () => {
  it('saves to both places and removes from both', async () => {
    const storage = await load();
    await storage.saveTexture(key, drawing, logger);
    expect(await readdir(directory)).toEqual([key]);
    expect(objects.get(key)).toEqual(drawing);

    await storage.removeTextures([key], logger);
    expect(await readdir(directory)).toEqual([]);
    expect(objects.size).toBe(0);
  });

  it('reads from the bucket when the disk has lost the drawing', async () => {
    objects.set(key, drawing);
    const storage = await load();
    expect(await storage.readTexture(key)).toEqual(drawing);
    expect(await storage.readTexture(otherKey)).toBeNull();
  });

  it('still saves to the disk when the bucket fails', async () => {
    failing = true;
    const storage = await load();
    await storage.saveTexture(key, drawing, logger);
    expect(await storage.readTexture(key)).toEqual(drawing);
    expect(log.warn).toHaveBeenCalledOnce();
  });

  it('works without a bucket', async () => {
    vi.stubEnv('DRAWINGS_BUCKET_NAME', '');
    const storage = await load();
    await storage.saveTexture(key, drawing, logger);
    expect(await storage.readTexture(key)).toEqual(drawing);
    expect(await storage.readTexture(otherKey)).toBeNull();
    await storage.syncDrawingsToBucket(logger);
    expect(mocks.findMany).not.toHaveBeenCalled();
  });
});

describe('copying older drawings to the bucket', () => {
  it('copies only what the bucket lacks and keeps the disk as it was', async () => {
    await writeFile(join(directory, key), drawing);
    objects.set(otherKey, drawing);
    mocks.findMany.mockResolvedValue([drawnFish(key), drawnFish(otherKey)]);

    await (await load()).syncDrawingsToBucket(logger);

    expect(objects.get(key)).toEqual(drawing);
    expect(await readdir(directory)).toEqual([key]);
    expect(log.info).toHaveBeenCalledWith(
      { total: 2, copied: 1, missing: 0, failed: 0 },
      expect.any(String),
    );
  });

  it('does not keep a copy of a fish deleted during the sync', async () => {
    await writeFile(join(directory, key), drawing);
    mocks.findMany.mockResolvedValue([drawnFish(key)]);
    mocks.count.mockResolvedValue(0);

    await (await load()).syncDrawingsToBucket(logger);
    expect(objects.size).toBe(0);
  });

  it('reports drawings missing everywhere and goes on after a failure', async () => {
    mocks.findMany.mockResolvedValue([drawnFish(key)]);
    const { syncDrawingsToBucket } = await load();

    await syncDrawingsToBucket(logger);
    expect(log.info).toHaveBeenLastCalledWith(
      { total: 1, copied: 0, missing: 1, failed: 0 },
      expect.any(String),
    );

    failing = true;
    await syncDrawingsToBucket(logger);
    expect(log.info).toHaveBeenLastCalledWith(
      { total: 1, copied: 0, missing: 0, failed: 1 },
      expect.any(String),
    );
  });

  it('names the fish, and alerts only for drawings lost since the disk is permanent', async () => {
    const { syncDrawingsToBucket } = await load();

    mocks.findMany.mockResolvedValue([drawnFish(key, new Date('2026-10-10'))]);
    await syncDrawingsToBucket(logger);
    expect(log.warn).toHaveBeenCalledWith(
      expect.objectContaining({ fishId: 'fish-1', paintKey: key }),
      expect.any(String),
    );
    expect(mocks.alert).not.toHaveBeenCalled();

    mocks.findMany.mockResolvedValue([drawnFish(key)]);
    await syncDrawingsToBucket(logger);
    expect(mocks.alert).toHaveBeenCalledOnce();
  });
});
