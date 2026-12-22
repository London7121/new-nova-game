import { StandardSchemaValidationPipe } from '@nestjs/common';

import { ErrorCode } from '@afterworld/shared';

import { ApiException } from './api.exception.js';

/**
 * Validates `@Body/@Query/@Param({ schema })` with Zod (Standard Schema) and
 * reports failures as VALIDATION_ERROR with per-field issues.
 */
export function createValidationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues) =>
      new ApiException(ErrorCode.VALIDATION_ERROR, 'Request validation failed', {
        issues: issues.map((issue) => ({
          path: (issue.path ?? [])
            .map((segment) => String(typeof segment === 'object' ? segment.key : segment))
            .join('.'),
          message: issue.message,
        })),
      }),
  });
}
