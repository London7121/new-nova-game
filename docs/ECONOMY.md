# Economy

Implemented in Sprint 3. Rules live in `packages/economy` (`ECONOMY_RULES`,
`BUILDING_RULES`, `settleProduction`), progression and claim placement in
`packages/game-engine`. The numbers are product decision P8 (DECISIONS.md);
changing one is a reviewed diff to `packages/economy/src/rules.ts`.

## Principles (GDD §9, §14)

- Resources: MATTER, ENERGY, CRYSTAL, DATA, RELIC. Game-only; no cash-out.
- Quantities are non-negative integers. All arithmetic is integer; fractions of
  a unit are carried in thousandths per building, so many small settlements pay
  exactly the same as one large one.
- Every change writes one append-only `resource_ledger` row per resource in the
  same transaction as the inventory update. Each row has a unique idempotency
  key (`<reason>:<reference>:<resource>`), so a change can never be applied
  twice. The client never sends balances.
- Each player's economy changes run under a row lock on their profile, so
  concurrent requests from one player are serialized.

## Settlement

There is no per-minute tick. Every read or action first **settles** the player
up to now:

1. Due jobs finish in the order they fell due: construction (the building turns
   ACTIVE, XP is awarded, the Beacon writes World Memory) and gathering (the
   amount is credited).
2. Production is paid for the time since each building's `last_processed_at`,
   at most 8 hours back (offline cap). Producers run first; a consumer such as
   the Matter Extractor runs at the share of its energy that is available and
   produces in proportion. Its efficiency is stored for display.
3. Gains stop at the storage cap (500 per resource, +500 per active Depot).
   Stock above the cap is never taken away.

Because settlement depends only on stored state and the clock, calling it twice
changes nothing. A background worker that finishes jobs without a visit (for
notifications) comes with the job queue in Sprint 5.

## Flows

| Flow          | Endpoint                                   | Ledger reason                            |
| ------------- | ------------------------------------------ | ---------------------------------------- |
| Starter grant | first `GET /me/home` (or any economy call) | `STARTER_GRANT`, once                    |
| Gather        | `POST /sites/:siteId/gather`               | `GATHER` when the job is due             |
| Build         | `POST /buildings`                          | `BUILD_COST`                             |
| Cancel        | `POST /buildings/:id/cancel`               | `BUILD_REFUND` (50 %, rounded down)      |
| Production    | settlement                                 | `PRODUCTION`                             |
| Discover      | `POST /world/regions/:x/:y/discover`       | `DISCOVERY_COST` (first discoverer only) |

## XP and levels

Creation XP is awarded by the server only: 50 for the Beacon, 25 for another
building when its construction completes, 10 for discovering a region first.
There is no demolition yet, so building XP cannot be farmed by rebuilding.
Levels start at 0, 100, 300, 700, 1500, 3000 and 6000 XP (levels 1–7).

## Not yet

Building upgrades and repairs, durability decay, maintenance costs, CRYSTAL,
DATA and RELIC sources, settlement inventories (Sprint 4), the market
(Sprint 6), balance telemetry (Sprint 8).
