import {
  applyDecorators,
  Injectable,
  UseInterceptors,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { ApiHeader } from '@nestjs/swagger';
import type { Response } from 'express';
import { catchError, concatMap, from, of, switchMap, throwError, type Observable } from 'rxjs';

import { ErrorCode, IDEMPOTENCY_KEY_HEADER } from '@afterworld/shared';

import type { AuthenticatedRequest } from '../../auth/auth-context.js';
import { ApiException } from '../api.exception.js';
import { IDEMPOTENCY_KEY_PATTERN, IdempotencyService, requestHash } from './idempotency.service.js';

/**
 * Runs inside the global envelope interceptor, so it stores and replays the
 * bare `data`; a replay gets a fresh `meta.requestId`.
 */
@Injectable()
export class IdempotencyInterceptor implements NestInterceptor {
  constructor(private readonly idempotency: IdempotencyService) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const http = context.switchToHttp();
    const request = http.getRequest<AuthenticatedRequest>();
    const response = http.getResponse<Response>();

    const key = request.headers[IDEMPOTENCY_KEY_HEADER];
    if (typeof key !== 'string' || !IDEMPOTENCY_KEY_PATTERN.test(key)) {
      throw new ApiException(
        ErrorCode.IDEMPOTENCY_KEY_REQUIRED,
        'Idempotency-Key header is required (8-128 of [A-Za-z0-9_-])',
      );
    }
    if (!request.auth) throw new Error('Idempotent routes must be authenticated');

    const hash = requestHash(request.method, request.path, request.body);
    return from(this.idempotency.start(request.auth.userId, key, hash)).pipe(
      switchMap((start) => {
        if (start.kind === 'replay') {
          response.status(start.status).setHeader('idempotent-replayed', 'true');
          return of(start.body);
        }
        return next.handle().pipe(
          concatMap(async (data: unknown) => {
            await this.idempotency.complete(start.recordId, response.statusCode, data);
            return data;
          }),
          catchError((error: unknown) =>
            from(this.idempotency.release(start.recordId)).pipe(
              switchMap(() => throwError(() => error)),
            ),
          ),
        );
      }),
    );
  }
}

/** Requires an `Idempotency-Key` header and replays the first response for retries. */
export const Idempotent = (): MethodDecorator & ClassDecorator =>
  applyDecorators(
    UseInterceptors(IdempotencyInterceptor),
    ApiHeader({ name: 'Idempotency-Key', required: true, description: '8-128 of [A-Za-z0-9_-]' }),
  );
