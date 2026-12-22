import { Injectable, Logger } from '@nestjs/common';

import { ECONOMY_RULES, regenerateReserve } from '@afterworld/economy';
import {
  CLAIM_SIZE,
  slotDeposit,
  slotIsSuitable,
  slotOrigin,
  slotsByDistance,
} from '@afterworld/game-engine';
import {
  orthogonalNeighbours,
  REGION_SIZE,
  TERRAIN_CODES,
  type HomeResponse,
  type OnboardingStep,
  type RegionCoords,
  type ResourceCode,
  type Terrain,
} from '@afterworld/shared';
import { generateRegion } from '@afterworld/world-generator';

import { AuditService } from '../audit/audit.service.js';
import { isUniqueViolation, type Db } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import { WorldService, type WorldRef } from '../world/world.service.js';
import { LedgerService, lockPlayer } from './ledger.service.js';
import { SettlementService } from './settlement.service.js';
import { BUILDING_VIEW_INCLUDE, STANDING, toBuildingView } from './views.js';

const PLACEMENT_ATTEMPTS = 8;
const key = ({ x, y }: RegionCoords) => `${x},${y}`;

interface SlotChoice {
  coords: RegionCoords;
  slot: number;
}

/**
 * The player's personal base (P4-P7): a starter claim placed automatically on
 * the nearest free dry land, with a deposit in the middle and the starter grant
 * paid exactly once.
 */
