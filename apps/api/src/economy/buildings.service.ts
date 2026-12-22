import { Injectable, Logger } from '@nestjs/common';

import {
  BUILDING_RULES,
  cancelRefund,
  ECONOMY_RULES,
  missingFor,
  type BuildingRule,
} from '@afterworld/economy';
import {
  BUILDING_CODES,
  ErrorCode,
  type BuildingCatalogResponse,
  type BuildingCode,
  type BuildingPreviewResponse,
  type BuildingView,
  type CancelBuildingResponse,
  type CreateBuildingRequest,
  type ResourceAmounts,
} from '@afterworld/shared';

import { ApiException } from '../common/api.exception.js';
import { isUniqueViolation, type Db } from '../database/prisma-errors.js';
import { PrismaService } from '../database/prisma.service.js';
import { HomeService } from './home.service.js';
import { LedgerService, lockPlayer } from './ledger.service.js';
import { SettlementService } from './settlement.service.js';
import { BUILDING_VIEW_INCLUDE, STANDING, toBuildingView } from './views.js';

/** Terrain no building can stand on. */
const UNBUILDABLE_TERRAIN = new Set(['WATER', 'MOUNTAIN']);

interface Check {
  reason: ErrorCode | null;
  message: string;
  details: Record<string, unknown>;
  missing: ResourceAmounts;
}

function catalogEntry(rule: BuildingRule) {
  return {
    code: rule.code,
    category: rule.category,
    tier: rule.tier,
    cost: rule.cost,
    constructionSeconds: rule.constructionSeconds,
    producesPerHour: rule.producesPerHour,
    consumesPerHour: rule.consumesPerHour,
    storageBonus: rule.storageBonus,
    requires: rule.requires,
    maxPerPlayer: rule.maxPerPlayer,
    xp: rule.xp,
  };
}

/**
 * Construction (GDD §6): validated on the server, paid through the ledger and
 * finished by a timed job. Cancelling refunds part of the cost, never a profit.
 */
@Injectable()
export class BuildingsService {
  private readonly logger = new Logger(BuildingsService.name);
  private definitionsSynced: Promise<void> | null = null;

  constructor(
    private readonly prisma: PrismaService,
    private readonly home: HomeService,
    private readonly ledger: LedgerService,
    private readonly settlement: SettlementService,
  ) {}

  /** Mirrors the code-defined rules into building_definitions, once per process. */
  private syncDefinitions(): Promise<void> {
    this.definitionsSynced ??= this.writeDefinitions().catch((error: unknown) => {
      this.definitionsSynced = null;
      throw error;
    });
    return this.definitionsSynced;
  }

  private async writeDefinitions(): Promise<void> {
    for (const code of BUILDING_CODES) {
      const rule = BUILDING_RULES[code];
      const data = {
        nameKey: `building.${code.toLowerCase()}.name`,
        category: rule.category,
        tier: rule.tier,
        baseCost: rule.cost,
        productionConfig: {
          producesPerHour: rule.producesPerHour,
          consumesPerHour: rule.consumesPerHour,
          storageBonus: rule.storageBonus,
        },
        dependencyConfig: { requires: rule.requires, maxPerPlayer: rule.maxPerPlayer },
        durabilityMax: rule.durabilityMax,
        constructionSeconds: rule.constructionSeconds,
        rulesetVersion: ECONOMY_RULES.version,
        isActive: true,
      };
      await this.prisma.buildingDefinition.upsert({
        where: { code },
        create: { code, ...data },
        update: data,
      });
    }
  }

  catalog(): BuildingCatalogResponse {
    return {
      rulesVersion: ECONOMY_RULES.version,
      buildings: BUILDING_CODES.map((code) => catalogEntry(BUILDING_RULES[code])),
    };
  }

