import type { BuildingCode, ResourceCode } from '@afterworld/shared';

import { BUILDING_RULES, ECONOMY_RULES } from './rules.js';

const MS_PER_HOUR = 3_600_000;

/** Fractions of a unit (in thousandths) carried between settlements, per resource. */
export type Carry = Partial<Record<ResourceCode, number>>;

export interface ProducingBuilding {
  id: string;
  code: BuildingCode;
  lastProcessedAt: Date;
  carry: Carry;
}

export interface SettleInput {
  now: Date;
  buildings: ProducingBuilding[];
  balances: Partial<Record<ResourceCode, number>>;
  storageCap: number;
}

export interface SettledBuilding {
  id: string;
  lastProcessedAt: Date;
  carry: Carry;
  efficiencyBasisPoints: number;
}

export interface SettleResult {
  /** Signed change per resource after storage caps; zero entries omitted. */
  deltas: Partial<Record<ResourceCode, number>>;
  buildings: SettledBuilding[];
}

/**
 * Accrues `ratePerHour` over `elapsedMs` on top of `carryMilli`, in integers.
 * Returns whole units and the thousandths left over.
 */
export function accrue(
  carryMilli: number,
  ratePerHour: number,
  elapsedMs: number,
): { units: number; carryMilli: number } {
  const total = carryMilli + Math.floor((ratePerHour * elapsedMs) / (MS_PER_HOUR / 1000));
  return { units: Math.floor(total / 1000), carryMilli: total % 1000 };
}

/**
 * Pays out production for one owner from each building's `lastProcessedAt` to
 * `now` (GDD §9: elapsed time, not per-minute rows), capped at the offline
 * limit. Producers run first; consumers then run at the share of their input
 * that is available, and produce in the same proportion. Gains stop at the
 * storage cap. Pure and deterministic.
 */
export function settleProduction(input: SettleInput): SettleResult {
  const { now, storageCap } = input;
  const earliest = now.getTime() - ECONOMY_RULES.offlineCapSeconds * 1000;
  const available: Partial<Record<ResourceCode, number>> = { ...input.balances };
  const gained: Partial<Record<ResourceCode, number>> = {};
  const spent: Partial<Record<ResourceCode, number>> = {};
  const settled: SettledBuilding[] = [];

  const ordered = [...input.buildings].sort((a, b) => {
    const aConsumes = Object.keys(BUILDING_RULES[a.code].consumesPerHour).length > 0 ? 1 : 0;
    const bConsumes = Object.keys(BUILDING_RULES[b.code].consumesPerHour).length > 0 ? 1 : 0;
    return aConsumes - bConsumes || a.id.localeCompare(b.id);
  });

  for (const building of ordered) {
    const rule = BUILDING_RULES[building.code];
    const start = Math.max(building.lastProcessedAt.getTime(), earliest);
    const elapsed = Math.max(0, now.getTime() - start);
    const carry: Carry = { ...building.carry };

    // Inputs first: how much of the window can this building run for?
    let efficiencyBp = 10_000;
    const needs: [ResourceCode, number, number][] = [];
    for (const [code, rate] of Object.entries(rule.consumesPerHour) as [ResourceCode, number][]) {
      const { units, carryMilli } = accrue(carry[code] ?? 0, rate, elapsed);
      needs.push([code, units, carryMilli]);
      const have = available[code] ?? 0;
      if (units > have) efficiencyBp = Math.min(efficiencyBp, Math.floor((have * 10_000) / units));
    }
    const runMs = Math.floor((elapsed * efficiencyBp) / 10_000);
    for (const [code, units, carryMilli] of needs) {
      const used =
        efficiencyBp === 10_000
          ? units
          : accrue(carry[code] ?? 0, rule.consumesPerHour[code] ?? 0, runMs).units;
      const take = Math.min(used, available[code] ?? 0);
      available[code] = (available[code] ?? 0) - take;
      spent[code] = (spent[code] ?? 0) + take;
      carry[code] = efficiencyBp === 10_000 ? carryMilli : 0;
    }

    for (const [code, rate] of Object.entries(rule.producesPerHour) as [ResourceCode, number][]) {
      const { units, carryMilli } = accrue(carry[code] ?? 0, rate, runMs);
      available[code] = (available[code] ?? 0) + units;
      gained[code] = (gained[code] ?? 0) + units;
      carry[code] = carryMilli;
    }

    settled.push({
      id: building.id,
      lastProcessedAt: now,
      carry,
      efficiencyBasisPoints: Object.keys(rule.consumesPerHour).length > 0 ? efficiencyBp : 10_000,
    });
  }

  const deltas: Partial<Record<ResourceCode, number>> = {};
  const codes = new Set([...Object.keys(gained), ...Object.keys(spent)] as ResourceCode[]);
  for (const code of codes) {
    const before = input.balances[code] ?? 0;
    let after = before + (gained[code] ?? 0) - (spent[code] ?? 0);
    // Storage stops gains, never takes away what is already stored.
    if (after > before) after = Math.min(after, Math.max(before, storageCap));
    if (after !== before) deltas[code] = after - before;
  }
  return { deltas, buildings: settled };
}
