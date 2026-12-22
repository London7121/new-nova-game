import { Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { levelBounds } from '@afterworld/game-engine';
import {
  RESOURCE_CODES,
  siteIdParamsSchema,
  type GatherJobView,
  type HomeResponse,
  type InventoryResponse,
  type ProgressionResponse,
  type ResourceCatalogResponse,
} from '@afterworld/shared';

import { CurrentAuth, type AuthContext } from '../auth/auth-context.js';
import { Idempotent } from '../common/idempotency/idempotency.interceptor.js';
import { RateLimit } from '../common/rate-limit/rate-limit.guard.js';
import { PrismaService } from '../database/prisma.service.js';
import { GatherService } from './gather.service.js';
import { HomeService } from './home.service.js';
import { lockPlayer } from './ledger.service.js';
import { SettlementService } from './settlement.service.js';

@ApiTags('economy')
@ApiBearerAuth()
@Controller()
export class EconomyController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly home: HomeService,
    private readonly settlement: SettlementService,
    private readonly gather: GatherService,
  ) {}

  @Get('economy/resources')
  @ApiOperation({ summary: 'The resource catalog' })
  resources(): ResourceCatalogResponse {
    return { resources: RESOURCE_CODES.map((code) => ({ code, tradeable: true })) };
  }

  @Get('me/inventory')
  @ApiOperation({ summary: 'Settled resource balances and storage cap' })
  async inventory(@CurrentAuth() auth: AuthContext): Promise<InventoryResponse> {
    const now = new Date();
    await this.home.ensureHome(auth.userId, now);
    return this.prisma.$transaction(async (tx) => {
      await lockPlayer(tx, auth.userId);
      await this.settlement.settle(tx, auth.userId, now);
      return this.settlement.inventory(tx, auth.userId, now);
    });
  }

  @Get('me/home')
  @ApiOperation({ summary: 'The player base: claim, deposit, buildings, jobs, onboarding step' })
  homeView(@CurrentAuth() auth: AuthContext): Promise<HomeResponse> {
    return this.home.home(auth.userId);
  }

  @Get('me/progression')
  @ApiOperation({ summary: 'Level and creation XP' })
  async progression(@CurrentAuth() auth: AuthContext): Promise<ProgressionResponse> {
    const profile = await this.prisma.playerProfile.findUniqueOrThrow({
      where: { userId: auth.userId },
      select: { level: true, creationXp: true },
    });
    const bounds = levelBounds(profile.level);
    return {
      level: profile.level,
      creationXp: Number(profile.creationXp),
      levelStartXp: bounds.startXp,
      nextLevelXp: bounds.nextXp,
    };
  }

  @Post('sites/:siteId/gather')
  @HttpCode(200)
  @Idempotent()
  @RateLimit({ name: 'gather', limit: 30, windowSeconds: 60 })
  @ApiOperation({ summary: 'Start gathering at a deposit (a short server job)' })
  startGather(
    @CurrentAuth() auth: AuthContext,
    @Param({ schema: siteIdParamsSchema }) params: { siteId: string },
  ): Promise<GatherJobView> {
    return this.gather.start(auth.userId, params.siteId);
  }
}
