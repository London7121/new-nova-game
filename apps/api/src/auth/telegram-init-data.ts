import { createHmac, timingSafeEqual } from 'node:crypto';

import { z } from 'zod';

/** The `user` field of Mini App init data. Only what AFTERWORLD stores is required. */
const telegramUserSchema = z.object({
  id: z.number().int().positive(),
  is_bot: z.boolean().optional(),
  first_name: z.string().min(1),
  last_name: z.string().optional(),
  username: z.string().optional(),
  language_code: z.string().optional(),
});
export type TelegramUser = z.infer<typeof telegramUserSchema>;

export interface VerifiedInitData {
  user: TelegramUser;
  authDate: Date;
  /** The signature; unique per launch, so it doubles as the replay key. */
  hash: string;
  startParam?: string;
}

export type InitDataFailure = 'INVALID' | 'EXPIRED';

export type InitDataResult =
  { ok: true; data: VerifiedInitData } | { ok: false; reason: InitDataFailure; detail: string };

export interface VerifyOptions {
  botToken: string;
  maxAgeSeconds: number;
  now?: Date;
}

/** Tolerated client clock skew for an auth_date slightly in the future. */
const FUTURE_SKEW_SECONDS = 60;

/** HMAC-SHA256 key derived from the bot token, as Telegram specifies for Mini Apps. */
export function initDataSecretKey(botToken: string): Buffer {
  return createHmac('sha256', 'WebAppData').update(botToken).digest();
}

/** Alphabetically sorted `key=value` lines of every field except `hash`. */
export function dataCheckString(params: URLSearchParams): string {
  return [...params.entries()]
    .filter(([key]) => key !== 'hash')
    .map(([key, value]) => `${key}=${value}`)
    .sort()
    .join('\n');
}

/**
 * Verifies `Telegram.WebApp.initData` (https://core.telegram.org/bots/webapps,
 * "Validating data received via the Mini App"): HMAC signature, freshness and
 * the user payload. Pure: no I/O, the clock is injectable.
 */
export function verifyInitData(raw: string, options: VerifyOptions): InitDataResult {
  const invalid = (detail: string): InitDataResult => ({ ok: false, reason: 'INVALID', detail });

  const params = new URLSearchParams(raw);
  const hash = params.get('hash');
  if (!hash || !/^[0-9a-f]{64}$/.test(hash)) return invalid('missing or malformed hash');
  if (params.getAll('hash').length !== 1) return invalid('duplicate hash');

  const expected = createHmac('sha256', initDataSecretKey(options.botToken))
    .update(dataCheckString(params))
    .digest();
  const received = Buffer.from(hash, 'hex');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return invalid('signature mismatch');
  }

  const authDateRaw = params.get('auth_date');
  if (!authDateRaw || !/^\d{1,12}$/.test(authDateRaw)) return invalid('missing auth_date');
  const authDateSeconds = Number(authDateRaw);
  const nowSeconds = Math.floor((options.now ?? new Date()).getTime() / 1000);
  if (authDateSeconds > nowSeconds + FUTURE_SKEW_SECONDS) return invalid('auth_date in the future');
  if (nowSeconds - authDateSeconds > options.maxAgeSeconds) {
    return { ok: false, reason: 'EXPIRED', detail: 'auth_date is too old' };
  }

  const userRaw = params.get('user');
  if (!userRaw) return invalid('missing user');
  let userJson: unknown;
  try {
    userJson = JSON.parse(userRaw);
  } catch {
    return invalid('user is not JSON');
  }
  const user = telegramUserSchema.safeParse(userJson);
  if (!user.success) return invalid('user payload is malformed');
  if (user.data.is_bot) return invalid('bots cannot log in');

  const startParam = params.get('start_param') ?? undefined;
  return {
    ok: true,
    data: {
      user: user.data,
      authDate: new Date(authDateSeconds * 1000),
      hash,
      ...(startParam ? { startParam } : {}),
    },
  };
}

/** Builds signed init data. Used by tests and local tooling, never by request handling. */
export function signInitData(fields: Record<string, string>, botToken: string): string {
  const params = new URLSearchParams(fields);
  const hash = createHmac('sha256', initDataSecretKey(botToken))
    .update(dataCheckString(params))
    .digest('hex');
  params.set('hash', hash);
  return params.toString();
}
