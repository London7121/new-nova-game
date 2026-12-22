import { Controller, Get, HttpCode, Param, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  mapQuerySchema,
  regionParamsSchema,
  type DiscoverResponse,
  type MapQuery,
  type MapResponse,
  type RegionParams,
  type RegionView,
  type WorldSummary,
} from '@afterworld/shared';

import { CurrentAuth, type AuthContext } from '../auth/auth-context.js';
import { Idempotent } from '../common/idempotency/idempotency.interceptor.js';
import { RateLimit } from '../common/rate-limit/rate-limit.guard.js';
import { WorldService } from './world.service.js';

@ApiTags('world')
@ApiBearerAuth()
@Controller('world')
export class WorldController {
  constructor(private readonly world: WorldService) {}

  @Get()
  @ApiOperation({ summary: 'The shared NOVA world: version, region size, discovered regions' })
  summary(): Promise<WorldSummary> {
    return this.world.summary();
  }

  @Get('map')
  @ApiOperation({ summary: 'Discovered regions and frontier in a window around (x, y)' })
  map(@Query({ schema: mapQuerySchema }) query: MapQuery): Promise<MapResponse> {
    return this.world.map(query);
  }

  @Get('regions/:regionX/:regionY')
  @ApiOperation({ summary: 'One discovered region with its tiles' })
  region(@Param({ schema: regionParamsSchema }) params: RegionParams): Promise<RegionView> {
    return this.world.region({ x: params.regionX, y: params.regionY });
  }

  @Post('regions/:regionX/:regionY/discover')
  @HttpCode(200)
  @Idempotent()
  @RateLimit({ name: 'discover', limit: 30, windowSeconds: 60 })
  @ApiOperation({ summary: 'Discover a region next to discovered land' })
  discover(
    @CurrentAuth() auth: AuthContext,
    @Param({ schema: regionParamsSchema }) params: RegionParams,
  ): Promise<DiscoverResponse> {
    return this.world.discover(auth.userId, { x: params.regionX, y: params.regionY });
  }
}
