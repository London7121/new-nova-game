import { describe, expect, it } from 'vitest';

import { REGION_ARCHETYPES, REGION_SIZE, TERRAINS, TILES_PER_REGION } from '@afterworld/shared';

import {
  encodeHazard,
  encodeTerrain,
  generateRegion,
  GENERATOR_VERSION,
  regionSeed,
} from './generate.js';
import { fnv1a32 } from './hash.js';

const WORLD = 'test-world-seed';

function fingerprint(x: number, y: number, worldSeed = WORLD): string {
  const r = generateRegion({ worldSeed, regionX: x, regionY: y });
  return `${r.seed}|${r.archetype}|${encodeTerrain(r.terrain)}|${r.elevation.join(',')}|${encodeHazard(r.hazard)}`;
}

describe('generateRegion', () => {
  it('is deterministic: the same input gives identical output', () => {
    expect(fingerprint(3, -7)).toBe(fingerprint(3, -7));
  });

  it('does not depend on what was generated before', () => {
    const alone = fingerprint(5, 5);
    for (let i = -3; i <= 3; i += 1) fingerprint(i, i * 2);
    expect(fingerprint(5, 5)).toBe(alone);
  });

  it('gives different land for different coordinates and worlds', () => {
    expect(fingerprint(1, 0)).not.toBe(fingerprint(0, 1));
    expect(fingerprint(2, 2, 'world-a')).not.toBe(fingerprint(2, 2, 'world-b'));
  });

  it('produces a full, valid grid', () => {
    const r = generateRegion({ worldSeed: WORLD, regionX: -4, regionY: 9 });
    expect(r.terrain).toHaveLength(TILES_PER_REGION);
    expect(r.elevation).toHaveLength(TILES_PER_REGION);
    expect(r.hazard).toHaveLength(TILES_PER_REGION);
    expect(r.terrain.every((t) => TERRAINS.includes(t))).toBe(true);
    expect(r.elevation.every((e) => Number.isInteger(e) && e >= 0 && e <= 255)).toBe(true);
    expect(r.hazard.every((h) => Number.isInteger(h) && h >= 0 && h <= 3)).toBe(true);
    expect(r.generatorVersion).toBe(GENERATOR_VERSION);
  });

  it('keeps elevation continuous across region borders', () => {
    const left = generateRegion({ worldSeed: WORLD, regionX: 0, regionY: 0 });
    const right = generateRegion({ worldSeed: WORLD, regionX: 1, regionY: 0 });
    const below = generateRegion({ worldSeed: WORLD, regionX: 0, regionY: 1 });
    const last = REGION_SIZE - 1;
    for (let i = 0; i < REGION_SIZE; i += 1) {
      const eastEdge = left.elevation[i * REGION_SIZE + last] ?? 0;
      const westEdge = right.elevation[i * REGION_SIZE] ?? 0;
      expect(Math.abs(eastEdge - westEdge)).toBeLessThan(40);
      const southEdge = left.elevation[last * REGION_SIZE + i] ?? 0;
      const northEdge = below.elevation[i] ?? 0;
      expect(Math.abs(southEdge - northEdge)).toBeLessThan(40);
    }
  });

  it('makes the origin a Verdant Basin with mostly safe ground', () => {
    const origin = generateRegion({ worldSeed: WORLD, regionX: 0, regionY: 0 });
    expect(origin.archetype).toBe('VERDANT_BASIN');
    const buildable = origin.terrain.filter((t) => t === 'PLAINS' || t === 'FOREST').length;
    expect(buildable / TILES_PER_REGION).toBeGreaterThan(0.3);
  });

  it('uses every archetype across a wide area', () => {
    const seen = new Set<string>();
    for (let x = -6; x <= 6; x += 1) {
      for (let y = -6; y <= 6; y += 1)
        seen.add(generateRegion({ worldSeed: WORLD, regionX: x, regionY: y }).archetype);
    }
    expect([...seen].sort()).toEqual([...REGION_ARCHETYPES].sort());
  });

  it('handles extreme and negative coordinates', () => {
    expect(() =>
      generateRegion({ worldSeed: WORLD, regionX: -1_000_000, regionY: 1_000_000 }),
    ).not.toThrow();
    expect(() => generateRegion({ worldSeed: WORLD, regionX: 0.5, regionY: 0 })).toThrow(
      RangeError,
    );
  });

  it('refuses generator versions it does not implement', () => {
    expect(() =>
      generateRegion({ worldSeed: WORLD, regionX: 0, regionY: 0, generatorVersion: 2 }),
    ).toThrow(RangeError);
  });

  it('derives the region seed from world seed, coordinates and version', () => {
    expect(regionSeed(WORLD, 1, 2, 1)).toMatch(/^v1-[0-9a-f]{16}$/);
    expect(regionSeed(WORLD, 1, 2, 1)).not.toBe(regionSeed(WORLD, 2, 1, 1));
    expect(regionSeed(WORLD, 1, 2, 1)).not.toBe(regionSeed(WORLD, 1, 2, 2));
  });

  /**
   * Golden output of generator v1. If this fails, the generator's output
   * changed: existing worlds would get different land for new regions next to
   * old ones. Bump GENERATOR_VERSION (and keep v1 working) instead of updating
   * these values.
   */
  it('matches the golden output of generator v1', () => {
    const golden = [
      [0, 0],
      [1, -1],
      [-5, 12],
      [250, -999],
    ].map(([x, y]) => fnv1a32(fingerprint(x ?? 0, y ?? 0, 'golden-world')).toString(16));
    expect(golden).toEqual(GOLDEN_V1);
  });
});

const GOLDEN_V1: string[] = ['3eaa399c', '2ed23a21', '7833f5de', '21180da0'];
