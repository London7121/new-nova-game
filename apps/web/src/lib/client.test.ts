import { describe, expect, it } from 'vitest';

import type { AuthResponse, MeResponse } from '@afterworld/shared';

import {
  ApiClient,
  ApiError,
  NotInTelegramError,
  REFRESH_TOKEN_STORAGE_KEY,
  type KeyValueStorage,
} from './client.js';

const NOW = Date.parse('2026-12-22T10:00:00Z');

const me: MeResponse = {
  user: {
    id: '0193f0a0-0000-7000-8000-000000000001',
    telegramUsername: 'kamol',
    firstName: 'Kamol',
    lastName: null,
    language: 'uz',
    status: 'ACTIVE',
  },
  profile: {
    displayName: null,
    avatarKey: null,
    level: 1,
    creationXp: 0,
    reputation: 0,
    legacyScore: 0,
    onboardingCompletedAt: null,
  },
};

function auth(n: number): AuthResponse {
  return {
    tokens: {
      accessToken: `access-${n}`,
      accessTokenExpiresAt: new Date(NOW + 900_000).toISOString(),
      refreshToken: `refresh-${n}`,
      refreshTokenExpiresAt: new Date(NOW + 86_400_000).toISOString(),
    },
    me,
    isNewUser: n === 1,
  };
}

const ok = (data: unknown) =>
  new Response(JSON.stringify({ data, meta: { requestId: 'r' } }), { status: 200 });
const fail = (status: number, code: string, details: object = {}) =>
  new Response(
    JSON.stringify({ error: { code, message: code, details }, meta: { requestId: 'r' } }),
    { status },
  );

class MemoryStorage implements KeyValueStorage {
  readonly map = new Map<string, string>();
  getItem(key: string) {
    return this.map.get(key) ?? null;
  }
  setItem(key: string, value: string) {
    this.map.set(key, value);
  }
  removeItem(key: string) {
    this.map.delete(key);
  }
}

interface Call {
  path: string;
  headers: Record<string, string>;
  body: unknown;
}

function setup(
  handler: (call: Call, calls: Call[]) => Response | Promise<Response>,
  initData = 'signed-init-data',
) {
  const calls: Call[] = [];
  const storage = new MemoryStorage();
  const client = new ApiClient({
    baseUrl: '/api/v1',
    initData: () => initData,
    storage,
    now: () => NOW,
    newIdempotencyKey: () => 'key-0001',
    fetchImpl: async (input, init) => {
      const call: Call = {
        path: (input as string).replace('/api/v1', ''),
        headers: (init?.headers ?? {}) as Record<string, string>,
        body: typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : undefined,
      };
      calls.push(call);
      return handler(call, calls);
    },
  });
  return { client, calls, storage };
}

describe('ApiClient', () => {
  it('logs in with Telegram init data and keeps the refresh token', async () => {
    const { client, calls, storage } = setup((call) =>
      call.path === '/auth/telegram' ? ok(auth(1)) : ok(me),
    );

    await client.getMe();

    expect(calls.map((c) => c.path)).toEqual(['/auth/telegram', '/me']);
    expect(calls[0]?.body).toEqual({ initData: 'signed-init-data' });
    expect(calls[1]?.headers['authorization']).toBe('Bearer access-1');
    expect(storage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-1');
  });

  it('resumes a stored session before using init data', async () => {
    const { client, calls, storage } = setup((call) =>
      call.path === '/auth/refresh' ? ok(auth(2)) : ok(me),
    );
    storage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'refresh-1');

    await client.getMe();

    expect(calls[0]).toMatchObject({ path: '/auth/refresh', body: { refreshToken: 'refresh-1' } });
    expect(storage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-2');
  });

  it('falls back to init data when the stored session has ended', async () => {
    const { client, calls, storage } = setup((call) => {
      if (call.path === '/auth/refresh')
        return fail(401, 'UNAUTHENTICATED', { reason: 'SESSION_REVOKED' });
      return call.path === '/auth/telegram' ? ok(auth(3)) : ok(me);
    });
    storage.setItem(REFRESH_TOKEN_STORAGE_KEY, 'stale');

    await client.authenticate();

    expect(calls.map((c) => c.path)).toEqual(['/auth/refresh', '/auth/telegram']);
    expect(storage.getItem(REFRESH_TOKEN_STORAGE_KEY)).toBe('refresh-3');
  });

  it('reports a page opened outside Telegram', async () => {
    const { client } = setup(() => ok(me), '');
    await expect(client.authenticate()).rejects.toBeInstanceOf(NotInTelegramError);
  });

  it('shares one authentication between parallel requests', async () => {
    const { client, calls } = setup((call) =>
      call.path === '/auth/telegram' ? ok(auth(1)) : ok(me),
    );

    await Promise.all([client.getMe(), client.getMe(), client.getMe()]);

    expect(calls.filter((c) => c.path === '/auth/telegram')).toHaveLength(1);
  });

  it('renews once on 401 and retries with the same idempotency key', async () => {
    let logins = 0;
    const { client, calls } = setup((call, all) => {
      if (call.path === '/auth/telegram') return ok(auth(++logins));
      const patches = all.filter((c) => c.path === '/me/profile');
      return patches.length === 1
        ? fail(401, 'UNAUTHENTICATED', { reason: 'SESSION_REVOKED' })
        : ok(me);
    });

    await client.updateProfile({ displayName: 'Kamol' });

    const patches = calls.filter((c) => c.path === '/me/profile');
    expect(patches).toHaveLength(2);
    expect(patches.map((c) => c.headers['idempotency-key'])).toEqual(['key-0001', 'key-0001']);
    expect(patches[1]?.headers['authorization']).toBe('Bearer access-2');
  });

  it('turns error envelopes into ApiError with code and reason', async () => {
    const { client } = setup((call) =>
      call.path === '/auth/telegram'
        ? fail(401, 'UNAUTHENTICATED', { reason: 'INIT_DATA_REPLAYED' })
        : ok(me),
    );

    const error = await client.authenticate().catch((e: unknown) => e);
    expect(error).toBeInstanceOf(ApiError);
    expect(error).toMatchObject({
      status: 401,
      code: 'UNAUTHENTICATED',
      reason: 'INIT_DATA_REPLAYED',
    });
  });

  it('reports network failures distinctly', async () => {
    const { client } = setup(() => {
      throw new TypeError('Failed to fetch');
    });
    await expect(client.authenticate()).rejects.toMatchObject({ code: 'NETWORK_ERROR' });
  });
});
