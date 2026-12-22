import { createHash } from 'node:crypto';

import { Injectable } from '@nestjs/common';

import { ErrorCode } from '@afterworld/shared';

import { isUniqueViolation } from '../../database/prisma-errors.js';
import { PrismaService } from '../../database/prisma.service.js';
import type { Prisma } from '../../generated/prisma/client.js';
import { ApiException } from '../api.exception.js';

const TTL_MS = 24 * 60 * 60 * 1000;
export const IDEMPOTENCY_KEY_PATTERN = /^[A-Za-z0-9_-]{8,128}$/;

export type IdempotencyStart =
  { kind: 'execute'; recordId: string } | { kind: 'replay'; status: number; body: unknown };

/** Key order must not change the hash: `{a,b}` and `{b,a}` are the same request. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value && typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
  }
  return JSON.stringify(value ?? null);
}

export function requestHash(method: string, path: string, body: unknown): string {
  return createHash('sha256')
    .update(`${method}\n${path}\n${canonicalJson(body)}`)
    .digest('hex');
}

/**
 * Stores the first response for each `(user, Idempotency-Key)` for 24 hours.
 * A retry with the same key and request gets the stored response; the same key
 * with a different request is a 409 (GDD §15, §16).
 */
@Injectable()
export class IdempotencyService {
  constructor(private readonly prisma: PrismaService) {}

  async start(
    userId: string,
    key: string,
    hash: string,
    now = new Date(),
  ): Promise<IdempotencyStart> {
    for (let attempt = 0; attempt < 2; attempt += 1) {
      try {
        const record = await this.prisma.idempotencyRecord.create({
          data: { userId, key, requestHash: hash, expiresAt: new Date(now.getTime() + TTL_MS) },
          select: { id: true },
        });
        return { kind: 'execute', recordId: record.id };
      } catch (error) {
        if (!isUniqueViolation(error)) throw error;
      }

      const existing = await this.prisma.idempotencyRecord.findUnique({
        where: { userId_key: { userId, key } },
      });
      if (!existing) continue; // released between our insert and read
      if (existing.expiresAt <= now) {
        await this.prisma.idempotencyRecord.deleteMany({ where: { id: existing.id } });
        continue;
      }
      if (existing.requestHash !== hash) {
        throw new ApiException(
          ErrorCode.IDEMPOTENCY_CONFLICT,
          'Idempotency-Key was already used for a different request',
        );
      }
      if (existing.responseStatus === null) {
        throw new ApiException(ErrorCode.CONFLICT, 'The same request is still being processed');
      }
      return { kind: 'replay', status: existing.responseStatus, body: existing.responseBody };
    }
    throw new ApiException(ErrorCode.CONFLICT, 'Could not reserve the Idempotency-Key; retry');
  }

  async complete(recordId: string, status: number, body: unknown): Promise<void> {
    await this.prisma.idempotencyRecord.update({
      where: { id: recordId },
      data: { responseStatus: status, responseBody: (body ?? null) as Prisma.InputJsonValue },
    });
  }

  /** Forgets a failed attempt so the client may retry with the same key. */
  async release(recordId: string): Promise<void> {
    await this.prisma.idempotencyRecord.deleteMany({ where: { id: recordId } });
  }
}
