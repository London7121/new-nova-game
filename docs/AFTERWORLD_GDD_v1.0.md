# AFTERWORLD --- Game Design Document v1.0

**Product:** AFTERWORLD / NOVA\
**Platform:** Telegram Mini App + Telegram Bot\
**Status:** Implementation baseline\
**Core pillars:** One shared world · Infinite procedural frontier ·
Creation-led progression · Full bounded PvP · Founder-owned settlements
· Permanent World Memory

> **Promise:** Build something that outlives you. Defend what you
> create. Change a shared world that never stops evolving.

## 1. Executive summary

AFTERWORLD is a persistent, asynchronous massively multiplayer
civilization sandbox. Every player inhabits one shared world, NOVA.
Players explore procedural regions, gather and process resources, build
infrastructure and settlements, trade, cooperate, and fight over
territory. The world continues while players are offline.

The defining systems are:

1.  **World Memory:** significant actions become permanent historical
    records.
2.  **Creation progression:** advancement comes from useful creations
    and discoveries, not repetitive grinding.
3.  **Founder sovereignty:** a settlement belongs to its founder;
    collaborators receive explicit roles and contribution credit.
4.  **Persistent frontier:** new regions are generated deterministically
    as the world expands.
5.  **Bounded full PvP:** raids, sabotage, sieges, and territorial
    contests are possible, but not instant unrestricted deletion of
    another player's progress.

### Product goals

-   A meaningful first creation within 10 minutes.
-   Collaboration is valuable, while solo play remains viable.
-   Conflict has consequences but resists griefing and pay-to-win.
-   Returning players understand what happened while away.
-   One shared world at launch, scalable region and event processing.

### Non-goals for v1.0

No blockchain/NFTs/cash-out, real-time action combat, multiple parallel
worlds, unrestricted user scripts, or complex NPC civilization
simulation.

## 2. Canonical decisions

  -----------------------------------------------------------------------
  Decision                            v1.0
  ----------------------------------- -----------------------------------
  World                               One shared NOVA world

  Expansion                           Deterministic procedural regions
                                      generated on demand

  Multiplayer                         Asynchronous, server-time
                                      resolution

  Progression                         Creation, discovery, contribution,
                                      stewardship

  PvP                                 Full but bounded: raids, sabotage,
                                      sieges, territory contests

  Settlement ownership                Founder-owned; founder assigns
                                      roles

  Offline                             World continues; offline status
                                      does not remove defense windows

  History                             Append-only permanent records

  Monetization                        Cosmetic-first; no paid
                                      combat/economic power

  Client                              Telegram Mini App

  Bot                                 Notifications, deep links, support
  -----------------------------------------------------------------------

## 3. NOVA world

NOVA is an immense world containing remnants of an unknown civilization:
habitable basins, mineral belts, energy anomalies, ruins, dangerous
frontier zones, and routes between settlements. Players arrive as
Awakened pioneers with a small claim and starter supplies.

### Map hierarchy

-   **World:** the one persistent global world.
-   **Region:** generated geographic area, integer coordinates.
-   **Tile:** smallest addressable map cell.
-   **Territory:** claimable group of tiles.
-   **Site:** resource deposit, anomaly, ruin, or landmark.
-   **Settlement:** founder-owned hub.
-   **Frontier:** not-yet-explored region.

### Infinite-world generation

"Infinite" means unbounded expansion, not pre-generating infinite data.

-   Generate regions only when needed.
-   Derive deterministic seed from world seed, region coordinates, and
    generator version.
-   Persist regions after discovery or modification.
-   Store generator version so updates never silently regenerate
    existing land.
-   Server validates adjacency and ownership; client never invents
    authoritative map state.
-   Generation must be deterministic and idempotent.

Initial region archetypes: Verdant Basin, Iron Reach, Crystal Expanse,
Silent Ruins, Stormlands, Frontier Wilds. Each archetype is a weighted
template; terrain, resources, sites, and routes vary by seed.

## 4. Player loop and onboarding

### Core loop

1.  Observe settlement, world feed, and opportunities.
2.  Choose explore, gather, produce, construct, trade, or defend.
3.  Submit an action to the server.
4.  Resolve immediately or through a timed job.
5.  Apply world, inventory, and history changes.
6.  Return through useful notifications and a concise activity report.

### First session

1.  Open Mini App from `/start`.
2.  Backend validates Telegram init data.
3.  Create/load player profile.
4.  Show world introduction and starter region.
5.  Reveal initial claim/site.
6.  Grant starter resources exactly once.
7.  Guide collection of MATTER.
8.  Build a **Wayfinder Beacon**.
9.  Show it on the map and write the first World Memory event.
10. Offer optional invitation link; never block onboarding on referrals.

### Main navigation

`WORLD | EXPLORE | CREATE | SOCIETY | PROFILE`

Top bar: resources, notifications, connection state. UI must support
Telegram mobile viewport, safe areas, reduced motion, and localization.

## 5. Player progression

Progression sources: - Eligible building construction and upgrades. -
New site/region discoveries. - Shared infrastructure contributions. -
World-event objectives. - Useful maintenance and services.

