import {
  MAX_HAZARD_LEVEL,
  REGION_SIZE,
  TERRAIN_CODES,
  TILES_PER_REGION,
  type RegionArchetype,
  type Terrain,
} from '@afterworld/shared';

import { createRng, fmix32, fnv1a32, hash2 } from './hash.js';
import { layeredNoise } from './noise.js';

/**
 * Stored on every generated region so generator updates never silently
 * regenerate land (GDD §3). Any change to the output of `generateRegion`
 * needs a new version; the golden test in generate.test.ts enforces this.
 */
export const GENERATOR_VERSION = 1 as const;

/** The world's starting region, always a habitable basin. */
export const ORIGIN = { x: 0, y: 0 } as const;

interface ArchetypeTemplate {
  /** Relative weight when picking a region's archetype. */
  weight: number;
  /** Elevation (0..255) below which a tile is water, at or above which it is hills / mountain. */
  water: number;
  hills: number;
  mountain: number;
  /** Lowland terrain from moisture (0..255) and a per-tile feature roll (0..255). */
  lowland(moisture: number, feature: number): Terrain;
  /** Base hazard for every tile of this archetype. */
  hazard: number;
}

/**
 * Initial tuning of the GDD §3 archetypes. Content data, not rules: changing
 * it changes generated land, so it requires a GENERATOR_VERSION bump.
 * Thresholds follow layeredNoise percentiles: about 78 = 12%, 128 = 50%,
 * 164 = 80%, 182 = 90% of tiles.
 */
export const ARCHETYPES: Readonly<Record<RegionArchetype, ArchetypeTemplate>> = {
  VERDANT_BASIN: {
    weight: 24,
    water: 80,
    hills: 166,
    mountain: 184,
    lowland: (m) => (m >= 145 ? 'FOREST' : 'PLAINS'),
    hazard: 0,
  },
  IRON_REACH: {
    weight: 18,
    water: 70,
    hills: 150,
    mountain: 170,
    lowland: (m) => (m >= 165 ? 'FOREST' : m < 111 ? 'BARREN' : 'PLAINS'),
    hazard: 1,
  },
  CRYSTAL_EXPANSE: {
    weight: 14,
    water: 74,
    hills: 164,
    mountain: 182,
    lowland: (m, f) => (m >= 150 || f < 24 ? 'CRYSTAL' : m < 105 ? 'BARREN' : 'PLAINS'),
    hazard: 1,
  },
  SILENT_RUINS: {
    weight: 12,
    water: 76,
    hills: 166,
    mountain: 184,
    lowland: (m, f) => (f < 40 ? 'RUINS' : m < 115 ? 'BARREN' : 'PLAINS'),
    hazard: 2,
  },
  STORMLANDS: {
    weight: 12,
    water: 72,
    hills: 158,
    mountain: 178,
    lowland: (m) => (m >= 135 ? 'STORM' : 'BARREN'),
    hazard: 2,
  },
  FRONTIER_WILDS: {
    weight: 20,
    water: 78,
    hills: 160,
    mountain: 180,
    lowland: (m) => (m >= 140 ? 'FOREST' : m < 105 ? 'BARREN' : 'PLAINS'),
    hazard: 2,
  },
};

const TERRAIN_HAZARD: Readonly<Partial<Record<Terrain, number>>> = {
  WATER: -1,
  MOUNTAIN: 1,
  STORM: 1,
  RUINS: 1,
};

const ARCHETYPE_ORDER = Object.keys(ARCHETYPES) as RegionArchetype[];
const TOTAL_WEIGHT = ARCHETYPE_ORDER.reduce((sum, a) => sum + ARCHETYPES[a].weight, 0);

export interface GenerateRegionInput {
  worldSeed: string;
  regionX: number;
  regionY: number;
  generatorVersion?: number;
}

export interface GeneratedRegion {
  regionX: number;
  regionY: number;
  /** Derived from world seed, coordinates and generator version (GDD §3). */
  seed: string;
  archetype: RegionArchetype;
  generatorVersion: number;
  /** Row-major, `TILES_PER_REGION` entries each (index = localY * REGION_SIZE + localX). */
  terrain: Terrain[];
  elevation: number[];
  hazard: number[];
}

