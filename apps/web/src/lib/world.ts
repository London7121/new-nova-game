import { REGION_SIZE, terrainFromCode, type RegionCoords, type Terrain } from '@afterworld/shared';

/** Map colors per terrain. Readable on both dark and light Telegram themes. */
export const TERRAIN_COLORS: Readonly<Record<Terrain, string>> = {
  WATER: '#2f6fb3',
  PLAINS: '#9cc46b',
  FOREST: '#3e7f3b',
  HILLS: '#a88b5a',
  MOUNTAIN: '#6e6e78',
  BARREN: '#bba37a',
  CRYSTAL: '#7fd8ea',
  RUINS: '#8a6a5e',
  STORM: '#6e5aa0',
};

/** Tile sizes in CSS pixels for the zoom steps. */
export const ZOOM_STEPS = [4, 7, 11, 16] as const;

export const regionKey = ({ x, y }: RegionCoords): string => `${x},${y}`;

/** The region containing a global tile coordinate (floor division, negatives included). */
export function regionOfTile(tileX: number, tileY: number): RegionCoords {
  return { x: Math.floor(tileX / REGION_SIZE), y: Math.floor(tileY / REGION_SIZE) };
}

/** Global tile coordinate of a region's top-left tile. */
export function regionOrigin({ x, y }: RegionCoords): { tileX: number; tileY: number } {
  return { tileX: x * REGION_SIZE, tileY: y * REGION_SIZE };
}

/**
 * Converts a point on screen to a global tile coordinate, given the camera
 * center (in tiles), the tile size and the viewport size.
 */
export function screenToTile(
  screenX: number,
  screenY: number,
  camera: { x: number; y: number },
  tilePx: number,
  viewport: { width: number; height: number },
): { tileX: number; tileY: number } {
  return {
    tileX: Math.floor(camera.x + (screenX - viewport.width / 2) / tilePx),
    tileY: Math.floor(camera.y + (screenY - viewport.height / 2) / tilePx),
  };
}

/** Decodes the compact terrain string into colors, row-major. Unknown codes are dark. */
export function terrainColors(terrain: string): string[] {
  return [...terrain].map((code) => {
    const t = terrainFromCode(code);
    return t ? TERRAIN_COLORS[t] : '#000000';
  });
}

/** Share of each terrain in a region, largest first: for the region info sheet. */
export function terrainBreakdown(terrain: string): Array<{ terrain: Terrain; percent: number }> {
  const counts = new Map<Terrain, number>();
  for (const code of terrain) {
    const t = terrainFromCode(code);
    if (t) counts.set(t, (counts.get(t) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([t, n]) => ({ terrain: t, percent: Math.round((n / terrain.length) * 100) }))
    .sort((a, b) => b.percent - a.percent);
}
