import 'reflect-metadata';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { z } from 'zod';

import {
  errorEnvelopeSchema,
  healthResponseSchema,
  successEnvelopeSchema,
} from '@afterworld/shared';

import { AppModule } from '../app.module.js';
import { configureApp } from '../app.setup.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';

const liveEnvelope = successEnvelopeSchema(z.object({ status: z.literal('ok') }));

class FakeDependency {
  healthy = true;
  isHealthy(): Promise<boolean> {
    return Promise.resolve(this.healthy);
  }
  onModuleDestroy(): Promise<void> {
    return Promise.resolve();
  }
}

describe('HTTP: /api/v1/health', () => {
  let app: NestExpressApplication;
  const database = new FakeDependency();
  const redis = new FakeDependency();

  beforeAll(async () => {
    process.env['NODE_ENV'] = 'test';
    process.env['DATABASE_URL'] = 'postgresql://test:test@localhost:5432/test';
    process.env['REDIS_URL'] = 'redis://localhost:6379';
    process.env['TELEGRAM_BOT_TOKEN'] = '123456789:AAEhBP0av28d2nBNxAo6w1v5yC9cNkCxCbE';
    process.env['AUTH_JWT_SECRET'] = 'test-secret-test-secret-test-secret-0000';

    const moduleRef = await Test.createTestingModule({ imports: [AppModule] })
      .overrideProvider(PrismaService)
      .useValue(database)
      .overrideProvider(RedisService)
      .useValue(redis)
      .compile();

    app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    database.healthy = true;
    redis.healthy = true;
  });

  it('returns the success envelope when dependencies are up', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(200);

    const body = successEnvelopeSchema(healthResponseSchema).parse(res.body);
    expect(body.data.status).toBe('ok');
    expect(body.data.checks).toEqual({ database: 'up', redis: 'up' });
    expect(body.meta.requestId).toBe(res.headers['x-request-id']);
  });

  it('returns 503 SERVICE_UNAVAILABLE when a dependency is down', async () => {
    database.healthy = false;

    const res = await request(app.getHttpServer()).get('/api/v1/health').expect(503);

    const body = errorEnvelopeSchema.parse(res.body);
    expect(body.error.code).toBe('SERVICE_UNAVAILABLE');
    expect(body.error.details).toMatchObject({
      health: { status: 'degraded', checks: { database: 'down', redis: 'up' } },
    });
  });

  it('answers liveness without touching dependencies', async () => {
    database.healthy = false;
    redis.healthy = false;

    const res = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(liveEnvelope.parse(res.body).data).toEqual({ status: 'ok' });
  });

  it('reuses a well-formed incoming request id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('x-request-id', 'client-req-12345')
      .expect(200);

    expect(res.headers['x-request-id']).toBe('client-req-12345');
    expect(liveEnvelope.parse(res.body).meta.requestId).toBe('client-req-12345');
  });

  it('replaces a malformed incoming request id', async () => {
    const res = await request(app.getHttpServer())
      .get('/api/v1/health/live')
      .set('x-request-id', 'bad id with spaces')
      .expect(200);

    expect(res.headers['x-request-id']).not.toBe('bad id with spaces');
  });

  it('does not advertise the HTTP framework', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/health/live').expect(200);
    expect(res.headers['x-powered-by']).toBeUndefined();
  });

  it('renders unknown routes as a NOT_FOUND error envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/v1/nope').expect(404);

    const body = errorEnvelopeSchema.parse(res.body);
    expect(body.error.code).toBe('NOT_FOUND');
  });
});
