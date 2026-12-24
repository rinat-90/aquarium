import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';
import { z } from 'zod';
import { sendEmail } from '../lib/mailer.js';
import { createCounter, feedbackLimit } from '../lib/rate-limit.js';
import { describeBrowser } from '../lib/scrub.js';
import { siteOwnerEmail } from '../lib/site-owner.js';

const REACHED_TV = {
  alone: 'Yes, without help',
  helped: 'Yes, with help',
  no: 'No',
} as const;
const AGAIN = { yes: 'Yes', no: 'No' } as const;

const feedbackBody = z
  .object({
    message: z.string().trim().max(2000).default(''),
    reachedTv: z.enum(['alone', 'helped', 'no']).optional(),
    again: z.enum(['yes', 'no']).optional(),
    email: z.email().max(200).optional(),
    /** People never see this field. Programs that fill in every form do. */
    extra: z.string().max(200).optional(),
  })
  .refine((body) => body.message || body.reachedTv || body.again, 'Nothing was filled in');

const DAY = 24 * 60 * 60_000;
/** The mail service allows a limited number of emails a day, and sign-ups need them too. */
const MAX_EMAILS_PER_DAY = 30;

/**
 * Words from families, with or without an account. They go straight to the owner's
 * inbox: nothing is stored or logged, and an account is never attached to them.
 */
export async function feedbackRoutes(app: FastifyInstance) {
  const api = app.withTypeProvider<ZodTypeProvider>();
  const allow = createCounter(MAX_EMAILS_PER_DAY, DAY);

  api.post(
    '/api/feedback',
    { ...feedbackLimit, bodyLimit: 16 * 1024, schema: { body: feedbackBody } },
    async (request, reply) => {
      const { message, reachedTv, again, email, extra } = request.body;
      if (extra) return reply.code(204).send();

      const to = siteOwnerEmail();
      if (!to) throw new Error('Feedback has no address: set OWNER_EMAIL or ERROR_ALERT_EMAIL');
      if (!allow('all')) {
        return reply.code(429).send({ error: 'Too much feedback today. Please write an email.' });
      }

      await sendEmail({
        to,
        subject: 'Drawarium feedback',
        ...(email ? { replyTo: email } : {}),
        text: [
          message || '(No message)',
          [
            `A paper drawing got onto the TV: ${reachedTv ? REACHED_TV[reachedTv] : 'not answered'}`,
            `The kids wanted to do it again: ${again ? AGAIN[again] : 'not answered'}`,
            `Sent from: ${describeBrowser(request.headers['user-agent'])}`,
            email ? `Reply to: ${email}` : 'No email address was left.',
          ].join('\n'),
        ].join('\n\n---\n'),
      });
      return reply.code(204).send();
    },
  );
}
