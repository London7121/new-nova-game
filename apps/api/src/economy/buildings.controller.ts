import { Body, Controller, Get, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  buildingIdParamsSchema,
  createBuildingRequestSchema,
  type BuildingCatalogResponse,
  type BuildingPreviewResponse,
  type BuildingView,
  type CancelBuildingResponse,
  type CreateBuildingRequest,
} from '@afterworld/shared';

import { CurrentAuth, type AuthContext } from '../auth/auth-context.js';
import { Idempotent } from '../common/idempotency/idempotency.interceptor.js';
import { RateLimit } from '../common/rate-limit/rate-limit.guard.js';
import { BuildingsService } from './buildings.service.js';

@ApiTags('buildings')
@ApiBearerAuth()
@Controller('buildings')
export class BuildingsController {
  constructor(private readonly buildings: BuildingsService) {}

  @Get('catalog')
  @ApiOperation({ summary: 'Building definitions: cost, time, effect, requirements' })
  catalog(): BuildingCatalogResponse {
    return this.buildings.catalog();
  }

  @Post('preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Check whether a building can be placed, without building it' })
  preview(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: createBuildingRequestSchema }) body: CreateBuildingRequest,
  ): Promise<BuildingPreviewResponse> {
    return this.buildings.preview(auth.userId, body);
  }

  @Post()
  @Idempotent()
  @RateLimit({ name: 'build', limit: 30, windowSeconds: 60 })
  @ApiOperation({ summary: 'Start constructing a building on your land' })
  create(
    @CurrentAuth() auth: AuthContext,
    @Body({ schema: createBuildingRequestSchema }) body: CreateBuildingRequest,
  ): Promise<BuildingView> {
    return this.buildings.create(auth.userId, body);
  }

  @Get(':buildingId')
  @ApiOperation({ summary: 'One of your buildings' })
  get(
    @CurrentAuth() auth: AuthContext,
    @Param({ schema: buildingIdParamsSchema }) params: { buildingId: string },
  ): Promise<BuildingView> {
    return this.buildings.get(auth.userId, params.buildingId);
  }

  @Post(':buildingId/cancel')
  @HttpCode(200)
  @Idempotent()
  @ApiOperation({ summary: 'Cancel construction for a partial refund' })
  cancel(
    @CurrentAuth() auth: AuthContext,
    @Param({ schema: buildingIdParamsSchema }) params: { buildingId: string },
  ): Promise<CancelBuildingResponse> {
    return this.buildings.cancel(auth.userId, params.buildingId);
  }
}
