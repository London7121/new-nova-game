import { z } from 'zod';

/** `.env` files often contain `KEY=` placeholders; treat empty strings as missing. */
const emptyToUndefined = (v: unknown): unknown => (v === '' ? undefined : v);
const optionalUrl = z.preprocess(emptyToUndefined, z.url().optional());
const optionalString = z.preprocess(emptyToUndefined, z.string().optional());

export const botEnvSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    TELEGRAM_BOT_TOKEN: z.preprocess(
      emptyToUndefined,
      z
        .string({ error: 'TELEGRAM_BOT_TOKEN is required (get one from @BotFather)' })
        .regex(/^\d+:[A-Za-z0-9_-]{30,}$/, 'TELEGRAM_BOT_TOKEN has an invalid format'),
    ),
    // Telegram only opens Mini Apps over HTTPS.
    WEB_APP_URL: z.url({ protocol: /^https$/, error: 'WEB_APP_URL must be an https URL' }),
    TELEGRAM_WEBHOOK_URL: optionalUrl,
    TELEGRAM_WEBHOOK_SECRET: optionalString.pipe(
      z
        .string()
        .regex(/^[A-Za-z0-9_-]{16,256}$/, 'TELEGRAM_WEBHOOK_SECRET must be 16-256 of [A-Za-z0-9_-]')
        .optional(),
    ),
    BOT_PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  })
  .refine((env) => !env.TELEGRAM_WEBHOOK_URL || env.TELEGRAM_WEBHOOK_SECRET, {
    message: 'TELEGRAM_WEBHOOK_SECRET is required when TELEGRAM_WEBHOOK_URL is set',
    path: ['TELEGRAM_WEBHOOK_SECRET'],
  });

export type BotEnv = z.infer<typeof botEnvSchema>;

export function loadBotEnv(source: Record<string, string | undefined> = process.env): BotEnv {
  const result = botEnvSchema.safeParse(source);
  if (!result.success) {
    const problems = result.error.issues
      .map((issue) => `  - ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new Error(`Invalid bot configuration:\n${problems}`);
  }
  return result.data;
}
