import { describe, expect, it } from 'vitest';

import { ApiError, NotInTelegramError } from './client.js';
import { describeError } from './errors.js';
import { dictionaryFor } from './i18n.js';

const t = dictionaryFor('en');

describe('describeError', () => {
  it('explains login failures by reason', () => {
    expect(
      describeError(new ApiError(401, 'UNAUTHENTICATED', 'x', { reason: 'INIT_DATA_EXPIRED' }), t),
    ).toBe(t.errors.loginExpired);
    expect(
      describeError(new ApiError(401, 'UNAUTHENTICATED', 'x', { reason: 'INIT_DATA_REPLAYED' }), t),
    ).toBe(t.errors.loginFailed);
  });

  it('maps name errors to their rule', () => {
    expect(describeError(new ApiError(409, 'DISPLAY_NAME_TAKEN', 'x'), t)).toBe(t.errors.nameTaken);
    const invalid = new ApiError(400, 'VALIDATION_ERROR', 'x', {
      issues: [{ path: 'displayName', message: 'RESERVED' }],
    });
    expect(describeError(invalid, t)).toBe(t.nameProblems.RESERVED);
  });

  it('covers network, blocked accounts, outside Telegram and unknown errors', () => {
    expect(describeError(new ApiError(0, 'NETWORK_ERROR', 'x'), t)).toBe(t.errors.network);
    expect(
      describeError(new ApiError(403, 'FORBIDDEN', 'x', { reason: 'ACCOUNT_BANNED' }), t),
    ).toBe(t.errors.accountBlocked);
    expect(describeError(new NotInTelegramError(), t)).toBe(t.outsideTelegram);
    expect(describeError(new Error('boom'), t)).toBe(t.errors.generic);
  });
});
