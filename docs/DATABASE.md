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

`world_history` comes in Sprint 3 in a minimal form, because onboarding writes
the first World Memory event when the Wayfinder Beacon is built. Sprint 5 then
extends it.
