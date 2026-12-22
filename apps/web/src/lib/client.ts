import { z } from 'zod';

import {
  authResponseSchema,
  buildingCatalogResponseSchema,
  buildingViewSchema,
  cancelBuildingResponseSchema,
  discoverResponseSchema,
  gatherJobViewSchema,
  homeResponseSchema,
  mapResponseSchema,
  worldHistoryResponseSchema,
  errorEnvelopeSchema,
  IDEMPOTENCY_KEY_HEADER,
  meResponseSchema,
  successEnvelopeSchema,
  type AuthResponse,
  type BuildingCatalogResponse,
  type BuildingCode,
  type BuildingView,
  type CancelBuildingResponse,
  type DiscoverResponse,
  type GatherJobView,
  type HomeResponse,
  type MapResponse,
  type WorldHistoryResponse,
  type ErrorCode,
  type MeResponse,
  type UpdateProfileRequest,
} from '@afterworld/shared';

export const REFRESH_TOKEN_STORAGE_KEY = 'afterworld.refreshToken';
const anyEnvelope = successEnvelopeSchema(z.unknown());

/** Refresh a little before expiry so a request never leaves with a dying token. */
const EXPIRY_MARGIN_MS = 30_000;

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: ErrorCode | 'NETWORK_ERROR' | 'BAD_RESPONSE',
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message);
    this.name = 'ApiError';
  }

  get reason(): string | undefined {
    return typeof this.details['reason'] === 'string' ? this.details['reason'] : undefined;
  }
}

/** Neither a stored session nor Telegram init data: the page was opened outside Telegram. */
export class NotInTelegramError extends Error {
  constructor() {
    super('Open the Mini App from Telegram');
    this.name = 'NotInTelegramError';
  }
}

export interface KeyValueStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
  removeItem(key: string): void;
}

export interface ApiClientOptions {
  baseUrl: string;
  /** Raw `Telegram.WebApp.initData`, or an empty string outside Telegram. */
  initData: () => string;
  storage: KeyValueStorage;
  fetchImpl?: typeof fetch;
  newIdempotencyKey?: () => string;
  now?: () => number;
}

/**
 * The Mini App's only door to the API. Holds the access token in memory and the
 * rotating refresh token in storage. Session renewal is single-flight: parallel
 * requests share one refresh, because presenting a refresh token twice makes
 * the server revoke the session.
 */
export class ApiClient {
  private accessToken: { value: string; expiresAt: number } | null = null;
  private authenticating: Promise<AuthResponse> | null = null;
  private readonly fetchImpl: typeof fetch;
  private readonly newKey: () => string;
  private readonly now: () => number;

  constructor(private readonly options: ApiClientOptions) {
    this.fetchImpl = options.fetchImpl ?? ((input, init) => fetch(input, init));
    this.newKey = options.newIdempotencyKey ?? (() => crypto.randomUUID());
    this.now = options.now ?? Date.now;
  }

  /** Starts or resumes a session. Concurrent callers share the same attempt. */
  authenticate(): Promise<AuthResponse> {
    this.authenticating ??= this.runAuthentication().finally(() => {
      this.authenticating = null;
    });
    return this.authenticating;
  }

  getMe(): Promise<MeResponse> {
    return this.request(meResponseSchema, 'GET', '/me');
  }

  updateProfile(body: UpdateProfileRequest): Promise<MeResponse> {
    // One key per user action; the automatic retry below reuses it.
    return this.request(meResponseSchema, 'PATCH', '/me/profile', body, this.newKey());
  }

  getMap(x: number, y: number, radius: number): Promise<MapResponse> {
    return this.request(mapResponseSchema, 'GET', `/world/map?x=${x}&y=${y}&radius=${radius}`);
  }

  discover(x: number, y: number): Promise<DiscoverResponse> {
    return this.request(
      discoverResponseSchema,
      'POST',
      `/world/regions/${x}/${y}/discover`,
      undefined,
      this.newKey(),
    );
  }

  getHome(): Promise<HomeResponse> {
    return this.request(homeResponseSchema, 'GET', '/me/home');
  }

  getCatalog(): Promise<BuildingCatalogResponse> {
    return this.request(buildingCatalogResponseSchema, 'GET', '/buildings/catalog');
  }

  startGather(siteId: string): Promise<GatherJobView> {
    return this.request(
      gatherJobViewSchema,
      'POST',
      `/sites/${siteId}/gather`,
      undefined,
      this.newKey(),
    );
  }

