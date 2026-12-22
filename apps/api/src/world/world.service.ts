import { randomBytes } from 'node:crypto';

import { Injectable, Logger } from '@nestjs/common';

import {
  type BuildingCode,
  ErrorCode,
  orthogonalNeighbours,
  REGION_ARCHETYPES,
  REGION_SIZE,
  TERRAIN_CODES,
  TILES_PER_REGION,
  WORLD_KEY,
  type DiscoverResponse,
  type MapQuery,
  type MapResponse,
  type RegionArchetype,
  type RegionCoords,
  type RegionView,
  type Terrain,
  type WorldSummary,
} from '@afterworld/shared';
import { CLAIM_SIZE } from '@afterworld/game-engine';
import { generateRegion, GENERATOR_VERSION, ORIGIN } from '@afterworld/world-generator';

import { ApiException } from '../common/api.exception.js';
import { isUniqueViolation, type Db } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { WorldRegion } from '../generated/prisma/client.js';
import { RedisService } from '../redis/redis.service.js';

export interface WorldRef {
  id: string;
  seed: string;
}

const TILE_CACHE_TTL_SECONDS = 24 * 60 * 60;
const key = ({ x, y }: RegionCoords): string => `${x},${y}`;

function asArchetype(value: string): RegionArchetype {
  if ((REGION_ARCHETYPES as readonly string[]).includes(value)) return value as RegionArchetype;
  throw new Error(`Unknown archetype in database: ${value}`);
}

/**
 * The shared NOVA world (GDD §3): created on first use, regions generated on
 * demand and persisted once discovered. The server alone decides what exists;
 * clients only see discovered regions and the frontier next to them.
 */
@Injectable()
export class WorldService {
  private readonly logger = new Logger(WorldService.name);
  private world: Promise<WorldRef> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  /** The world row, created with a secret random seed the first time. */
  getWorld(): Promise<WorldRef> {
    this.world ??= this.bootstrap().catch((error: unknown) => {
      this.world = null;
      throw error;
    });
    return this.world;
  }

  /** Persists the origin region if it is missing. Idempotent. */
  async ensureOrigin(): Promise<void> {
    const world = await this.getWorld();
    const existing = await this.prisma.worldRegion.findUnique({
      where: {
        worldId_regionX_regionY: { worldId: world.id, regionX: ORIGIN.x, regionY: ORIGIN.y },
      },
      select: { id: true },
    });
    if (existing) return;
    try {
      await this.prisma.$transaction((tx) => this.persistRegion(tx, world, ORIGIN, new Date()));
      this.logger.log('Origin region created');
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
    }
  }

  async summary(): Promise<WorldSummary> {
    const world = await this.getWorld();
    await this.ensureOrigin();
    const discoveredRegions = await this.prisma.worldRegion.count({
      where: { worldId: world.id, state: { not: 'GENERATED' } },
    });
    return {
      worldKey: WORLD_KEY,
      status: 'ACTIVE',
      generatorVersion: GENERATOR_VERSION,
      regionSize: REGION_SIZE,
      origin: { ...ORIGIN },
      discoveredRegions,
    };
  }

