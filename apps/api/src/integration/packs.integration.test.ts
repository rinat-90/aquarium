import { randomUUID } from 'node:crypto';
import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

const mocks = vi.hoisted(() => ({ changed: vi.fn(), sendEmail: vi.fn(async () => undefined) }));
vi.mock('../lib/mailer.js', () => ({ sendEmail: mocks.sendEmail }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: mocks.changed,
  disconnectGuests: vi.fn(),
}));

const databaseUrl = process.env.DATABASE_URL;
if (!databaseUrl || new URL(databaseUrl).pathname !== '/aquarium_test') {
  throw new Error('Pack integration tests require the aquarium_test database');
}

const { prisma } = await import('@aquarium/database');
const { auth } = await import('../lib/auth.js');
const { aquariumRoutes } = await import('../routes/aquariums.js');
const { fishRoutes } = await import('../routes/fish.js');
const { packRoutes } = await import('../routes/packs.js');
const { adminPackRoutes } = await import('../routes/admin-packs.js');
const { stripeWebhookRoutes } = await import('../routes/stripe-webhook.js');
const { FakeStripe } = await import('./fake-stripe.js');

const baseURL = process.env.BETTER_AUTH_URL ?? 'http://localhost:3001';
const PASSWORD = 'SecureTestPassword123!';
const emails: string[] = [];
const app = Fastify();

const LOOK = {
  background: 'ocean',
  substrate: 'sand',
  decorations: [],
  lighting: 'sunny',
  bubbles: 'some',
};
const statue = (id: string) => ({
  id,
  assetId: 'statue',
  x: 0.5,
  depth: 0.5,
  scale: 1,
  rotation: 0,
});

/** Signs up and in. The person who runs the site is the only one who sees packs. */
async function person({ runsSite = true } = {}) {
  const email = `packs-${randomUUID()}@example.test`;
  emails.push(email);
  if (runsSite) vi.stubEnv('OWNER_EMAIL', email);
  const authRequest = (path: string, body: object) =>
    auth.handler(
      new Request(new URL(`/api/auth/${path}`, baseURL), {
        method: 'POST',
        headers: { origin: 'http://localhost:5173', 'content-type': 'application/json' },
        body: JSON.stringify(body),
      }),
    );
  await authRequest('sign-up/email', { email, password: PASSWORD, name: 'Parent' });
  const { id } = await prisma.user.update({ where: { email }, data: { emailVerified: true } });
  const signedIn = await authRequest('sign-in/email', { email, password: PASSWORD });
  const cookie = signedIn.headers
    .getSetCookie()
    .map((value) => value.split(';', 1)[0])
    .join('; ');
  const send = (method: 'GET' | 'POST' | 'PATCH' | 'DELETE', url: string, payload?: object) =>
    app.inject({ method, url, headers: { cookie }, payload });
  const tank = async (appearance: object = LOOK) =>
    (await prisma.aquarium.create({ data: { ownerId: id, appearance } })).id;
  return {
    id,
    send,
    tank,
    access: async () => (await send('GET', '/api/packs')).json(),
    buy: async (pack: string, returnTo = '/aquariums/a?decorate=1&pack=x') =>
      (await send('POST', `/api/packs/${pack}`, { password: PASSWORD, returnTo })).json(),
    get: async (pack: string, password?: string) =>
      (await send('POST', `/api/packs/${pack}`, { password })).statusCode,
    save: async (aquarium: string, appearance: object) =>
      (await send('PATCH', `/aquariums/${aquarium}`, { appearance: { ...LOOK, ...appearance } }))
        .statusCode,
  };
}

beforeAll(async () => {
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  await app.register(aquariumRoutes);
  await app.register(fishRoutes);
  await app.register(packRoutes);
  await app.register(adminPackRoutes);
  await app.register(stripeWebhookRoutes);
});

afterEach(async () => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  mocks.changed.mockClear();
  mocks.sendEmail.mockReset().mockResolvedValue(undefined);
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
  await prisma.pack.deleteMany({ where: { id: { startsWith: 'test' } } });
});

afterAll(async () => {
  await app.close();
  await prisma.$disconnect();
});

