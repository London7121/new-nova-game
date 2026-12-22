# Database

PostgreSQL 17 accessed through Prisma 7 (`apps/api/prisma/schema.prisma`) and
the `@prisma/adapter-pg` driver adapter. The target schema is GDD §14, plus the
corrections listed in [DECISIONS.md](DECISIONS.md).

## Conventions

- UUID v7 primary keys. All timestamps are UTC `timestamptz`.
- Resource quantities are `BIGINT` integers, never floating point.
- Explicit foreign keys and indexes. Mutable aggregates carry an optimistic
  `version` column.
- The ledger and history tables are append-only. Corrections are compensating
  entries.
- Migrations are committed. Development uses `pnpm db:migrate`. CI and
  production apply them with `prisma migrate deploy`.
- Integration tests use the separate `afterworld_test` database, which the
  Postgres init script creates.

## Migration plan

| Sprint | Tables                                                                                                                           |
| ------ | -------------------------------------------------------------------------------------------------------------------------------- |
| 0      | none (client wired, connectivity health check)                                                                                   |
| 1      | users, player_profiles, auth_sessions, idempotency_records, audit_logs                                                           |
| 2      | world_configs, world_regions, world_tiles, discoveries                                                                           |
| 3      | resources, inventories, resource_ledger, building_definitions, buildings, building_contributions, production_jobs, world_history |
| 4      | settlements, settlement_members, settlement_permissions, settlement_invitations, territories                                     |
| 5      | world_events, world_event_votes, notifications, technologies, player_technologies                                                |
| 6      | trade_listings, trade_orders                                                                                                     |
| 7      | battle_orders, battle_participants                                                                                               |

### Sprint 1 notes

- `player_profiles.display_name` is nullable until onboarding. Uniqueness is
  case-insensitive through `display_name_key` (lower-cased NFKC form, unique),
  instead of a plain UNIQUE on `display_name`. A CHECK keeps both columns null
  or both set.
- `auth_sessions` holds one row per login (a refresh-token family): the SHA-256
  of the current refresh secret, a rotation counter, expiry and revocation. See
  DECISIONS.md, correction 2.
- `audit_logs` is append-only, enforced by a trigger that rejects UPDATE and
  DELETE. Users are suspended or banned, never deleted, so the audit actor FK is
  `ON DELETE RESTRICT`.
- `idempotency_records` rows expire after 24 hours. An expired key is replaced
  on next use; a periodic cleanup job comes with the job queue (Sprint 5).
- CHECK constraints: `level >= 1`, `creation_xp >= 0`, `legacy_score >= 0`.
- Integration tests (`pnpm test:integration`) derive `<database>_test` from
  `DATABASE_URL`, apply migrations there and use Redis database 15.

### Sprint 2 notes

- `world_configs` holds the single world `NOVA`. Its seed is random and secret
  (DECISIONS.md T23); `generator_version` and `ruleset_version` are recorded.
- `world_regions` is unique on `(world_id, region_x, region_y)` and stores the
  region seed, archetype and generator version. A CHECK ties `state =
'GENERATED'` to `discovered_at IS NULL`.
- `world_tiles` has 1024 rows per discovered region (unique on `region_id,
local_x, local_y`), with CHECKs on coordinates (0–31), elevation (0–255) and
  hazard (0–3). `site_id` is added with sites in Sprint 3.
- `discoveries` is append-only (trigger). A partial unique index on
  `region_id WHERE discovery_type = 'REGION'` allows one first discoverer per
  region.

### Sprint 3 notes

- `resources` is seeded by the migration with the five GDD resources.
- `inventories` holds player stock (unique `player_id, resource_code`, CHECK
  `quantity >= 0`). Settlement stock is added in Sprint 4 (correction 4).
- `resource_ledger` is append-only (trigger), with CHECKs `delta <> 0` and
  `balance_after >= 0` and a unique `idempotency_key`.
- `starter_claims` stores one personal claim per player (unique `user_id`) as a
  slot of a region (unique `region_id, slot`); the slot grid keeps claims apart
  (P5, P6). Its 25 tiles are rows in `territories` with status `PROTECTED`.
- `world_sites` holds deposits (and later anomalies, ruins, landmarks), one per
  tile. The GDD puts `site_id` on `world_tiles`; here the site points to its
  tile instead, which needs no change to the large tiles table.
- `building_definitions` mirrors the rules in `packages/economy`; the API writes
  it on first use.
- `buildings` adds a `CANCELLED` status to the GDD lifecycle for construction
  that was cancelled. A partial unique index allows one building per tile that
  is not `DESTROYED` or `CANCELLED` (correction 1).
- `production_jobs` holds construction and gathering jobs (CHECK: each type has
  exactly its own target). A partial unique index allows one pending gathering
  job per player.
- `world_history` (World Memory) is append-only. Sprint 3 writes `BEACON_LIT`;
  Sprint 5
  extends it.