  /** Viewport-bounded map: never the whole world (GDD §15). */
  async map(query: MapQuery, viewerId: string | null = null): Promise<MapResponse> {
    const world = await this.getWorld();
    await this.ensureOrigin();
    const { x, y, radius } = query;

    // One ring wider than the window, to know which window cells border land.
    const known = await this.prisma.worldRegion.findMany({
      where: {
        worldId: world.id,
        state: { not: 'GENERATED' },
        regionX: { gte: x - radius - 1, lte: x + radius + 1 },
        regionY: { gte: y - radius - 1, lte: y + radius + 1 },
      },
    });
    const discovered = new Map(known.map((r) => [key({ x: r.regionX, y: r.regionY }), r]));

    const regions: RegionView[] = [];
    const frontier: RegionCoords[] = [];
    for (let ry = y - radius; ry <= y + radius; ry += 1) {
      for (let rx = x - radius; rx <= x + radius; rx += 1) {
        const region = discovered.get(key({ x: rx, y: ry }));
        if (region) {
          regions.push(await this.view(region));
        } else if (orthogonalNeighbours({ x: rx, y: ry }).some((n) => discovered.has(key(n)))) {
          frontier.push({ x: rx, y: ry });
        }
      }
    }
    const windowIds = known
      .filter((r) => Math.abs(r.regionX - x) <= radius && Math.abs(r.regionY - y) <= radius)
      .map((r) => r.id);
    const [claimRows, buildingRows] = await Promise.all([
      this.prisma.starterClaim.findMany({
        where: { regionId: { in: windowIds } },
        select: {
          originX: true,
          originY: true,
          userId: true,
          user: { select: { profile: { select: { displayName: true } } } },
        },
      }),
      this.prisma.building.findMany({
        where: {
          tile: { regionId: { in: windowIds } },
          status: { notIn: ['CANCELLED', 'DESTROYED'] },
        },
        select: {
          status: true,
          ownerUserId: true,
          definition: { select: { code: true } },
          tile: {
            select: {
              localX: true,
              localY: true,
              region: { select: { regionX: true, regionY: true } },
            },
          },
        },
      }),
    ]);

    return {
      center: { x, y },
      radius,
      regionSize: REGION_SIZE,
      regions,
      frontier,
      claims: claimRows.map((c) => ({
        originX: c.originX,
        originY: c.originY,
        size: CLAIM_SIZE,
        ownerName: c.user.profile?.displayName ?? null,
        mine: c.userId === viewerId,
      })),
      structures: buildingRows.map((b) => ({
        x: b.tile.region.regionX * REGION_SIZE + b.tile.localX,
        y: b.tile.region.regionY * REGION_SIZE + b.tile.localY,
        code: b.definition.code as BuildingCode,
        status: b.status,
        mine: b.ownerUserId === viewerId,
      })),
    };
  }

  async region(coords: RegionCoords): Promise<RegionView> {
    const world = await this.getWorld();
    await this.ensureOrigin();
    const region = await this.prisma.worldRegion.findUnique({
      where: {
        worldId_regionX_regionY: { worldId: world.id, regionX: coords.x, regionY: coords.y },
      },
    });
    if (!region || region.state === 'GENERATED') {
      throw new ApiException(
        ErrorCode.REGION_NOT_DISCOVERED,
        'This region has not been discovered',
      );
    }
    return this.view(region);
  }

  /**
   * Discovers a region next to known land. The first discoverer is recorded;
   * later calls for the same region return it without a new record.
   */
  async discover(
    userId: string,
    coords: RegionCoords,
    now = new Date(),
    onFirstDiscovery?: (tx: Db) => Promise<void>,
  ): Promise<DiscoverResponse> {
    const world = await this.getWorld();
    await this.ensureOrigin();

    const existing = await this.findDiscovered(world, coords);
    if (existing) return { region: await this.view(existing), discoveredByYou: false };

    const neighbours = orthogonalNeighbours(coords);
    const adjacent = await this.prisma.worldRegion.count({
      where: {
        worldId: world.id,
        state: { not: 'GENERATED' },
        OR: neighbours.map((n) => ({ regionX: n.x, regionY: n.y })),
      },
    });
    if (adjacent === 0) {
      throw new ApiException(
        ErrorCode.REGION_NOT_ADJACENT,
        'Only regions next to discovered land can be discovered',
        { x: coords.x, y: coords.y },
      );
    }

    try {
      const region = await this.prisma.$transaction(async (tx) => {
        const created = await this.persistRegion(tx, world, coords, now);
        await tx.discovery.create({
          data: {
            worldId: world.id,
            regionId: created.id,
            discoveredByUserId: userId,
            discoveryType: 'REGION',
            payload: { archetype: created.archetype },
            discoveredAt: now,
          },
        });
        if (onFirstDiscovery) await onFirstDiscovery(tx);
        return created;
      });
      this.logger.log(
        { userId, x: coords.x, y: coords.y, archetype: region.archetype },
        'Region discovered',
      );
      return { region: await this.view(region), discoveredByYou: true };
    } catch (error) {
      // Someone discovered it between our check and our insert.
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.findDiscovered(world, coords);
      if (!winner) throw error;
      return { region: await this.view(winner), discoveredByYou: false };
    }
  }