  build(definitionCode: BuildingCode, tileId: string): Promise<BuildingView> {
    return this.request(
      buildingViewSchema,
      'POST',
      '/buildings',
      { definitionCode, tileId },
      this.newKey(),
    );
  }

  cancelBuilding(buildingId: string): Promise<CancelBuildingResponse> {
    return this.request(
      cancelBuildingResponseSchema,
      'POST',
      `/buildings/${buildingId}/cancel`,
      undefined,
      this.newKey(),
    );
  }

  getHistory(cursor?: string): Promise<WorldHistoryResponse> {
    const query = cursor ? `?cursor=${cursor}` : '';
    return this.request(worldHistoryResponseSchema, 'GET', `/world/history${query}`);
  }

  async logout(): Promise<void> {
    try {
      await this.request(z.object({ loggedOut: z.literal(true) }), 'POST', '/auth/logout');
    } finally {
      this.accessToken = null;
      this.options.storage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
    }
  }

  private async runAuthentication(): Promise<AuthResponse> {
    const stored = this.options.storage.getItem(REFRESH_TOKEN_STORAGE_KEY);
    if (stored) {
      try {
        return this.accept(
          await this.send(authResponseSchema, 'POST', '/auth/refresh', { refreshToken: stored }),
        );
      } catch (error) {
        if (!(error instanceof ApiError) || error.status !== 401) throw error;
        this.options.storage.removeItem(REFRESH_TOKEN_STORAGE_KEY);
      }
    }

    const initData = this.options.initData();
    if (!initData) throw new NotInTelegramError();
    return this.accept(await this.send(authResponseSchema, 'POST', '/auth/telegram', { initData }));
  }

  private accept(auth: AuthResponse): AuthResponse {
    this.accessToken = {
      value: auth.tokens.accessToken,
      expiresAt: Date.parse(auth.tokens.accessTokenExpiresAt),
    };
    this.options.storage.setItem(REFRESH_TOKEN_STORAGE_KEY, auth.tokens.refreshToken);
    return auth;
  }

  private async request<T extends z.ZodType>(
    schema: T,
    method: string,
    path: string,
    body?: unknown,
    idempotencyKey?: string,
  ): Promise<z.infer<T>> {
    const token = await this.validAccessToken();
    try {
      return await this.send(schema, method, path, body, token, idempotencyKey);
    } catch (error) {
      if (!(error instanceof ApiError) || error.status !== 401) throw error;
      // The session may have been renewed elsewhere or the token expired early: renew once.
      this.accessToken = null;
      const renewed = await this.validAccessToken();
      return this.send(schema, method, path, body, renewed, idempotencyKey);
    }
  }

  private async validAccessToken(): Promise<string> {
    if (!this.accessToken || this.accessToken.expiresAt - EXPIRY_MARGIN_MS <= this.now()) {
      await this.authenticate();
    }
    if (!this.accessToken) throw new ApiError(401, 'UNAUTHENTICATED', 'No session');
    return this.accessToken.value;
  }

  private async send<T extends z.ZodType>(
    schema: T,
    method: string,
    path: string,
    body?: unknown,
    accessToken?: string,
    idempotencyKey?: string,
  ): Promise<z.infer<T>> {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (accessToken) headers['authorization'] = `Bearer ${accessToken}`;
    if (idempotencyKey) headers[IDEMPOTENCY_KEY_HEADER] = idempotencyKey;

    let response: Response;
    try {
      response = await this.fetchImpl(`${this.options.baseUrl}${path}`, {
        method,
        headers,
        ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
      });
    } catch {
      throw new ApiError(0, 'NETWORK_ERROR', 'The server is unreachable');
    }

    const json: unknown = await response.json().catch(() => undefined);
    if (!response.ok) {
      const parsed = errorEnvelopeSchema.safeParse(json);
      if (parsed.success) {
        const { code, message, details } = parsed.data.error;
        throw new ApiError(response.status, code, message, details);
      }
      throw new ApiError(response.status, 'BAD_RESPONSE', `HTTP ${response.status}`);
    }
    const envelope = anyEnvelope.safeParse(json);
    const parsed = envelope.success ? schema.safeParse(envelope.data.data) : undefined;
    if (!parsed?.success)
      throw new ApiError(response.status, 'BAD_RESPONSE', 'Unexpected response');
    return parsed.data;
  }
}
