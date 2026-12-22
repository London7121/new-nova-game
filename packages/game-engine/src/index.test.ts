import { describe, expect, it } from 'vitest';

import { REGION_SIZE, TILES_PER_REGION, tileIndex } from '@afterworld/shared';

import {
  CLAIM_GAP,
  CLAIM_SIZE,
  levelBounds,
  levelForXp,
  slotDeposit,
  slotIsSuitable,
  slotOrigin,
  slotsByDistance,
  slotTiles,
  SLOTS_PER_REGION,
} from './index.js';

describe('levels', () => {
  it.each([
    [0, 1],
    [99, 1],
    [100, 2],
    [699, 3],
    [700, 4],
    [6000, 7],
    [1_000_000, 7],
  ])('%i XP is level %i', (xp, level) => {
    expect(levelForXp(xp)).toBe(level);
  });

  it('knows the XP range of a level', () => {
    expect(levelBounds(1)).toEqual({ startXp: 0, nextXp: 100 });
    expect(levelBounds(7)).toEqual({ startXp: 6000, nextXp: null });
  });
});

describe('claim slots', () => {
  it('keeps every slot inside the region with the gap to its neighbours', () => {
    for (let slot = 0; slot < SLOTS_PER_REGION; slot += 1) {
      for (const { localX, localY } of slotTiles(slot)) {
        expect(localX).toBeGreaterThanOrEqual(0);
        expect(localX).toBeLessThan(REGION_SIZE);
        expect(localY).toBeLessThan(REGION_SIZE);
      }
    }
    expect(slotOrigin(1).localX - (slotOrigin(0).localX + CLAIM_SIZE)).toBe(CLAIM_GAP);
    // Across a region border: tiles 30, 31 and the next region's 0 stay free.
    expect(REGION_SIZE + slotOrigin(0).localX - (slotOrigin(3).localX + CLAIM_SIZE)).toBe(
      CLAIM_GAP,
    );
  });

  it('puts the deposit in the middle', () => {
    expect(slotDeposit(0)).toEqual({ localX: 3, localY: 3 });
  });

  it('rejects slots with water, mountains or hazard above 1', () => {
    const plains = 'P'.repeat(TILES_PER_REGION);
    const safe = '0'.repeat(TILES_PER_REGION);
    expect(slotIsSuitable(0, plains, safe)).toBe(true);
    const i = tileIndex(2, 2);
    const withWater = plains.slice(0, i) + 'W' + plains.slice(i + 1);
    expect(slotIsSuitable(0, withWater, safe)).toBe(false);
    expect(slotIsSuitable(1, withWater, safe)).toBe(true);
    const risky = safe.slice(0, i) + '2' + safe.slice(i + 1);
    expect(slotIsSuitable(0, plains, risky)).toBe(false);
  });

  it('orders the origin region slots from the centre outwards', () => {
    const order = slotsByDistance(0, 0);
    expect(order).toHaveLength(SLOTS_PER_REGION);
    expect([5, 6, 9, 10]).toContain(order[0]);
    expect([0, 3, 12, 15]).toContain(order.at(-1));
  });
});
