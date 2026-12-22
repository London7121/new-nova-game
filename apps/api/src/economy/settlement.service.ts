import { Injectable, Logger } from '@nestjs/common';

import {
  BUILDING_RULES,
  settleProduction,
  storageCap,
  type Carry,
  type ProducingBuilding,
} from '@afterworld/economy';
import { levelForXp } from '@afterworld/game-engine';
import {
  RESOURCE_CODES,
  type BuildingCode,
  type InventoryResponse,
  type ResourceAmounts,
  type ResourceCode,
} from '@afterworld/shared';

import type { Db } from '../database/prisma-errors.js';
import { HistoryService } from '../history/history.service.js';
import { LedgerService, type LedgerReason } from './ledger.service.js';

const PRODUCING = Object.values(BUILDING_RULES)
  .filter(
    (r) => Object.keys(r.producesPerHour).length > 0 || Object.keys(r.consumesPerHour).length > 0,
  )
  .map((r) => r.code);

function carryOf(metadata: unknown): Carry {
  if (metadata && typeof metadata === 'object' && 'carry' in metadata) {
    return (metadata as { carry: Carry }).carry;
  }
  return {};
}

/**
 * Brings one player's economy up to `now`: finishes due jobs in the order they
 * fell due, then pays out production for the elapsed time (GDD §9). Runs in the
 * caller's transaction after lockPlayer, so every read sees settled state.
 * Results depend only on stored state and time, so settling twice is harmless.
 */
@Injectable()
export class SettlementService {
  private readonly logger = new Logger(SettlementService.name);

  constructor(
    private readonly ledger: LedgerService,
    private readonly history: HistoryService,
  ) {}

  async settle(tx: Db, userId: string, now: Date): Promise<void> {
    const due = await tx.productionJob.findMany({
      where: { userId, status: 'PENDING', dueAt: { lte: now } },
      orderBy: [{ dueAt: 'asc' }, { id: 'asc' }],
      include: {
        building: { include: { definition: true, tile: { include: { region: true } } } },
      },
    });

    for (const job of due) {
      if (job.jobType === 'CONSTRUCTION' && job.building) {
        await this.completeConstruction(tx, userId, job.id, job.building, job.dueAt);
      } else if (job.jobType === 'GATHER') {
        await this.completeGather(tx, userId, job.id, job.inputSnapshot, job.dueAt);
      }
    }

    await this.payProduction(tx, userId, now);
  }

  async storageCapFor(tx: Db, userId: string): Promise<number> {
    const active = await tx.building.findMany({
      where: { ownerUserId: userId, status: 'ACTIVE' },
      select: { definition: { select: { code: true } } },
    });
    const bonus = active.reduce(
      (sum, b) => sum + (BUILDING_RULES[b.definition.code as BuildingCode]?.storageBonus ?? 0),
      0,
    );
    return storageCap(bonus);
  }

  async inventory(tx: Db, userId: string, now: Date): Promise<InventoryResponse> {
    const balances = await this.ledger.balances(tx, userId);
    return {
      resources: RESOURCE_CODES.map((code) => ({ code, quantity: balances[code] })),
      storageCap: await this.storageCapFor(tx, userId),
      settledAt: now.toISOString(),
    };
  }

  /**
   * Credits gains up to the storage cap; anything above it is lost, and the
   * ledger records only what was stored. Returns the stored amounts.
   */
  async credit(
    tx: Db,
    userId: string,
    gains: ResourceAmounts,
    why: LedgerReason,
  ): Promise<ResourceAmounts> {
    const cap = await this.storageCapFor(tx, userId);
    const balances = await this.ledger.balances(tx, userId);
    const stored: ResourceAmounts = {};
    for (const [code, amount] of Object.entries(gains) as [ResourceCode, number][]) {
      const room = Math.max(0, cap - balances[code]);
      const take = Math.min(amount, room);
      if (take > 0) stored[code] = take;
    }
    await this.ledger.apply(tx, userId, stored, why);
    return stored;
  }

