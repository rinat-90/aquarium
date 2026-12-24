import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const sendEmail = vi.hoisted(() => vi.fn());
vi.mock('../lib/mailer.js', () => ({ sendEmail }));

import { registerRateLimit } from '../lib/rate-limit.js';
import { feedbackRoutes } from '../routes/feedback.js';

async function createApp(limited = false) {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  if (limited) await registerRateLimit(app);
  await app.register(feedbackRoutes);
  return {
    post: async (payload: object) =>
      (await app.inject({ method: 'POST', url: '/api/feedback', payload })).statusCode,
  };
}

beforeEach(() => {
  vi.stubEnv('OWNER_EMAIL', 'owner@example.test');
  sendEmail.mockReset().mockResolvedValue(undefined);
});
afterEach(() => vi.unstubAllEnvs());

describe('POST /api/feedback', () => {
  it('emails the owner, who can answer the family directly', async () => {
    const { post } = await createApp();
    const code = await post({
      message: 'The scan was easy',
      reachedTv: 'helped',
      again: 'yes',
      email: 'parent@example.test',
    });
    expect(code).toBe(204);
    const email = sendEmail.mock.calls[0]![0];
    expect(email).toMatchObject({ to: 'owner@example.test', replyTo: 'parent@example.test' });
    expect(email.text).toContain('The scan was easy');
    expect(email.text).toContain('onto the TV: Yes, with help');
    expect(email.text).toContain('do it again: Yes');
  });

  it('takes one tap as an answer, but not an empty form or a wrong address', async () => {
    const { post } = await createApp();
    expect(await post({ again: 'no' })).toBe(204);
    expect(await post({ message: '   ' })).toBe(400);
    expect(await post({ message: 'Hi', email: 'nobody' })).toBe(400);
    expect(await post({ message: 'x'.repeat(2001) })).toBe(400);
    expect(sendEmail).toHaveBeenCalledTimes(1);
  });

  it('drops what a form-filling program sends', async () => {
    const { post } = await createApp();
    expect(await post({ message: 'Buy now', extra: 'https://spam.test' })).toBe(204);
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('does not claim to have sent what could not be emailed', async () => {
    const { post } = await createApp();
    sendEmail.mockRejectedValue(new Error('mail is down'));
    expect(await post({ message: 'Hi' })).toBe(500);
    vi.stubEnv('OWNER_EMAIL', '');
    vi.stubEnv('ERROR_ALERT_EMAIL', '');
    expect(await post({ message: 'Hi' })).toBe(500);
  });

  it('stops a flood from one address and from many', async () => {
    const one = await createApp(true);
    for (let sent = 0; sent < 10; sent += 1) await one.post({ message: 'Hi' });
    expect(await one.post({ message: 'Hi' })).toBe(429);

    sendEmail.mockClear();
    const many = await createApp();
    for (let sent = 0; sent < 31; sent += 1) await many.post({ message: 'Hi' });
    expect(sendEmail).toHaveBeenCalledTimes(30);
  });
});
