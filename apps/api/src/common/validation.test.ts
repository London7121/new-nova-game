import { describe, expect, it } from 'vitest';
import { z } from 'zod';

import { ApiException } from './api.exception.js';
import { createValidationPipe } from './validation.js';

describe('createValidationPipe', () => {
  const schema = z.object({ name: z.string().min(1), amount: z.number().int().positive() });
  const pipe = createValidationPipe();

  it('returns the parsed value when valid', async () => {
    await expect(
      pipe.transform({ name: 'Beacon', amount: 3 }, { type: 'body', schema }),
    ).resolves.toEqual({ name: 'Beacon', amount: 3 });
  });

  it('throws VALIDATION_ERROR with per-field issues when invalid', async () => {
    const error = await pipe
      .transform({ name: '', amount: -1 }, { type: 'body', schema })
      .catch((e: unknown) => e);

    expect(error).toBeInstanceOf(ApiException);
    const apiError = error as ApiException;
    expect(apiError.code).toBe('VALIDATION_ERROR');
    expect(apiError.getStatus()).toBe(400);
    const issues = (apiError.details['issues'] ?? []) as { path: string }[];
    expect(issues.map((issue) => issue.path).sort()).toEqual(['amount', 'name']);
  });

  it('skips parameters without a schema', async () => {
    await expect(pipe.transform('raw', { type: 'query' })).resolves.toBe('raw');
  });
});
