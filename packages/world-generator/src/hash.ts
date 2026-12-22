/**
 * Integer hashing and a seeded PRNG. Everything is 32-bit integer math
 * (`Math.imul`, shifts), so results are identical on every platform.
 */

/** FNV-1a over the UTF-16 code units of a string. */
export function fnv1a32(text: string): number {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i += 1) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return hash >>> 0;
}

/** MurmurHash3's finalizer: spreads every input bit over the output. */
export function fmix32(value: number): number {
  let h = value >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x85ebca6b);
  h ^= h >>> 13;
  h = Math.imul(h, 0xc2b2ae35);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Hash of a seed and two signed integer coordinates. */
export function hash2(seed: number, x: number, y: number): number {
  let h = fmix32(seed ^ 0x9e3779b9);
  h = fmix32(h ^ Math.imul(x | 0, 0x27d4eb2d));
  h = fmix32(h ^ Math.imul(y | 0, 0x165667b1));
  return h;
}

/** Mulberry32: small, fast, deterministic. Returns unsigned 32-bit integers. */
export function createRng(seed: number): { next(): number; int(maxExclusive: number): number } {
  let state = seed >>> 0;
  const next = (): number => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return (t ^ (t >>> 14)) >>> 0;
  };
  return {
    next,
    // Exact in IEEE doubles while maxExclusive < 2^21; no modulo bias worth noting.
    int: (maxExclusive) => Math.floor((next() * maxExclusive) / 4294967296),
  };
}
