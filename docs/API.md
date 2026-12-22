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
- Critical POSTs require an `Idempotency-Key` header. Enforcement arrives with
  the first critical write, in Sprint 1.
- Request bodies, queries and params are validated with Zod via
  `@Body({ schema })`, `@Query({ schema })` and `@Param({ schema })`. A failure
  returns `VALIDATION_ERROR`, with `details.issues = [{ path, message }]`.
- Lists use cursor pagination (`?cursor=`).

## Implemented endpoints

| Method | Path                  | Description                                                                                       |
| ------ | --------------------- | ------------------------------------------------------------------------------------------------- |
| GET    | `/api/v1/health/live` | Liveness. `{ status: "ok" }` while the process is up                                              |
| GET    | `/api/v1/health`      | Readiness. 200 with database and Redis checks, or 503 `SERVICE_UNAVAILABLE` with `details.health` |

## Deviations from GDD §15

- World events are served only under `/events`. The duplicate `/world/events`
  routes are dropped.
- Two health endpoints are added, for container orchestration.
