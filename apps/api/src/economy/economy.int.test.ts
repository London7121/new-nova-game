import 'reflect-metadata';

import type { NestExpressApplication } from '@nestjs/platform-express';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { BUILDING_RULES, ECONOMY_RULES } from '@afterworld/economy';
import { CLAIM_GAP, CLAIM_SIZE } from '@afterworld/game-engine';
import {
  authResponseSchema,
  buildingPreviewResponseSchema,
  buildingViewSchema,
  cancelBuildingResponseSchema,
  discoverResponseSchema,
  errorEnvelopeSchema,
  gatherJobViewSchema,
  homeResponseSchema,
  inventoryResponseSchema,
  mapResponseSchema,
  progressionResponseSchema,
  successEnvelopeSchema,
  worldHistoryResponseSchema,
  type BuildingCode,
  type HomeResponse,
  type ResourceCode,
} from '@afterworld/shared';

import { AppModule } from '../app.module.js';
import { configureApp } from '../app.setup.js';
import { signInitData } from '../auth/telegram-init-data.js';
import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { WorldService } from '../world/world.service.js';
import { LedgerService, lockPlayer } from './ledger.service.js';

const parse = <T>(schema: Parameters<typeof successEnvelopeSchema>[0], body: unknown) =>
  successEnvelopeSchema(schema).parse(body).data as T;

let launch = 0;
function initData(telegramId: number): string {
  launch += 1;
  return signInitData(
    {
      auth_date: String(Math.floor(Date.now() / 1000)),
      query_id: `AAH-economy-${launch}`,
      user: JSON.stringify({ id: telegramId, first_name: `Player${telegramId}` }),
    },
    process.env['TELEGRAM_BOT_TOKEN'] ?? '',
  );
}

