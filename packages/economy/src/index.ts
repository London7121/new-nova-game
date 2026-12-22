/**
 * Pure resource rules. All quantities are integers (never floating point, GDD §14).
 * Production and cost rules are added in Sprint 3.
 */
export const ECONOMY_RULES_VERSION = 1 as const;

/** Throws unless `value` is a safe, non-negative integer resource quantity. */
export function assertQuantity(value: number): void {
  if (!Number.isSafeInteger(value) || value < 0) {
    throw new RangeError(`Invalid resource quantity: ${value}`);
  }
}
