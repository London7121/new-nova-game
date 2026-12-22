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

## Proposed schema corrections (applied in the sprint that adds each table)

These close gaps in GDD §14 without changing game rules.

1. `buildings.tile_id` gets a **partial** unique index (`WHERE status <> 'DESTROYED'`)
   instead of a plain UNIQUE. A destroyed building's row stays in place, and the
   tile can still be built on again (Sprint 3).
2. A new `auth_sessions` table stores hashed refresh tokens with a `family_id`.
   This is what makes rotation and reuse detection possible (Sprint 1).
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
- **Sprint 2:** region size (tiles per region) and map style (GDD §21 #7).
- The rest of GDD §21, each in its own sprint.

## Product decisions

_None recorded yet._
