import { describe, expect, it } from 'vitest';

import { assertQuantity } from './index.js';

describe('assertQuantity', () => {
  it('accepts zero and positive integers', () => {
    expect(() => assertQuantity(0)).not.toThrow();
    expect(() => assertQuantity(1_000_000)).not.toThrow();
  });

  it.each([-1, 1.5, Number.NaN, Number.POSITIVE_INFINITY, 2 ** 53])('rejects %s', (value) => {
    expect(() => assertQuantity(value)).toThrow(RangeError);
  });
});
