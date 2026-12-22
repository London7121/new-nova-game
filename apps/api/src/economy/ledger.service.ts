import { Injectable } from '@nestjs/common';

import {
  ErrorCode,
  RESOURCE_CODES,
  type ResourceAmounts,
  type ResourceCode,
} from '@afterworld/shared';

import { ApiException } from '../common/api.exception.js';
import type { Db } from '../database/prisma-errors.js';

export interface LedgerReason {
  /** e.g. `STARTER_GRANT`, `BUILD_COST`, `GATHER`, `PRODUCTION`. */
  reason: string;
  referenceType?: string;
  referenceId?: string;
  /** Unique per change; the resource code is appended per row. */
  key: string;
}

/** Applied change per resource, with the balance after it. */
export type Applied = Partial<Record<ResourceCode, { delta: number; balanceAfter: number }>>;

/**
 * The only writer of player inventories. Each change updates the inventory row
 * and inserts its ledger row in the caller's transaction (GDD §9); a negative
 * change that would go below zero fails with INSUFFICIENT_RESOURCES and nothing
 * is written. Callers lock the player first (see lockPlayer).
 */
@Injectable()
export class LedgerService {
  /** Creates the zero rows a player needs. Idempotent. */
  async open(tx: Db, playerId: string): Promise<void> {
    await tx.inventory.createMany({
      data: RESOURCE_CODES.map((resourceCode) => ({ playerId, resourceCode, quantity: 0 })),
      skipDuplicates: true,
    });
  }

  async balances(tx: Db, playerId: string): Promise<Record<ResourceCode, number>> {
    const rows = await tx.inventory.findMany({ where: { playerId } });
    const result = Object.fromEntries(RESOURCE_CODES.map((c) => [c, 0])) as Record<
      ResourceCode,
      number
    >;
    for (const row of rows) result[row.resourceCode as ResourceCode] = Number(row.quantity);
    return result;
  }

  async apply(
    tx: Db,
    playerId: string,
    changes: ResourceAmounts,
    why: LedgerReason,
  ): Promise<Applied> {
    const entries = (Object.entries(changes) as [ResourceCode, number][]).filter(
      ([, d]) => d !== 0,
    );
    const applied: Applied = {};
    for (const [resourceCode, delta] of entries) {
      const rows = await tx.$queryRaw<{ quantity: bigint }[]>`
        UPDATE "inventories"
           SET "quantity" = "quantity" + ${delta}, "updated_at" = now()
         WHERE "player_id" = ${playerId}::uuid
           AND "resource_code" = ${resourceCode}
           AND "quantity" + ${delta} >= 0
        RETURNING "quantity"`;
      const row = rows[0];
      if (!row) {
        throw new ApiException(ErrorCode.INSUFFICIENT_RESOURCES, 'Not enough resources', {
          resource: resourceCode,
          required: -delta,
        });
      }
      const balanceAfter = Number(row.quantity);
      await tx.resourceLedger.create({
        data: {
          playerId,
          resourceCode,
          delta,
          balanceAfter,
          reasonCode: why.reason,
          referenceType: why.referenceType ?? null,
          referenceId: why.referenceId ?? null,
          idempotencyKey: `${why.key}:${resourceCode}`,
        },
      });
      applied[resourceCode] = { delta, balanceAfter };
    }
    return applied;
  }
}

/** Serializes economy changes for one player (GDD §14: row locks for inventory). */
export async function lockPlayer(tx: Db, userId: string): Promise<void> {
  await tx.$queryRaw`SELECT "id" FROM "player_profiles" WHERE "user_id" = ${userId}::uuid FOR UPDATE`;
}
