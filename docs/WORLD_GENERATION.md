# World generation

Implemented in `packages/world-generator` in Sprint 2. These constraints come
from GDD §3.

- There is one world, `NOVA`. Regions have integer coordinates and are generated
  on demand.
- Region seed = hash(world seed, region x, region y, generator version).
- Generation is pure, deterministic and idempotent. The same inputs always give
  byte-identical output. It uses no `Math.random`, no wall-clock time and no
  floating-point values that depend on the platform.
- Every region stores its `generator_version` (currently
  `GENERATOR_VERSION = 1`). Raising the version never regenerates land that
  already exists.
- Regions are persisted once discovered or modified. The server validates
  adjacency and ownership.
- Archetypes: Verdant Basin, Iron Reach, Crystal Expanse, Silent Ruins,
  Stormlands, Frontier Wilds. Each is a weighted template.

Open before Sprint 2: tiles per region and map style (GDD §21 #7).