@Injectable()
export class HomeService {
  private readonly logger = new Logger(HomeService.name);
  /** Suitable slots per region. Generation is deterministic, so this never goes stale. */
  private readonly suitable = new Map<string, number[]>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly world: WorldService,
    private readonly ledger: LedgerService,
    private readonly settlement: SettlementService,
    private readonly audit: AuditService,
  ) {}

  /** Creates the player's claim, deposit and starter grant if missing. Idempotent. */
  async ensureHome(userId: string, now = new Date()): Promise<void> {
    if (await this.prisma.starterClaim.findUnique({ where: { userId }, select: { id: true } })) {
      return;
    }
    const world = await this.world.getWorld();
    await this.world.ensureOrigin();

    for (let attempt = 0; attempt < PLACEMENT_ATTEMPTS; attempt += 1) {
      const choice = await this.pickSlot(world);
      try {
        await this.prisma.$transaction((tx) => this.createClaim(tx, world, userId, choice, now), {
          timeout: 15_000,
        });
        return;
      } catch (error) {
        // Another player took the slot or opened the region first: look again.
        if (!isUniqueViolation(error)) throw error;
      }
    }
    throw new Error(`Could not place a starter claim for ${userId}`);
  }

  async home(userId: string, now = new Date()): Promise<HomeResponse> {
    await this.ensureHome(userId, now);
    return this.prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      await this.settlement.settle(tx, userId, now);

      const claim = await tx.starterClaim.findUniqueOrThrow({
        where: { userId },
        include: {
          region: { select: { regionX: true, regionY: true } },
          territories: {
            include: { tile: { select: { id: true, localX: true, localY: true, terrain: true } } },
          },
        },
      });
      const deposit = await tx.worldSite.findFirstOrThrow({
        where: { ownerUserId: userId, siteType: 'DEPOSIT' },
        include: { tile: { select: { localX: true, localY: true } } },
      });
      const buildings = await tx.building.findMany({
        where: { ownerUserId: userId, status: STANDING },
        include: BUILDING_VIEW_INCLUDE,
        orderBy: { createdAt: 'asc' },
      });
      const gatherJob = await tx.productionJob.findFirst({
        where: { userId, jobType: 'GATHER', status: 'PENDING' },
      });

      const baseX = claim.region.regionX * REGION_SIZE;
      const baseY = claim.region.regionY * REGION_SIZE;
      const reserve = regenerateReserve(deposit.reserve, deposit.reserveUpdatedAt, now).reserve;
      const gatherInput = gatherJob?.inputSnapshot as { amount?: number } | undefined;

      return {
        claim: {
          regionX: claim.region.regionX,
          regionY: claim.region.regionY,
          originX: claim.originX,
          originY: claim.originY,
          size: CLAIM_SIZE,
          tiles: claim.territories
            .map((t) => ({
              id: t.tile.id,
              x: baseX + t.tile.localX,
              y: baseY + t.tile.localY,
              terrain: TERRAIN_CODES[t.tile.terrain as Terrain],
            }))
            .sort((a, b) => a.y - b.y || a.x - b.x),
        },
        deposit: {
          id: deposit.id,
          tileId: deposit.tileId,
          x: baseX + deposit.tile.localX,
          y: baseY + deposit.tile.localY,
          resource: deposit.resourceCode as ResourceCode,
          reserve,
          reserveMax: deposit.reserveMax,
        },
        buildings: buildings.map(toBuildingView),
        gatherJob: gatherJob
          ? {
              id: gatherJob.id,
              siteId: gatherJob.siteId ?? deposit.id,
              startedAt: gatherJob.startedAt.toISOString(),
              dueAt: gatherJob.dueAt.toISOString(),
              amount: gatherInput?.amount ?? ECONOMY_RULES.gather.amount,
            }
          : null,
        inventory: await this.settlement.inventory(tx, userId, now),
        onboardingStep: await this.onboardingStep(tx, userId, buildings),
        serverTime: now.toISOString(),
      };
    });
  }

  private async onboardingStep(
    tx: Db,
    userId: string,
    buildings: { status: string; definition: { code: string } }[],
  ): Promise<OnboardingStep> {
    if (buildings.some((b) => b.definition.code === 'WAYFINDER_BEACON' && b.status === 'ACTIVE')) {
      return 'DONE';
    }
    const gathered = await tx.resourceLedger.count({
      where: { playerId: userId, reasonCode: 'GATHER' },
    });
    return gathered > 0 ? 'BUILD_BEACON' : 'GATHER_MATTER';
  }

  /** The nearest free, suitable slot among discovered regions and the frontier around them. */
  private async pickSlot(world: WorldRef): Promise<SlotChoice> {
    const discovered = await this.prisma.worldRegion.findMany({
      where: { worldId: world.id, state: { not: 'GENERATED' } },
      select: { id: true, regionX: true, regionY: true },
    });
    const ids = new Map(discovered.map((r) => [key({ x: r.regionX, y: r.regionY }), r.id]));
    const candidates = new Map<string, RegionCoords>();
    for (const r of discovered) {
      const coords = { x: r.regionX, y: r.regionY };
      candidates.set(key(coords), coords);
      for (const n of orthogonalNeighbours(coords)) {
        if (!candidates.has(key(n))) candidates.set(key(n), n);
      }
    }
    const ordered = [...candidates.values()].sort(
      (a, b) => a.x * a.x + a.y * a.y - (b.x * b.x + b.y * b.y) || a.y - b.y || a.x - b.x,
    );

    for (const coords of ordered) {
      const regionId = ids.get(key(coords));
      const taken = regionId
        ? new Set(
            (
              await this.prisma.starterClaim.findMany({
                where: { regionId },
                select: { slot: true },
              })
            ).map((c) => c.slot),
          )
        : new Set<number>();
      const free = this.suitableSlots(world, coords).find((slot) => !taken.has(slot));
      if (free !== undefined) return { coords, slot: free };
    }
    throw new Error('No free land for a starter claim next to discovered regions');
  }

  private suitableSlots(world: WorldRef, coords: RegionCoords): number[] {
    const cacheKey = `${world.id}:${key(coords)}`;
    const cached = this.suitable.get(cacheKey);
    if (cached) return cached;
    const generated = generateRegion({
      worldSeed: world.seed,
      regionX: coords.x,
      regionY: coords.y,
    });
    const terrain = generated.terrain.map((t) => TERRAIN_CODES[t]).join('');
    const hazard = generated.hazard.join('');
    const slots = slotsByDistance(coords.x, coords.y).filter((slot) =>
      slotIsSuitable(slot, terrain, hazard),
    );
    this.suitable.set(cacheKey, slots);
    return slots;
  }

  private async createClaim(
    tx: Db,
    world: WorldRef,
    userId: string,
    { coords, slot }: SlotChoice,
    now: Date,
  ): Promise<void> {
    await lockPlayer(tx, userId);
    if (await tx.starterClaim.findUnique({ where: { userId }, select: { id: true } })) return;

    let region = await this.world.findDiscovered(world, coords);
    if (!region) {
      region = await this.world.persistRegion(tx, world, coords, now);
      await tx.discovery.create({
        data: {
          worldId: world.id,
          regionId: region.id,
          discoveredByUserId: userId,
          discoveryType: 'REGION',
          payload: { archetype: region.archetype, reason: 'STARTER_CLAIM' },
          discoveredAt: now,
        },
      });
    }

    const origin = slotOrigin(slot);
    const claim = await tx.starterClaim.create({
      data: {
        userId,
        worldId: world.id,
        regionId: region.id,
        slot,
        originX: coords.x * REGION_SIZE + origin.localX,
        originY: coords.y * REGION_SIZE + origin.localY,
      },
    });
    const tiles = await tx.worldTile.findMany({
      where: {
        regionId: region.id,
        localX: { gte: origin.localX, lt: origin.localX + CLAIM_SIZE },
        localY: { gte: origin.localY, lt: origin.localY + CLAIM_SIZE },
      },
      select: { id: true, localX: true, localY: true },
    });
    await tx.territory.createMany({
      data: tiles.map((t) => ({
        worldId: world.id,
        tileId: t.id,
        ownerUserId: userId,
        claimId: claim.id,
        status: 'PROTECTED' as const,
        claimedAt: now,
      })),
    });

    const depositAt = slotDeposit(slot);
    const depositTile = tiles.find(
      (t) => t.localX === depositAt.localX && t.localY === depositAt.localY,
    );
    if (!depositTile) throw new Error('Claim deposit tile is missing');
    const { gather } = ECONOMY_RULES;
    await tx.worldSite.create({
      data: {
        worldId: world.id,
        regionId: region.id,
        tileId: depositTile.id,
        siteType: 'DEPOSIT',
        resourceCode: gather.resource,
        ownerUserId: userId,
        reserve: gather.reserveMax,
        reserveMax: gather.reserveMax,
        reserveUpdatedAt: now,
      },
    });

    await this.ledger.open(tx, userId);
    await this.ledger.apply(tx, userId, ECONOMY_RULES.starterGrant, {
      reason: 'STARTER_GRANT',
      referenceType: 'PLAYER',
      referenceId: userId,
      key: `STARTER_GRANT:${userId}`,
    });
    await this.audit.record(tx, {
      actorUserId: userId,
      action: 'claim.created',
      entityType: 'starter_claim',
      entityId: claim.id,
      metadata: { regionX: coords.x, regionY: coords.y, slot },
    });
    this.logger.log({ userId, x: coords.x, y: coords.y, slot }, 'Starter claim created');
  }
}