describe('integration: claims, ledger, gathering, construction and production', () => {
  let app: NestExpressApplication;
  let prisma: PrismaService;
  let redis: RedisService;
  let keys = 0;
  const http = () => request(app.getHttpServer());

  const login = async (telegramId: number): Promise<{ token: string; userId: string }> => {
    const res = await http()
      .post('/api/v1/auth/telegram')
      .send({ initData: initData(telegramId) })
      .expect(200);
    const data = successEnvelopeSchema(authResponseSchema).parse(res.body).data;
    return { token: data.tokens.accessToken, userId: data.me.user.id };
  };
  const get = (path: string, token: string) =>
    http().get(`/api/v1${path}`).set('authorization', `Bearer ${token}`);
  const post = (
    path: string,
    token: string,
    body: object = {},
    key = `economy-key-${String((keys += 1)).padStart(6, '0')}`,
  ) =>
    http()
      .post(`/api/v1${path}`)
      .set('authorization', `Bearer ${token}`)
      .set('idempotency-key', key)
      .send(body);

  const home = async (token: string): Promise<HomeResponse> =>
    parse<HomeResponse>(homeResponseSchema, (await get('/me/home', token).expect(200)).body);
  const balance = (h: HomeResponse, code: ResourceCode) =>
    h.inventory.resources.find((r) => r.code === code)?.quantity ?? -1;
  /** A claim tile that is neither the deposit nor built on. */
  const freeTile = (h: HomeResponse, skip: string[] = []) => {
    const used = new Set([h.deposit.tileId, ...h.buildings.map((b) => b.tileId), ...skip]);
    const tile = h.claim.tiles.find((t) => !used.has(t.id));
    if (!tile) throw new Error('No free tile');
    return tile.id;
  };
  const build = (token: string, definitionCode: BuildingCode, tileId: string, key?: string) =>
    post('/buildings', token, { definitionCode, tileId }, key);
  /** Moves every pending job of a player into the past, so the next read finishes it. */
  const finishJobs = (userId: string) =>
    prisma.$executeRaw`UPDATE production_jobs
      SET started_at = started_at - interval '1 day', due_at = now() - interval '1 second'
      WHERE user_id = ${userId}::uuid AND status = 'PENDING'`;
  const grant = (userId: string, changes: Partial<Record<ResourceCode, number>>) =>
    prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      await app.get(LedgerService).apply(tx, userId, changes, {
        reason: 'TEST_GRANT',
        key: `TEST:${userId}:${(keys += 1)}`,
      });
    });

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
    // Definitions and resources are reference data and survive; players and land do not.
    await prisma.$executeRawUnsafe(
      'TRUNCATE world_history, discoveries, world_tiles, world_regions, users, player_profiles, auth_sessions, idempotency_records, audit_logs CASCADE',
    );
    await redis.client.flushdb();
    await app.get(WorldService).ensureOrigin();
  });

  it('places one starter claim with a deposit and pays the starter grant once', async () => {
    const { token, userId } = await login(1);
    const [a, b] = await Promise.all([home(token), home(token)]);
    expect(b.claim).toEqual(a.claim);

    expect(a.claim.size).toBe(CLAIM_SIZE);
    expect(a.claim.tiles).toHaveLength(CLAIM_SIZE * CLAIM_SIZE);
    expect(a.claim.tiles.every((t) => t.terrain !== 'W' && t.terrain !== 'M')).toBe(true);
    expect(a.deposit).toMatchObject({ resource: 'MATTER', reserve: 100, reserveMax: 100 });
    expect(balance(a, 'MATTER')).toBe(ECONOMY_RULES.starterGrant.MATTER);
    expect(balance(a, 'ENERGY')).toBe(ECONOMY_RULES.starterGrant.ENERGY);
    expect(a.onboardingStep).toBe('GATHER_MATTER');

    expect(await prisma.starterClaim.count()).toBe(1);
    expect(
      await prisma.resourceLedger.count({
        where: { playerId: userId, reasonCode: 'STARTER_GRANT' },
      }),
    ).toBe(2);
  });

  it('keeps claims of different players apart', async () => {
    const homes = await Promise.all([1, 2, 3].map(async (id) => home((await login(id)).token)));
    const origins = homes.map((h) => [h.claim.originX, h.claim.originY] as const);
    expect(new Set(origins.map((o) => o.join(','))).size).toBe(3);
    for (const [i, [ax, ay]] of origins.entries()) {
      for (const [bx, by] of origins.slice(i + 1)) {
        const gapX = Math.abs(ax - bx) - CLAIM_SIZE;
        const gapY = Math.abs(ay - by) - CLAIM_SIZE;
        expect(Math.max(gapX, gapY)).toBeGreaterThanOrEqual(CLAIM_GAP);
      }
    }
  });

  it('gathers matter through a timed job, one job at a time', async () => {
    const { token, userId } = await login(1);
    const h = await home(token);

    const started = parse<{ amount: number; dueAt: string }>(
      gatherJobViewSchema,
      (await post(`/sites/${h.deposit.id}/gather`, token).expect(200)).body,
    );
    expect(started.amount).toBe(ECONOMY_RULES.gather.amount);
    const busy = await post(`/sites/${h.deposit.id}/gather`, token).expect(409);
    expect(errorEnvelopeSchema.parse(busy.body).error.code).toBe('JOB_IN_PROGRESS');

    const during = await home(token);
    expect(during.gatherJob?.amount).toBe(20);
    expect(during.deposit.reserve).toBe(80);
    expect(balance(during, 'MATTER')).toBe(100);

    await finishJobs(userId);
    const after = await home(token);
    expect(after.gatherJob).toBeNull();
    expect(balance(after, 'MATTER')).toBe(120);
    expect(after.onboardingStep).toBe('BUILD_BEACON');
  });

  it('refuses to gather at somebody else’s deposit', async () => {
    const a = await login(1);
    const b = await login(2);
    const other = await home(b.token);
    await home(a.token);
    const res = await post(`/sites/${other.deposit.id}/gather`, a.token).expect(404);
    expect(errorEnvelopeSchema.parse(res.body).error.code).toBe('NOT_FOUND');
  });

  it('builds the Wayfinder Beacon, awards XP and writes World Memory', async () => {
    const { token, userId } = await login(1);
    const h = await home(token);
    const tileId = freeTile(h);

    const preview = parse<{ allowed: boolean }>(
      buildingPreviewResponseSchema,
      (
        await http()
          .post('/api/v1/buildings/preview')
          .set('authorization', `Bearer ${token}`)
          .send({ definitionCode: 'WAYFINDER_BEACON', tileId })
          .expect(200)
      ).body,
    );
    expect(preview.allowed).toBe(true);

    const created = parse<{ status: string; completesAt: string | null }>(
      buildingViewSchema,
      (await build(token, 'WAYFINDER_BEACON', tileId).expect(201)).body,
    );
    expect(created.status).toBe('UNDER_CONSTRUCTION');
    expect(created.completesAt).not.toBeNull();
    expect(balance(await home(token), 'MATTER')).toBe(50);

    await finishJobs(userId);
    const after = await home(token);
    expect(after.buildings[0]?.status).toBe('ACTIVE');
    expect(after.onboardingStep).toBe('DONE');

    const progression = parse<{ creationXp: number; level: number }>(
      progressionResponseSchema,
      (await get('/me/progression', token).expect(200)).body,
    );
    expect(progression.creationXp).toBe(BUILDING_RULES.WAYFINDER_BEACON.xp);
    expect(progression.level).toBe(1);

    const history = parse<{ events: { eventType: string; actorName: string | null }[] }>(
      worldHistoryResponseSchema,
      (await get('/world/history', token).expect(200)).body,
    );
    expect(history.events.map((e) => e.eventType)).toEqual(['BEACON_LIT']);

    const map = parse<{
      structures: { code: string; mine: boolean }[];
      claims: { mine: boolean }[];
    }>(
      mapResponseSchema,
      (
        await get(`/world/map?x=${h.claim.regionX}&y=${h.claim.regionY}&radius=0`, token).expect(
          200,
        )
      ).body,
    );
    expect(map.structures).toEqual([
      expect.objectContaining({ code: 'WAYFINDER_BEACON', mine: true }),
    ]);
    expect(map.claims).toEqual([expect.objectContaining({ mine: true })]);
  });

  it('enforces placement, limits, requirements and costs', async () => {
    const { token } = await login(1);
    const other = await home((await login(2)).token);
    const h = await home(token);
    const code = (res: request.Response) => errorEnvelopeSchema.parse(res.body).error.code;

    expect(code(await build(token, 'DEPOT', h.deposit.tileId).expect(422))).toBe(
      'TILE_NOT_BUILDABLE',
    );
    expect(code(await build(token, 'DEPOT', freeTile(other)).expect(422))).toBe(
      'TILE_NOT_BUILDABLE',
    );

    const first = freeTile(h);
    await build(token, 'WAYFINDER_BEACON', first).expect(201);
    expect(code(await build(token, 'DEPOT', first).expect(422))).toBe('TILE_NOT_BUILDABLE');
    expect(code(await build(token, 'WAYFINDER_BEACON', freeTile(h, [first])).expect(422))).toBe(
      'BUILDING_LIMIT_REACHED',
    );
    expect(code(await build(token, 'MATTER_EXTRACTOR', freeTile(h, [first])).expect(422))).toBe(
      'BUILDING_DEPENDENCY_MISSING',
    );
    const short = await build(token, 'FLUX_GENERATOR', freeTile(h, [first])).expect(422);
    expect(code(short)).toBe('INSUFFICIENT_RESOURCES');
    expect(errorEnvelopeSchema.parse(short.body).error.details).toMatchObject({
      missing: { MATTER: 30 },
    });
  });

  it('replays a retried build instead of building twice', async () => {
    const { token } = await login(1);
    const tileId = freeTile(await home(token));
    const first = await build(token, 'WAYFINDER_BEACON', tileId, 'same-build-key').expect(201);
    const retry = await build(token, 'WAYFINDER_BEACON', tileId, 'same-build-key').expect(201);
    expect(retry.headers['idempotent-replayed']).toBe('true');
    const data = (res: request.Response) =>
      successEnvelopeSchema(buildingViewSchema).parse(res.body).data;
    expect(data(retry)).toEqual(data(first));
    expect(await prisma.building.count()).toBe(1);
  });

  it('lets only one of two concurrent builds take a tile', async () => {
    const { token, userId } = await login(1);
    const h = await home(token);
    await grant(userId, { MATTER: 300 });
    const tileId = freeTile(h);
    const results = await Promise.all([
      build(token, 'DEPOT', tileId),
      build(token, 'FLUX_GENERATOR', tileId),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 422]);
    expect(await prisma.building.count({ where: { tileId } })).toBe(1);
  });

  it('cancels construction for half of the cost and frees the tile', async () => {
    const { token, userId } = await login(1);
    const h = await home(token);
    await grant(userId, { MATTER: 100 });
    const tileId = freeTile(h);
    const created = buildingViewSchema.parse(
      successEnvelopeSchema(buildingViewSchema).parse(
        (await build(token, 'FLUX_GENERATOR', tileId).expect(201)).body,
      ).data,
    );
    const res = await post(`/buildings/${created.id}/cancel`, token).expect(200);
    const cancelled = successEnvelopeSchema(cancelBuildingResponseSchema).parse(res.body).data;
    expect(cancelled.refund).toEqual({ MATTER: 40 });
    expect(cancelled.building.status).toBe('CANCELLED');
    expect(balance(await home(token), 'MATTER')).toBe(200 - 80 + 40);

    const again = await post(`/buildings/${created.id}/cancel`, token).expect(422);
    expect(errorEnvelopeSchema.parse(again.body).error.code).toBe('BUILDING_NOT_CANCELLABLE');
    await build(token, 'DEPOT', tileId).expect(201);
  });

  it('pays production for elapsed time and keeps the ledger equal to the inventory', async () => {
    const { token, userId } = await login(1);
    const tileId = freeTile(await home(token));
    const created = successEnvelopeSchema(buildingViewSchema).parse(
      (await build(token, 'FLUX_GENERATOR', tileId).expect(201)).body,
    ).data;
    await finishJobs(userId);
    await home(token);
    // Pretend the generator has been running for two hours.
    await prisma.building.update({
      where: { id: created.id },
      data: { lastProcessedAt: new Date(Date.now() - 2 * 3_600_000), metadata: {} },
    });
    const inventory = successEnvelopeSchema(inventoryResponseSchema).parse(
      (await get('/me/inventory', token).expect(200)).body,
    ).data;
    const energy = inventory.resources.find((r) => r.code === 'ENERGY')?.quantity;
    expect(energy).toBe(50 + 12);

    const sums = await prisma.resourceLedger.groupBy({
      by: ['resourceCode'],
      where: { playerId: userId },
      _sum: { delta: true },
    });
    for (const row of sums) {
      const stock = inventory.resources.find((r) => r.code === row.resourceCode)?.quantity;
      expect(Number(row._sum.delta)).toBe(stock);
    }
    await expect(prisma.$executeRaw`UPDATE resource_ledger SET delta = 1`).rejects.toThrow(
      /append-only/,
    );
  });

  it('charges energy and awards XP for discovering a region', async () => {
    const { token } = await login(1);
    const h = await home(token);
    const map = successEnvelopeSchema(mapResponseSchema).parse(
      (
        await get(`/world/map?x=${h.claim.regionX}&y=${h.claim.regionY}&radius=1`, token).expect(
          200,
        )
      ).body,
    ).data;
    const target = map.frontier[0];
    if (!target) throw new Error('No frontier');
    const res = await post(`/world/regions/${target.x}/${target.y}/discover`, token).expect(200);
    expect(successEnvelopeSchema(discoverResponseSchema).parse(res.body).data.discoveredByYou).toBe(
      true,
    );

    const after = await home(token);
    expect(balance(after, 'ENERGY')).toBe(50 - 5);
    const progression = successEnvelopeSchema(progressionResponseSchema).parse(
      (await get('/me/progression', token).expect(200)).body,
    ).data;
    expect(progression.creationXp).toBe(ECONOMY_RULES.discovery.xp);
  });
});
