import { describe, expect, it, vi } from 'vitest';

import { fetchConnectionState } from './api.js';

const jsonResponse = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('fetchConnectionState', () => {
  it('is online when the health envelope is valid', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(
      jsonResponse(200, {
        data: {
          status: 'ok',
          version: '0.0.0',
          uptimeSeconds: 1,
          checks: { database: 'up', redis: 'up' },
        },
        meta: { requestId: 'r1' },
      }),
    );
    const result = await fetchConnectionState('http://api', fetchImpl);
    expect(result.state).toBe('online');
    expect(fetchImpl).toHaveBeenCalledWith('http://api/health', expect.anything());
  });

  it('is degraded on 503', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(jsonResponse(503, {}));
    expect((await fetchConnectionState('http://api', fetchImpl)).state).toBe('degraded');
  });

  it('is offline on network failure or malformed body', async () => {
    expect(
      (await fetchConnectionState('http://api', vi.fn().mockRejectedValue(new Error('x')))).state,
    ).toBe('offline');
    expect(
      (
        await fetchConnectionState(
          'http://api',
          vi.fn().mockResolvedValue(jsonResponse(200, { nope: 1 })),
        )
      ).state,
    ).toBe('offline');
  });
});
