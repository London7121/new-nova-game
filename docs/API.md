# API

The contract is defined by GDD §15. This file records what is implemented and
every deviation from the GDD.

## Conventions

- Base path: `/api/v1`. Interactive docs: `/api/docs` (outside production only).
- Success envelope: `{ "data": ..., "meta": { "requestId": "..." } }`.
- Error envelope:
  `{ "error": { "code", "message", "details" }, "meta": { "requestId" } }`.
- Error codes live in `packages/shared/src/errors.ts`. Their HTTP status mapping:
  400 validation, 401 unauthenticated, 403 forbidden, 404 missing, 409 conflict,
  422 business rule, 429 rate limit, 500 unexpected, 503 dependency unavailable.
- `x-request-id`: the server reuses a client-supplied id if it is well-formed
  (`[A-Za-z0-9._-]{8,128}`). Otherwise it generates a UUID. The id is echoed in
  the response header and in `meta.requestId`.
- Critical writes require an `Idempotency-Key` header (8-128 of
  `[A-Za-z0-9_-]`), scoped per user and kept for 24 hours. A retry with the same
  key and request gets the stored response, with the header
  `idempotent-replayed: true`. The same key with a different request returns 409
  `IDEMPOTENCY_CONFLICT`; a key whose first request is still running returns 409
  `CONFLICT`. A failed request releases its key, so it can be retried.
- Authentication: `Authorization: Bearer <access token>` on every route except
  `/health*`, `/auth/telegram` and `/auth/refresh`. A 401 carries
  `details.reason`: `TOKEN_MISSING`, `TOKEN_INVALID`, `SESSION_REVOKED`,
  `INIT_DATA_INVALID`, `INIT_DATA_EXPIRED`, `INIT_DATA_REPLAYED` or
  `REFRESH_TOKEN_REUSED`. Suspended or banned accounts get 403 `FORBIDDEN` with
  `details.reason` `ACCOUNT_SUSPENDED` or `ACCOUNT_BANNED`.
- Rate limits are per client IP. Exceeding one returns 429 `RATE_LIMITED`, with
  a `Retry-After` header and `details.retryAfterSeconds`.
- Request bodies, queries and params are validated with Zod via
  `@Body({ schema })`, `@Query({ schema })` and `@Param({ schema })`. A failure
  returns `VALIDATION_ERROR`, with `details.issues = [{ path, message }]`.
- Lists use cursor pagination (`?cursor=`).

## Implemented endpoints

| Method | Path                                               | Description                                                                                       |
| ------ | -------------------------------------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/health/live`                              | Liveness. `{ status: "ok" }` while the process is up                                              |
| GET    | `/api/v1/health`                                   | Readiness. 200 with database and Redis checks, or 503 `SERVICE_UNAVAILABLE` with `details.health` |
| POST   | `/api/v1/auth/telegram`                            | `{ initData }` → `AuthResponse`. Public. 30 requests/min per IP (shared with refresh)             |
| POST   | `/api/v1/auth/refresh`                             | `{ refreshToken }` → `AuthResponse` with a rotated refresh token. Public                          |
| POST   | `/api/v1/auth/logout`                              | Revokes the current session → `{ loggedOut: true }`                                               |
| GET    | `/api/v1/me`                                       | `MeResponse`: account and profile                                                                 |
| PATCH  | `/api/v1/me/profile`                               | `{ displayName?, language? }` → `MeResponse`. Requires `Idempotency-Key`                          |
| GET    | `/api/v1/world`                                    | `WorldSummary`: world key, status, region size, generator version, discovered region count        |
| GET    | `/api/v1/world/map`                                | `?x=&y=&radius=` (radius 0–2, default 1) → discovered regions in the window plus the frontier     |
| GET    | `/api/v1/world/regions/:regionX/:regionY`          | `RegionView`, or 404 `REGION_NOT_DISCOVERED`                                                      |
| POST   | `/api/v1/world/regions/:regionX/:regionY/discover` | → `{ region, discoveredByYou }`. Requires `Idempotency-Key`. 30/min per IP                        |

Schemas live in `packages/shared/src/auth.ts`, `player.ts` and `world.ts`.

### World

- A `RegionView` has `x`, `y`, `archetype`, `state`, `discoveredAt`, `terrain`
  (1024 letters, row-major, see WORLD_GENERATION.md) and `hazard` (1024 digits).
  Seeds are never sent.
- `frontier` lists undiscovered regions in the window that share an edge with a
  discovered region; those are the ones a player can discover.
- Discovering a region that is not next to a discovered one returns 422
  `REGION_NOT_ADJACENT`. Discovering an already discovered region returns 200
  with the stored region and `discoveredByYou: false`.
- Coordinates are integers within ±1 000 000; anything else is 400.

### Auth flow

1. The Mini App sends the raw `Telegram.WebApp.initData` to `POST /auth/telegram`.
   The API checks the HMAC signature with the bot token, rejects `auth_date`
   older than `AUTH_INIT_DATA_MAX_AGE_SECONDS` (default 3600) or more than 60
   seconds in the future, and accepts each signature only once in that window.
   Bots cannot log in. A Telegram id sent by the browser is never trusted.
2. The first login creates the user and an empty profile (`displayName: null`).
   `telegram_user_id` is unique, so concurrent first logins resolve to one
   account. Later logins refresh the Telegram name and username.
3. The response holds a 15-minute access token (HS256 JWT: `sub` user id, `sid`
   session id) and a refresh token valid for 30 days, renewed on each refresh.
4. `POST /auth/refresh` rotates the refresh token. Presenting a superseded refresh
   token revokes the whole session (reuse detection, GDD §16).
5. Every authenticated request re-checks the session and account status, so
   logout and bans apply at once.

### Display names

Chosen by the player during onboarding and changeable later from Profile
(product decision P1). 3-32 Unicode code points after NFKC normalization and
whitespace collapsing: letters (with combining marks) and digits of any script,
joined by single spaces, dots, dashes, underscores or apostrophes (for Uzbek
names such as O‘tkir). Not digits only, and not a reserved name (`nova`,
`admin`, ...). Unique regardless of case. Validation failures return 400 with the
rule as the issue message (`TOO_SHORT`, `TOO_LONG`, `INVALID_CHARACTERS`,
`RESERVED`); a taken name returns 409 `DISPLAY_NAME_TAKEN`.

## Deviations from GDD §15

- World events are served only under `/events`. The duplicate `/world/events`
  routes are dropped.
- Two health endpoints are added, for container orchestration.
- `PATCH /me/profile` requires an `Idempotency-Key` although it is not a POST:
  claiming a unique name is a contested write.
- `GET /world/map` takes `radius` (regions around `x, y`) instead of `zoom`
  (DECISIONS.md T28).
- `GET /world/regions/:regionX/:regionY/sites`, `/world/history` and events come
  in later sprints.
- `POST /auth/telegram` and `POST /auth/refresh` return `{ tokens, me, isNewUser }`;
  the GDD's "user summary" is the full `MeResponse`.