Server awards all XP. Rebuild loops, alt-account transfers, and
self-trading must not farm XP.

Suggested levels:

  Level   Title       Unlock
  ------- ----------- ---------------------------------
  1       Awakened    Starter structures
  2       Builder     Basic production
  3       Architect   Advanced building slots
  4       Founder     Settlement founding
  5       Creator     Large collaborative projects
  6       Pioneer     Frontier expedition tools
  7       Legend      Historical profile presentation

Keep metrics separate: - **Creation XP:** progression. - **Reputation:**
trust and community record. - **Legacy score:** lasting historical
impact. - **Combat record:** battle history, not the sole progression
path.

Levels unlock options/capacity, not direct PvP damage multipliers.

## 6. Creation and building

### Categories

  Category         Purpose                    Example
  ---------------- -------------------------- --------------------------
  Energy           Generate/store energy      Flux Generator
  Industry         Extract/process matter     Matter Extractor
  Settlement       Housing/shared services    Habitat
  Research         Technology                 Archive Lab
  Infrastructure   Transport/connections      Transit Relay
  Defense          Detection/protection       Watch Spire, Shield Node
  Utility          Storage/repair/logistics   Depot, Repair Bay
  Landmark         Rare historic structures   World Monument

### Lifecycle

`PLANNED → UNDER_CONSTRUCTION → ACTIVE → DAMAGED → DISABLED → DESTROYED`

Construction and production are server-side jobs. Cancellation refunds
are stage-based and cannot create profit. Active structures consume
maintenance/energy. At zero durability a building becomes disabled
before destruction. Destruction creates a permanent history event and
possible ruin/salvage.

### Dependency Architecture

Some buildings require other buildings: - Extractor requires energy and
storage. - Research lab requires energy and DATA. - Transit relay
requires a connected relay or settlement hub. - Shield node requires
energy and maintenance. - Repair bay requires MATTER and energy.

Validate dependencies server-side and prevent cyclic requirements.

### Ownership and contributions

-   Founder owns the settlement.
-   Structures inside a settlement belong to the settlement unless
    explicitly defined as personal assets.
-   Contributors receive contribution records/rewards, not automatic
    co-ownership.
-   Roles: `FOUNDER`, `MANAGER`, `BUILDER`, `ECONOMIST`, `DEFENDER`,
    `MEMBER`.
-   Destructive permissions are separate and founder-only by default.
-   Founder transfer requires confirmation, cooldown, and audit event.
-   No silent ownership transfer in v1.0.

## 7. Settlements and territory

A player may found a settlement after meeting level, location, resource,
and spacing requirements. Limit each player to one active settlement at
launch.

Settlement fields: founder, name, identity, core tile, claimed
territory, treasury, buildings, production, members/roles, defense,
history.

Territory rules: - Claims must be adjacent to settlement or valid
expansion structure. - Claims cost resources and have cooldowns. -
Occupied, protected starter, or invalid tiles cannot be claimed. -
Territory caps scale slowly and have hard limits. - Offline status alone
never releases land. - Contested territory changes control only through
siege/claim rules.

Founder can invite/remove members, assign roles, manage treasury, start
projects, and declare/accept eligible conflicts. Founder cannot withdraw
personal inventories, bypass cooldowns, erase history, or buy combat
power.

## 8. Full PvP and conflict

### Actions

-   **Scout:** limited observable intelligence.
-   **Raid:** steal a bounded amount of exposed settlement resources.
-   **Sabotage:** temporarily reduce building efficiency/durability.
-   **Siege:** contest outer territory and defenses.
-   **Territory contest:** capture a tile after a successful objective.
-   **Defense:** reinforce, repair, activate eligible shields.

### Attack lifecycle

`DRAFT → DECLARED → TRAVELLING → WARNING → RESOLVING → COMPLETED / CANCELLED`

1.  Attacker selects target.
2.  Server checks range, cost, cooldown, protection, permissions.
3.  Commitment cost is paid.
4.  Defender receives warning and defense window.
5.  Defenders reinforce or activate eligible defenses.
6.  Server resolves using versioned deterministic rules.
7.  Resources, durability, territory, and history update atomically.
8.  Both sides receive battle report.

Client never calculates authoritative battle outcome.

### Anti-griefing

-   New-player protection for a defined onboarding period/milestone.
-   Repeated attacks on same target incur escalating cooldowns and
    reduced rewards.
-   Starter claims are protected.
-   Raid loot is capped by percentage and absolute amount.
-   Offline status does not remove warning/defense window.
-   Shield/peace status cannot be activated after attack declaration.
-   Failed attacks still cost the attacker.
-   Defenders have repair/recovery paths.
-   Early target eligibility considers progression bands.
-   Report/block/moderation flows and audit logs.
-   Purchases never increase attack, defense, loot, or protection.

### Battle resolution

Server calculates using attacker force, defender defense, terrain,
structures/technology, reinforcements, and a server-generated seed.
Persist ruleset version and seed reference. Publish understandable rules
without exposing anti-cheat internals.