  private async bootstrap(): Promise<WorldRef> {
    const world = await this.prisma.worldConfig.upsert({
      where: { worldKey: WORLD_KEY },
      create: {
        worldKey: WORLD_KEY,
        worldSeed: randomBytes(32).toString('hex'),
        generatorVersion: GENERATOR_VERSION,
      },
      update: {},
      select: { id: true, worldSeed: true },
    });
    return { id: world.id, seed: world.worldSeed };
  }

  findDiscovered(world: WorldRef, coords: RegionCoords): Promise<WorldRegion | null> {
    return this.prisma.worldRegion.findFirst({
      where: {
        worldId: world.id,
        regionX: coords.x,
        regionY: coords.y,
        state: { not: 'GENERATED' },
      },
    });
  }

  /** Generates a region and writes it with all of its tiles, in the caller's transaction. */
  async persistRegion(
    tx: Db,
    world: WorldRef,
    coords: RegionCoords,
    now: Date,
  ): Promise<WorldRegion> {
    const generated = generateRegion({
      worldSeed: world.seed,
      regionX: coords.x,
      regionY: coords.y,
    });
    const region = await tx.worldRegion.create({
      data: {
        worldId: world.id,
        regionX: coords.x,
        regionY: coords.y,
        seed: generated.seed,
        archetype: generated.archetype,
        generatorVersion: generated.generatorVersion,
        state: 'DISCOVERED',
        discoveredAt: now,
      },
    });
    await tx.worldTile.createMany({
      data: generated.terrain.map((terrain, i) => ({
        regionId: region.id,
        localX: i % REGION_SIZE,
        localY: Math.floor(i / REGION_SIZE),
        terrain,
        elevation: generated.elevation[i] ?? 0,
        hazardLevel: generated.hazard[i] ?? 0,
      })),
    });
    return region;
  }

  /** The compact client view, read from persisted tiles (cached in Redis). */
  private async view(region: WorldRegion): Promise<RegionView> {
    const tiles = await this.tileStrings(region);
    return {
      x: region.regionX,
      y: region.regionY,
      archetype: asArchetype(region.archetype),
      state: region.state,
      discoveredAt: region.discoveredAt?.toISOString() ?? null,
      ...tiles,
    };
  }

  private async tileStrings(region: WorldRegion): Promise<{ terrain: string; hazard: string }> {
    const cacheKey = `world:region-tiles:${region.id}:${region.version}`;
    try {
      const cached = await this.redis.client.get(cacheKey);
      if (cached) return JSON.parse(cached) as { terrain: string; hazard: string };
    } catch {
      // Redis is only a cache: fall through to PostgreSQL.
    }

    const rows = await this.prisma.worldTile.findMany({
      where: { regionId: region.id },
      orderBy: [{ localY: 'asc' }, { localX: 'asc' }],
      select: { terrain: true, hazardLevel: true },
    });
    if (rows.length !== TILES_PER_REGION) {
      throw new Error(`Region ${region.id} has ${rows.length} tiles, expected ${TILES_PER_REGION}`);
    }
    const strings = {
      terrain: rows.map((t) => TERRAIN_CODES[t.terrain as Terrain]).join(''),
      hazard: rows.map((t) => t.hazardLevel).join(''),
    };
    this.redis.client
      .set(cacheKey, JSON.stringify(strings), 'EX', TILE_CACHE_TTL_SECONDS)
      .catch(() => undefined);
    return strings;
  }
}
