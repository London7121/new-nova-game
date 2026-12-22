import { Inject, Injectable, Logger } from '@nestjs/common';

import { AuthFailureReason, ErrorCode, type AuthResponse } from '@afterworld/shared';

import { ApiException } from '../common/api.exception.js';
import { APP_CONFIG, type AppConfig } from '../config/config.module.js';
import { PrismaService } from '../database/prisma.service.js';
import type { User } from '../generated/prisma/client.js';
import { PlayersService, toMeResponse } from '../players/players.service.js';
import { RedisService } from '../redis/redis.service.js';
import { SessionService, unauthenticated, type IssuedRefreshToken } from './session.service.js';
import { verifyInitData } from './telegram-init-data.js';
import { TokenService } from './token.service.js';

/** Rejects logins from suspended or banned accounts with 403. */
export function assertActive(status: User['status']): void {
  if (status !== 'ACTIVE') {
    throw new ApiException(ErrorCode.FORBIDDEN, 'Account is not active', {
      reason: status === 'BANNED' ? 'ACCOUNT_BANNED' : 'ACCOUNT_SUSPENDED',
    });
  }
}

@Injectable()
export class AuthService {
  private readonly logger = new Logger(AuthService.name);

  constructor(
    @Inject(APP_CONFIG) private readonly config: AppConfig,
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
    private readonly players: PlayersService,
    private readonly sessions: SessionService,
    private readonly tokens: TokenService,
  ) {}

  /** `POST /auth/telegram`: verified init data in, a new session out. */
  async loginWithTelegram(initData: string, now = new Date()): Promise<AuthResponse> {
    const verified = verifyInitData(initData, {
      botToken: this.config.TELEGRAM_BOT_TOKEN,
      maxAgeSeconds: this.config.AUTH_INIT_DATA_MAX_AGE_SECONDS,
      now,
    });
    if (!verified.ok) {
      this.logger.debug({ detail: verified.detail }, 'Rejected Telegram init data');
      throw verified.reason === 'EXPIRED'
        ? unauthenticated(AuthFailureReason.INIT_DATA_EXPIRED, 'Login data has expired')
        : unauthenticated(AuthFailureReason.INIT_DATA_INVALID, 'Login data is invalid');
    }

    await this.claimInitData(verified.data.hash);

    const { user, profile, isNewUser } = await this.players.upsertFromTelegram(
      verified.data.user,
      now,
    );
    assertActive(user.status);

    const session = await this.sessions.create(this.prisma, user.id, now);
    this.logger.log({ userId: user.id, sessionId: session.sessionId, isNewUser }, 'Login');
    return {
      tokens: await this.tokensFor(session, now),
      me: toMeResponse(user, profile),
      isNewUser,
    };
  }

  /** `POST /auth/refresh`: rotates the refresh token. */
  async refresh(refreshToken: string, now = new Date()): Promise<AuthResponse> {
    const session = await this.sessions.rotate(refreshToken, now);
    const user = await this.prisma.user.update({
      where: { id: session.userId },
      data: { lastSeenAt: now },
      include: { profile: true },
    });
    if (user.status !== 'ACTIVE') {
      await this.sessions.revoke(session.sessionId, 'ADMIN', now);
      assertActive(user.status);
    }
    if (!user.profile) throw new ApiException(ErrorCode.NOT_FOUND, 'Player not found');
    return {
      tokens: await this.tokensFor(session, now),
      me: toMeResponse(user, user.profile),
      isNewUser: false,
    };
  }

  async logout(sessionId: string): Promise<void> {
    await this.sessions.revoke(sessionId, 'LOGOUT');
  }

  /**
   * Init data is valid for AUTH_INIT_DATA_MAX_AGE_SECONDS, so each signature may
   * be exchanged once within that window (GDD §16: reject replayed login data).
   * Fails closed when Redis is unavailable.
   */
  private async claimInitData(hash: string): Promise<void> {
    let claimed: string | null;
    try {
      claimed = await this.redis.client.set(
        `auth:init-data:${hash}`,
        '1',
        'EX',
        this.config.AUTH_INIT_DATA_MAX_AGE_SECONDS,
        'NX',
      );
    } catch {
      throw new ApiException(ErrorCode.SERVICE_UNAVAILABLE, 'Login is temporarily unavailable');
    }
    if (claimed !== 'OK') {
      throw unauthenticated(AuthFailureReason.INIT_DATA_REPLAYED, 'Login data was already used');
    }
  }

  private async tokensFor(session: IssuedRefreshToken, now: Date): Promise<AuthResponse['tokens']> {
    const access = await this.tokens.issue(
      { userId: session.userId, sessionId: session.sessionId },
      now,
    );
    return {
      accessToken: access.token,
      accessTokenExpiresAt: access.expiresAt.toISOString(),
      refreshToken: session.refreshToken,
      refreshTokenExpiresAt: session.expiresAt.toISOString(),
    };
  }
}