Loss levels: - Minor: exposed resources and temporary efficiency loss. -
Critical: building damage/disablement and repair cost. - Historical:
rare landmark destruction, permanent ruin, World Memory record.

A settlement core cannot be permanently erased in v1.0. A player may
lose a contest or territory, not their account/history.

## 9. Economy

### Resources

  -----------------------------------------------------------------------
  Resource          Role              Sources           Sinks
  ----------------- ----------------- ----------------- -----------------
  MATTER            Basic             Deposits,         Buildings,
                    construction      extractors        repairs,
                                                        expansion

  ENERGY            Operations        Generators,       Production,
                                      anomalies         research, defense

  CRYSTAL           Advanced          Rare regions,     Advanced
                    components        events            structures

  DATA              Research          Labs, discoveries Technology

  RELIC             Rare historic     Ruins, events     Landmark projects
                    material                            
  -----------------------------------------------------------------------

Resources are game-only; no cash-out in v1.0.

### Ledger

Every mutation is append-only and records owner, resource, signed delta,
balance after, reason, reference, idempotency key, timestamp. Inventory
update and ledger insert occur in one database transaction. Never trust
client balances.

### Production

Server-side scheduled ticks/queued jobs. Calculate elapsed time from
`last_processed_at`, not one row per minute.

`output = base_rate × efficiency × condition × modifiers × elapsed_time`

Apply storage caps and offline accumulation caps. Maintenance and energy
consumption must be consistent.

### Market

-   Player listings and offers.
-   Listing reserves escrow.
-   Purchase atomically transfers items/currency and charges fee.
-   Cancel/expiry releases escrow.
-   Rate limits, price history, suspicious-trade detection.
-   Prevent self-trading/circular trade XP farming.
-   Dynamic prices can follow beta; v1 uses player-set prices.

### Balance telemetry

Track resource sources/sinks, median stock, building utilization, market
spread/concentration, first-build time, top-player territory/production
share, and stockpile growth. Balance by simulation and measured data,
not intuition.

## 10. World Memory, Legacy, events

History is append-only. Record first discoveries, settlement
founding/renaming, landmark construction/destruction, major
collaborative projects, battles, territory changes, global decisions.

Legacy profile shows first creations, most-used structures,
contributions, discovered regions, historic events, settlement history,
and battles.

Global events: Energy Collapse, Unknown Signal, Crystal Bloom, Great
Migration, Ancient Awakening. Lifecycle:
`SCHEDULED → ACTIVE → RESOLVING → COMPLETED`. Outcomes can unlock sites,
change yields, or open frontier paths. Store event configuration and
resolution inputs. One verified Telegram account gets one vote per
event.

## 11. Social and viral systems

-   Settlement founder invitations.
-   Collaborative construction with contribution tracking.
-   Shareable player identity cards.
-   Shareable world-history cards.
-   Deep links to settlement/event/public profile.
-   Referral rewards are cosmetic or modest starter utility, never
    permanent power.
-   Referral rewards granted only after meaningful onboarding.
-   Never expose private inventory or personal details in share cards.

## 12. Monetization

Cosmetic-first: avatar skins, building skins, profile themes,
animations, supporter badge, nameplate. No pay-to-win. Paid items must
not change production rates, combat strength, territory capacity, or
protection. No real-money exchange/cash-out in v1.0.

## 13. Technical architecture

Recommended stack:

  Layer           Technology
  --------------- ---------------------------
  Mini App        React + TypeScript + Vite
  Map rendering   PixiJS
  Backend         NestJS modular monolith
  ORM             Prisma
  Database        PostgreSQL
  Cache/queue     Redis + BullMQ
  Bot             grammY
  Realtime        WebSocket
  Deploy          Docker + Nginx

Monorepo:

``` text
afterworld/
├── apps/
│   ├── api/                 # NestJS
│   ├── bot/                 # grammY
│   └── web/                 # React Mini App
├── packages/
│   ├── shared/              # shared contracts/constants
│   ├── game-engine/         # domain rules/calculations
│   ├── economy/             # resource rules
│   └── world-generator/     # deterministic generator
├── infrastructure/
│   ├── docker/
│   ├── nginx/
│   └── scripts/
├── docs/
│   ├── AFTERWORLD_GDD_v1.0.md
│   ├── DATABASE.md
│   ├── API.md
│   ├── ECONOMY.md
│   └── WORLD_GENERATION.md
├── docker-compose.yml
├── pnpm-workspace.yaml
└── README.md
```

Start as a modular monolith; split services only when measured
scaling/operational needs justify it. Domain logic must not live in
React components or Telegram handlers.

## 14. Detailed database schema

Use PostgreSQL, Prisma migrations, UUID primary keys, UTC `TIMESTAMPTZ`,
integer resource quantities (never floating point), foreign keys,
indexes, and optimistic `version` fields for mutable aggregates. All
critical writes require idempotency.

### Core tables

