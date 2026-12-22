import 'reflect-metadata';

import { afterAll, describe, expect, it } from 'vitest';

import { loadEnv } from '../config/env.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';

// Runs against real PostgreSQL and Redis when they are configured (CI, or locally
// with `node --env-file`); skipped otherwise.
const configured = Boolean(process.env['DATABASE_URL'] && process.env['REDIS_URL']);

describe.runIf(configured)('integration: infrastructure connectivity', () => {
  const config = configured ? loadEnv() : undefined;
  const prisma = config ? new PrismaService(config) : undefined;
  const redis = config ? new RedisService(config) : undefined;

  afterAll(async () => {
    await prisma?.onModuleDestroy();
    await redis?.onModuleDestroy();
  });

  it('reaches PostgreSQL', async () => {
    expect(await prisma?.isHealthy()).toBe(true);
  });

  it('reaches Redis', async () => {
    expect(await redis?.isHealthy()).toBe(true);
  });
});