describe('packs', () => {
  it('changes nothing for families: they see no packs and everything is free', async () => {
    const family = await person({ runsSite: false });
    const tank = await family.tank();

    expect(await family.access()).toEqual({
      open: false,
      packs: [],
      hidden: { themes: [], species: [], decorations: [] },
      owned: [],
      proof: 'nothing',
      signIns: [],
      payments: false,
      paid: {},
    });
    expect(await family.get('lost-worlds', PASSWORD)).toBe(404);
    expect(await family.save(tank, { themeId: 'sunken-city' })).toBe(200);
    const fish = await family.send('POST', '/fish', { name: 'Ink', species: 'octopus' });
    expect(fish.statusCode).toBe(201);
  });

  it('saves pack themes, decorations and animals only after getting the pack', async () => {
    const owner = await person();
    const tank = await owner.tank();
    const theme = { themeId: 'sunken-city' };
    const decoration = { themeId: 'sunny-reef', decorationInstances: [statue('new')] };
    const octopus = { name: 'Ink', species: 'octopus' };

    const refused = await owner.send('PATCH', `/aquariums/${tank}`, {
      appearance: { ...LOOK, ...theme },
    });
    expect([refused.statusCode, refused.json().error]).toEqual([
      403,
      'This needs the Lost Worlds pack.',
    ]);
    expect(await owner.save(tank, decoration)).toBe(403);
    expect((await owner.send('POST', '/fish', octopus)).statusCode).toBe(403);
    // A free fish cannot turn into a paid one either.
    const plain = (await owner.send('POST', '/fish', { name: 'Pip' })).json();
    expect((await owner.send('PATCH', `/fish/${plain.id}`, octopus)).statusCode).toBe(403);
    expect((await owner.send('POST', '/fish', { name: 'A', species: 'drawn' })).statusCode).toBe(
      201,
    );

    expect(await owner.get('lost-worlds', PASSWORD)).toBe(200);
    expect(await owner.access()).toMatchObject({ open: true, owned: ['lost-worlds'] });
    expect(await owner.save(tank, theme)).toBe(200);
    expect(await owner.save(tank, decoration)).toBe(200);
    expect((await owner.send('POST', '/fish', octopus)).statusCode).toBe(201);
    // The other packs are still locked.
    expect(await owner.save(tank, { themeId: 'reef-cave' })).toBe(403);
  });

  it('keeps what was in an aquarium before', async () => {
    const owner = await person();
    const before = { themeId: 'sunken-city', decorationInstances: [statue('old')] };
    const tank = await owner.tank({ ...LOOK, ...before });

    const moved = { ...before, bubbles: 'lots', decorationInstances: [{ ...statue('old'), x: 1 }] };
    expect(await owner.save(tank, moved)).toBe(200);
    expect(
      await owner.save(tank, { ...before, decorationInstances: [statue('old'), statue('new')] }),
    ).toBe(403);
  });

  it('asks for the password every time', async () => {
    const owner = await person();
    expect((await owner.access()).proof).toBe('password');
    expect(await owner.get('night-glow')).toBe(403);
    expect(await owner.get('night-glow', 'wrong')).toBe(403);
    expect(await owner.get('night-glow', PASSWORD)).toBe(200);
    expect(await owner.get('big-reef')).toBe(403);
    expect(await owner.get('no-such-pack', PASSWORD)).toBe(404);
    expect((await owner.access()).owned).toEqual(['night-glow']);
  });

  it('wants a new Google sign-in for each pack when there is no password', async () => {
    const owner = await person();
    await prisma.account.updateMany({ where: { userId: owner.id }, data: { password: null } });
    const signedInAt = (createdAt: Date) =>
      prisma.session.updateMany({ where: { userId: owner.id }, data: { createdAt } });

    await signedInAt(new Date(Date.now() - 6 * 60_000));
    expect((await owner.access()).proof).toBe('sign-in');
    expect(await owner.get('night-glow')).toBe(403);

    await signedInAt(new Date(Date.now() - 1000));
    expect((await owner.access()).proof).toBe('nothing');
    expect(await owner.get('night-glow')).toBe(200);
    expect(await owner.get('big-reef')).toBe(403);
  });

  it('takes a pack back: the theme goes, animals and decorations stay', async () => {
    const owner = await person();
    await owner.get('lost-worlds', PASSWORD);
    const themed = await owner.tank({
      ...LOOK,
      themeId: 'sunken-ruins',
      decorationInstances: [statue('mine')],
    });
    const other = await owner.tank({ ...LOOK, themeId: 'reef-cave' });
    await owner.send('POST', '/fish', { name: 'Ink', species: 'octopus', aquariumId: themed });
    mocks.changed.mockClear();

    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(204);

    const look = async (id: string) =>
      (await prisma.aquarium.findUniqueOrThrow({ where: { id } })).appearance;
    expect(await look(themed)).toMatchObject({
      themeId: 'sunken-ship',
      decorationInstances: [statue('mine')],
    });
    expect(await look(other)).toMatchObject({ themeId: 'reef-cave' });
    expect(await prisma.fish.count({ where: { aquariumId: themed, species: 'octopus' } })).toBe(1);
    expect(mocks.changed.mock.calls).toEqual([[themed]]);
    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(404);
  });

  it('disappears together with the account', async () => {
    const owner = await person();
    await owner.get('lost-worlds', PASSWORD);
    await prisma.user.delete({ where: { id: owner.id } });
    expect(await prisma.packOwnership.count({ where: { userId: owner.id } })).toBe(0);
  });
});