**users** - `id UUID PK` - `telegram_user_id BIGINT UNIQUE NOT NULL` -
`telegram_username VARCHAR(64) NULL` -
`first_name VARCHAR(128) NOT NULL` - `last_name VARCHAR(128) NULL` -
`language VARCHAR(8) DEFAULT 'uz'` -
`status ENUM(ACTIVE, SUSPENDED, BANNED)` -
`last_seen_at TIMESTAMPTZ NULL` - `created_at`, `updated_at`

**player_profiles** - `id UUID PK` - `user_id UUID UNIQUE FK users` -
`display_name VARCHAR(32) UNIQUE` - `avatar_key VARCHAR(255) NULL` -
`level INTEGER DEFAULT 1` - `creation_xp BIGINT DEFAULT 0` -
`reputation INTEGER DEFAULT 0` - `legacy_score BIGINT DEFAULT 0` -
`onboarding_completed_at TIMESTAMPTZ NULL` - `created_at`, `updated_at`

**world_configs** - `id UUID PK` - `world_key VARCHAR(32) UNIQUE`
(NOVA) - `world_seed VARCHAR(128)` - `generator_version INTEGER` -
`ruleset_version INTEGER` - `status ENUM(ACTIVE, MAINTENANCE)` -
`created_at`, `updated_at`

**world_regions** - `id UUID PK` - `world_id UUID FK world_configs` -
`region_x INTEGER`, `region_y INTEGER` - `seed VARCHAR(128)` -
`archetype VARCHAR(32)` - `generator_version INTEGER` -
`state ENUM(GENERATED, DISCOVERED, MODIFIED)` - `metadata JSONB` -
`discovered_at TIMESTAMPTZ NULL` - `created_at`, `updated_at` - Unique
`(world_id, region_x, region_y)`

**world_tiles** - `id UUID PK` - `region_id UUID FK world_regions` -
`local_x SMALLINT`, `local_y SMALLINT` - `terrain VARCHAR(32)` -
`elevation SMALLINT` - `hazard_level SMALLINT DEFAULT 0` -
`site_id UUID NULL` - `created_at`, `updated_at` - Unique
`(region_id, local_x, local_y)`

**discoveries** - `id UUID PK` - `world_id UUID FK world_configs` -
`region_id UUID FK world_regions` - `tile_id UUID NULL FK world_tiles` -
`discovered_by_user_id UUID FK users` - `discovery_type VARCHAR(32)` -
`payload JSONB` - `discovered_at TIMESTAMPTZ`

**settlements** - `id UUID PK` - `world_id UUID FK world_configs` -
`founder_user_id UUID FK users` - `name VARCHAR(40)` -
`slug VARCHAR(48) UNIQUE` - `core_tile_id UUID UNIQUE FK world_tiles` -
`status ENUM(ACTIVE, CONTESTED, DISABLED, ARCHIVED)` -
`level INTEGER DEFAULT 1` - `founded_at TIMESTAMPTZ` - `created_at`,
`updated_at` - Enforce one active settlement per founder with a partial
unique index.

**settlement_members** - `id UUID PK` -
`settlement_id UUID FK settlements` - `user_id UUID FK users` -
`role ENUM(FOUNDER, MANAGER, BUILDER, ECONOMIST, DEFENDER, MEMBER)` -
`status ENUM(INVITED, ACTIVE, LEFT, REMOVED)` -
`joined_at TIMESTAMPTZ NULL` - `created_at`, `updated_at` - Unique
`(settlement_id, user_id)`; index `(user_id, status)`.

**settlement_permissions** - `id UUID PK` -
`settlement_id UUID FK settlements` - `role VARCHAR(24)` -
`permission VARCHAR(64)` - `granted_by_user_id UUID FK users` -
`created_at` - Unique `(settlement_id, role, permission)`.

**territories** - `id UUID PK` - `world_id UUID FK world_configs` -
`tile_id UUID UNIQUE FK world_tiles` -
`settlement_id UUID FK settlements` - `owner_user_id UUID FK users` -
`status ENUM(CLAIMED, CONTESTED, PROTECTED)` -
`claimed_at TIMESTAMPTZ` - `created_at`, `updated_at` - Index
`(settlement_id, status)` and `(owner_user_id)`.

**building_definitions** - `id UUID PK` - `code VARCHAR(48) UNIQUE` -
`name_key VARCHAR(96)` - `category VARCHAR(32)` - `tier SMALLINT` -
`base_cost JSONB` - `production_config JSONB` -
`dependency_config JSONB` - `durability_max INTEGER` -
`construction_seconds INTEGER` - `ruleset_version INTEGER` -
`is_active BOOLEAN DEFAULT true`

**buildings** - `id UUID PK` - `world_id UUID FK world_configs` -
`tile_id UUID UNIQUE FK world_tiles` -
`settlement_id UUID FK settlements` -
`definition_id UUID FK building_definitions` -
`owner_user_id UUID FK users` -
`status ENUM(PLANNED, UNDER_CONSTRUCTION, ACTIVE, DAMAGED, DISABLED, DESTROYED)` -
`level SMALLINT DEFAULT 1` - `durability INTEGER` -
`efficiency_basis_points INTEGER DEFAULT 10000` -
`construction_started_at TIMESTAMPTZ NULL` -
`activated_at TIMESTAMPTZ NULL` - `last_processed_at TIMESTAMPTZ NULL` -
`metadata JSONB` - `created_at`, `updated_at` - Index
`(settlement_id, status)`, `(owner_user_id)`,
`(status, last_processed_at)`.

