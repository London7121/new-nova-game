import { Injectable } from '@nestjs/common';

import {
  displayNameKey,
  ErrorCode,
  SUPPORTED_LANGUAGES,
  type MeResponse,
  type SupportedLanguage,
  type UpdateProfileRequest,
} from '@afterworld/shared';

import { AuditService } from '../audit/audit.service.js';
import type { TelegramUser } from '../auth/telegram-init-data.js';
import { ApiException } from '../common/api.exception.js';
import { isUniqueViolation, type Db } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import type { PlayerProfile, User } from '../generated/prisma/client.js';

type UserWithProfile = User & { profile: PlayerProfile | null };

export interface UpsertResult {
  user: User;
  profile: PlayerProfile;
  isNewUser: boolean;
}

/** Uzbek is the default launch language; English for English-language clients. */
export function languageFromTelegram(code: string | undefined): SupportedLanguage {
  return code?.toLowerCase().startsWith('en') ? 'en' : 'uz';
}

function asLanguage(value: string): SupportedLanguage {
  return (SUPPORTED_LANGUAGES as readonly string[]).includes(value)
    ? (value as SupportedLanguage)
    : 'uz';
}

function toSafeNumber(value: bigint, field: string): number {
  if (value > BigInt(Number.MAX_SAFE_INTEGER)) throw new Error(`${field} exceeds 2^53`);
  return Number(value);
}

const clip = (value: string | undefined, max: number): string | null =>
  value ? [...value].slice(0, max).join('') : null;

export function toMeResponse(user: User, profile: PlayerProfile): MeResponse {
  return {
    user: {
      id: user.id,
      telegramUsername: user.telegramUsername,
      firstName: user.firstName,
      lastName: user.lastName,
      language: asLanguage(user.language),
      status: user.status,
    },
    profile: {
      displayName: profile.displayName,
      avatarKey: profile.avatarKey,
      level: profile.level,
      creationXp: toSafeNumber(profile.creationXp, 'creationXp'),
      reputation: profile.reputation,
      legacyScore: toSafeNumber(profile.legacyScore, 'legacyScore'),
      onboardingCompletedAt: profile.onboardingCompletedAt?.toISOString() ?? null,
    },
  };
}

@Injectable()
export class PlayersService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Creates or refreshes the account behind a verified Telegram identity.
   * `telegram_user_id` is unique, so concurrent first logins cannot create two
   * accounts: the loser of the race reads the winner's row.
   */
  async upsertFromTelegram(tg: TelegramUser, now = new Date()): Promise<UpsertResult> {
    const identity = {
      telegramUsername: clip(tg.username, 64),
      firstName: clip(tg.first_name, 128) ?? '',
      lastName: clip(tg.last_name, 128),
      lastSeenAt: now,
    };
    const telegramUserId = BigInt(tg.id);

    const existing = await this.prisma.user.findUnique({
      where: { telegramUserId },
      include: { profile: true },
    });
    if (existing) return this.refresh(existing, identity);

    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.create({
          data: { telegramUserId, ...identity, language: languageFromTelegram(tg.language_code) },
        });
        const profile = await tx.playerProfile.create({ data: { userId: user.id } });
        await this.audit.record(tx, {
          actorUserId: user.id,
          action: 'user.created',
          entityType: 'user',
          entityId: user.id,
          metadata: { source: 'telegram_mini_app' },
        });
        return { user, profile, isNewUser: true };
      });
    } catch (error) {
      if (!isUniqueViolation(error)) throw error;
      const winner = await this.prisma.user.findUniqueOrThrow({
        where: { telegramUserId },
        include: { profile: true },
      });
      return this.refresh(winner, identity);
    }
  }

  async getMe(userId: string): Promise<MeResponse> {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
      include: { profile: true },
    });
    if (!user?.profile) throw new ApiException(ErrorCode.NOT_FOUND, 'Player not found');
    return toMeResponse(user, user.profile);
  }

  async updateProfile(userId: string, body: UpdateProfileRequest): Promise<MeResponse> {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({
          where: { id: userId },
          include: { profile: true },
        });
        if (!user?.profile) throw new ApiException(ErrorCode.NOT_FOUND, 'Player not found');
        let { profile } = user;
        let updatedUser: User = user;

        if (body.displayName !== undefined && body.displayName !== profile.displayName) {
          profile = await this.setDisplayName(tx, profile, body.displayName);
        }
        if (body.language !== undefined && body.language !== user.language) {
          updatedUser = await tx.user.update({
            where: { id: userId },
            data: { language: body.language },
          });
        }
        return toMeResponse(updatedUser, profile);
      });
    } catch (error) {
      if (
        isUniqueViolation(error, 'display_name_key') ||
        isUniqueViolation(error, 'displayNameKey')
      ) {
        throw new ApiException(ErrorCode.DISPLAY_NAME_TAKEN, 'This name is already taken');
      }
      throw error;
    }
  }

  private async setDisplayName(
    tx: Db,
    profile: PlayerProfile,
    displayName: string,
  ): Promise<PlayerProfile> {
    // Optimistic concurrency: a parallel edit of the same profile loses with 409.
    const { count } = await tx.playerProfile.updateMany({
      where: { id: profile.id, version: profile.version },
      data: {
        displayName,
        displayNameKey: displayNameKey(displayName),
        version: { increment: 1 },
      },
    });
    if (count === 0) {
      throw new ApiException(ErrorCode.CONFLICT, 'Profile was changed concurrently; retry');
    }
    await this.audit.record(tx, {
      actorUserId: profile.userId,
      action: 'profile.display_name_set',
      entityType: 'player_profile',
      entityId: profile.id,
      metadata: { from: profile.displayName, to: displayName },
    });
    return tx.playerProfile.findUniqueOrThrow({ where: { id: profile.id } });
  }

  private async refresh(
    existing: UserWithProfile,
    identity: Pick<User, 'telegramUsername' | 'firstName' | 'lastName' | 'lastSeenAt'>,
  ): Promise<UpsertResult> {
    const user = await this.prisma.user.update({ where: { id: existing.id }, data: identity });
    // A profile is created with the user; this only repairs a missing row.
    const profile =
      existing.profile ??
      (await this.prisma.playerProfile.upsert({
        where: { userId: existing.id },
        create: { userId: existing.id },
        update: {},
      }));
    return { user, profile, isNewUser: false };
  }
}
