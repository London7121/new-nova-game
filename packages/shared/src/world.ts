import { z } from 'zod';

import { BUILDING_STATUSES, buildingCodeSchema } from './economy.js';

/** Tiles per region side (product decision P3): a region is 32 × 32 tiles. */
export const REGION_SIZE = 32;
export const TILES_PER_REGION = REGION_SIZE * REGION_SIZE;

/** Region coordinates are integers in this range on both axes. */
export const MAX_REGION_COORDINATE = 1_000_000;

/** Largest map window, in regions around the center: (2r+1)² regions. */
export const MAP_MAX_RADIUS = 2;

/** Region archetypes from GDD §3. */
export const REGION_ARCHETYPES = [
  'VERDANT_BASIN',
  'IRON_REACH',
  'CRYSTAL_EXPANSE',
  'SILENT_RUINS',
  'STORMLANDS',
  'FRONTIER_WILDS',
] as const;
export type RegionArchetype = (typeof REGION_ARCHETYPES)[number];

/** Tile terrains. Each has a one-letter code used in compact map payloads. */
export const TERRAIN_CODES = {
  WATER: 'W',
  PLAINS: 'P',
  FOREST: 'F',
  HILLS: 'H',
  MOUNTAIN: 'M',
  BARREN: 'B',
  CRYSTAL: 'C',
  RUINS: 'R',
  STORM: 'S',
} as const;
export type Terrain = keyof typeof TERRAIN_CODES;
export const TERRAINS = Object.keys(TERRAIN_CODES) as Terrain[];
export type TerrainCode = (typeof TERRAIN_CODES)[Terrain];

const TERRAIN_BY_CODE = Object.fromEntries(
  Object.entries(TERRAIN_CODES).map(([terrain, code]) => [code, terrain]),
) as Record<TerrainCode, Terrain>;

export function terrainFromCode(code: string): Terrain | undefined {
  return TERRAIN_BY_CODE[code as TerrainCode];
}

/** Hazard levels per tile, 0 (safe) to 3 (dangerous). */
export const MAX_HAZARD_LEVEL = 3;

export const REGION_STATES = ['GENERATED', 'DISCOVERED', 'MODIFIED'] as const;
export type RegionState = (typeof REGION_STATES)[number];

/** Row-major tile index: `localY * REGION_SIZE + localX`. */
export function tileIndex(localX: number, localY: number): number {
  return localY * REGION_SIZE + localX;
}

export const regionCoordinateSchema = z.coerce
  .number()
  .int()
  .min(-MAX_REGION_COORDINATE)
  .max(MAX_REGION_COORDINATE);

export const regionParamsSchema = z.object({
  regionX: regionCoordinateSchema,
  regionY: regionCoordinateSchema,
});
export type RegionParams = z.infer<typeof regionParamsSchema>;

/** `GET /world/map?x=&y=&radius=`: the window of regions around (x, y). */
export const mapQuerySchema = z.object({
  x: regionCoordinateSchema.default(0),
  y: regionCoordinateSchema.default(0),
  radius: z.coerce.number().int().min(0).max(MAP_MAX_RADIUS).default(1),
});
export type MapQuery = z.infer<typeof mapQuerySchema>;

/**
 * A discovered region with its tiles in compact form: `terrain` holds one
 * terrain code per tile and `hazard` one digit per tile, both row-major.
 */
export const regionViewSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  archetype: z.enum(REGION_ARCHETYPES),
  state: z.enum(REGION_STATES),
  discoveredAt: z.iso.datetime().nullable(),
  terrain: z.string().length(TILES_PER_REGION),
  hazard: z
    .string()
    .regex(/^[0-3]+$/)
    .length(TILES_PER_REGION),
});
export type RegionView = z.infer<typeof regionViewSchema>;

export const regionCoordsSchema = z.object({ x: z.number().int(), y: z.number().int() });
export type RegionCoords = z.infer<typeof regionCoordsSchema>;

export const mapResponseSchema = z.object({
  center: regionCoordsSchema,
  radius: z.number().int(),
  regionSize: z.literal(REGION_SIZE),
  /** Discovered regions inside the window. */
  regions: z.array(regionViewSchema),
  /** Undiscovered regions inside the window that can be discovered now. */
  frontier: z.array(regionCoordsSchema),
  /** Starter claims inside the window; coordinates are global tiles. */
  claims: z.array(
    z.object({
      originX: z.number().int(),
      originY: z.number().int(),
      size: z.number().int().positive(),
      ownerName: z.string().nullable(),
      mine: z.boolean(),
    }),
  ),
  /** Standing buildings inside the window; coordinates are global tiles. */
  structures: z.array(
    z.object({
      x: z.number().int(),
      y: z.number().int(),
      code: buildingCodeSchema,
      status: z.enum(BUILDING_STATUSES),
      mine: z.boolean(),
    }),
  ),
});
export type MapResponse = z.infer<typeof mapResponseSchema>;

/** `GET /world`. The world seed is never exposed. */
export const worldSummarySchema = z.object({
  worldKey: z.string(),
  status: z.enum(['ACTIVE', 'MAINTENANCE']),
  generatorVersion: z.number().int(),
  regionSize: z.literal(REGION_SIZE),
  origin: regionCoordsSchema,
  discoveredRegions: z.number().int().nonnegative(),
});
export type WorldSummary = z.infer<typeof worldSummarySchema>;

/** `POST /world/regions/:regionX/:regionY/discover`. */
export const discoverResponseSchema = z.object({
  region: regionViewSchema,
  /** False when someone else had already discovered it; the call is then a no-op. */
  discoveredByYou: z.boolean(),
});
export type DiscoverResponse = z.infer<typeof discoverResponseSchema>;

/** `GET /world/history`: World Memory, newest first. */
export const historyQuerySchema = z.object({
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
});
export type HistoryQuery = z.infer<typeof historyQuerySchema>;

export const worldHistoryEntrySchema = z.object({
  id: z.uuid(),
  eventType: z.string(),
  actorName: z.string().nullable(),
  region: regionCoordsSchema.nullable(),
  payload: z.record(z.string(), z.unknown()),
  occurredAt: z.iso.datetime(),
});
export type WorldHistoryEntry = z.infer<typeof worldHistoryEntrySchema>;

export const worldHistoryResponseSchema = z.object({
  events: z.array(worldHistoryEntrySchema),
  nextCursor: z.uuid().nullable(),
});
export type WorldHistoryResponse = z.infer<typeof worldHistoryResponseSchema>;

/** The four orthogonal neighbours: discovery spreads only across shared edges. */
export function orthogonalNeighbours({ x, y }: RegionCoords): RegionCoords[] {
  return [
    { x, y: y - 1 },
    { x: x + 1, y },
    { x, y: y + 1 },
    { x: x - 1, y },
  ];
}
