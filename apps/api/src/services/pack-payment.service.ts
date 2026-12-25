import Stripe from 'stripe';
import { prisma } from '@aquarium/database';
import type { Pack } from '@aquarium/aquarium-engine/packs';
import { sendPackEmail } from '../lib/pack-email.js';
import { lockOwner, type Transaction } from './capacity.service.js';
import { findPack } from './pack-catalog.service.js';
import { addPack, removePackIn } from './pack.service.js';

/** How long a paid pack can be given back for the money. */
const REFUND_DAYS = 14;

/** Stripe's tax category "Software as a service, personal use". */
const TAX_CODE = 'txcd_10103000';

export const isRefundable = (purchase: { createdAt: Date }) =>
  Date.now() - purchase.createdAt.getTime() < REFUND_DAYS * 24 * 60 * 60 * 1000;

const activePurchase = (userId: string, packId: string) =>
  prisma.packPurchase.findFirst({ where: { userId, packId, refundedAt: null } });

/** What giving back means for each pack the person paid for. */
export async function paidPacks(userId: string): Promise<Record<string, 'refund' | 'too-late'>> {
  const purchases = await prisma.packPurchase.findMany({ where: { userId, refundedAt: null } });
  return Object.fromEntries(
    purchases.map((purchase) => [
      purchase.packId,
      isRefundable(purchase) ? ('refund' as const) : ('too-late' as const),
    ]),
  );
}

/** Other saves may be lost in a database crash. One about money waits for the disk. */
const saveForSure = (tx: Transaction) => tx.$executeRaw`SET LOCAL synchronous_commit = on`;

/** Opens a payment page at Stripe. `returnTo` is a path on the website. */
export async function startCheckout(stripe: Stripe, userId: string, pack: Pack, returnTo: string) {
  const site = new URL(process.env.WEB_APP_URL ?? 'http://localhost:5173');
  const page = new URL(returnTo, site);
  if (page.origin !== site.origin) throw new Error('A payment must return to this website');
  page.searchParams.set('checkout', 'canceled');

  const session = await stripe.checkout.sessions.create({
    mode: 'payment',
    line_items: [
      {
        quantity: 1,
        price_data: {
          currency: 'usd',
          unit_amount: pack.price,
          // The price on the pack is what the parent pays, everywhere.
          tax_behavior: 'inclusive',
          product_data: { name: `${pack.name} pack`, tax_code: TAX_CODE },
        },
      },
    ],
    // Stripe is the seller: it files the taxes and sends the receipts.
    managed_payments: { enabled: process.env.STRIPE_MANAGED_PAYMENTS !== 'off' },
    metadata: { userId, packId: pack.id },
    // Stripe fills in the braces, so they must not be encoded.
    success_url: page.href.replace('checkout=canceled', 'checkout={CHECKOUT_SESSION_ID}'),
    cancel_url: page.href,
  });
  if (!session.url) throw new Error('Stripe gave no payment page');
  return session.url;
}

async function refund(stripe: Stripe, sessionId: string, paymentId: string) {
  try {
    await stripe.refunds.create(
      { payment_intent: paymentId },
      // However often this is asked, the money goes back once.
      { idempotencyKey: `pack-refund-${sessionId}` },
    );
  } catch (error) {
    // Someone sent it back at Stripe already.
    if (error instanceof Stripe.errors.StripeError && error.code === 'charge_already_refunded') {
      return;
    }
    throw error;
  }
}

/**
 * Gives the pack that a payment was for. Both Stripe and the returning browser
 * ask for this, in any order and more than once, so Stripe is asked what is true
 * until the payment is saved here. Asking again would only keep the parent waiting.
 *
 * Returns null for a payment that is not for a pack, or not by `userId` if that is given.
 */
export async function finishCheckout(
  stripe: Stripe,
  sessionId: string,
  onlyFor?: string,
): Promise<'got' | 'waiting' | 'refunded' | null> {
  const saved = await prisma.packPurchase.findUnique({ where: { id: sessionId } });
  if (saved) {
    if (onlyFor && onlyFor !== saved.userId) return null;
    return saved.refundedAt ? 'refunded' : 'got';
  }

  const session = await stripe.checkout.sessions.retrieve(sessionId, {
    expand: ['payment_intent.latest_charge'],
  });
  const { userId, packId } = session.metadata ?? {};
  if (!userId || !packId || (onlyFor && onlyFor !== userId)) return null;
  if (session.livemode) throw new Error('A real payment arrived while only tests are allowed');

  const payment = session.payment_intent;
  // Bank payments can take days. Stripe tells when the money has arrived.
  if (session.payment_status !== 'paid' || !payment || typeof payment === 'string') {
    return 'waiting';
  }
  const charge = payment.latest_charge;
  const isRefunded = typeof charge === 'object' && charge !== null && charge.refunded;

  const result = await prisma.$transaction(async (tx) => {
    await saveForSure(tx);
    await lockOwner(tx, userId);
    const known = await tx.packPurchase.findUnique({ where: { id: sessionId } });
    if (known) return known.refundedAt ? 'refunded' : 'got';
    if (isRefunded) return 'refunded';

    // The account or the pack is gone, or two payment pages were open and both got paid.
    const pack = await findPack(packId, tx);
    const buyer = await tx.user.findUnique({
      where: { id: userId },
      select: { email: true, name: true },
    });
    if (!pack || !buyer) return 'nobody';
    const paid = { userId, packId };
    if (await tx.packPurchase.findFirst({ where: { ...paid, refundedAt: null } })) return 'twice';

    await tx.packPurchase.create({
      data: {
        id: sessionId,
        ...paid,
        packName: pack.name,
        amount: session.amount_total ?? pack.price,
        paymentId: payment.id,
      },
    });
    await addPack(userId, packId, tx);
    return { buyer, pack };
  });

  if (result === 'nobody' || result === 'twice') {
    await refund(stripe, sessionId, payment.id);
    return result === 'twice' ? 'got' : 'refunded';
  }
  if (typeof result === 'object') {
    // Only the call that saved the payment gets here, so there is one email for it.
    // Nobody waits for it, and a failed one is reported and does not undo the purchase.
    void sendPackEmail(result.buyer, result.pack).catch(() => undefined);
    return 'got';
  }
  return result;
}

/** Takes the pack of a refunded payment back. Returns the aquariums that changed. */
export async function takeRefundedPack(paymentId: string): Promise<string[]> {
  const purchase = await prisma.packPurchase.findUnique({ where: { paymentId } });
  if (!purchase) return [];
  const { userId, packId } = purchase;

  return prisma.$transaction(async (tx) => {
    await saveForSure(tx);
    await lockOwner(tx, userId);
    const marked = await tx.packPurchase.updateMany({
      where: { paymentId, refundedAt: null },
      data: { refundedAt: new Date() },
    });
    return marked.count === 0 ? [] : ((await removePackIn(tx, userId, packId)) ?? []);
  });
}

/**
 * Sends the money for a pack back and takes the pack. Returns the aquariums that
 * changed, 'too-late' after the 14 days, or null if the pack was not paid for.
 */
export async function refundPack(stripe: Stripe | undefined, userId: string, packId: string) {
  const purchase = await activePurchase(userId, packId);
  if (!purchase) return null;
  if (!isRefundable(purchase)) return 'too-late' as const;
  if (!stripe) throw new Error('A paid pack cannot be refunded while payments are off');
  await refund(stripe, purchase.id, purchase.paymentId);
  return takeRefundedPack(purchase.paymentId);
}
