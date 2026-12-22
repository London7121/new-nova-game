import { Prisma } from '../generated/prisma/client.js';

export type Db = Prisma.TransactionClient;

/** True when a write failed on a unique constraint, optionally on a given column. */
export function isUniqueViolation(error: unknown, column?: string): boolean {
  if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') {
    return false;
  }
  if (!column) return true;
  // The driver adapter reports the constraint fields in meta; fall back to the message.
  const haystack = JSON.stringify(error.meta ?? {}) + error.message;
  return haystack.includes(column);
}
