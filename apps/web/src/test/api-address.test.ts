import { afterEach, expect, it, vi } from 'vitest';

const { io } = vi.hoisted(() => ({ io: vi.fn(() => ({ on: vi.fn() })) }));
vi.mock('socket.io-client', () => ({ io }));

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.resetModules();
});

it('signs in and connects through the address of the page, whatever the build was told', async () => {
  vi.stubEnv('VITE_API_URL', 'https://old-address.example');
  const fetchMock = vi.fn(async (..._request: Parameters<typeof fetch>) => Response.json({}));
  vi.stubGlobal('fetch', fetchMock);

  const { authClient } = await import('../lib/auth-client');
  await authClient.signIn.email({ email: 'a@example.com', password: 'not-a-real-one' });
  await import('../lib/socket');

  const [request] = fetchMock.mock.calls[0];
  const address = request instanceof Request ? request.url : String(request);
  expect(new URL(address).origin).toBe(window.location.origin);
  expect(io).toHaveBeenCalledWith(window.location.origin, expect.anything());
});