**building_contributions** - `id UUID PK` -
`building_id UUID FK buildings` - `user_id UUID FK users` -
`resource_code VARCHAR(24)` - `amount BIGINT CHECK amount > 0` -
`contribution_type VARCHAR(24)` - `created_at` - Index
`(building_id, user_id)`.

**resources** - `code VARCHAR(24) PK` - `name_key VARCHAR(64)` -
`description_key VARCHAR(128)` - `max_stack BIGINT NULL` -
`is_tradeable BOOLEAN DEFAULT true` - Seed: MATTER, ENERGY, CRYSTAL,
DATA, RELIC.

**inventories** - `id UUID PK` - `owner_type ENUM(PLAYER, SETTLEMENT)` -
`owner_id UUID` - `resource_code VARCHAR(24) FK resources` -
`quantity BIGINT CHECK quantity >= 0` - `updated_at` - Unique
`(owner_type, owner_id, resource_code)`. - Prefer separate
player/settlement inventory tables if strict polymorphic FK integrity is
required.

**resource_ledger** - `id UUID PK` -
`owner_type ENUM(PLAYER, SETTLEMENT)` - `owner_id UUID` -
`resource_code VARCHAR(24) FK resources` -
`delta BIGINT CHECK delta <> 0` -
`balance_after BIGINT CHECK balance_after >= 0` -
`reason_code VARCHAR(48)` - `reference_type VARCHAR(32) NULL` -
`reference_id UUID NULL` - `idempotency_key VARCHAR(128) UNIQUE` -
`created_at` - Index `(owner_type, owner_id, created_at DESC)`,
`(reference_type, reference_id)`.

**production_jobs** - `id UUID PK` - `building_id UUID FK buildings` -
`job_type VARCHAR(32)` -
`status ENUM(PENDING, RUNNING, COMPLETED, FAILED, CANCELLED)` -
`started_at TIMESTAMPTZ` - `due_at TIMESTAMPTZ` -
`processed_at TIMESTAMPTZ NULL` - `input_snapshot JSONB` -
`output_snapshot JSONB` - `created_at`, `updated_at` - Index
`(status, due_at)`.

**technologies** - `id UUID PK` - `code VARCHAR(48) UNIQUE` -
`tier SMALLINT` - `requirements JSONB` - `effects JSONB` -
`is_active BOOLEAN`.

**player_technologies** - `id UUID PK` - `user_id UUID FK users` -
`technology_id UUID FK technologies` - `unlocked_at TIMESTAMPTZ` -
`source_event_id UUID NULL` - Unique `(user_id, technology_id)`.

**trade_listings** - `id UUID PK` - `seller_user_id UUID FK users` -
`resource_code VARCHAR(24) FK resources` -
`quantity BIGINT CHECK quantity > 0` -
`unit_price BIGINT CHECK unit_price > 0` - `currency_code VARCHAR(24)` -
`status ENUM(ACTIVE, PARTIALLY_FILLED, FILLED, CANCELLED, EXPIRED)` -
`expires_at TIMESTAMPTZ` - `created_at`, `updated_at` - Index
`(status, resource_code, created_at)`.

**trade_orders** - `id UUID PK` - `listing_id UUID FK trade_listings` -
`buyer_user_id UUID FK users` - `quantity BIGINT CHECK quantity > 0` -
`total_price BIGINT` -
`status ENUM(PENDING, COMPLETED, CANCELLED, FAILED)` -
`idempotency_key VARCHAR(128) UNIQUE` - `created_at`,
`completed_at TIMESTAMPTZ NULL`.

**battle_orders** - `id UUID PK` - `attacker_user_id UUID FK users` -
`defender_user_id UUID FK users` -
`target_settlement_id UUID FK settlements` -
`target_building_id UUID NULL FK buildings` -
`attack_type ENUM(RAID, SABOTAGE, SIEGE)` -
`status ENUM(DRAFT, DECLARED, TRAVELLING, WARNING, RESOLVING, COMPLETED, CANCELLED)` -
`ruleset_version INTEGER` - `battle_seed VARCHAR(128)` -
`declared_at TIMESTAMPTZ` - `resolve_at TIMESTAMPTZ` -
`resolved_at TIMESTAMPTZ NULL` - `result JSONB NULL` - `created_at`,
`updated_at` - Index `(defender_user_id, status)`,
`(attacker_user_id, created_at DESC)`, `(status, resolve_at)`.

**battle_participants** - `id UUID PK` -
`battle_id UUID FK battle_orders` - `user_id UUID FK users` -
`side ENUM(ATTACKER, DEFENDER)` - `contribution JSONB` - `created_at` -
Unique `(battle_id, user_id)`.

