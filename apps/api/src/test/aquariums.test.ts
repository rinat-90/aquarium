import Fastify from 'fastify';
import { beforeEach, afterEach, describe, expect, it, vi } from 'vitest';
import { serializerCompiler, validatorCompiler } from 'fastify-type-provider-zod';

const mocks = vi.hoisted(() => ({
  getUser: vi.fn(),
  ensureDefault: vi.fn(),
  notify: vi.fn(),
  findMany: vi.fn(),
  findFirst: vi.fn(),
  create: vi.fn(),
  updateMany: vi.fn(),
  transaction: vi.fn(),
  fishUpdateMany: vi.fn(),
  aquariumDeleteMany: vi.fn(),
  aquariumUpdate: vi.fn(),
  fishDeleteMany: vi.fn(),
  fishFindMany: vi.fn(),
  aquariumCount: vi.fn(),
  tvCount: vi.fn(),
  unlink: vi.fn(),
  raw: vi.fn(),
}));

vi.mock('@aquarium/database', () => ({
  prisma: {
    aquarium: {
      findMany: mocks.findMany,
      findFirst: mocks.findFirst,
      create: mocks.create,
      updateMany: mocks.updateMany,
      count: mocks.aquariumCount,
    },
    $transaction: mocks.transaction,
  },
}));
vi.mock('../lib/get-authenticated-user.js', () => ({ getAuthenticatedUser: mocks.getUser }));
vi.mock('../services/aquarium.service.js', () => ({ ensureDefaultAquarium: mocks.ensureDefault }));
vi.mock('../realtime/socket.js', () => ({
  notifyAquariumChanged: mocks.notify,
  disconnectGuests: vi.fn(),
}));

vi.mock('node:fs/promises', async (importOriginal) => ({
  ...(await importOriginal<typeof import('node:fs/promises')>()),
  unlink: mocks.unlink,
}));

import { aquariumRoutes } from '../routes/aquariums.js';

const user = { id: 'owner-1' };
const aquarium = { id: 'tank-1', ownerId: user.id, name: 'Reef', isDefault: true };
const second = { id: 'tank-2', ownerId: user.id, name: 'Ocean', isDefault: false };

function makeApp() {
  const app = Fastify();
  app.setValidatorCompiler(validatorCompiler);
  app.setSerializerCompiler(serializerCompiler);
  app.register(aquariumRoutes);
  return app;
}

beforeEach(() => {
  vi.resetAllMocks();
  mocks.getUser.mockResolvedValue(user);
  mocks.ensureDefault.mockResolvedValue(aquarium);
  mocks.transaction.mockImplementation(async (callback: (tx: unknown) => unknown) =>
    callback({
      $queryRaw: mocks.raw,
      aquarium: {
        findMany: mocks.findMany,
        findFirst: mocks.findFirst,
        updateMany: mocks.updateMany,
        deleteMany: mocks.aquariumDeleteMany,
        update: mocks.aquariumUpdate,
      },
      fish: {
        updateMany: mocks.fishUpdateMany,
        deleteMany: mocks.fishDeleteMany,
        findMany: mocks.fishFindMany,
      },
      tvDisplaySession: { count: mocks.tvCount },
    }),
  );
  mocks.raw.mockResolvedValue([{ id: user.id }]);
  mocks.fishDeleteMany.mockResolvedValue({ count: 2 });
  mocks.fishFindMany.mockResolvedValue([]);
  mocks.tvCount.mockResolvedValue(0);
  mocks.aquariumCount.mockResolvedValue(1);
  mocks.unlink.mockResolvedValue(undefined);
});

afterEach(() => vi.restoreAllMocks());

