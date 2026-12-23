import type { FastifyBaseLogger } from 'fastify';
import { prisma } from '@aquarium/database';

import { reportServerError } from './error-alerts.js';
import { drawingBucket, readTextureFromDisk, TEXTURE_KEY_PATTERN } from './texture-storage.js';

/** Some drawings were lost before there was a second copy. Only a new loss is worth an alert. */
const COPIES_SINCE = new Date('2026-12-23T06:00:00Z');

const SYNC_INTERVAL_MS = 24 * 60 * 60 * 1000;

/**
 * Copy every drawing that is on the disk but not in the bucket yet: drawings
 * made before the bucket existed, and uploads that the bucket missed.
 * It never changes or deletes files on the disk.
 */
export async function syncDrawingsToBucket(log: FastifyBaseLogger) {
  if (!drawingBucket) return;

  const fish = await prisma.fish.findMany({
    where: { paintKey: { not: null } },
    select: { id: true, paintKey: true, createdAt: true },
  });

  const result = { total: 0, copied: 0, missing: 0, failed: 0 };

  for (const { id, paintKey, createdAt } of fish) {
    if (!paintKey || !TEXTURE_KEY_PATTERN.test(paintKey)) continue;
    result.total += 1;

    try {
      if (await drawingBucket.has(paintKey)) continue;

      const data = await readTextureFromDisk(paintKey);

      if (data) {
        await drawingBucket.put(paintKey, data);
        result.copied += 1;
      }

      // The fish may have been deleted or redrawn in the meantime.
      const stillUsed = await prisma.fish.count({ where: { paintKey } });

      if (!stillUsed) {
        await drawingBucket.remove(paintKey);
      } else if (!data) {
        result.missing += 1;
        log.warn(
          { fishId: id, createdAt, paintKey },
          'Fish texture is missing from both the disk and the bucket',
        );
        if (createdAt >= COPIES_SINCE) {
          reportServerError(
            new Error('A drawing is missing from the disk and the bucket'),
            'drawing copies',
          );
        }
      }
    } catch (error) {
      result.failed += 1;
      log.warn({ err: error, paintKey }, 'Could not copy fish texture to the bucket');
      reportServerError(error, 'drawing copies');
    }
  }

  log.info(result, 'Drawings checked against the bucket');
}

/** Check once at startup and then daily, without holding up the server. */
export function startDrawingSync(log: FastifyBaseLogger) {
  const run = () =>
    void syncDrawingsToBucket(log).catch((error: unknown) => {
      log.error({ err: error }, 'Drawing sync failed');
      reportServerError(error, 'drawing copies');
    });

  run();
  setInterval(run, SYNC_INTERVAL_MS).unref();
}
