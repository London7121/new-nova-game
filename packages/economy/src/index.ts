/**
 * Pure resource rules. All quantities are integers (never floating point, GDD §14).
 */
export * from './production.js';
export * from './rules.js';

/** Throws unless `value` is a safe, non-negative integer resource quantity. */
export function assertQuantity(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Invalid resource quantity: ${value}`);
  }
}
