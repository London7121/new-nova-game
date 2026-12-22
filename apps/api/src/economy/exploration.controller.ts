import { Controller, HttpCode, Param, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import { regionParamsSchema, type DiscoverResponse, type RegionParams } from '@afterworld/shared';

import { CurrentAuth, type AuthContext } from '../auth/auth-context.js';
import { Idempotent } from '../common/idempotency/idempotency.interceptor.js';
import { RateLimit } from '../common/rate-limit/rate-limit.guard.js';
import { ExplorationService } from './exploration.service.js';

@ApiTags('world')
@ApiBearerAuth()
@Controller('world/regions')
export class ExplorationController {
  constructor(private readonly exploration: ExplorationService) {}

  @Post(':regionX/:regionY/discover')
  @HttpCode(200)
  @Idempotent()
  @RateLimit({ name: 'discover', limit: 30, windowSeconds: 60 })
  @ApiOperation({ summary: 'Discover a region next to discovered land (costs energy)' })
  discover(
    @CurrentAuth() auth: AuthContext,
    @Param({ schema: regionParamsSchema }) params: RegionParams,
  ): Promise<DiscoverResponse> {
    return this.exploration.discover(auth.userId, { x: params.regionX, y: params.regionY });
  }
}
