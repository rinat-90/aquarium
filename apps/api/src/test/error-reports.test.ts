import Fastify from 'fastify';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COLLECT_MS, createErrorAlerts, startErrorAlerts } from '../lib/error-alerts.js';
import { describeBrowser, scrubMessage, scrubPath, scrubStack, scrubText } from '../lib/scrub.js';
import { errorReportRoutes } from '../routes/error-reports.js';

const DAY = 24 * 60 * 60_000;

function setup(send = vi.fn(async (_email: { subject: string; text: string }) => undefined)) {
  const log = vi.fn();
  return { send, log, alerts: createErrorAlerts({ send, log }) };
}

const problem = (message: string, source: 'server' | 'web' = 'web') => ({
  source,
  name: 'TypeError',
  message,
  page: '/aquariums',
});

describe('scrubbing', () => {
  it('removes personal details from messages', () => {
    const text = scrubText(
      'mia@example.com at https://x.test/reset?token=abc: "Mia\'s fish" cmabc123def456ghi789jkl01 data:image/png;base64,AAAA',
    );
    expect(text).not.toMatch(/mia|abc|AAAA/i);
    expect(text).toContain('https://x.test/reset');
  });

  it('keeps code names readable', () => {
    const text = "Cannot read properties of null (reading 'swimmingPositionsByAquarium')";
    expect(scrubText(text)).toBe(text);
  });

  it('drops the saved values that Prisma quotes', () => {
    const message = 'Invalid call\n{ data: { name: Mia } }\n\nArgument size is missing.';
    expect(scrubMessage('PrismaClientValidationError', message)).toBe('Argument size is missing.');
  });

  it('keeps only code lines of a stack, from Chrome and Safari', () => {
    expect(scrubStack('Error: Mia\n    at swim (https://x.test/a.js:1:2)')).toEqual([
      'at swim (https://x.test/a.js:1:2)',
    ]);
    expect(scrubStack('swim@https://x.test/a.js:1:2\nMia')).toEqual([
      'swim@https://x.test/a.js:1:2',
    ]);
  });

  it('shortens package folders', () => {
    const line =
      'at run (/app/node_modules/.pnpm/@prisma+client@7.10.1_x/node_modules/@prisma/a.ts:1:2)';
    expect(scrubStack(line)).toEqual(['at run (@prisma/a.ts:1:2)']);
  });

  it('removes ids and codes from addresses', () => {
    expect(scrubPath('/aquariums/cmabc123def456ghi789jkl01?name=Mia')).toBe('/aquariums/:id');
    expect(scrubPath('/tv/pair/ABCDEF')).toBe('/tv/pair/:code');
    expect(scrubPath('/fish/create/draw')).toBe('/fish/create/draw');
  });

  it('names the browser and device', () => {
    const tv =
      'Mozilla/5.0 (Web0S; Linux/SmartTV) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/94.0.4606.128 Safari/537.36';
    const phone =
      'Mozilla/5.0 (iPhone; CPU iPhone OS 26_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.1 Mobile/15E148 Safari/604.1';
    expect(describeBrowser(tv)).toBe('Chrome 94, LG TV');
    expect(describeBrowser(phone)).toBe('Safari 26, iPhone');
    expect(describeBrowser(undefined)).toBe('unknown browser, unknown device');
  });
});

