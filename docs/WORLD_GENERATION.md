# World generation

Implemented in `packages/world-generator` in Sprint 2. These constraints come
from GDD §3.

- There is one world, `NOVA`. Regions have integer coordinates and are generated
  on demand.
- Region seed = hash(world seed, region x, region y, generator version), stored
  as `v<version>-<16 hex digits>`.
- Generation is pure, deterministic and idempotent. The same inputs always give
  byte-identical output. It uses no `Math.random`, no wall-clock time and only
  integer arithmetic (FNV-1a and murmur3 finalizer hashes, a mulberry32 PRNG,
  integer value noise), so every platform produces the same bytes.
- Every region stores its `generator_version` (currently
  `GENERATOR_VERSION = 1`). Raising the version never regenerates land that
  already exists. A golden test pins version 1's output; changing the output
  means a new version.
- Regions are persisted once discovered. The server validates adjacency.

## Shape

- Map style: tile-based 2D, top-down square tiles (product decision P2).
- A region is 32 × 32 tiles (product decision P3), stored row-major.
- Noise is sampled over **global** tile coordinates, so terrain is continuous
  across region borders.
- Each tile has a terrain, an elevation (0–255) and a hazard level (0–3).
- Terrains: water, plains, forest, hills, mountain, barren, crystal, ruins,
  storm. The API sends them as a 1024-character string, one letter per tile
  (`W P F H M B C R S`), and hazard as 1024 digits.

## Archetypes

Each region picks one archetype by weight from its seed. The origin region
(0, 0) is always Verdant Basin, so every player starts on gentle land.

| Archetype       | Weight | Base hazard | Typical land                         |
| --------------- | ------ | ----------- | ------------------------------------ |
| Verdant Basin   | 24     | 0           | Plains and forest, some water        |
| Iron Reach      | 18     | 1           | Hills and mountains, barren patches  |
| Crystal Expanse | 14     | 1           | Crystal fields on plains             |
| Silent Ruins    | 12     | 2           | Ruins scattered over plains          |
| Stormlands      | 12     | 2           | Storm and barren ground              |
| Frontier Wilds  | 20     | 2           | Mixed forest, plains and barren land |

Tile hazard = archetype base, −1 on water, +1 on mountain, storm and ruins,
clamped to 0–3. Thresholds are tuned so water covers about 8–12 % and mountains
about 8–18 % of a typical region.

These weights and hazards are first values for the prototype, not balance
decisions; the product owner can change them in a new generator version.

## Discovery

- Region (0, 0) exists from the start.
- A player can discover an undiscovered region that shares an edge with a
  discovered one (orthogonal adjacency; diagonals do not count).
- The first discoverer is recorded once in `discoveries`; later requests return
  the stored region with `discoveredByYou: false`.
- Discovery has no cost and gives no XP yet. Costs, energy and rewards arrive
  with the economy in Sprint 3 (GDD §21).
- Sites inside regions arrive in Sprint 3.
