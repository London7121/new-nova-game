import {
  Catch,
  HttpException,
  Logger,
  type ArgumentsHost,
  type ExceptionFilter,
} from '@nestjs/common';
import type { Response } from 'express';

import {
  ERROR_HTTP_STATUS,
  ErrorCode,
  errorCodeForHttpStatus,
  type ErrorEnvelope,
} from '@afterworld/shared';

import { ApiException } from './api.exception.js';
import { requestIdOf } from './request-id.js';

/** Renders every error into the GDD §15 error envelope. Internals never leak to clients. */
@Catch()
export class ApiExceptionFilter implements ExceptionFilter {
  private readonly logger = new Logger(ApiExceptionFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const http = host.switchToHttp();
    const response = http.getResponse<Response>();
    const requestId = requestIdOf(http.getRequest());

    const { status, body } = this.toEnvelope(exception, requestId);
    if (status >= 500) {
      this.logger.error({ err: exception, requestId }, 'Unhandled error');
    }
    response.status(status).json(body);
  }

  private toEnvelope(
    exception: unknown,
    requestId: string,
  ): { status: number; body: ErrorEnvelope } {
    const meta = { requestId };

    if (exception instanceof ApiException) {
      return {
        status: exception.getStatus(),
        body: {
          error: { code: exception.code, message: exception.message, details: exception.details },
          meta,
        },
      };
    }

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const code = errorCodeForHttpStatus(status);
      return {
        status,
        body: { error: { code, message: messageOf(exception), details: {} }, meta },
      };
    }

    return {
      status: ERROR_HTTP_STATUS.INTERNAL_ERROR,
      body: {
        error: { code: ErrorCode.INTERNAL_ERROR, message: 'Unexpected server error', details: {} },
        meta,
      },
    };
  }
}

function messageOf(exception: HttpException): string {
  const response = exception.getResponse();
  if (typeof response === 'string') {
    return response;
  }
  const message = (response as { message?: unknown }).message;
  if (typeof message === 'string') {
    return message;
  }
  if (Array.isArray(message)) {
    return message.filter((m): m is string => typeof m === 'string').join('; ');
  }
  return exception.message;
}