describe('aquarium HTTP routes', () => {
  it('rejects unauthenticated list requests without touching the database', async () => {
    mocks.getUser.mockResolvedValue(null);
    const app = makeApp();
    try {
      const response = await app.inject({ method: 'GET', url: '/aquariums' });
      expect(response.statusCode).toBe(401);
      expect(response.json()).toEqual({ error: 'Unauthorized' });
      expect(mocks.ensureDefault).not.toHaveBeenCalled();
      expect(mocks.findMany).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it('lists only the signed-in owner’s aquariums', async () => {
    mocks.findMany.mockResolvedValue([aquarium]);
    const app = makeApp();
    try {
      const response = await app.inject({ method: 'GET', url: '/aquariums' });
      expect(response.statusCode).toBe(200);
      expect(response.json()).toEqual([aquarium]);
      expect(mocks.ensureDefault).toHaveBeenCalledWith(user.id);
      expect(mocks.findMany).toHaveBeenCalledWith({
        where: { ownerId: user.id },
        include: { fish: true },
        orderBy: { createdAt: 'asc' },
      });
    } finally {
      await app.close();
    }
  });

  it('returns 404 when an aquarium is not owned by the user', async () => {
    mocks.findFirst.mockResolvedValue(null);
    const app = makeApp();
    try {
      const response = await app.inject({ method: 'GET', url: '/aquariums/other-tank' });
      expect(response.statusCode).toBe(404);
      expect(mocks.findFirst).toHaveBeenCalledWith({
        where: { id: 'other-tank', ownerId: user.id },
        include: { fish: true },
      });
    } finally {
      await app.close();
    }
  });

  it('creates an aquarium for the authenticated owner', async () => {
    mocks.create.mockResolvedValue({ ...second, name: 'My Ocean' });
    const app = makeApp();
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/aquariums',
        payload: { name: 'My Ocean' },
      });
      expect(response.statusCode).toBe(201);
      expect(mocks.create).toHaveBeenCalledWith({ data: { name: 'My Ocean', ownerId: user.id } });
    } finally {
      await app.close();
    }
  });

  it('rejects an empty aquarium name before creation', async () => {
    const app = makeApp();
    try {
      const response = await app.inject({
        method: 'POST',
        url: '/aquariums',
        payload: { name: '   ' },
      });
      expect(response.statusCode).toBe(400);
      expect(mocks.create).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it('updates only an aquarium owned by the user and notifies viewers', async () => {
    mocks.updateMany.mockResolvedValue({ count: 1 });
    mocks.findFirst.mockResolvedValue({ ...aquarium, name: 'New Reef' });
    const app = makeApp();
    try {
      const response = await app.inject({
        method: 'PATCH',
        url: '/aquariums/tank-1',
        payload: { name: 'New Reef' },
      });
      expect(response.statusCode).toBe(200);
      expect(mocks.updateMany).toHaveBeenCalledWith({
        where: { id: aquarium.id, ownerId: user.id },
        data: { name: 'New Reef', lastUsedAt: expect.any(Date) },
      });
      expect(mocks.notify).toHaveBeenCalledWith(aquarium.id);
    } finally {
      await app.close();
    }
  });

  it('does not notify when updating a missing aquarium', async () => {
    mocks.updateMany.mockResolvedValue({ count: 0 });
    const app = makeApp();
    try {
      const response = await app.inject({
        method: 'PATCH',
        url: '/aquariums/missing',
        payload: { name: 'New Reef' },
      });
      expect(response.statusCode).toBe(404);
      expect(mocks.notify).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it('rejects empty update payloads', async () => {
    const app = makeApp();
    try {
      const response = await app.inject({ method: 'PATCH', url: '/aquariums/tank-1', payload: {} });
      expect(response.statusCode).toBe(400);
      expect(mocks.updateMany).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it('prevents deleting the last aquarium', async () => {
    mocks.findMany.mockResolvedValue([aquarium]);
    const app = makeApp();
    try {
      const response = await app.inject({ method: 'DELETE', url: '/aquariums/tank-1' });
      expect(response.statusCode).toBe(409);
      expect(response.json()).toEqual({ error: 'You cannot delete your last aquarium.' });
      expect(mocks.aquariumDeleteMany).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it('requires a destination when deleting an aquarium containing fish', async () => {
    mocks.findMany.mockResolvedValue([aquarium, second]);
    mocks.fishFindMany.mockResolvedValue([{ size: 1 }, { size: 1 }]);
    const app = makeApp();
    try {
      const response = await app.inject({ method: 'DELETE', url: '/aquariums/tank-1' });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'Choose an aquarium to move your fish to.' });
      expect(mocks.fishUpdateMany).not.toHaveBeenCalled();
      expect(mocks.aquariumDeleteMany).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });

  it('transfers fish and assigns a new default before deleting an aquarium', async () => {
    mocks.findMany.mockResolvedValue([aquarium, second]);
    mocks.fishFindMany.mockResolvedValue([{ size: 1 }, { size: 1 }]);
    const app = makeApp();
    try {
      const response = await app.inject({
        method: 'DELETE',
        url: '/aquariums/tank-1',
        payload: { destinationAquariumId: second.id },
      });
      expect(response.statusCode).toBe(204);
      expect(mocks.fishUpdateMany).toHaveBeenCalledWith({
        where: { ownerId: user.id, aquariumId: aquarium.id },
        data: { aquariumId: second.id },
      });
      expect(mocks.aquariumDeleteMany).toHaveBeenCalledWith({
        where: { id: aquarium.id, ownerId: user.id },
      });
      expect(mocks.updateMany).toHaveBeenCalledWith({
        where: { id: second.id, ownerId: user.id },
        data: { isDefault: true },
      });
      expect(mocks.notify).toHaveBeenCalledWith(second.id);
      expect(mocks.notify).toHaveBeenCalledWith(aquarium.id);
    } finally {
      await app.close();
    }
  });

  it('rejects a destination aquarium outside the owner’s aquarium list', async () => {
    mocks.findMany.mockResolvedValue([aquarium, second]);
    mocks.fishFindMany.mockResolvedValue([{ size: 1 }]);
    const app = makeApp();
    try {
      const response = await app.inject({
        method: 'DELETE',
        url: '/aquariums/tank-1',
        payload: { destinationAquariumId: 'other-user-tank' },
      });
      expect(response.statusCode).toBe(400);
      expect(response.json()).toEqual({ error: 'Invalid destination aquarium.' });
      expect(mocks.fishUpdateMany).not.toHaveBeenCalled();
    } finally {
      await app.close();
    }
  });
});

describe('additional aquarium authorization and deletion paths', () => {
  async function request(
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: object,
  ) {
    const app = makeApp();
    try {
      return await app.inject({ method, url, ...(payload ? { payload } : {}) });
    } finally {
      await app.close();
    }
  }

  it.each([
    ['GET', '/aquariums/tank-1'],
    ['POST', '/aquariums'],
    ['PATCH', '/aquariums/tank-1'],
    ['DELETE', '/aquariums/tank-1'],
    ['PATCH', '/aquariums/tank-1/default'],
    ['DELETE', '/aquariums/tank-1/fish'],
  ] as const)('requires authentication for %s %s', async (method, url) => {
    mocks.getUser.mockResolvedValue(null);
    const payload =
      method === 'POST' || (method === 'PATCH' && !url.endsWith('/default'))
        ? { name: 'Test' }
        : undefined;
    const response = await request(method, url, payload);
    expect(response.statusCode).toBe(401);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('rejects malformed aquarium deletion requests before opening a transaction', async () => {
    const response = await request('DELETE', '/aquariums/tank-1', { destinationAquariumId: '' });
    expect(response.statusCode).toBe(400);
    expect(response.json().error).toBe('Invalid deletion request');
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('returns 404 when deleting an aquarium that is not owned', async () => {
    mocks.findMany.mockResolvedValue([second]);
    const response = await request('DELETE', '/aquariums/tank-1');
    expect(response.statusCode).toBe(404);
    expect(mocks.aquariumDeleteMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('deletes an empty non-default aquarium without a destination', async () => {
    mocks.findMany.mockResolvedValue([aquarium, second]);
    const response = await request('DELETE', '/aquariums/tank-2');
    expect(response.statusCode).toBe(204);
    expect(mocks.aquariumDeleteMany).toHaveBeenCalledWith({
      where: { id: second.id, ownerId: user.id },
    });
    expect(mocks.fishUpdateMany).not.toHaveBeenCalled();
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith(second.id);
  });

  it('chooses the oldest remaining aquarium as default when deleting an empty default', async () => {
    mocks.findMany.mockResolvedValue([aquarium, second]);
    const response = await request('DELETE', '/aquariums/tank-1');
    expect(response.statusCode).toBe(204);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: second.id, ownerId: user.id },
      data: { isDefault: true },
    });
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith(aquarium.id);
  });
});

describe('PATCH aquarium default', () => {
  async function request() {
    const app = makeApp();
    try {
      return await app.inject({ method: 'PATCH', url: '/aquariums/tank-2/default' });
    } finally {
      await app.close();
    }
  }

  it('returns 404 without changing defaults for an aquarium outside the owner account', async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await request();
    expect(response.statusCode).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: second.id, ownerId: user.id },
    });
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('returns an already-default aquarium without modifying default flags', async () => {
    mocks.findFirst.mockResolvedValue({ ...second, isDefault: true });
    const response = await request();
    expect(response.statusCode).toBe(200);
    expect(response.json().isDefault).toBe(true);
    expect(mocks.updateMany).not.toHaveBeenCalled();
    expect(mocks.aquariumUpdate).not.toHaveBeenCalled();
    expect(mocks.notify).toHaveBeenCalledWith(second.id);
  });

  it('clears the old default then marks the requested owned aquarium as default', async () => {
    mocks.findFirst.mockResolvedValue(second);
    mocks.aquariumUpdate.mockResolvedValue({ ...second, isDefault: true });
    const response = await request();
    expect(response.statusCode).toBe(200);
    expect(response.json().isDefault).toBe(true);
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { ownerId: user.id, isDefault: true },
      data: { isDefault: false },
    });
    expect(mocks.aquariumUpdate).toHaveBeenCalledWith({
      where: { id: second.id },
      data: { isDefault: true },
    });
    expect(mocks.notify).toHaveBeenCalledWith(second.id);
  });

  it('returns 500 and does not notify when the transaction fails', async () => {
    mocks.transaction.mockRejectedValue(new Error('database failure'));
    const response = await request();
    expect(response.statusCode).toBe(500);
    expect(response.json()).toEqual({ error: 'Failed to set default aquarium' });
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});

describe('DELETE aquarium fish', () => {
  async function request() {
    const app = makeApp();
    try {
      return await app.inject({ method: 'DELETE', url: '/aquariums/tank-1/fish' });
    } finally {
      await app.close();
    }
  }

  it('returns 404 and does not delete fish when the aquarium is not owned', async () => {
    mocks.findFirst.mockResolvedValue(null);
    const response = await request();
    expect(response.statusCode).toBe(404);
    expect(mocks.findFirst).toHaveBeenCalledWith({
      where: { id: aquarium.id, ownerId: user.id },
      select: { id: true },
    });
    expect(mocks.fishDeleteMany).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });

  it('deletes only fish belonging to the owned aquarium and notifies its viewers', async () => {
    mocks.findFirst.mockResolvedValue({ id: aquarium.id });
    const response = await request();
    expect(response.statusCode).toBe(204);
    expect(mocks.fishDeleteMany).toHaveBeenCalledWith({
      where: { aquariumId: aquarium.id, ownerId: user.id },
    });
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith(aquarium.id);
  });
});

describe('permanent aquarium deletion', () => {
  const paintKey = '11111111-2222-3333-4444-555555555555.png';

  async function request() {
    const app = makeApp();
    try {
      return await app.inject({ method: 'DELETE', url: '/aquariums/tank-1/permanent' });
    } finally {
      await app.close();
    }
  }

  it('requires authentication', async () => {
    mocks.getUser.mockResolvedValue(null);
    expect((await request()).statusCode).toBe(401);
    expect(mocks.transaction).not.toHaveBeenCalled();
  });

  it('deletes the fish, their drawings and the aquarium, then moves the default', async () => {
    mocks.findMany.mockResolvedValue([aquarium, second]);
    mocks.fishFindMany.mockResolvedValue([{ paintKey }, { paintKey: null }]);

    expect((await request()).statusCode).toBe(204);

    expect(mocks.fishDeleteMany).toHaveBeenCalledWith({
      where: { aquariumId: 'tank-1', ownerId: user.id },
    });
    expect(mocks.aquariumDeleteMany).toHaveBeenCalledWith({
      where: { id: 'tank-1', ownerId: user.id },
    });
    expect(mocks.updateMany).toHaveBeenCalledWith({
      where: { id: 'tank-2', ownerId: user.id },
      data: { isDefault: true },
    });
    expect(mocks.unlink).toHaveBeenCalledExactlyOnceWith(expect.stringContaining(paintKey));
    expect(mocks.notify).toHaveBeenCalledExactlyOnceWith('tank-1');
  });

  it.each([
    ['the aquarium is not owned', [second], 0, 404],
    ['it is the last aquarium', [aquarium], 0, 409],
    ['a TV is still paired', [aquarium, second], 1, 409],
  ] as const)('deletes nothing when %s', async (_name, owned, pairedTvs, status) => {
    mocks.findMany.mockResolvedValue([...owned]);
    mocks.tvCount.mockResolvedValue(pairedTvs);

    expect((await request()).statusCode).toBe(status);

    expect(mocks.fishDeleteMany).not.toHaveBeenCalled();
    expect(mocks.aquariumDeleteMany).not.toHaveBeenCalled();
    expect(mocks.unlink).not.toHaveBeenCalled();
    expect(mocks.notify).not.toHaveBeenCalled();
  });
});
