/**
 * Pure, deterministic domain rules. No I/O, no framework imports.
 * Battle resolution and permission rules are added in their sprints (GDD §20).
 */
export const RULESET_VERSION = 1 as const;

export * from './claims.js';
export * from './progression.js';
