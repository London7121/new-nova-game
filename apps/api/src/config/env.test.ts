import { describe, expect, it } from 'vitest';

import { loadEnv } from './env.js';

const valid = {
  DATABASE_URL: 'postgresql://afterworld:afterworld@localhost:5432/afterworld',
  REDIS_URL: 'redis://localhost:6379',
  TELEGRAM_BOT_TOKEN: '123456789:AAEhBP0av28d2nBNxAo6w1v5yC9cNkCxCbE',
  AUTH_JWT_SECRET: 'test-secret-test-secret-test-secret-0000',
};

describe('loadEnv', () => {
  it('applies defaults', () => {
    const env = loadEnv(valid);
    expect(env.API_PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.WEB_APP_ORIGIN).toBe('http://localhost:5173');
    expect(env.AUTH_INIT_DATA_MAX_AGE_SECONDS).toBe(3600);
    expect(env.AUTH_ACCESS_TOKEN_TTL_SECONDS).toBe(900);
  });

  it('requires the auth secrets and rejects a short signing key', () => {
    expect(() => loadEnv({ ...valid, TELEGRAM_BOT_TOKEN: undefined })).toThrow(
      /TELEGRAM_BOT_TOKEN/,
    );
    expect(() => loadEnv({ ...valid, AUTH_JWT_SECRET: 'short' })).toThrow(/AUTH_JWT_SECRET/);
  });

  it('coerces the port', () => {
    expect(loadEnv({ ...valid, API_PORT: '8080' }).API_PORT).toBe(8080);
  });

  it('lists every invalid variable', () => {
    expect(() => loadEnv({ DATABASE_URL: 'mysql://x', API_PORT: '0' })).toThrow(
      /DATABASE_URL[\s\S]*REDIS_URL|REDIS_URL[\s\S]*DATABASE_URL/,
    );
  });
});
