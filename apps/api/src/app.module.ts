import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, APP_PIPE } from '@nestjs/core';
import { LoggerModule } from 'nestjs-pino';

import { AuditModule } from './audit/audit.module.js';
import { AccessTokenGuard } from './auth/access-token.guard.js';
import { AuthModule } from './auth/auth.module.js';
import { ApiExceptionFilter } from './common/api-exception.filter.js';
import { EnvelopeInterceptor } from './common/envelope.interceptor.js';
import { IdempotencyModule } from './common/idempotency/idempotency.module.js';
import { RateLimitGuard } from './common/rate-limit/rate-limit.guard.js';
import { resolveRequestId } from './common/request-id.js';
import { createValidationPipe } from './common/validation.js';
import { APP_CONFIG, ConfigModule, type AppConfig } from './config/config.module.js';
import { DatabaseModule } from './database/database.module.js';
import { EconomyModule } from './economy/economy.module.js';
import { HealthModule } from './health/health.module.js';
import { HistoryModule } from './history/history.module.js';
import { PlayersModule } from './players/players.module.js';
import { WorldModule } from './world/world.module.js';
import { RedisModule } from './redis/redis.module.js';

@Module({
  imports: [
    ConfigModule,
    LoggerModule.forRootAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        pinoHttp: {
          level: config.NODE_ENV === 'test' ? 'silent' : config.LOG_LEVEL,
          genReqId: (req, res) => {
            const id = resolveRequestId(req);
            res.setHeader('x-request-id', id);
            return id;
          },
          redact: ['req.headers.authorization', 'req.headers.cookie', 'req.body'],
          ...(config.NODE_ENV === 'development'
            ? { transport: { target: 'pino-pretty', options: { singleLine: true } } }
            : {}),
        },
      }),
    }),
    DatabaseModule,
    RedisModule,
    AuditModule,
    IdempotencyModule,
    HealthModule,
    AuthModule,
    PlayersModule,
    WorldModule,
    HistoryModule,
    EconomyModule,
  ],
  providers: [
    // Global guards run in this order: rate limit first, then authentication.
    { provide: APP_GUARD, useClass: RateLimitGuard },
    { provide: APP_GUARD, useExisting: AccessTokenGuard },
    { provide: APP_PIPE, useFactory: createValidationPipe },
    { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
    { provide: APP_FILTER, useClass: ApiExceptionFilter },
  ],
})
export class AppModule {}