describe('publishing packs', () => {
  const PACK = {
    name: 'Test Winter',
    price: 299,
    themes: ['winter-sea'],
    species: ['turtle'],
    decorations: ['anchor-ice'],
    published: false,
  };
  const ADDRESS = '/api/admin/packs';

  it('is only for the owner of the site', async () => {
    const family = await person({ runsSite: false });
    for (const [method, url, body] of [
      ['GET', ADDRESS],
      ['POST', ADDRESS, PACK],
      ['POST', ADDRESS, { wrong: true }],
      ['PATCH', `${ADDRESS}/big-reef`, { price: 100 }],
      ['DELETE', `${ADDRESS}/big-reef`],
    ] as const) {
      expect((await family.send(method, url, body)).statusCode).toBe(404);
    }
    expect((await app.inject({ url: ADDRESS })).statusCode).toBe(404);
  });

  it('holds everything in a hidden pack back until it is in the shop', async () => {
    const owner = await person();
    const tank = await owner.tank();
    const theme = { themeId: 'winter-sea' };
    expect(await owner.save(tank, theme)).toBe(200);
    expect(await owner.save(tank, {})).toBe(200);

    const made = await owner.send('POST', ADDRESS, PACK);
    expect(made.json()).toEqual({ id: 'test-winter', ...PACK });
    const before = await owner.access();
    expect(before.packs.map((pack: { id: string }) => pack.id)).not.toContain('test-winter');
    expect(before.hidden).toEqual({
      themes: ['winter-sea'],
      species: ['turtle'],
      decorations: ['anchor-ice'],
    });
    expect(await owner.save(tank, theme)).toBe(403);
    expect((await owner.send('POST', '/fish', { name: 'T', species: 'turtle' })).json().error).toBe(
      'This is not available yet.',
    );
    expect(await owner.get('test-winter', PASSWORD)).toBe(404);

    const change = { published: true, price: 599 };
    expect((await owner.send('PATCH', `${ADDRESS}/test-winter`, change)).statusCode).toBe(200);
    expect((await owner.access()).packs).toContainEqual(
      expect.objectContaining({ id: 'test-winter', price: 599 }),
    );
    expect(await owner.get('test-winter', PASSWORD)).toBe(200);
    expect(await owner.save(tank, theme)).toBe(200);

    // Out of the shop again, it stays with whoever has it.
    await owner.send('PATCH', `${ADDRESS}/test-winter`, { published: false });
    expect((await owner.access()).packs).toContainEqual(
      expect.objectContaining({ id: 'test-winter' }),
    );
    expect(await owner.save(tank, { ...theme, decorationInstances: [statue('x')] })).toBe(403);
    expect((await owner.send('GET', ADDRESS)).json()).toContainEqual(
      expect.objectContaining({ id: 'test-winter', published: false, owners: 1 }),
    );
  });

  it('takes nothing away from people who have a pack', async () => {
    const owner = await person();
    await owner.send('POST', ADDRESS, { ...PACK, published: true });
    await owner.get('test-winter', PASSWORD);
    const url = `${ADDRESS}/test-winter`;
    expect((await owner.send('PATCH', url, { themes: [] })).statusCode).toBe(409);
    expect((await owner.send('DELETE', url)).statusCode).toBe(409);
    const more = { themes: ['winter-sea', 'kelp-forest'] };
    expect((await owner.send('PATCH', url, more)).json()).toMatchObject(more);

    await owner.send('DELETE', '/api/packs/test-winter');
    expect((await owner.send('PATCH', url, { themes: [] })).statusCode).toBe(200);
    expect((await owner.send('DELETE', url)).statusCode).toBe(200);
    expect((await owner.send('DELETE', url)).statusCode).toBe(404);
  });

  it('refuses what makes no sense', async () => {
    const owner = await person();
    const make = async (changes: object) =>
      (await owner.send('POST', ADDRESS, { ...PACK, ...changes })).statusCode;
    expect(await make({ price: 50 })).toBe(400);
    expect(await make({ price: 4.99 })).toBe(400);
    expect(await make({ name: ' ' })).toBe(400);
    expect(await make({ themes: ['no-such-theme'] })).toBe(400);
    // New aquariums and first fish need these.
    expect(await make({ themes: ['sunken-ship'] })).toBe(400);
    expect(await make({ species: ['clownfish'] })).toBe(400);
    expect(await make({ species: ['drawn'] })).toBe(400);
    // In the Lost Worlds pack.
    expect(await make({ species: ['octopus'] })).toBe(409);
    expect(await make({ themes: [], species: [], decorations: [], published: true })).toBe(409);

    // The same thing twice at once, and the same name twice.
    const both = await Promise.all([make({}), make({})]);
    expect(both.sort()).toEqual([200, 409]);
    const second = await owner.send('POST', ADDRESS, {
      ...PACK,
      themes: [],
      species: [],
      decorations: [],
    });
    expect(second.json().id).toBe('test-winter-2');
  });
});

