import { Controller, Get } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';

import { ErrorCode, type HealthResponse } from '@afterworld/shared';

import { Public } from '../auth/auth-context.js';
import { ApiException } from '../common/api.exception.js';
import { HealthService } from './health.service.js';

@ApiTags('health')
@Public()
@Controller('health')
export class HealthController {
  constructor(private readonly health: HealthService) {}

  @Get('live')
  @ApiOperation({ summary: 'Liveness: the process is up' })
  live(): { status: 'ok' } {
    return { status: 'ok' };
  }

  @Get()
  @ApiOperation({ summary: 'Readiness: database and Redis are reachable (503 otherwise)' })
  async ready(): Promise<HealthResponse> {
    const result = await this.health.check();
    if (result.status !== 'ok') {
      throw new ApiException(ErrorCode.SERVICE_UNAVAILABLE, 'Dependencies unavailable', {
        health: result,
      });
    }
    return result;
  }
}
