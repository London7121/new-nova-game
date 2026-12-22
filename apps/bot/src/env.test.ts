import { describe, expect, it } from 'vitest';

import { loadBotEnv } from './env.js';

const base = {
  TELEGRAM_BOT_TOKEN: '123456:ABCdefGhIJKlmnOPQrstUVwxyz0123456789',
  WEB_APP_URL: 'https://nova.example.com',
};

describe('loadBotEnv', () => {
  it('accepts a polling configuration with empty webhook values', () => {
    const env = loadBotEnv({ ...base, TELEGRAM_WEBHOOK_URL: '', TELEGRAM_WEBHOOK_SECRET: '' });
    expect(env.TELEGRAM_WEBHOOK_URL).toBeUndefined();
  });

  it('requires a token', () => {
    expect(() => loadBotEnv({ WEB_APP_URL: base.WEB_APP_URL })).toThrow(
      /TELEGRAM_BOT_TOKEN is required/,
    );
    expect(() => loadBotEnv({ ...base, TELEGRAM_BOT_TOKEN: '' })).toThrow(/is required/);
  });

  it('rejects a malformed token', () => {
    expect(() => loadBotEnv({ ...base, TELEGRAM_BOT_TOKEN: 'abc' })).toThrow(/invalid format/);
  });

  it('requires an https Mini App URL', () => {
    expect(() => loadBotEnv({ ...base, WEB_APP_URL: 'http://localhost:5173' })).toThrow(/https/);
  });

  it('requires a secret when a webhook URL is set', () => {
    expect(() =>
      loadBotEnv({ ...base, TELEGRAM_WEBHOOK_URL: 'https://nova.example.com/telegram/webhook' }),
    ).toThrow(/TELEGRAM_WEBHOOK_SECRET/);
  });
});
