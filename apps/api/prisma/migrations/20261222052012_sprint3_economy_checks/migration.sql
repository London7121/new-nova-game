-- Economy invariants Prisma cannot express (GDD §14, "Database invariants").

-- Resources (GDD §9).
INSERT INTO "resources" ("code", "name_key", "description_key", "max_stack", "is_tradeable") VALUES
  ('MATTER',  'resource.matter.name',  'resource.matter.description',  NULL, true),
  ('ENERGY',  'resource.energy.name',  'resource.energy.description',  NULL, true),
  ('CRYSTAL', 'resource.crystal.name', 'resource.crystal.description', NULL, true),
  ('DATA',    'resource.data.name',    'resource.data.description',    NULL, true),
  ('RELIC',   'resource.relic.name',   'resource.relic.description',   NULL, true);

-- Resource quantity is never negative; ledger rows always change something.
ALTER TABLE "inventories"
  ADD CONSTRAINT "inventories_quantity_check" CHECK ("quantity" >= 0);
ALTER TABLE "resource_ledger"
  ADD CONSTRAINT "resource_ledger_delta_check" CHECK ("delta" <> 0),
  ADD CONSTRAINT "resource_ledger_balance_after_check" CHECK ("balance_after" >= 0);

ALTER TABLE "starter_claims"
  ADD CONSTRAINT "starter_claims_slot_check" CHECK ("slot" BETWEEN 0 AND 15);

ALTER TABLE "world_sites"
  ADD CONSTRAINT "world_sites_reserve_check" CHECK ("reserve" BETWEEN 0 AND "reserve_max"),
  ADD CONSTRAINT "world_sites_deposit_resource_check"
    CHECK (("site_type" = 'DEPOSIT') = ("resource_code" IS NOT NULL));

ALTER TABLE "buildings"
  ADD CONSTRAINT "buildings_durability_check" CHECK ("durability" >= 0),
  ADD CONSTRAINT "buildings_efficiency_check" CHECK ("efficiency_basis_points" BETWEEN 0 AND 10000),
  ADD CONSTRAINT "buildings_level_check" CHECK ("level" >= 1);

-- A tile has at most one standing building (correction 1).
CREATE UNIQUE INDEX "buildings_tile_standing"
  ON "buildings" ("tile_id") WHERE "status" NOT IN ('DESTROYED', 'CANCELLED');

-- A job targets exactly what its type says.
ALTER TABLE "production_jobs"
  ADD CONSTRAINT "production_jobs_type_check" CHECK ("job_type" IN ('CONSTRUCTION', 'GATHER')),
  ADD CONSTRAINT "production_jobs_target_check" CHECK (
    ("job_type" = 'CONSTRUCTION' AND "building_id" IS NOT NULL AND "site_id" IS NULL) OR
    ("job_type" = 'GATHER' AND "site_id" IS NOT NULL AND "building_id" IS NULL)
  ),
  ADD CONSTRAINT "production_jobs_due_check" CHECK ("due_at" >= "started_at");

-- One gathering job at a time per player (P8).
CREATE UNIQUE INDEX "production_jobs_one_gather"
  ON "production_jobs" ("user_id") WHERE "job_type" = 'GATHER' AND "status" = 'PENDING';

-- Ledger and history are append-only.
CREATE FUNCTION "reject_update_delete"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION '% is append-only', TG_TABLE_NAME;
END;
$$;

CREATE TRIGGER "resource_ledger_no_update_delete"
  BEFORE UPDATE OR DELETE ON "resource_ledger"
  FOR EACH ROW EXECUTE FUNCTION "reject_update_delete"();

CREATE TRIGGER "world_history_no_update_delete"
  BEFORE UPDATE OR DELETE ON "world_history"
  FOR EACH ROW EXECUTE FUNCTION "reject_update_delete"();
