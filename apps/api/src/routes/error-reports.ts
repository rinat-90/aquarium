import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { reportBrowserError } from '../lib/error-alerts.js';
import { describeBrowser } from '../lib/scrub.js';

const reportBody = z.object({
  source: z.enum(['web', 'tv', 'app']),
  name: z.string().max(80),
  message: z.string().max(1000),
  stack: z.string().max(6000).optional(),
  page: z.string().max(300).optional(),
  version: z
    .string()
    .regex(/^[\w.-]{1,40}$/)
    .optional(),
});

const MAX_REPORTS_PER_MINUTE = 60;

/**
 * Errors from browsers. A TV or the login page has no session, so this is open to
 * anyone. It never looks at who sent the report.
 */
export async function errorReportRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();
  let windowStart = 0;
  let accepted = 0;

  api.post(
    '/api/error-reports',
    { bodyLimit: 16 * 1024, schema: { body: reportBody } },
    async (request, reply) => {
      if (Date.now() - windowStart >= 60_000) {
        windowStart = Date.now();
        accepted = 0;
      }
      if (++accepted <= MAX_REPORTS_PER_MINUTE) {
        reportBrowserError({
          ...request.body,
          browser: describeBrowser(request.headers['user-agent']),
        });
      }
      return reply.code(204).send();
    },
  );
}