**world_events** - `id UUID PK` - `world_id UUID FK world_configs` -
`event_code VARCHAR(48)` - `title_key VARCHAR(96)` -
`status ENUM(SCHEDULED, ACTIVE, RESOLVING, COMPLETED, CANCELLED)` -
`config JSONB` - `starts_at TIMESTAMPTZ` - `ends_at TIMESTAMPTZ` -
`outcome JSONB NULL` - `created_at`, `updated_at` - Index
`(world_id, status, starts_at)`.

**world_event_votes** - `id UUID PK` - `event_id UUID FK world_events` -
`user_id UUID FK users` - `choice_code VARCHAR(48)` - `created_at` -
Unique `(event_id, user_id)`.

**world_history** - `id UUID PK` - `world_id UUID FK world_configs` -
`actor_user_id UUID NULL FK users` - `event_type VARCHAR(48)` -
`subject_type VARCHAR(32) NULL` - `subject_id UUID NULL` -
`region_id UUID NULL FK world_regions` -
`visibility ENUM(PUBLIC, SETTLEMENT, PRIVATE)` - `payload JSONB` -
`ruleset_version INTEGER` - `occurred_at TIMESTAMPTZ` - Index
`(world_id, occurred_at DESC)`, `(actor_user_id, occurred_at DESC)`,
`(subject_type, subject_id)`. - Append-only.

**notifications** - `id UUID PK` - `user_id UUID FK users` -
`type VARCHAR(48)` - `payload JSONB` -
`status ENUM(PENDING, SENT, READ, FAILED)` -
`scheduled_at TIMESTAMPTZ` - `sent_at TIMESTAMPTZ NULL` - `created_at` -
Index `(user_id, status, scheduled_at)`.

**idempotency_records** - `id UUID PK` - `user_id UUID FK users` -
`key VARCHAR(128)` - `request_hash VARCHAR(128)` -
`response_status INTEGER NULL` - `response_body JSONB NULL` -
`created_at`, `expires_at` - Unique `(user_id, key)`.

**audit_logs** - `id UUID PK` - `actor_user_id UUID NULL FK users` -
`action VARCHAR(64)` - `entity_type VARCHAR(32)` -
`entity_id UUID NULL` - `metadata JSONB` - `created_at` - Index
`(actor_user_id, created_at DESC)`, `(entity_type, entity_id)`.

### Database invariants

-   Resource quantity never negative.
-   A tile has at most one active building and one territory owner.
-   One active settlement per founder in v1.0.
-   Settlement has exactly one founder; founder is an active member with
    FOUNDER role.
-   Battle cannot resolve before `resolve_at`.
-   Trade escrow cannot be consumed twice.
-   Region coordinates unique within world.
-   Critical mutations require idempotency keys.
-   Ledger and history are append-only.
-   Use row locks or optimistic version checks for inventory, treasury,
    territory, and battle state.

## 15. API contract

Base path: `/api/v1`. JSON success envelope:

``` json
{ "data": {}, "meta": { "requestId": "uuid" } }
```

Error envelope:

``` json
{
  "error": {
    "code": "INSUFFICIENT_RESOURCES",
    "message": "Not enough MATTER",
    "details": {}
  },
  "meta": { "requestId": "uuid" }
}
```

HTTP codes: 400 validation, 401 unauthenticated, 403 forbidden, 404
missing, 409 conflict, 422 business rule, 429 rate limit, 500
unexpected. Critical POSTs require `Idempotency-Key`.

### Auth

-   `POST /auth/telegram` --- body
    `{ "initData": "raw Telegram.WebApp.initData" }`; validates
    signature and freshness, returns short-lived access token, rotating
    refresh token, and user summary.
-   `POST /auth/refresh` --- rotate refresh token; detect reuse.
-   `POST /auth/logout` --- revoke current session.

Never accept a standalone Telegram ID from the browser. Never expose bot
token to frontend.

### Player

-   `GET /me`
-   `PATCH /me/profile`
-   `GET /me/inventory`
-   `GET /me/progression`
-   `GET /me/legacy`
-   `GET /me/activity?cursor=...`
-   `GET /me/notifications`
-   `PATCH /me/notification-settings`

### World

-   `GET /world`
-   `GET /world/map?x=0&y=0&zoom=...`
-   `GET /world/regions/:regionX/:regionY`
-   `POST /world/regions/:regionX/:regionY/discover`
-   `GET /world/regions/:regionX/:regionY/sites`
-   `GET /world/history?cursor=...`
-   `GET /world/events`
-   `GET /world/events/:eventId`

Map APIs return viewport-bounded data, never the entire world.

### Buildings

-   `GET /buildings/catalog`
-   `GET /buildings/:buildingId`
-   `POST /buildings/preview`
-   `POST /buildings`
-   `POST /buildings/:buildingId/upgrade`
-   `POST /buildings/:buildingId/repair`
-   `POST /buildings/:buildingId/cancel`
-   `GET /settlements/:settlementId/buildings`

Create body:

``` json
{
  "definitionCode": "MATTER_EXTRACTOR",
  "tileId": "uuid",
  "settlementId": "uuid"
}
```

