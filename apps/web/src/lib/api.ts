import {
  healthResponseSchema,
  successEnvelopeSchema,
  type HealthResponse,
} from '@afterworld/shared';

export type ConnectionState = 'checking' | 'online' | 'degraded' | 'offline';

const healthEnvelope = successEnvelopeSchema(healthResponseSchema);

/** Calls the readiness endpoint and maps the result to a connection state. */
export async function fetchConnectionState(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
): Promise<{ state: ConnectionState; health?: HealthResponse }> {
  try {
    const response = await fetchImpl(`${baseUrl}/health`, {
      headers: { accept: 'application/json' },
    });
    if (response.status === 503) {
      return { state: 'degraded' };
    }
    if (!response.ok) {
      return { state: 'offline' };
    }
    const parsed = healthEnvelope.safeParse(await response.json());
    return parsed.success ? { state: 'online', health: parsed.data.data } : { state: 'offline' };
  } catch {
    return { state: 'offline' };
  }
}
