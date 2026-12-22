import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

import { Inject, Injectable, Logger } from '@nestjs/common';

import { AuthFailureReason, ErrorCode } from '@afterworld/shared';

import { AuditService } from '../audit/audit.service.js';
import { ApiException } from '../common/api.exception.js';
import { APP_CONFIG, type AppConfig } from '../config/config.module.js';
import type { Db } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { SessionRevokedReason, UserStatus } from '../generated/prisma/client.js';

const DAY_MS = 86_400_000;
const REFRESH_TOKEN = /^([0-9a-f-]{36})\.([A-Za-z0-9_-]{43})$/;

export interface IssuedRefreshToken {
  sessionId: string;
  userId: string;
  refreshToken: string;
  expiresAt: Date;
}

export interface ActiveSession {
  id: string;
  userId: string;
  userStatus: UserStatus;
}

function sha256Hex(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function sameHex(a: string, b: string): boolean {
  const left = Buffer.from(a, 'hex');
  const right = Buffer.from(b, 'hex');
  return left.length === right.length && timingSafeEqual(left, right);
}

export function unauthenticated(reason: AuthFailureReason, message: string): ApiException {
  return new ApiException(ErrorCode.UNAUTHENTICATED, message, { reason });
}

/**
 * Refresh-token sessions (GDD §16). One row per login; the refresh token is
 * `<session id>.<secret>` and only the hash of the newest secret is stored.
 * Rotation replaces the secret. Presenting a superseded secret means the token
 * leaked or was replayed, so the whole session is revoked.
 */
@Injectable()
export class SessionService {
  private readonly logger = new Logger(SessionService.name);
  private readonly ttlMs: number;

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    @Inject(APP_CONFIG) config: AppConfig,
  ) {
    this.ttlMs = config.AUTH_REFRESH_TOKEN_TTL_DAYS * DAY_MS;
  }

  async create(db: Db, userId: string, now = new Date()): Promise<IssuedRefreshToken> {
    const secret = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + this.ttlMs);
    const session = await db.authSession.create({
      data: { userId, tokenHash: sha256Hex(secret), expiresAt, lastUsedAt: now },
      select: { id: true },
    });
    return { sessionId: session.id, userId, refreshToken: `${session.id}.${secret}`, expiresAt };
  }

  /** Exchanges a refresh token for a new one. Throws UNAUTHENTICATED with a reason. */
  async rotate(refreshToken: string, now = new Date()): Promise<IssuedRefreshToken> {
    const match = REFRESH_TOKEN.exec(refreshToken);
    if (!match) throw unauthenticated(AuthFailureReason.TOKEN_INVALID, 'Invalid refresh token');
    const [, sessionId = '', secret = ''] = match;

    const session = await this.prisma.authSession.findUnique({ where: { id: sessionId } });
    if (!session) throw unauthenticated(AuthFailureReason.TOKEN_INVALID, 'Invalid refresh token');
    if (session.revokedAt || session.expiresAt <= now) {
      throw unauthenticated(AuthFailureReason.SESSION_REVOKED, 'Session has ended');
    }

    const presentedHash = sha256Hex(secret);
    if (!sameHex(presentedHash, session.tokenHash)) {
      await this.revokeForReuse(session.id, session.userId, now);
      throw unauthenticated(AuthFailureReason.REFRESH_TOKEN_REUSED, 'Refresh token was reused');
    }

    const nextSecret = randomBytes(32).toString('base64url');
    const expiresAt = new Date(now.getTime() + this.ttlMs);
    // Compare-and-swap on the current hash: of two concurrent rotations, one wins.
    const { count } = await this.prisma.authSession.updateMany({
      where: { id: session.id, tokenHash: session.tokenHash, revokedAt: null },
      data: {
        tokenHash: sha256Hex(nextSecret),
        generation: { increment: 1 },
        lastUsedAt: now,
        expiresAt,
      },
    });
    if (count === 0) {
      await this.revokeForReuse(session.id, session.userId, now);
      throw unauthenticated(AuthFailureReason.REFRESH_TOKEN_REUSED, 'Refresh token was reused');
    }

    return {
      sessionId: session.id,
      userId: session.userId,
      refreshToken: `${session.id}.${nextSecret}`,
      expiresAt,
    };
  }

  async revoke(sessionId: string, reason: SessionRevokedReason, now = new Date()): Promise<void> {
    await this.prisma.authSession.updateMany({
      where: { id: sessionId, revokedAt: null },
      data: { revokedAt: now, revokedReason: reason },
    });
  }

  /** The session behind an access token, if it is still live. */
  async findActive(sessionId: string, now = new Date()): Promise<ActiveSession | null> {
    const session = await this.prisma.authSession.findUnique({
      where: { id: sessionId },
      select: {
        id: true,
        userId: true,
        revokedAt: true,
        expiresAt: true,
        user: { select: { status: true } },
      },
    });
    if (!session || session.revokedAt || session.expiresAt <= now) return null;
    return { id: session.id, userId: session.userId, userStatus: session.user.status };
  }

  private async revokeForReuse(sessionId: string, userId: string, now: Date): Promise<void> {
    this.logger.warn({ sessionId, userId }, 'Refresh token reuse detected; session revoked');
    await this.prisma.$transaction(async (tx) => {
      const { count } = await tx.authSession.updateMany({
        where: { id: sessionId, revokedAt: null },
        data: { revokedAt: now, revokedReason: 'REUSE_DETECTED' },
      });
      if (count > 0) {
        await this.audit.record(tx, {
          actorUserId: userId,
          action: 'auth.refresh_reuse_detected',
          entityType: 'auth_session',
          entityId: sessionId,
        });
      }
    });
  }
}
