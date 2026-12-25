import { randomUUID } from 'node:crypto';
import Stripe from 'stripe';

type Session = {
  id: string;
  url: string;
  payment: string;
  paid: boolean;
  refunded: boolean;
  request: Record<string, string>;
};

/** Answers like the few parts of Stripe that packs use. Give `fetch` to the API. */
export class FakeStripe {
  readonly webhookSecret = 'whsec_fake';
  readonly sessions = new Map<string, Session>();
  /** The payments that were sent back through the API. */
  readonly refunds: string[] = [];
  broken = false;
  private readonly answers = new Map<string, unknown>();
  private readonly pageUrl: (id: string) => string;

  constructor(pageUrl = (id: string) => `https://checkout.stripe.com/c/pay/${id}`) {
    this.pageUrl = pageUrl;
  }

  pay(id: string) {
    this.sessions.get(id)!.paid = true;
  }

  refund(id: string) {
    this.sessions.get(id)!.refunded = true;
  }

  private charge(session: Session) {
    const { payment, refunded } = session;
    return { id: `ch_${payment}`, object: 'charge', payment_intent: payment, refunded };
  }

  private toJson(session: Session) {
    const { request } = session;
    return {
      id: session.id,
      object: 'checkout.session',
      url: session.url,
      livemode: false,
      amount_total: Number(request['line_items[0][price_data][unit_amount]']),
      metadata: { userId: request['metadata[userId]'], packId: request['metadata[packId]'] },
      payment_status: session.paid ? 'paid' : 'unpaid',
      payment_intent: session.paid
        ? { id: session.payment, object: 'payment_intent', latest_charge: this.charge(session) }
        : null,
    };
  }

  /** A signed message, as Stripe sends it. */
  event(type: string, sessionId: string) {
    const session = this.sessions.get(sessionId);
    const object = type === 'charge.refunded' && session ? this.charge(session) : { id: sessionId };
    const body = JSON.stringify({
      id: `evt_${randomUUID()}`,
      object: 'event',
      type,
      data: { object },
    });
    const signature = Stripe.webhooks.generateTestHeaderString({
      payload: body,
      secret: this.webhookSecret,
    });
    return { body, signature };
  }

  fetch = async (input: string | URL | Request, init?: RequestInit): Promise<Response> => {
    const url = new URL(input instanceof Request ? input.url : input);
    if (url.host !== 'api.stripe.com') throw new Error(`Unexpected request to ${url.host}`);
    const answer = (status: number, body: unknown) => Response.json(body, { status });
    const refuse = (status: number, message: string, code?: string) =>
      answer(status, { error: { type: 'invalid_request_error', message, code } });
    if (this.broken) return refuse(401, 'Invalid API Key provided: sk_test_fake');

    const repeatKey = new Headers(init?.headers).get('idempotency-key');
    if (repeatKey && this.answers.has(repeatKey)) return answer(200, this.answers.get(repeatKey));
    const request = Object.fromEntries(new URLSearchParams(String(init?.body ?? '')));

    let result: unknown;
    const sessionId = /^\/v1\/checkout\/sessions\/(\w+)$/.exec(url.pathname)?.[1];
    if (init?.method === 'POST' && url.pathname === '/v1/checkout/sessions') {
      const id = `cs_test_${randomUUID().replaceAll('-', '')}`;
      const session = {
        id,
        url: this.pageUrl(id),
        payment: `pi_${id}`,
        paid: false,
        refunded: false,
        request,
      };
      this.sessions.set(id, session);
      result = this.toJson(session);
    } else if (sessionId) {
      const session = this.sessions.get(sessionId);
      if (!session) return refuse(404, 'No such checkout session');
      result = this.toJson(session);
    } else if (init?.method === 'POST' && url.pathname === '/v1/refunds') {
      const paid = [...this.sessions.values()].find(
        ({ payment }) => payment === request.payment_intent,
      );
      if (!paid) return refuse(404, 'No such payment_intent');
      if (paid.refunded) {
        return refuse(400, 'Charge has already been refunded.', 'charge_already_refunded');
      }
      paid.refunded = true;
      this.refunds.push(paid.payment);
      result = { id: `re_${paid.payment}`, object: 'refund', status: 'succeeded' };
    } else {
      return refuse(404, `Unknown address ${url.pathname}`);
    }
    if (repeatKey) this.answers.set(repeatKey, result);
    return answer(200, result);
  };
}
