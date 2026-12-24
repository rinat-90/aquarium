import type { FastifyBaseLogger } from 'fastify';
import Stripe from 'stripe';

/** Keys of Stripe's test mode and sandboxes. No real money can move with them. */
const TEST_KEY = /^(sk|rk)_test_/;

let client: { key: string; stripe: Stripe } | undefined;

/**
 * Stripe, or null while payments are not set up. Real-money keys count as not
 * set up: families cannot buy yet, and nobody should be charged by a mistake.
 */
export function payments(): { stripe: Stripe; webhookSecret: string } | null {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (!key || !webhookSecret || !TEST_KEY.test(key)) return null;
  if (client?.key !== key) {
    client = {
      key,
      stripe: new Stripe(key, {
        httpClient: Stripe.createFetchHttpClient((url, init) => fetch(url, init)),
        timeout: 20_000,
      }),
    };
  }
  return { stripe: client.stripe, webhookSecret };
}

/** Says at the start why payments are off, if someone began to set them up. */
export function checkPaymentSettings(log: FastifyBaseLogger) {
  const key = process.env.STRIPE_SECRET_KEY?.trim();
  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET?.trim();
  if (key && !TEST_KEY.test(key)) {
    log.error('STRIPE_SECRET_KEY is not a test key, so payments stay off');
  } else if (Boolean(key) !== Boolean(webhookSecret)) {
    log.warn('Payments need both STRIPE_SECRET_KEY and STRIPE_WEBHOOK_SECRET, so they stay off');
  }
}
