import {
  Injectable,
  type CallHandler,
  type ExecutionContext,
  type NestInterceptor,
} from '@nestjs/common';
import { map, type Observable } from 'rxjs';

import type { SuccessEnvelope } from '@afterworld/shared';

import { requestIdOf } from './request-id.js';

/** Wraps every successful controller result into `{ data, meta: { requestId } }`. */
@Injectable()
export class EnvelopeInterceptor<T> implements NestInterceptor<T, SuccessEnvelope<T>> {
  intercept(context: ExecutionContext, next: CallHandler<T>): Observable<SuccessEnvelope<T>> {
    const requestId = requestIdOf(context.switchToHttp().getRequest());
    return next.handle().pipe(map((data) => ({ data, meta: { requestId } })));
  }
}
