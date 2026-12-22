import { Injectable } from '@nestjs/common';

import { RULESET_VERSION } from '@afterworld/game-engine';
import type { WorldHistoryEntry, WorldHistoryResponse } from '@afterworld/shared';

import type { Db } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { Prisma } from '../generated/prisma/client.js';

export interface HistoryEvent {
  worldId: string;
  actorUserId: string | null;
  eventType: string;
  subjectType?: string;
  subjectId?: string;
  regionId?: string;
  visibility: 'PUBLIC' | 'SETTLEMENT' | 'PRIVATE';
  payload?: Prisma.InputJsonObject;
  occurredAt: Date;
}

/** World Memory (GDD §10): append-only, written in the transaction of the deed. */
@Injectable()
export class HistoryService {
  constructor(private readonly prisma: PrismaService) {}

  async record(tx: Db, event: HistoryEvent): Promise<void> {
    await tx.worldHistory.create({
      data: {
        worldId: event.worldId,
        actorUserId: event.actorUserId,
        eventType: event.eventType,
        subjectType: event.subjectType ?? null,
        subjectId: event.subjectId ?? null,
        regionId: event.regionId ?? null,
        visibility: event.visibility,
        payload: event.payload ?? {},
        rulesetVersion: RULESET_VERSION,
        occurredAt: event.occurredAt,
      },
    });
  }

  /** Public events, newest first, paged by an opaque cursor (the last event id). */
  async list(
    worldId: string,
    cursor: string | undefined,
    limit: number,
  ): Promise<WorldHistoryResponse> {
    const rows = await this.prisma.worldHistory.findMany({
      where: { worldId, visibility: 'PUBLIC' },
      orderBy: [{ occurredAt: 'desc' }, { id: 'desc' }],
      take: limit + 1,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      include: {
        actor: { select: { profile: { select: { displayName: true } } } },
        region: { select: { regionX: true, regionY: true } },
      },
    });
    const page = rows.slice(0, limit);
    const events: WorldHistoryEntry[] = page.map((row) => ({
      id: row.id,
      eventType: row.eventType,
      actorName: row.actor?.profile?.displayName ?? null,
      region: row.region ? { x: row.region.regionX, y: row.region.regionY } : null,
      payload: row.payload as Record<string, unknown>,
      occurredAt: row.occurredAt.toISOString(),
    }));
    return { events, nextCursor: rows.length > limit ? (page.at(-1)?.id ?? null) : null };
  }
}
