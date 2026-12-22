import {
  Injectable,
  Logger,
  SetMetadata,
  type CanActivate,
  type CustomDecorator,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';

import { ErrorCode } from '@afterworld/shared';

import { RedisService } from '../../redis/redis.service.js';
import { ApiException } from '../api.exception.js';

export interface RateLimitRule {
  /** Bucket name; routes sharing a name share a budget. */
  name: string;
  limit: number;
  windowSeconds: number;
}

const RATE_LIMIT = Symbol('RATE_LIMIT');

/** Limits a route per client IP with a fixed window in Redis (GDD §16). */
export const RateLimit = (rule: RateLimitRule): CustomDecorator<symbol> =>
  SetMetadata(RATE_LIMIT, rule);

/**
 * Global guard, registered before authentication. Fails open when Redis is
 * down: rate limiting protects capacity, it is not a correctness check.
 */
@Injectable()
export class RateLimitGuard implements CanActivate {
  private readonly logger = new Logger(RateLimitGuard.name);

  constructor(
    private readonly reflector: Reflector,
    private readonly redis: RedisService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const rule = this.reflector.get<RateLimitRule | undefined>(RATE_LIMIT, context.getHandler());
    if (!rule) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const key = `rate:${rule.name}:${request.ip ?? 'unknown'}`;

    let count: number;
    let ttl: number;
    try {
      const results = await this.redis.client
        .multi()
        .incr(key)
        .expire(key, rule.windowSeconds, 'NX')
        .ttl(key)
        .exec();
      count = Number(results?.[0]?.[1] ?? 0);
      ttl = Number(results?.[2]?.[1] ?? rule.windowSeconds);
    } catch (error) {
      this.logger.warn({ err: error }, 'Rate limiter unavailable; allowing request');
      return true;
    }

    if (count > rule.limit) {
      const retryAfterSeconds = Math.max(1, ttl);
      http.getResponse<Response>().setHeader('retry-after', String(retryAfterSeconds));
      throw new ApiException(ErrorCode.RATE_LIMITED, 'Too many requests', { retryAfterSeconds });
    }
    return true;
  }
}
