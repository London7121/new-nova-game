import { describe, expect, it } from 'vitest';

import {
  regionOfTile,
  regionOrigin,
  screenToTile,
  terrainBreakdown,
  terrainColors,
  TERRAIN_COLORS,
} from './world.js';

describe('map geometry', () => {
  it('finds the region of a tile, including negative coordinates', () => {
    expect(regionOfTile(0, 0)).toEqual({ x: 0, y: 0 });
    expect(regionOfTile(31, 31)).toEqual({ x: 0, y: 0 });
    expect(regionOfTile(32, -1)).toEqual({ x: 1, y: -1 });
    expect(regionOfTile(-32, -33)).toEqual({ x: -1, y: -2 });
  });

  it('places region origins on the global tile grid', () => {
    expect(regionOrigin({ x: -1, y: 2 })).toEqual({ tileX: -32, tileY: 64 });
  });

  it('maps screen points to tiles around the camera', () => {
    const viewport = { width: 200, height: 100 };
    expect(screenToTile(100, 50, { x: 16, y: 16 }, 10, viewport)).toEqual({ tileX: 16, tileY: 16 });
    expect(screenToTile(0, 0, { x: 16, y: 16 }, 10, viewport)).toEqual({ tileX: 6, tileY: 11 });
  });
});

describe('terrain decoding', () => {
  it('turns codes into colors and summarizes shares', () => {
    expect(terrainColors('WP')).toEqual([TERRAIN_COLORS.WATER, TERRAIN_COLORS.PLAINS]);
    expect(terrainBreakdown('WWWP')).toEqual([
      { terrain: 'WATER', percent: 75 },
      { terrain: 'PLAINS', percent: 25 },
    ]);
  });
});
