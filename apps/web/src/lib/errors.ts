import { AuthFailureReason, type DisplayNameProblem } from '@afterworld/shared';

import { ApiError, NotInTelegramError } from './client.js';
import type { Dictionary } from './i18n.js';

const NAME_PROBLEMS = new Set<string>(['TOO_SHORT', 'TOO_LONG', 'INVALID_CHARACTERS', 'RESERVED']);

/** A player-facing sentence for any error the client can raise. */
export function describeError(error: unknown, t: Dictionary): string {
  if (error instanceof NotInTelegramError) return t.outsideTelegram;
  if (!(error instanceof ApiError)) return t.errors.generic;

  switch (error.code) {
    case 'NETWORK_ERROR':
    case 'SERVICE_UNAVAILABLE':
      return t.errors.network;
    case 'DISPLAY_NAME_TAKEN':
      return t.errors.nameTaken;
    case 'FORBIDDEN':
      return error.reason?.startsWith('ACCOUNT_') ? t.errors.accountBlocked : t.errors.generic;
    case 'UNAUTHENTICATED':
      return error.reason === AuthFailureReason.INIT_DATA_EXPIRED
        ? t.errors.loginExpired
        : t.errors.loginFailed;
    case 'VALIDATION_ERROR': {
      const problem = validationProblem(error);
      return problem ? t.nameProblems[problem] : t.errors.generic;
    }
    default:
      return t.errors.generic;
  }
}

/** The display-name rule a VALIDATION_ERROR names, if any. */
function validationProblem(error: ApiError): DisplayNameProblem | undefined {
  const issues = error.details['issues'];
  if (!Array.isArray(issues)) return undefined;
  for (const issue of issues as unknown[]) {
    const message = (issue as { message?: unknown }).message;
    if (typeof message === 'string' && NAME_PROBLEMS.has(message)) {
      return message as DisplayNameProblem;
    }
  }
  return undefined;
}
