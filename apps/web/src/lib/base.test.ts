import { describe, expect, it } from 'vitest';

import type { HomeResponse } from '@afterworld/shared';

import { canAfford, formatAmounts, formatCountdown, nextDueAt, progress } from './base.js';

describe('base helpers', () => {
  it('formats countdowns', () => {
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(65_000)).toBe('1:05');
    expect(formatCountdown(3_661_000)).toBe('1:01:01');
    expect(formatCountdown(-5)).toBe('0:00');
  });

  it('checks costs and formats amounts', () => {
    const balances = { MATTER: 100, ENERGY: 10, CRYSTAL: 0, DATA: 0, RELIC: 0 };
    expect(canAfford({ MATTER: 100 }, balances)).toBe(true);
    expect(canAfford({ MATTER: 50, ENERGY: 20 }, balances)).toBe(false);
    expect(formatAmounts({ MATTER: 120, ENERGY: 20 })).toBe('120 M + 20 E');
  });

  it('finds the next job due and the share done', () => {
    const home = {
      buildings: [{ completesAt: '2027-01-01T00:10:00.000Z' }, { completesAt: null }],
      gatherJob: { dueAt: '2027-01-01T00:00:30.000Z' },
    } as unknown as HomeResponse;
    expect(nextDueAt(home)).toBe(Date.parse('2027-01-01T00:00:30.000Z'));
    expect(
      progress(
        '2027-01-01T00:00:00.000Z',
        '2027-01-01T00:01:00.000Z',
        Date.parse('2027-01-01T00:00:15.000Z'),
      ),
    ).toBe(0.25);
  });
});
