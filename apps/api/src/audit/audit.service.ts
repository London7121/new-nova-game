import { Injectable } from '@nestjs/common';

import type { Prisma } from '../generated/prisma/client.js';
import type { Db } from '../database/prisma-errors.js';

export interface AuditEntry {
  actorUserId: string | null;
  /** Dotted verb, e.g. `profile.display_name_set`. */
  action: string;
  entityType: string;
  entityId?: string | null;
  metadata?: Prisma.InputJsonObject;
}

/**
 * Writes the append-only audit log (a database trigger rejects updates and
 * deletes). Pass the transaction client so the entry commits with the change.
 */
@Injectable()
export class AuditService {
  async record(db: Db, entry: AuditEntry): Promise<void> {
    await db.auditLog.create({
      data: {
        actorUserId: entry.actorUserId,
        action: entry.action,
        entityType: entry.entityType,
        entityId: entry.entityId ?? null,
        metadata: entry.metadata ?? {},
      },
    });
  }
}
