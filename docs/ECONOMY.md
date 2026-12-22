# Economy

Implemented in `packages/economy` from Sprint 3. Until then this file only
fixes the constraints from GDD §9 and §14.

- Resources: MATTER, ENERGY, CRYSTAL, DATA, RELIC. They exist only inside the
  game; there is no cash-out.
- Quantities are safe non-negative integers (`assertQuantity`).
- Every mutation writes an append-only ledger row (owner, resource, signed delta,
  balance after, reason, reference, idempotency key) in the same transaction as
  the inventory update.
- Production is computed from `last_processed_at`:
  `output = base_rate × efficiency × condition × modifiers × elapsed_time`. It is
  capped by storage and by an offline-accumulation limit, using integer
  arithmetic with explicit rounding.
- Balance values are versioned configuration, never constants hidden in code.