describe('error alerts', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it('sends a burst as one email and counts repeats', async () => {
    const { alerts, send } = setup();
    alerts.report(problem('fish 1 is lost'));
    alerts.report(problem('fish 2 is lost'));
    alerts.report(problem('no water'));
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0].subject).toBe('Drawarium: 2 new errors');
    expect(send.mock.calls[0]![0].text).toContain('Times: 2');
  });

  it('emails the same problem again only after a day', async () => {
    const { alerts, send } = setup();
    alerts.report(problem('no water'));
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    alerts.report(problem('no water'));
    await vi.advanceTimersByTimeAsync(DAY / 2);
    expect(send).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(DAY / 2);
    alerts.report(problem('no water'));
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].text).toContain('Times: 2');
  });

  it.each([
    'THREE.WebGLRenderer: Error creating WebGL context.',
    'error loading dynamically imported module',
    '[object Event]',
  ])('only logs a single "%s" on the website, but emails it from a TV', async (message) => {
    const { alerts, send, log } = setup();
    alerts.report(problem(message));
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(log).toHaveBeenCalledOnce();
    expect(send).not.toHaveBeenCalled();
    alerts.report({ ...problem(message), source: 'tv' });
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).toHaveBeenCalledOnce();
  });

  it('emails a lost file when it happens three times within a day', async () => {
    const { alerts, send } = setup();
    const lost = problem('error loading dynamically imported module');
    alerts.report(lost);
    alerts.report(lost);
    await vi.advanceTimersByTimeAsync(DAY);
    alerts.report(lost);
    alerts.report(lost);
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).not.toHaveBeenCalled();
    alerts.report(lost);
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).toHaveBeenCalledOnce();
    expect(send.mock.calls[0]![0].text).toContain('Times: 3');
  });

  it('never emails about a browser without 3D graphics on the website', async () => {
    const { alerts, send } = setup();
    for (let i = 0; i < 20; i++) alerts.report(problem('Error creating WebGL context.'));
    alerts.report({
      source: 'web',
      name: 'AppDidNotStart',
      message: 'This browser is too old to run the app',
    });
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).not.toHaveBeenCalled();
  });

  it('still emails server errors after a flood of browser reports', async () => {
    const { alerts, send } = setup();
    for (const letter of 'abcdefghijklmnop') {
      alerts.report(problem(`flood ${letter}`));
      await vi.advanceTimersByTimeAsync(COLLECT_MS);
    }
    expect(send).toHaveBeenCalledTimes(10);
    alerts.report(problem('database is gone', 'server'));
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    expect(send).toHaveBeenCalledTimes(11);
  });

  it('tries again when an email could not be sent', async () => {
    const send = vi.fn(async (_email: { subject: string; text: string }) => undefined);
    send.mockRejectedValueOnce(new Error('mail is down'));
    const { alerts } = setup(send);
    alerts.report(problem('no water'));
    await vi.advanceTimersByTimeAsync(COLLECT_MS);
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(send).toHaveBeenCalledTimes(2);
    expect(send.mock.calls[1]![0].text).toContain('Times: 1');
  });
});

describe('POST /api/error-reports', () => {
  async function post(payloads: unknown[]) {
    const log = vi.fn();
    startErrorAlerts({ log });
    const app = Fastify();
    app.setValidatorCompiler(validatorCompiler);
    app.setSerializerCompiler(serializerCompiler);
    await app.register(errorReportRoutes);
    try {
      const codes: number[] = [];
      for (const payload of payloads) {
        const response = await app.inject({
          method: 'POST',
          url: '/api/error-reports',
          payload: payload as object,
        });
        codes.push(response.statusCode);
      }
      return { codes, log };
    } finally {
      await app.close();
    }
  }

  it('accepts a browser report without a login', async () => {
    const { codes, log } = await post([{ source: 'tv', name: 'Error', message: 'black screen' }]);
    expect(codes).toEqual([204]);
    expect(log.mock.calls[0]![0]).toMatchObject({ source: 'tv', title: 'Error: black screen' });
  });

  it('refuses a report that claims to come from the server', async () => {
    const { codes, log } = await post([{ source: 'server', name: 'Error', message: 'x' }]);
    expect(codes).toEqual([400]);
    expect(log).not.toHaveBeenCalled();
  });

  it('ignores a flood', async () => {
    const report = { source: 'web', name: 'Error', message: 'x' };
    const { codes, log } = await post(Array.from({ length: 80 }, () => report));
    expect(codes.every((code) => code === 204)).toBe(true);
    expect(log).toHaveBeenCalledTimes(60);
  });
});