describe('paying for packs', () => {
  function connectStripe(key = 'sk_test_fake') {
    const stripe = new FakeStripe();
    vi.stubGlobal('fetch', stripe.fetch);
    vi.stubEnv('STRIPE_SECRET_KEY', key);
    vi.stubEnv('STRIPE_WEBHOOK_SECRET', stripe.webhookSecret);
    vi.stubEnv('WEB_APP_URL', 'https://site.test');
    const tell = async (type: string, id: string, signature?: string) => {
      const event = stripe.event(type, id);
      const headers = {
        'content-type': 'application/json',
        'stripe-signature': signature ?? event.signature,
      };
      const url = '/api/stripe/webhook';
      return (await app.inject({ method: 'POST', url, headers, payload: event.body })).statusCode;
    };
    return { stripe, tell };
  }
  const finish = async (who: Awaited<ReturnType<typeof person>>, session: string) => {
    const answer = await who.send('POST', `/api/packs/checkout/${session}`);
    return answer.statusCode === 200 ? answer.json().status : answer.statusCode;
  };

  /** The emails about packs, without those about signing up. */
  const packEmails = () =>
    (mocks.sendEmail.mock.calls as unknown as [{ to: string; subject: string; text: string }][])
      .map(([email]) => email)
      .filter(({ subject }) => subject.endsWith('pack is ready'));

  it('opens a payment page and gives the pack only when it is paid', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    expect(await owner.access()).toMatchObject({ payments: true, paid: {} });
    expect(await owner.get('lost-worlds', 'wrong')).toBe(403);
    expect(stripe.sessions.size).toBe(0);

    const { url } = await owner.buy('lost-worlds');
    const [session] = stripe.sessions.values();
    expect(url).toBe(session.url);
    expect(session.request).toMatchObject({
      mode: 'payment',
      'managed_payments[enabled]': 'true',
      'line_items[0][price_data][unit_amount]': '499',
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][tax_behavior]': 'inclusive',
      'metadata[packId]': 'lost-worlds',
      success_url: 'https://site.test/aquariums/a?decorate=1&pack=x&checkout={CHECKOUT_SESSION_ID}',
      cancel_url: 'https://site.test/aquariums/a?decorate=1&pack=x&checkout=canceled',
    });

    expect(await finish(owner, session.id)).toBe('waiting');
    expect((await owner.access()).owned).toEqual([]);

    stripe.pay(session.id);
    // Stripe and the browser tell at the same time, and Stripe tells twice.
    await Promise.all([
      tell('checkout.session.completed', session.id),
      finish(owner, session.id),
      tell('checkout.session.completed', session.id),
    ]);
    expect(await owner.access()).toMatchObject({
      owned: ['lost-worlds'],
      paid: { 'lost-worlds': 'refund' },
    });
    expect(await prisma.packPurchase.findMany({ where: { userId: owner.id } })).toMatchObject([
      { packName: 'Lost Worlds', amount: 499 },
    ]);
    expect(stripe.refunds).toEqual([]);
    expect(await owner.get('lost-worlds', PASSWORD)).toBe(409);

    // However often the payment is told about, one email goes out.
    expect(packEmails()).toHaveLength(1);
    const { email } = await prisma.user.findUniqueOrThrow({ where: { id: owner.id } });
    expect(packEmails()[0]).toMatchObject({ to: email, subject: 'Your Lost Worlds pack is ready' });
    expect(packEmails()[0].text).toContain('https://site.test/profile');
  });

  it('gives the pack also when the email about it fails', async () => {
    const { stripe } = connectStripe();
    const owner = await person();
    await owner.buy('big-reef');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    mocks.sendEmail.mockRejectedValue(new Error('No connection'));
    expect(await finish(owner, session.id)).toBe('got');
    expect((await owner.access()).owned).toEqual(['big-reef']);
  });

  it('believes only Stripe, and gives a pack only to the one who paid', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    await owner.buy('big-reef');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    expect(await tell('checkout.session.completed', session.id, 't=1,v1=00')).toBe(400);
    const other = await person();
    expect(await finish(other, session.id)).toBe(404);
    expect(await finish(other, 'cs_test_unknown')).toBe(502);
    expect(
      await prisma.packOwnership.count({ where: { packId: 'big-reef', userId: owner.id } }),
    ).toBe(0);
  });

  it('does not ask Stripe again about a payment it has already saved', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    await owner.buy('big-reef');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    expect(await tell('checkout.session.completed', session.id)).toBe(200);

    stripe.broken = true;
    expect(await finish(owner, session.id)).toBe('got');
    const other = await person();
    expect(await finish(other, session.id)).toBe(404);
  });

  it('never leaves this website after paying', async () => {
    connectStripe();
    const owner = await person();
    for (const returnTo of ['https://evil.test/', '//evil.test/', '/\\\\evil.test/', 'x']) {
      const answer = await owner.send('POST', '/api/packs/big-reef', {
        password: PASSWORD,
        returnTo,
      });
      expect(answer.statusCode).toBe(400);
    }
  });

  it('sends the money back once and takes the pack for good', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    await owner.buy('lost-worlds');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    await finish(owner, session.id);
    const tank = await owner.tank({ ...LOOK, themeId: 'sunken-city' });

    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(204);
    expect(stripe.refunds).toEqual([session.payment]);
    expect(await tell('charge.refunded', session.id)).toBe(200);
    const { appearance } = await prisma.aquarium.findUniqueOrThrow({ where: { id: tank } });
    expect(appearance).toMatchObject({ themeId: 'sunken-ship' });

    // Opening the old address, or a late message, does not bring the pack back.
    expect(await finish(owner, session.id)).toBe('refunded');
    await tell('checkout.session.completed', session.id);
    expect((await owner.access()).owned).toEqual([]);
    expect(packEmails()).toHaveLength(1);

    // It can be bought again.
    await owner.buy('lost-worlds');
    const second = [...stripe.sessions.values()][1];
    stripe.pay(second.id);
    expect(await finish(owner, second.id)).toBe('got');
  });

  it('takes the pack when the money was sent back at Stripe, also before we knew of it', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    await owner.buy('lost-worlds');
    await owner.buy('big-reef');
    const [known, unknown] = stripe.sessions.values();
    stripe.pay(known.id);
    stripe.pay(unknown.id);
    await finish(owner, known.id);
    stripe.refund(known.id);
    stripe.refund(unknown.id);
    await tell('charge.refunded', known.id);
    await tell('charge.refunded', unknown.id);
    await tell('checkout.session.completed', unknown.id);
    expect((await owner.access()).owned).toEqual([]);
  });

  it('gives a pack back whose money is back already, though Stripe never told us', async () => {
    const { stripe } = connectStripe();
    const owner = await person();
    await owner.buy('lost-worlds');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    await finish(owner, session.id);
    stripe.refund(session.id);
    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(204);
    expect((await owner.access()).owned).toEqual([]);
  });

  it('keeps the pack after a partial refund', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    await owner.buy('lost-worlds');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    await finish(owner, session.id);
    await tell('charge.refunded', session.id);
    expect((await owner.access()).owned).toEqual(['lost-worlds']);
  });

  it('returns a second payment for the same pack, and one for a deleted account', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    await owner.buy('lost-worlds');
    await owner.buy('lost-worlds');
    await owner.buy('big-reef');
    const [first, second, late] = stripe.sessions.values();
    for (const { id } of [first, second, late]) stripe.pay(id);
    expect(await finish(owner, first.id)).toBe('got');
    expect(await finish(owner, second.id)).toBe('got');
    expect(stripe.refunds).toEqual([second.payment]);
    await tell('charge.refunded', second.id);
    expect((await owner.access()).owned).toEqual(['lost-worlds']);

    await prisma.user.delete({ where: { id: owner.id } });
    expect(await tell('checkout.session.completed', late.id)).toBe(200);
    expect(stripe.refunds).toEqual([second.payment, late.payment]);
    expect(packEmails()).toHaveLength(1);
  });

  it('returns the money when the pack was deleted while somebody paid', async () => {
    const { stripe, tell } = connectStripe();
    const owner = await person();
    const pack = { name: 'Test', price: 299, themes: ['winter-sea'], species: [], decorations: [] };
    await owner.send('POST', '/api/admin/packs', { ...pack, published: true });
    await owner.buy('test');
    const [session] = stripe.sessions.values();
    expect((await owner.send('DELETE', '/api/admin/packs/test')).statusCode).toBe(200);
    stripe.pay(session.id);
    expect(await tell('checkout.session.completed', session.id)).toBe(200);
    expect(stripe.refunds).toEqual([session.payment]);
  });

  it('does not take a pack back after 14 days', async () => {
    const { stripe } = connectStripe();
    const owner = await person();
    await owner.buy('lost-worlds');
    const [session] = stripe.sessions.values();
    stripe.pay(session.id);
    await finish(owner, session.id);
    await prisma.packPurchase.update({
      where: { id: session.id },
      data: { createdAt: new Date(Date.now() - 14 * 24 * 60 * 60_000 - 1000) },
    });
    expect((await owner.access()).paid).toEqual({ 'lost-worlds': 'too-late' });
    expect((await owner.send('DELETE', '/api/packs/lost-worlds')).statusCode).toBe(409);
    expect(stripe.refunds).toEqual([]);
    expect((await owner.access()).owned).toEqual(['lost-worlds']);
  });

  it('refuses real money', async () => {
    const { stripe, tell } = connectStripe('sk_live_fake');
    const owner = await person();
    expect((await owner.access()).payments).toBe(false);
    expect(await owner.buy('lost-worlds')).toEqual({ url: null });
    expect(stripe.sessions.size).toBe(0);
    expect(await tell('checkout.session.completed', 'cs_test_any')).toBe(404);
  });

  it('does not show what Stripe complains about', async () => {
    const { stripe } = connectStripe();
    stripe.broken = true;
    const owner = await person();
    const answer = await owner.send('POST', '/api/packs/lost-worlds', { password: PASSWORD });
    expect(answer.statusCode).toBe(502);
    expect(answer.body).not.toContain('sk_test');
  });
});
