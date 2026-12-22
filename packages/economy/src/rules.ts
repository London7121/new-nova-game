import type {
  BuildingCategory,
  BuildingCode,
  ResourceAmounts,
  ResourceCode,
} from '@afterworld/shared';

/**
 * Economy rules v1: product decision P8 (docs/DECISIONS.md). Every number the
 * game uses lives here, so balance changes are one reviewed diff.
 */
export const ECONOMY_RULES_VERSION = 1 as const;

export interface BuildingRule {
  code: BuildingCode;
  category: BuildingCategory;
  tier: number;
  cost: ResourceAmounts;
  constructionSeconds: number;
  durabilityMax: number;
  producesPerHour: ResourceAmounts;
  consumesPerHour: ResourceAmounts;
  /** Added to the storage cap of every resource while active. */
  storageBonus: number;
  /** Building codes the owner must already have active. */
  requires: BuildingCode[];
  maxPerPlayer: number | null;
  /** Creation XP awarded when construction completes. */
  xp: number;
}

export const BUILDING_RULES: Readonly<Record<BuildingCode, BuildingRule>> = {
  WAYFINDER_BEACON: {
    code: 'WAYFINDER_BEACON',
    category: 'LANDMARK',
    tier: 1,
    cost: { MATTER: 50 },
    constructionSeconds: 60,
    durabilityMax: 500,
    producesPerHour: {},
    consumesPerHour: {},
    storageBonus: 0,
    requires: [],
    maxPerPlayer: 1,
    xp: 50,
  },
  FLUX_GENERATOR: {
    code: 'FLUX_GENERATOR',
    category: 'ENERGY',
    tier: 1,
    cost: { MATTER: 80 },
    constructionSeconds: 300,
    durabilityMax: 400,
    producesPerHour: { ENERGY: 6 },
    consumesPerHour: {},
    storageBonus: 0,
    requires: [],
    maxPerPlayer: null,
    xp: 25,
  },
  DEPOT: {
    code: 'DEPOT',
    category: 'UTILITY',
    tier: 1,
    cost: { MATTER: 100 },
    constructionSeconds: 300,
    durabilityMax: 600,
    producesPerHour: {},
    consumesPerHour: {},
    storageBonus: 500,
    requires: [],
    maxPerPlayer: null,
    xp: 25,
  },
  MATTER_EXTRACTOR: {
    code: 'MATTER_EXTRACTOR',
    category: 'INDUSTRY',
    tier: 1,
    cost: { MATTER: 120, ENERGY: 20 },
    constructionSeconds: 600,
    durabilityMax: 400,
    producesPerHour: { MATTER: 12 },
    consumesPerHour: { ENERGY: 2 },
    storageBonus: 0,
    requires: ['FLUX_GENERATOR', 'DEPOT'],
    maxPerPlayer: null,
    xp: 25,
  },
};

export const ECONOMY_RULES = {
  version: ECONOMY_RULES_VERSION,
  starterGrant: { MATTER: 100, ENERGY: 50 } satisfies ResourceAmounts,
  baseStorage: 500,
  /** Production further back than this is not paid out (offline cap). */
  offlineCapSeconds: 8 * 3600,
  gather: {
    resource: 'MATTER' as ResourceCode,
    seconds: 30,
    amount: 20,
    reserveMax: 100,
    regenPerMinute: 1,
  },
  cancelRefundBasisPoints: 5_000,
  discovery: { cost: { ENERGY: 5 } satisfies ResourceAmounts, xp: 10 },
} as const;

/** Storage cap per resource for a given number of active storage bonuses. */
export function storageCap(activeStorageBonus: number): number {
  return ECONOMY_RULES.baseStorage + activeStorageBonus;
}

/** Refund for cancelling construction: rounded down, so cancelling never profits. */
export function cancelRefund(cost: ResourceAmounts): ResourceAmounts {
  const refund: ResourceAmounts = {};
  for (const [code, amount] of Object.entries(cost) as [ResourceCode, number][]) {
    const back = Math.floor((amount * ECONOMY_RULES.cancelRefundBasisPoints) / 10_000);
    if (back > 0) refund[code] = back;
  }
  return refund;
}

/** What is missing from `balances` to pay `cost`; empty when affordable. */
export function missingFor(
  cost: ResourceAmounts,
  balances: Partial<Record<ResourceCode, number>>,
): ResourceAmounts {
  const missing: ResourceAmounts = {};
  for (const [code, amount] of Object.entries(cost) as [ResourceCode, number][]) {
    const short = amount - (balances[code] ?? 0);
    if (short > 0) missing[code] = short;
  }
  return missing;
}

/**
 * Deposit reserve after regeneration. Only whole minutes count; the returned
 * `updatedAt` keeps the unspent part of a minute for next time.
 */
export function regenerateReserve(
  reserve: number,
  updatedAt: Date,
  now: Date,
): { reserve: number; updatedAt: Date } {
  const { reserveMax, regenPerMinute } = ECONOMY_RULES.gather;
  if (reserve >= reserveMax) return { reserve, updatedAt: now };
  const minutes = Math.floor((now.getTime() - updatedAt.getTime()) / 60_000);
  if (minutes <= 0) return { reserve, updatedAt };
  const next = Math.min(reserveMax, reserve + minutes * regenPerMinute);
  return {
    reserve: next,
    updatedAt: next >= reserveMax ? now : new Date(updatedAt.getTime() + minutes * 60_000),
  };
}
