import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';

import {
  historyQuerySchema,
  type HistoryQuery,
  type WorldHistoryResponse,
} from '@afterworld/shared';

import { WorldService } from '../world/world.service.js';
import { HistoryService } from './history.service.js';

@ApiTags('world')
@ApiBearerAuth()
@Controller('world/history')
export class HistoryController {
  constructor(
    private readonly history: HistoryService,
    private readonly world: WorldService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'World Memory: public events, newest first' })
  async list(
    @Query({ schema: historyQuerySchema }) query: HistoryQuery,
  ): Promise<WorldHistoryResponse> {
    const world = await this.world.getWorld();
    return this.history.list(world.id, query.cursor, query.limit);
  }
}