const hex8 = (n: number): string => n.toString(16).padStart(8, '0');

/** Region seed = hash(world seed, region x, region y, generator version). */
export function regionSeed(worldSeed: string, x: number, y: number, version: number): string {
  const base = fnv1a32(`${worldSeed}|${x}|${y}|v${version}`);
  const second = fmix32(base ^ fnv1a32(`${version}|${y}|${x}|${worldSeed}`));
  return `v${version}-${hex8(base)}${hex8(second)}`;
}

function pickArchetype(seed: string, x: number, y: number): RegionArchetype {
  if (x === ORIGIN.x && y === ORIGIN.y) return 'VERDANT_BASIN';
  let roll = createRng(fnv1a32(seed)).int(TOTAL_WEIGHT);
  for (const archetype of ARCHETYPE_ORDER) {
    roll -= ARCHETYPES[archetype].weight;
    if (roll < 0) return archetype;
  }
  return 'FRONTIER_WILDS';
}

/**
 * Generates one region. Pure and deterministic: the same input always returns
 * the same output, whatever else was generated before (GDD §3).
 */
export function generateRegion(input: GenerateRegionInput): GeneratedRegion {
  const version = input.generatorVersion ?? GENERATOR_VERSION;
  if (version !== GENERATOR_VERSION) {
    throw new RangeError(`Unsupported generator version ${version}`);
  }
  const { worldSeed, regionX, regionY } = input;
  if (!Number.isSafeInteger(regionX) || !Number.isSafeInteger(regionY)) {
    throw new RangeError('Region coordinates must be integers');
  }

  const seed = regionSeed(worldSeed, regionX, regionY, version);
  const archetype = pickArchetype(seed, regionX, regionY);
  const template = ARCHETYPES[archetype];

  // Elevation and moisture come from the world seed and global tile position,
  // so terrain continues smoothly across region borders.
  const worldHash = fnv1a32(worldSeed);
  const elevationSeed = fmix32(worldHash ^ 0x1b873593);
  const moistureSeed = fmix32(worldHash ^ 0xcc9e2d51);
  const featureSeed = fnv1a32(seed);

  const terrain: Terrain[] = new Array<Terrain>(TILES_PER_REGION);
  const elevation: number[] = new Array<number>(TILES_PER_REGION);
  const hazard: number[] = new Array<number>(TILES_PER_REGION);

  for (let localY = 0; localY < REGION_SIZE; localY += 1) {
    for (let localX = 0; localX < REGION_SIZE; localX += 1) {
      const gx = regionX * REGION_SIZE + localX;
      const gy = regionY * REGION_SIZE + localY;
      const e = layeredNoise(elevationSeed, gx, gy);
      const m = layeredNoise(moistureSeed, gx, gy);
      const feature = hash2(featureSeed, localX, localY) & 255;

      let t: Terrain;
      if (e < template.water) t = 'WATER';
      else if (e >= template.mountain) t = 'MOUNTAIN';
      else if (e >= template.hills) t = 'HILLS';
      else t = template.lowland(m, feature);

      const i = localY * REGION_SIZE + localX;
      terrain[i] = t;
      elevation[i] = e;
      hazard[i] = Math.min(
        MAX_HAZARD_LEVEL,
        Math.max(0, template.hazard + (TERRAIN_HAZARD[t] ?? 0)),
      );
    }
  }

  return {
    regionX,
    regionY,
    seed,
    archetype,
    generatorVersion: version,
    terrain,
    elevation,
    hazard,
  };
}

/** Compact form used by the API: one terrain code per tile. */
export function encodeTerrain(terrain: readonly Terrain[]): string {
  return terrain.map((t) => TERRAIN_CODES[t]).join('');
}

/** Compact form used by the API: one hazard digit per tile. */
export function encodeHazard(hazard: readonly number[]): string {
  return hazard.join('');
}
