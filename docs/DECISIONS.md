# Decision log

The product owner delegated purely technical choices to engineering. Game rules
and the open decisions in GDD §21 stay with the product owner and are recorded
here once answered.

## Technical decisions (Sprint 0, 2026-12-21)

| #   | Decision                                                                          | Why                                                                                                                            |
| --- | --------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| T1  | Validation uses **Zod 4** for every runtime input                                 | One schema in `packages/shared` serves the API, the Mini App and the bot. GDD §22 asks for a single validation library.        |
| T2  | API request validation uses NestJS 12's built-in `StandardSchemaValidationPipe`   | Zod 4 implements Standard Schema, so no adapter is needed. `nestjs-zod` does not support NestJS 12 yet.                        |
| T3  | The whole monorepo is ESM (`"type": "module"`, `NodeNext`)                        | NestJS 12 ships as ESM. The same module system runs everywhere.                                                                |
| T4  | TypeScript is pinned to **6.0**                                                   | TypeScript 7 (the native compiler) is not supported by typescript-eslint yet.                                                  |
| T5  | Prisma is pinned to **7.10.1** (stable) with `@prisma/adapter-pg`                 | npm's `latest` tag points at an 8.0 release candidate.                                                                         |
| T6  | Workspace packages export a `@afterworld/source` condition that points at `src`   | Typecheck, tests and Vite read package sources directly, while Node runtime builds use the compiled `dist`.                    |
| T7  | Tests run on Vitest everywhere; the API uses SWC so decorator metadata works      | One test runner across the whole repo.                                                                                         |
| T8  | Primary keys will be **UUID v7**                                                  | IDs sort by time, which keeps ledger and history indexes compact.                                                              |
| T9  | The bot uses long polling locally and a webhook with a secret token in production | Local development needs no public URL. Production checks Telegram's secret header (GDD §16).                                   |
| T10 | `NODE_ENV` is never read from `.env`                                              | Vite reads `.env` and would otherwise build the Mini App in development mode.                                                  |
| T11 | Docker images are built with `pnpm deploy --legacy`                               | Images stay self-contained without injecting workspace packages, which would break live source consumption during development. |
| T12 | Local Docker runs on Colima (Lima, `vz`)                                          | Installs without root access or a GUI. Docker Desktop and OrbStack work equally well.                                          |

## Technical decisions (Sprint 1, 2026-12-22)

| #   | Decision                                                                                                        | Why                                                                                                                                  |
| --- | --------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| T13 | Access tokens are HS256 JWTs (`jose`), 15 minutes; the session row is checked on every request                  | Logout and bans apply at once. One indexed primary-key read per request is cheap at this scale.                                      |
| T14 | Refresh token = `<session id>.<secret>`; one `auth_sessions` row per login stores the hash of the newest secret | Rotation is a compare-and-swap on one row. An older secret for the same session proves reuse, and the session is revoked.            |
| T15 | Init data is valid for 1 hour and each signature is accepted once (Redis `SET NX`, fail closed)                 | GDD §16 asks to reject stale and replayed login data. Reloads resume with the refresh token, so they do not need init data again.    |
| T16 | The Mini App keeps the refresh token in `localStorage` and the access token in memory; renewal is single-flight | Works the same in every Telegram WebView. Parallel renewals would look like token reuse and end the session.                         |
| T17 | The Mini App calls the API on its own origin (`/api/v1`): Vite proxies it in development, nginx in production   | One HTTPS tunnel is enough to test in real Telegram, and no CORS is involved.                                                        |
| T18 | Rate limits are fixed windows in Redis per client IP and fail open                                              | They protect capacity, not correctness. Express `trust proxy` (`TRUST_PROXY`) decides which proxy may supply the client IP.          |
| T19 | Idempotency is a route interceptor (`@Idempotent()`) that stores the response after the handler commits         | Enough for profile edits. Ledger writes (Sprint 3) will record the key inside the same transaction as the mutation for exactly-once. |
| T20 | Display names are unique case-insensitively through a `display_name_key` column                                 | Prisma cannot declare expression indexes; a plain column keeps the constraint visible in the schema.                                 |
| T21 | Integration tests run on `<database>_test` and Redis database 15, and truncate tables between tests             | Development data is never touched; the global setup applies migrations first.                                                        |

