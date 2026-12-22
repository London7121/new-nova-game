import { z } from 'zod';

import { meResponseSchema } from './player.js';

/** `POST /auth/telegram`: the raw `Telegram.WebApp.initData` string, forwarded verbatim. */
export const telegramAuthRequestSchema = z
  .object({ initData: z.string().min(1).max(8192) })
  .strict();
export type TelegramAuthRequest = z.infer<typeof telegramAuthRequestSchema>;

/** `POST /auth/refresh`. */
export const refreshRequestSchema = z.object({ refreshToken: z.string().min(1).max(512) }).strict();
export type RefreshRequest = z.infer<typeof refreshRequestSchema>;

export const authTokensSchema = z.object({
  accessToken: z.string().min(1),
  accessTokenExpiresAt: z.iso.datetime(),
  refreshToken: z.string().min(1),
  refreshTokenExpiresAt: z.iso.datetime(),
});
export type AuthTokens = z.infer<typeof authTokensSchema>;

/** Response of `POST /auth/telegram` and `POST /auth/refresh`. */
export const authResponseSchema = z.object({
  tokens: authTokensSchema,
  me: meResponseSchema,
  /** True only on the request that created the account. */
  isNewUser: z.boolean(),
});
export type AuthResponse = z.infer<typeof authResponseSchema>;

/** Why authentication failed; sent as `error.details.reason` with UNAUTHENTICATED. */
export const AuthFailureReason = {
  INIT_DATA_INVALID: 'INIT_DATA_INVALID',
  INIT_DATA_EXPIRED: 'INIT_DATA_EXPIRED',
  INIT_DATA_REPLAYED: 'INIT_DATA_REPLAYED',
  TOKEN_MISSING: 'TOKEN_MISSING',
  TOKEN_INVALID: 'TOKEN_INVALID',
  SESSION_REVOKED: 'SESSION_REVOKED',
  REFRESH_TOKEN_REUSED: 'REFRESH_TOKEN_REUSED',
} as const;
export type AuthFailureReason = (typeof AuthFailureReason)[keyof typeof AuthFailureReason];
