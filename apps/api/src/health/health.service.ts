import { Injectable } from '@nestjs/common';

import type { DependencyStatus, HealthResponse } from '@afterworld/shared';

import { PrismaService } from '../database/prisma.service.js';
import { RedisService } from '../redis/redis.service.js';
import { APP_VERSION } from '../version.js';

const status = (healthy: boolean): DependencyStatus => (healthy ? 'up' : 'down');

@Injectable()
export class HealthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  async check(): Promise<HealthResponse> {
    const [database, redis] = await Promise.all([this.prisma.isHealthy(), this.redis.isHealthy()]);
    return {
      status: database && redis ? 'ok' : 'degraded',
      version: APP_VERSION,
      uptimeSeconds: Math.floor(process.uptime()),
      checks: { database: status(database), redis: status(redis) },
    };
  }
}