  async preview(
    userId: string,
    request: CreateBuildingRequest,
    now = new Date(),
  ): Promise<BuildingPreviewResponse> {
    await this.home.ensureHome(userId, now);
    const rule = BUILDING_RULES[request.definitionCode];
    const check = await this.prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      await this.settlement.settle(tx, userId, now);
      return this.check(tx, userId, request);
    });
    return {
      allowed: check.reason === null,
      reason: check.reason,
      cost: rule.cost,
      missing: check.missing,
      constructionSeconds: rule.constructionSeconds,
    };
  }

  async create(
    userId: string,
    request: CreateBuildingRequest,
    now = new Date(),
  ): Promise<BuildingView> {
    await this.home.ensureHome(userId, now);
    await this.syncDefinitions();
    const rule = BUILDING_RULES[request.definitionCode];
    try {
      return await this.prisma.$transaction(async (tx) => {
        await lockPlayer(tx, userId);
        await this.settlement.settle(tx, userId, now);
        const check = await this.check(tx, userId, request);
        if (check.reason) throw new ApiException(check.reason, check.message, check.details);

        const [definition, tile] = await Promise.all([
          tx.buildingDefinition.findUniqueOrThrow({ where: { code: rule.code } }),
          tx.worldTile.findUniqueOrThrow({
            where: { id: request.tileId },
            select: { region: { select: { worldId: true } } },
          }),
        ]);
        const building = await tx.building.create({
          data: {
            worldId: tile.region.worldId,
            tileId: request.tileId,
            definitionId: definition.id,
            ownerUserId: userId,
            status: 'UNDER_CONSTRUCTION',
            durability: 0,
            constructionStartedAt: now,
          },
        });
        await this.ledger.apply(tx, userId, negate(rule.cost), {
          reason: 'BUILD_COST',
          referenceType: 'BUILDING',
          referenceId: building.id,
          key: `BUILD_COST:${building.id}`,
        });
        await tx.productionJob.create({
          data: {
            userId,
            buildingId: building.id,
            jobType: 'CONSTRUCTION',
            status: 'PENDING',
            startedAt: now,
            dueAt: new Date(now.getTime() + rule.constructionSeconds * 1000),
            inputSnapshot: {
              code: rule.code,
              cost: rule.cost,
              rulesVersion: ECONOMY_RULES.version,
            },
          },
        });
        this.logger.log(
          { userId, buildingId: building.id, code: rule.code },
          'Construction started',
        );
        const created = await tx.building.findUniqueOrThrow({
          where: { id: building.id },
          include: BUILDING_VIEW_INCLUDE,
        });
        return toBuildingView(created);
      });
    } catch (error) {
      if (isUniqueViolation(error, 'tile_id')) {
        throw new ApiException(ErrorCode.TILE_NOT_BUILDABLE, 'This tile is already built on');
      }
      throw error;
    }
  }

  async get(userId: string, buildingId: string, now = new Date()): Promise<BuildingView> {
    return this.prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      await this.settlement.settle(tx, userId, now);
      const building = await tx.building.findFirst({
        where: { id: buildingId, ownerUserId: userId },
        include: BUILDING_VIEW_INCLUDE,
      });
      if (!building) throw new ApiException(ErrorCode.NOT_FOUND, 'Building not found');
      return toBuildingView(building);
    });
  }

  async cancel(
    userId: string,
    buildingId: string,
    now = new Date(),
  ): Promise<CancelBuildingResponse> {
    return this.prisma.$transaction(async (tx) => {
      await lockPlayer(tx, userId);
      await this.settlement.settle(tx, userId, now);
      const building = await tx.building.findFirst({
        where: { id: buildingId, ownerUserId: userId },
        include: { jobs: { where: { jobType: 'CONSTRUCTION', status: 'PENDING' } } },
      });
      if (!building) throw new ApiException(ErrorCode.NOT_FOUND, 'Building not found');
      const job = building.jobs[0];
      if (building.status !== 'UNDER_CONSTRUCTION' || !job) {
        throw new ApiException(
          ErrorCode.BUILDING_NOT_CANCELLABLE,
          'Only buildings under construction can be cancelled',
          { status: building.status },
        );
      }

      const paid = (job.inputSnapshot as { cost?: ResourceAmounts }).cost ?? {};
      const refund = cancelRefund(paid);
      await tx.building.update({
        where: { id: building.id },
        data: { status: 'CANCELLED', version: { increment: 1 } },
      });
      await tx.productionJob.update({
        where: { id: job.id },
        data: { status: 'CANCELLED', processedAt: now, outputSnapshot: { refund } },
      });
      // A refund returns the player's own resources, so the storage cap does not apply.
      await this.ledger.apply(tx, userId, refund, {
        reason: 'BUILD_REFUND',
        referenceType: 'BUILDING',
        referenceId: building.id,
        key: `BUILD_REFUND:${building.id}`,
      });
      const updated = await tx.building.findUniqueOrThrow({
        where: { id: building.id },
        include: BUILDING_VIEW_INCLUDE,
      });
      return { building: toBuildingView(updated), refund };
    });
  }

  /** Every server rule for placing a building, in the order players can fix them. */
  private async check(tx: Db, userId: string, request: CreateBuildingRequest): Promise<Check> {
    const rule = BUILDING_RULES[request.definitionCode];
    const fail = (
      reason: ErrorCode,
      message: string,
      details: Record<string, unknown> = {},
      missing: ResourceAmounts = {},
    ): Check => ({
      reason,
      message,
      details,
      missing,
    });

    const territory = await tx.territory.findUnique({
      where: { tileId: request.tileId },
      include: { tile: { select: { terrain: true, site: { select: { id: true } } } } },
    });
    if (territory?.ownerUserId !== userId) {
      return fail(ErrorCode.TILE_NOT_BUILDABLE, 'You can only build on your own land', {
        tileId: request.tileId,
      });
    }
    if (UNBUILDABLE_TERRAIN.has(territory.tile.terrain) || territory.tile.site) {
      return fail(ErrorCode.TILE_NOT_BUILDABLE, 'Nothing can be built on this tile', {
        tileId: request.tileId,
      });
    }
    const occupied = await tx.building.count({
      where: { tileId: request.tileId, status: STANDING },
    });
    if (occupied > 0) {
      return fail(ErrorCode.TILE_NOT_BUILDABLE, 'This tile is already built on', {
        tileId: request.tileId,
      });
    }

    const standing = await tx.building.findMany({
      where: { ownerUserId: userId, status: STANDING },
      select: { status: true, definition: { select: { code: true } } },
    });
    if (rule.maxPerPlayer !== null) {
      const count = standing.filter((b) => b.definition.code === rule.code).length;
      if (count >= rule.maxPerPlayer) {
        return fail(
          ErrorCode.BUILDING_LIMIT_REACHED,
          'You already have the maximum of this building',
          {
            maxPerPlayer: rule.maxPerPlayer,
          },
        );
      }
    }
    const active = new Set(
      standing.filter((b) => b.status === 'ACTIVE').map((b) => b.definition.code as BuildingCode),
    );
    const absent = rule.requires.filter((code) => !active.has(code));
    if (absent.length > 0) {
      return fail(ErrorCode.BUILDING_DEPENDENCY_MISSING, 'Required buildings are missing', {
        requires: absent,
      });
    }

    const missing = missingFor(rule.cost, await this.ledger.balances(tx, userId));
    if (Object.keys(missing).length > 0) {
      return fail(ErrorCode.INSUFFICIENT_RESOURCES, 'Not enough resources', { missing }, missing);
    }
    return { reason: null, message: '', details: {}, missing: {} };
  }
}

function negate(amounts: ResourceAmounts): ResourceAmounts {
  return Object.fromEntries(Object.entries(amounts).map(([code, n]) => [code, -n]));
}
