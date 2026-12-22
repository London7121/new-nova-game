import { HttpException } from '@nestjs/common';

import { ERROR_HTTP_STATUS, type ErrorCode } from '@afterworld/shared';

/** Domain-level API error rendered into the GDD §15 error envelope. */
export class ApiException extends HttpException {
  constructor(
    readonly code: ErrorCode,
    message: string,
    readonly details: Record<string, unknown> = {},
  ) {
    super(message, ERROR_HTTP_STATUS[code]);
  }
}