  /** Adds creation XP and raises the level when a threshold is crossed. */
  async awardXp(tx: Db, userId: string, xp: number): Promise<void> {
    if (xp <= 0) return;
    const rows = await tx.$queryRaw<{ creation_xp: bigint; level: number }[]>`
      UPDATE "player_profiles" SET "creation_xp" = "creation_xp" + ${xp}, "updated_at" = now()
       WHERE "user_id" = ${userId}::uuid
      RETURNING "creation_xp", "level"`;
    const row = rows[0];
    if (!row) return;
    const level = levelForXp(Number(row.creation_xp));
    if (level !== row.level) {
      await tx.playerProfile.update({ where: { userId }, data: { level } });
    }
  }

  private async completeConstruction(
    tx: Db,
    userId: string,
    jobId: string,
    building: {
      id: string;
      worldId: string;
      definition: { code: string; durabilityMax: number };
      tile: {
        regionId: string;
        localX: number;
        localY: number;
        region: { regionX: number; regionY: number };
      };
    },
    at: Date,
  ): Promise<void> {
    const code = building.definition.code as BuildingCode;
    const done = await tx.building.updateMany({
      where: { id: building.id, status: 'UNDER_CONSTRUCTION' },
      data: {
        status: 'ACTIVE',
        activatedAt: at,
        lastProcessedAt: at,
        durability: building.definition.durabilityMax,
        version: { increment: 1 },
      },
    });
    await tx.productionJob.update({
      where: { id: jobId },
      data: { status: done.count === 1 ? 'COMPLETED' : 'CANCELLED', processedAt: at },
    });
    if (done.count !== 1) return;

    await this.awardXp(tx, userId, BUILDING_RULES[code].xp);
    if (code === 'WAYFINDER_BEACON') {
      await tx.playerProfile.updateMany({
        where: { userId, onboardingCompletedAt: null },
        data: { onboardingCompletedAt: at },
      });
      await this.history.record(tx, {
        worldId: building.worldId,
        actorUserId: userId,
        eventType: 'BEACON_LIT',
        subjectType: 'BUILDING',
        subjectId: building.id,
        regionId: building.tile.regionId,
        visibility: 'PUBLIC',
        payload: {
          x: building.tile.region.regionX * 32 + building.tile.localX,
          y: building.tile.region.regionY * 32 + building.tile.localY,
        },
        occurredAt: at,
      });
    }
    this.logger.log({ userId, buildingId: building.id, code }, 'Construction completed');
  }

  private async completeGather(
    tx: Db,
    userId: string,
    jobId: string,
    input: unknown,
    at: Date,
  ): Promise<void> {
    const { resource, amount } = input as { resource: ResourceCode; amount: number };
    const stored = await this.credit(
      tx,
      userId,
      { [resource]: amount },
      { reason: 'GATHER', referenceType: 'JOB', referenceId: jobId, key: `GATHER:${jobId}` },
    );
    await tx.productionJob.update({
      where: { id: jobId },
      data: { status: 'COMPLETED', processedAt: at, outputSnapshot: { stored } },
    });
  }

  private async payProduction(tx: Db, userId: string, now: Date): Promise<void> {
    const rows = await tx.building.findMany({
      where: {
        ownerUserId: userId,
        status: 'ACTIVE',
        lastProcessedAt: { not: null, lt: now },
        definition: { code: { in: PRODUCING } },
      },
      include: { definition: { select: { code: true } } },
    });
    if (rows.length === 0) return;

    const buildings: ProducingBuilding[] = rows.map((b) => ({
      id: b.id,
      code: b.definition.code as BuildingCode,
      lastProcessedAt: b.lastProcessedAt ?? now,
      carry: carryOf(b.metadata),
    }));
    const result = settleProduction({
      now,
      buildings,
      balances: await this.ledger.balances(tx, userId),
      storageCap: await this.storageCapFor(tx, userId),
    });

    await this.ledger.apply(tx, userId, result.deltas, {
      reason: 'PRODUCTION',
      referenceType: 'PLAYER',
      referenceId: userId,
      key: `PRODUCTION:${userId}:${now.getTime()}`,
    });
    for (const b of result.buildings) {
      await tx.building.update({
        where: { id: b.id },
        data: {
          lastProcessedAt: b.lastProcessedAt,
          efficiencyBasisPoints: b.efficiencyBasisPoints,
          metadata: { carry: b.carry },
        },
      });
    }
  }
}