### Settlements

-   `POST /settlements`
-   `GET /settlements/:settlementId`
-   `PATCH /settlements/:settlementId`
-   `GET /settlements/:settlementId/members`
-   `POST /settlements/:settlementId/invitations`
-   `POST /settlements/:settlementId/invitations/:invitationId/accept`
-   `PATCH /settlements/:settlementId/members/:userId/role`
-   `DELETE /settlements/:settlementId/members/:userId`
-   `POST /settlements/:settlementId/territories/claim`
-   `GET /settlements/:settlementId/history`

Every mutation validates founder/role permission and target state.

### Economy/market

-   `GET /economy/resources`
-   `GET /economy/market`
-   `POST /market/listings`
-   `GET /market/listings`
-   `GET /market/listings/:listingId`
-   `POST /market/listings/:listingId/purchase`
-   `DELETE /market/listings/:listingId`
-   `GET /market/history`

Purchase atomically handles escrow, item/currency transfer, fee, and
ledger rows.

### PvP

-   `POST /battles/preview`
-   `POST /battles`
-   `GET /battles/:battleId`
-   `GET /battles/:battleId/report`
-   `POST /battles/:battleId/reinforcements`
-   `POST /battles/:battleId/cancel`
-   `GET /me/battles`

Create body:

``` json
{
  "targetSettlementId": "uuid",
  "targetBuildingId": "uuid",
  "attackType": "RAID"
}
```

Server calculates range, costs, warning time, defenses, and resolution
time. Client cannot submit battle strength or outcome.

### Events

-   `GET /events`
-   `GET /events/:eventId`
-   `POST /events/:eventId/vote`
-   `POST /events/:eventId/contribute`
-   `GET /events/:eventId/leaderboard`

### WebSocket events

`world.region.updated`, `world.event.started`, `world.history.created`,
`settlement.updated`, `building.status.changed`, `battle.warning`,
`battle.resolved`, `inventory.updated`, `notification.created`.

Sockets are hints only. Refetch authoritative state after reconnect.

## 16. Security, abuse, operations

-   Validate Telegram init data signature and `auth_date`; reject
    stale/replayed login data.
-   Keep bot token/signing secrets server-side.
-   Validate Telegram webhook secret token.
-   Rotate refresh tokens; revoke token family on reuse.
-   Server-authoritative game logic.
-   Idempotency for build, trade, claim, battle, and inventory actions.
-   Database transactions for multi-entity mutations.
-   Append-only ledger/history; detect alt-account and circular-trade
    abuse.
-   Rate-limit per user, IP, and action.
-   Do not expose phone numbers; minimize personal data.
-   Admin balance corrections use compensating ledger entries and audit
    reason.
-   PostgreSQL backups and tested restore.
-   Redis is cache/queue, never source of truth.
-   Retryable idempotent jobs; dead-letter queue.
-   Structured logs, request IDs, metrics, staging/production
    separation, feature flags.

## 17. Performance and scale

Start with a modular NestJS monolith: `AuthModule`, `PlayersModule`,
`WorldModule`, `GenerationModule`, `SettlementsModule`,
`BuildingsModule`, `EconomyModule`, `MarketModule`, `BattlesModule`,
`EventsModule`, `HistoryModule`, `NotificationsModule`, `AdminModule`.

Scale in order: 1. Optimize queries and viewport responses. 2. Cache
read-heavy data and use queues. 3. Batch production and battle
resolution. 4. Partition large ledger/history tables when measurements
justify it. 5. Move CPU-heavy generation to workers if required. 6.
Split services only when there is a measured reason.

Do not broadcast every mutation globally. Use region subscriptions and
aggregated events.

## 18. Testing

**Unit:** resource math, production elapsed time, deterministic region
generation, adjacency, battle resolution, permissions, XP anti-exploit.

**Integration:** Telegram auth, ledger atomicity, construction
lifecycle, market escrow, founder permissions, battle
warning/resolution, unique event votes, idempotency.

**E2E:** onboarding to first build; found settlement/invite member;
contribution; raid warning/defense/resolution; offline return report;
concurrent attempts to spend same inventory.

**Load:** map viewport, simultaneous resource claims, collaborative
project, battle bursts, event voting, notification fan-out.

## 19. Admin/live operations

Private admin panel before public launch: - Player lookup/status. -
Reports/moderation. - Region inspection. - Settlement/building
inspection. - Battle/dispute review. - Ledger search. - Event
scheduling/configuration. - Feature flags and versioned balance
config. - Audit log.

Admins must never silently edit balances.

