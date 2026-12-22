import 'reflect-metadata';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import {
  authResponseSchema,
  discoverResponseSchema,
  errorEnvelopeSchema,
  mapResponseSchema,
  regionViewSchema,
  successEnvelopeSchema,
  worldSummarySchema,
} from '@afterworld/shared';
import { encodeHazard, encodeTerrain, generateRegion } from '@afterworld/world-generator';

import { AppModule } from '../app.module.js';
import { configureApp } from '../app.setup.js';
import { signInitData } from '../auth/telegram-init-data.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { WorldService } from './world.service.js';

const discoverEnvelope = successEnvelopeSchema(discoverResponseSchema);

let launch = 0;
function initData(telegramId: number): string {
  launch += 1;
  return signInitData(
    {
      auth_date: String(Math.floor(Date.now() / 1000)),
      query_id: `AAH-world-${launch}`,
      user: JSON.stringify({ id: telegramId, first_name: `Player${telegramId}` }),
    },
    process.env['TELEGRAM_BOT_TOKEN'] ?? '',
  );
}

describe('integration: world, map and discovery', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  const http = () => request(app.getHttpServer());

  const token = async (telegramId: number): Promise<string> => {
    const res = await http()
      .post('/api/v1/auth/telegram')
      .send({ initData: initData(telegramId) })
      .expect(200);
    return successEnvelopeSchema(authResponseSchema).parse(res.body).data.tokens.accessToken;
  };
  const get = (path: string, accessToken: string) =>
    http().get(`/api/v1${path}`).set('authorization', `Bearer ${accessToken}`);
  const discover = (
    x: number,
    y: number,
    accessToken: string,
    key = `discover-${x}-${y}-${accessToken.slice(-12)}`,
  ) =>
    http()
      .post(`/api/v1/world/regions/${x}/${y}/discover`)
      .set('authorization', `Bearer ${accessToken}`)
      .set('idempotency-key', key.replace(/[^A-Za-z0-9_-]/g, '_'));

  beforeAll(async () => {
    const moduleRef = await Test.createTestingModule({ imports: [AppModule] }).compile();
    app = moduleRef.createNestApplication<NestExpressApplication>({ bufferLogs: true });
    configureApp(app);
    await app.init();
    prisma = app.get(PrismaService);
    redis = app.get(RedisService);
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(async () => {
    // The world row and its seed survive; regions, players and history do not.
    await prisma.$executeRawUnsafe(
      'TRUNCATE discoveries, world_tiles, world_regions, users, player_profiles, auth_sessions, idempotency_records, audit_logs CASCADE',
    );
    await redis.client.flushdb();
    await app.get(WorldService).ensureOrigin();
  });

  it('requires authentication', async () => {
    await http().get('/api/v1/world/map').expect(401);
  });

  it('summarizes the world without exposing its seed', async () => {
    const res = await get('/world', await token(1)).expect(200);
    const summary = successEnvelopeSchema(worldSummarySchema).parse(res.body).data;
    expect(summary).toMatchObject({
      worldKey: 'NOVA',
      regionSize: 32,
      origin: { x: 0, y: 0 },
      discoveredRegions: 1,
    });
    expect(JSON.stringify(res.body)).not.toMatch(/seed/i);
  });

  it('shows the origin and its four neighbours as frontier', async () => {
    const res = await get('/world/map?x=0&y=0&radius=1', await token(2)).expect(200);
    const map = successEnvelopeSchema(mapResponseSchema).parse(res.body).data;

    expect(map.regions.map((r) => [r.x, r.y])).toEqual([[0, 0]]);
    expect(map.regions[0]?.archetype).toBe('VERDANT_BASIN');
    expect(map.frontier).toEqual(
      expect.arrayContaining([
        { x: 0, y: -1 },
        { x: -1, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 },
      ]),
    );
    expect(map.frontier).toHaveLength(4);
  });

  it('persists exactly what the deterministic generator produces', async () => {
    const accessToken = await token(3);
    await discover(1, 0, accessToken).expect(200);

    const world = await prisma.worldConfig.findUniqueOrThrow({ where: { worldKey: 'NOVA' } });
    const expected = generateRegion({ worldSeed: world.worldSeed, regionX: 1, regionY: 0 });
    const res = await get('/world/regions/1/0', accessToken).expect(200);
    const region = successEnvelopeSchema(regionViewSchema).parse(res.body).data;

    expect(region.archetype).toBe(expected.archetype);
    expect(region.terrain).toBe(encodeTerrain(expected.terrain));
    expect(region.hazard).toBe(encodeHazard(expected.hazard));
    const stored = await prisma.worldRegion.findFirstOrThrow({ where: { regionX: 1, regionY: 0 } });
    expect(stored).toMatchObject({ seed: expected.seed, generatorVersion: 1, state: 'DISCOVERED' });
    expect(await prisma.worldTile.count({ where: { regionId: stored.id } })).toBe(1024);
  });

  it('only discovers regions next to discovered land', async () => {
    const accessToken = await token(4);
    const far = await discover(5, 5, accessToken).expect(422);
    expect(errorEnvelopeSchema.parse(far.body).error.code).toBe('REGION_NOT_ADJACENT');
    const diagonal = await discover(1, 1, accessToken).expect(422);
    expect(errorEnvelopeSchema.parse(diagonal.body).error.code).toBe('REGION_NOT_ADJACENT');

    await discover(1, 0, accessToken).expect(200);
    await discover(1, 1, accessToken).expect(200); // now adjacent to (1, 0)
    expect(await prisma.worldRegion.count()).toBe(3);
  });

  it('records the first discoverer once and treats later calls as no-ops', async () => {
    const first = await token(5);
    const second = await token(6);

    const a = discoverEnvelope.parse((await discover(0, -1, first).expect(200)).body).data;
    const b = discoverEnvelope.parse((await discover(0, -1, second).expect(200)).body).data;

    expect(a.discoveredByYou).toBe(true);
    expect(b.discoveredByYou).toBe(false);
    expect(b.region.terrain).toBe(a.region.terrain);
    expect(await prisma.discovery.count()).toBe(1);
  });

  it('replays a retried discovery and requires an Idempotency-Key', async () => {
    const accessToken = await token(7);
    const first = await discover(-1, 0, accessToken, 'same-key-0001').expect(200);
    const retry = await discover(-1, 0, accessToken, 'same-key-0001').expect(200);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    expect(discoverEnvelope.parse(retry.body).data).toEqual(
      discoverEnvelope.parse(first.body).data,
    );

    const missing = await http()
      .post('/api/v1/world/regions/0/1/discover')
      .set('authorization', `Bearer ${accessToken}`)
      .expect(400);
    expect(errorEnvelopeSchema.parse(missing.body).error.code).toBe('IDEMPOTENCY_KEY_REQUIRED');
  });

  it('lets exactly one of many concurrent discoverers win', async () => {
    const tokens = await Promise.all([10, 11, 12, 13, 14].map(token));
    const results = await Promise.all(tokens.map((t) => discover(0, 1, t)));

    expect(results.map((r) => r.status)).toEqual([200, 200, 200, 200, 200]);
    const winners = results.filter((r) => discoverEnvelope.parse(r.body).data.discoveredByYou);
    expect(winners).toHaveLength(1);
    const region = await prisma.worldRegion.findFirstOrThrow({ where: { regionX: 0, regionY: 1 } });
    expect(await prisma.worldTile.count({ where: { regionId: region.id } })).toBe(1024);
    expect(await prisma.discovery.count({ where: { regionId: region.id } })).toBe(1);
  });

  it('hides undiscovered regions and validates coordinates and window size', async () => {
    const accessToken = await token(8);
    const hidden = await get('/world/regions/3/3', accessToken).expect(404);
    expect(errorEnvelopeSchema.parse(hidden.body).error.code).toBe('REGION_NOT_DISCOVERED');

    await get('/world/regions/1.5/0', accessToken).expect(400);
    await get('/world/regions/2000000/0', accessToken).expect(400);
    await get('/world/map?radius=3', accessToken).expect(400);
  });

  it('keeps discoveries append-only', async () => {
    const accessToken = await token(9);
    await discover(1, 0, accessToken).expect(200);
    await expect(prisma.$executeRawUnsafe('DELETE FROM discoveries')).rejects.toThrow(
      /append-only/,
    );
  });
});
