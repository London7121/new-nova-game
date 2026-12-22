import { z } from 'zod';

export const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  LOG_LEVEL: z.enum(['fatal', 'error', 'warn', 'info', 'debug', 'trace']).default('info'),
  API_HOST: z.string().min(1).default('0.0.0.0'),
  API_PORT: z.coerce.number().int().min(1).max(65535).default(3000),
  DATABASE_URL: z.url({ protocol: /^postgres(ql)?$/ }),
  REDIS_URL: z.url({ protocol: /^rediss?$/ }),
  WEB_APP_ORIGIN: z.url().default('http://localhost:5173'),
  /** Express `trust proxy`: which proxies may set X-Forwarded-For (rate limits use the client IP). */
  TRUST_PROXY: z.string().min(1).default('loopback, uniquelocal'),

  /** Verifies Mini App init data signatures. Server-side only (GDD §15). */
  TELEGRAM_BOT_TOKEN: z
    .string({ error: 'TELEGRAM_BOT_TOKEN is required (the API verifies Mini App logins)' })
    .regex(/^\d+:[A-Za-z0-9_-]{30,}$/, 'TELEGRAM_BOT_TOKEN has an invalid format'),
  /** HMAC key for access tokens. At least 32 characters of randomness. */
  AUTH_JWT_SECRET: z
    .string({ error: 'AUTH_JWT_SECRET is required (32+ random characters)' })
    .min(32, 'AUTH_JWT_SECRET must be at least 32 characters'),
  /** How old Telegram init data may be when it is exchanged for a session. */
  AUTH_INIT_DATA_MAX_AGE_SECONDS: z.coerce.number().int().min(60).max(86_400).default(3600),
  AUTH_ACCESS_TOKEN_TTL_SECONDS: z.coerce.number().int().min(60).max(3600).default(900),
  AUTH_REFRESH_TOKEN_TTL_DAYS: z.coerce.number().int().min(1).max(365).default(30),
});

export type Env = z.infer<typeof envSchema>;

/** Parses the environment, failing fast with a readable list of problems. */
export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid environment configuration:\n${problems}`);
  }
  return result.data;
}