## Technical decisions (Sprint 2, 2026-12-22)

| #   | Decision                                                                                                   | Why                                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| T22 | The generator uses integer math only, over global tile coordinates, with a golden test per version         | Byte-identical output on every platform (GDD §3), seamless region borders, and an accidental change fails CI.                    |
| T23 | The world seed is 32 random bytes created when the world row is first made, and never leaves the server    | Players cannot predict undiscovered land by running the open generator themselves.                                               |
| T24 | Discovery needs an orthogonally adjacent discovered region                                                 | Exploration spreads as a connected frontier. Diagonal steps would let players skip corners.                                      |
| T25 | First discovery is enforced by a partial unique index on `discoveries(region_id) WHERE type = 'REGION'`    | Concurrent discoveries of one region resolve in the database: one winner, the rest read the stored region.                       |
| T26 | Regions travel as compact strings (1024 terrain letters, 1024 hazard digits), cached in Redis for 24 hours | About 2 KB per region instead of ~60 KB of JSON objects. The cache key includes the region version, so a change cannot go stale. |
| T27 | The map is drawn on a plain Canvas 2D: each region is rendered once to a 32 × 32 bitmap and scaled up      | Smaller and simpler than PixiJS for flat square tiles; it stays smooth on low-end phones. PixiJS can come back for effects.      |
| T28 | `GET /world/map` takes `radius` (0–2 regions around `x, y`) instead of the GDD's `zoom`                    | The client controls zoom locally; the server only needs to know which regions to send, and the response size stays bounded.      |

## Proposed schema corrections (applied in the sprint that adds each table)

These close gaps in GDD §14 without changing game rules.

1. `buildings.tile_id` gets a **partial** unique index (`WHERE status <> 'DESTROYED'`)
   instead of a plain UNIQUE. A destroyed building's row stays in place, and the
   tile can still be built on again (Sprint 3).
2. A new `auth_sessions` table makes rotation and reuse detection possible. As
   built in Sprint 1, each row is one refresh-token family (one login) and holds
   the hash of its newest secret, so no separate `family_id` is needed.
3. A new `settlement_invitations` table holds the token, expiry and inviter
   behind `/invitations/:invitationId` and deep-link invites (Sprint 4).
4. `inventories` and `resource_ledger` get nullable `player_id` and
   `settlement_id` foreign keys, with a CHECK that exactly one is set. This
   gives strict FK integrity without a polymorphic owner (Sprint 3).
5. Events have a single canonical prefix, `/events`. `/world/events` is dropped
   (see API.md).

## Open questions for the product owner (asked when their sprint starts)

- **Sprint 3:** what owns a starter claim and the first Wayfinder Beacon before
  the player has a settlement? `settlement_id` would be nullable for personal
  assets. A second question: the gather action endpoint, since GDD §15 lists none.
- **Sprint 3:** does discovering a region cost anything (energy, resources) and
  does it give XP or reputation? Today it is free and gives nothing.
- The rest of GDD §21, each in its own sprint.
- Later, not blocking: should display-name changes have a cooldown or a cost, and
  should names pass a profanity filter (related to GDD §21 #10)? Today renames
  are unlimited and only reserved names are blocked.

## Product decisions

| #   | Date       | Decision                                                                                                                               |
| --- | ---------- | -------------------------------------------------------------------------------------------------------------------------------------- |
| P1  | 2026-12-22 | Players choose their own display name during onboarding (suggested from the Telegram first name) and can change it later from Profile. |
| P2  | 2026-12-22 | GDD §21 #7: the map is **tile-based 2D** (top-down square tiles), not isometric or hybrid.                                             |
| P3  | 2026-12-22 | A region is **32 × 32 tiles** (1024 tiles).                                                                                            |
