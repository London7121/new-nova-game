import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ERROR_HTTP_STATUS, ErrorCode, errorCodeForHttpStatus } from './errors.js';
import { errorEnvelopeSchema, successEnvelopeSchema } from './envelope.js';

describe('response envelopes', () => {
  it('accepts a well-formed success envelope', () => {
    const schema = successEnvelopeSchema(z.object({ ok: z.boolean() }));
    const parsed = schema.parse({ data: { ok: true }, meta: { requestId: 'req-1' } });
    expect(parsed.data.ok).toBe(true);
  });

  it('rejects a success envelope without a request id', () => {
    const schema = successEnvelopeSchema(z.object({}));
    expect(schema.safeParse({ data: {}, meta: {} }).success).toBe(false);
  });

  it('accepts a well-formed error envelope', () => {
    const result = errorEnvelopeSchema.safeParse({
      error: { code: 'INSUFFICIENT_RESOURCES', message: 'Not enough MATTER', details: {} },
      meta: { requestId: 'req-2' },
    });
    expect(result.success).toBe(true);
  });

  it('rejects unknown error codes', () => {
    const result = errorEnvelopeSchema.safeParse({
      error: { code: 'SOMETHING_ELSE', message: 'x', details: {} },
      meta: { requestId: 'req-3' },
    });
    expect(result.success).toBe(false);
  });
});

describe('error codes', () => {
  it('maps every error code to an HTTP status', () => {
    for (const code of Object.values(ErrorCode)) {
      expect(ERROR_HTTP_STATUS[code]).toBeGreaterThanOrEqual(400);
    }
  });

  it('maps HTTP statuses back to canonical codes', () => {
    expect(errorCodeForHttpStatus(400)).toBe(ErrorCode.VALIDATION_ERROR);
    expect(errorCodeForHttpStatus(422)).toBe(ErrorCode.BUSINESS_RULE_VIOLATION);
    expect(errorCodeForHttpStatus(418)).toBe(ErrorCode.INTERNAL_ERROR);
  });
});
