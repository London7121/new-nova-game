import { hash2 } from './hash.js';

/** Floor division and modulo that work for negative coordinates. */
const floorDiv = (a: number, b: number): number => Math.floor(a / b);
const mod = (a: number, b: number): number => ((a % b) + b) % b;

/** Smoothstep weight for offset t in [0, cell): 0..256 as an integer. */
function smoothWeight(t: number, cell: number): number {
  // 256 * (3t² / c² - 2t³ / c³), computed exactly in integers.
  const c3 = cell * cell * cell;
  return Math.trunc((256 * (3 * t * t * cell - 2 * t * t * t)) / c3);
}

/**
 * Integer value noise at global tile coordinates: 0..255. Lattice values come
 * from the seed and the lattice point only, so noise is seamless across region
 * borders and independent of which region is generated first.
 */
export function valueNoise(seed: number, gx: number, gy: number, cell: number): number {
  const cx = floorDiv(gx, cell);
  const cy = floorDiv(gy, cell);
  const wx = smoothWeight(mod(gx, cell), cell);
  const wy = smoothWeight(mod(gy, cell), cell);

  const v00 = hash2(seed, cx, cy) & 255;
  const v10 = hash2(seed, cx + 1, cy) & 255;
  const v01 = hash2(seed, cx, cy + 1) & 255;
  const v11 = hash2(seed, cx + 1, cy + 1) & 255;

  const top = v00 * (256 - wx) + v10 * wx;
  const bottom = v01 * (256 - wx) + v11 * wx;
  return Math.trunc((top * (256 - wy) + bottom * wy) / 65536);
}

/** Two octaves: broad shapes (cell 16) with detail (cell 6), weighted 2:1. */
export function layeredNoise(seed: number, gx: number, gy: number): number {
  const broad = valueNoise(seed, gx, gy, 16);
  const detail = valueNoise(seed ^ 0x5bd1e995, gx, gy, 6);
  return Math.trunc((broad * 2 + detail) / 3);
}
