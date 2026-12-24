import type { FastifyInstance } from 'fastify';
import type Stripe from 'stripe';
import { payments } from '../lib/stripe.js';
import { notifyAquariumChanged } from '../realtime/socket.js';
import { finishCheckout, takeRefundedPack } from '../services/pack-payment.service.js';

/** Where Stripe tells about payments and refunds, also when the browser was closed. */
export async function stripeWebhookRoutes(app: FastifyInstance) {
  // The signature covers the exact bytes. Only the routes in here get them unparsed.
  app.removeContentTypeParser('application/json');
  app.addContentTypeParser('application/json', { parseAs: 'buffer' }, (_request, body, done) =>
    done(null, body),
  );

  app.post('/api/stripe/webhook', async (request, reply) => {
    const active = payments();
    if (!active) return reply.code(404).send({ error: 'Not found' });
    const { stripe, webhookSecret } = active;

    let event: Stripe.Event;
    try {
      event = stripe.webhooks.constructEvent(
        request.body as Buffer,
        request.headers['stripe-signature'] ?? '',
        webhookSecret,
      );
    } catch {
      return reply.code(400).send({ error: 'Wrong signature' });
    }

    // An error answer makes Stripe send the event again later.
    switch (event.type) {
      case 'checkout.session.completed':
      case 'checkout.session.async_payment_succeeded':
        await finishCheckout(stripe, event.data.object.id);
        break;
      case 'charge.refunded': {
        const { refunded, payment_intent: payment } = event.data.object;
        // A part of the money back, sent by hand, does not take the pack.
        if (!refunded || !payment) break;
        const changed = await takeRefundedPack(typeof payment === 'string' ? payment : payment.id);
        for (const aquariumId of changed) notifyAquariumChanged(aquariumId);
        break;
      }
    }
    return { received: true };
  });
}