## 20. Roadmap

  -----------------------------------------------------------------------
  Sprint                  Scope                   Acceptance
  ----------------------- ----------------------- -----------------------
  0                       Monorepo, tooling,      Clean install, local
                          Docker, health checks,  startup, CI
                          app/bot shell           

  1                       Telegram auth, profile, Secure real Telegram
                          onboarding              login; no duplicate
                                                  accounts

  2                       World generator,        Deterministic
                          region/tile             generation and
                          persistence, viewport   persistent discovery
                          map                     

  3                       Inventory, ledger,      Accurate balances and
                          building catalog,       server-side jobs
                          construction,           
                          production              

  4                       Settlement, founder     Server-enforced
                          roles, invitations,     ownership and
                          territory               permissions

  5                       World Memory, offline   Accurate return report
                          processing, events,     and idempotent jobs
                          notifications           

  6                       Market, escrow, fees,   Concurrent purchase
                          abuse controls          cannot
                                                  duplicate/overspend

  7                       PvP preview,            Tested transitions,
                          declaration, warning,   costs, protections,
                          defense, resolution     results

  8                       Admin, analytics,       Operational runbook and
                          load/security tests,    measurable beta metrics
                          backup/restore, beta    
  -----------------------------------------------------------------------

A 90-day closed beta is an aggressive target for one developer; treat
dates as estimates, not a promise. Prioritize a playable vertical slice
before expanding feature breadth.

## 21. Open decisions before implementing affected features

Claude Code must ask the product owner one question at a time when a
decision blocks implementation. Do not invent answers.

1.  Raid/siege warning and defense-window duration.
2.  New-player protection duration or milestone.
3.  Initial settlement territory size.
4.  Resource-based barter only or separate soft currency.
5.  Player listings only or system market too.
6.  Launch languages: Uzbek + English; Russian later?
7.  Tile-based 2D, isometric 2.5D, or hybrid map?
8.  Maximum raid loot percentage/quantity.
9.  Future founder succession policy (not in v1.0).
10. Settlement naming moderation: automated filter + review, or
    report-only?
11. Hosting provider, region, budget, production domain.

## 22. Claude Code implementation protocol

### Global instructions

-   Read the entire GDD before editing.
-   Do not code until architecture and blocking ambiguities are
    summarized.
-   Ask unresolved questions one at a time; do not re-ask settled
    decisions.
-   Preserve one shared world, founder ownership, full-but-bounded PvP,
    creation progression, permanent history.
-   Strict TypeScript; avoid `any`; validate runtime input.
-   Keep domain logic out of React and bot handlers.
-   Server is authoritative.
-   Transactions and idempotency for critical writes.
-   Tests alongside each feature.
-   Do not invent undocumented API behavior or change game rules
    silently.
-   No blockchain, cash-out, pay-to-win, or multiple worlds.
-   Modular monolith before microservices.
-   Responsive Telegram Mini App; safe environment variables only.
-   Update docs when contracts/rules change.

### Repository conventions

-   pnpm workspaces.
-   TypeScript strict mode.
-   ESLint + Prettier.
-   Prisma migrations committed.
-   Consistent request validation (choose Zod or class-validator; do not
    mix casually).
-   OpenAPI/Swagger.
-   Unit/integration tests.
-   `.env.example` contains placeholders only.

### Kickoff prompt

``` text
Read the complete AFTERWORLD_GDD_v1.0.md.

Do not write implementation code yet.

1. Summarize the product pillars and canonical decisions.
2. Identify contradictions, missing details, and decisions blocking Sprint 0.
3. Ask only the single most important unresolved question, then wait.
4. After blocking questions are answered, propose monorepo architecture,
   module boundaries, migration plan, API conventions, and sprint plan.
5. Wait for my explicit approval before creating or modifying project files.

Non-negotiable:
- One shared persistent NOVA world.
- Deterministic procedural infinite frontier.
- Creation-led progression.
- Founder-owned settlements.
- Full PvP with warning windows, bounded losses, protection, auditability,
  and anti-griefing.
- Offline world simulation.
- Append-only World Memory and resource ledger.
- No pay-to-win, blockchain, or cash-out.

Use strict TypeScript, server-authoritative logic, PostgreSQL transactions,
idempotency for critical writes, and tests alongside implementation.
```

### Sprint prompt template

``` text
Implement Sprint [N] from AFTERWORLD_GDD_v1.0.md only.

Before coding:
1. List sprint acceptance criteria.
2. List expected files/modules.
3. Identify dependencies and risks.
4. Ask only blocking questions.

Implement in small verified steps:
- Add/update tests.
- Implement backend/domain logic.
- Implement API contract and validation.
- Implement UI/bot integration if in scope.
- Run format, lint, typecheck, unit and relevant integration tests.
- Report changed files, commands, results, limitations, and next steps.

Do not implement later sprint features unless required by a documented dependency.
Do not change canonical rules without asking me.
```

## 23. v1.0 definition of done

Closed beta can begin when: - Telegram users securely authenticate. -
Shared NOVA generates and persists regions. - Players explore, gather,
and construct. - Buildings produce resources server-side. - Players
found/manage settlements with enforced founder roles. - Trade cannot
duplicate or overspend resources. - Players declare and defend bounded
PvP attacks. - Offline processing does not bypass protection. -
Important events persist in World Memory. - Returning players receive
accurate reports. - Admins investigate reports, battles, and ledger
entries. - Backups, monitoring, and restore are tested.

**Final principle:** NOVA belongs to the shared history of its players.
A founder may own a settlement, but no one owns the world's future.
