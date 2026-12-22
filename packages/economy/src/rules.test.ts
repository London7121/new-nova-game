import { describe, expect, it } from 'vitest';

import { BUILDING_CODES } from '@afterworld/shared';

import { accrue, settleProduction } from './production.js';
import {
  BUILDING_RULES,
  cancelRefund,
  ECONOMY_RULES,
  missingFor,
  regenerateReserve,
  storageCap,
} from './rules.js';

const T0 = new Date('2027-01-01T00:00:00Z');
const at = (ms: number) => new Date(T0.getTime() + ms);
const HOUR = 3_600_000;

describe('building rules', () => {
  it('has one rule per building code, with no cyclic or unknown requirements', () => {
    expect(Object.keys(BUILDING_RULES).sort()).toEqual([...BUILDING_CODES].sort());
    for (const rule of Object.values(BUILDING_RULES)) {
      for (const required of rule.requires) {
        expect(BUILDING_RULES[required].requires).not.toContain(rule.code);
      }
    }
  });

  it('refunds half of a cost, rounded down, and never more than paid', () => {
    expect(cancelRefund({ MATTER: 120, ENERGY: 21 })).toEqual({ MATTER: 60, ENERGY: 10 });
    expect(cancelRefund({ MATTER: 1 })).toEqual({});
  });

  it('reports what is missing to pay a cost', () => {
    expect(missingFor({ MATTER: 120, ENERGY: 20 }, { MATTER: 100, ENERGY: 50 })).toEqual({
      MATTER: 20,
    });
    expect(missingFor({ MATTER: 50 }, { MATTER: 50 })).toEqual({});
  });

  it('grows storage with depots', () => {
    expect(storageCap(0)).toBe(500);
    expect(storageCap(2 * BUILDING_RULES.DEPOT.storageBonus)).toBe(1500);
  });
});

describe('deposit regeneration', () => {
  it('adds one unit per whole minute and keeps the rest of the minute', () => {
    const r = regenerateReserve(40, T0, at(150_000));
    expect(r.reserve).toBe(42);
    expect(r.updatedAt).toEqual(at(120_000));
  });

  it('stops at the reserve maximum', () => {
    expect(regenerateReserve(95, T0, at(HOUR)).reserve).toBe(ECONOMY_RULES.gather.reserveMax);
  });
});

describe('production', () => {
  it('accrues fractions exactly across many small settlements', () => {
    let carry = 0;
    let units = 0;
    for (let i = 0; i < 60; i += 1) {
      const r = accrue(carry, 6, 60_000);
      carry = r.carryMilli;
      units += r.units;
    }
    expect(units).toBe(6);
    expect(carry).toBe(0);
  });

  it('pays a generator per hour and stops at the offline cap', () => {
    const result = settleProduction({
      now: at(24 * HOUR),
      buildings: [{ id: 'g', code: 'FLUX_GENERATOR', lastProcessedAt: T0, carry: {} }],
      balances: {},
      storageCap: 10_000,
    });
    expect(result.deltas).toEqual({ ENERGY: 6 * 8 });
  });

  it('runs an extractor on energy and produces matter', () => {
    const result = settleProduction({
      now: at(HOUR),
      buildings: [{ id: 'x', code: 'MATTER_EXTRACTOR', lastProcessedAt: T0, carry: {} }],
      balances: { ENERGY: 10 },
      storageCap: 500,
    });
    expect(result.deltas).toEqual({ MATTER: 12, ENERGY: -2 });
    expect(result.buildings[0]?.efficiencyBasisPoints).toBe(10_000);
  });

  it('slows an extractor down in proportion to missing energy', () => {
    const result = settleProduction({
      now: at(2 * HOUR),
      buildings: [{ id: 'x', code: 'MATTER_EXTRACTOR', lastProcessedAt: T0, carry: {} }],
      balances: { ENERGY: 2 },
      storageCap: 500,
    });
    expect(result.buildings[0]?.efficiencyBasisPoints).toBe(5_000);
    expect(result.deltas).toEqual({ MATTER: 12, ENERGY: -2 });
  });

  it('feeds consumers with energy produced in the same window', () => {
    const result = settleProduction({
      now: at(HOUR),
      buildings: [
        { id: 'b-extractor', code: 'MATTER_EXTRACTOR', lastProcessedAt: T0, carry: {} },
        { id: 'a-generator', code: 'FLUX_GENERATOR', lastProcessedAt: T0, carry: {} },
      ],
      balances: {},
      storageCap: 500,
    });
    expect(result.deltas).toEqual({ ENERGY: 4, MATTER: 12 });
  });

  it('never stores past the cap and never removes stock above it', () => {
    const capped = settleProduction({
      now: at(8 * HOUR),
      buildings: [{ id: 'g', code: 'FLUX_GENERATOR', lastProcessedAt: T0, carry: {} }],
      balances: { ENERGY: 490 },
      storageCap: 500,
    });
    expect(capped.deltas).toEqual({ ENERGY: 10 });

    const above = settleProduction({
      now: at(HOUR),
      buildings: [{ id: 'g', code: 'FLUX_GENERATOR', lastProcessedAt: T0, carry: {} }],
      balances: { ENERGY: 900 },
      storageCap: 500,
    });
    expect(above.deltas).toEqual({});
  });
});
