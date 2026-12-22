-- CreateEnum
CREATE TYPE "TerritoryStatus" AS ENUM ('CLAIMED', 'CONTESTED', 'PROTECTED');

-- CreateEnum
CREATE TYPE "SiteType" AS ENUM ('DEPOSIT', 'ANOMALY', 'RUIN', 'LANDMARK');

-- CreateEnum
CREATE TYPE "BuildingStatus" AS ENUM ('PLANNED', 'UNDER_CONSTRUCTION', 'ACTIVE', 'DAMAGED', 'DISABLED', 'DESTROYED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'COMPLETED', 'FAILED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "HistoryVisibility" AS ENUM ('PUBLIC', 'SETTLEMENT', 'PRIVATE');

-- CreateTable
CREATE TABLE "resources" (
    "code" VARCHAR(24) NOT NULL,
    "name_key" VARCHAR(64) NOT NULL,
    "description_key" VARCHAR(128) NOT NULL,
    "max_stack" BIGINT,
    "is_tradeable" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "resources_pkey" PRIMARY KEY ("code")
);

-- CreateTable
CREATE TABLE "inventories" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "resource_code" VARCHAR(24) NOT NULL,
    "quantity" BIGINT NOT NULL DEFAULT 0,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "inventories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "resource_ledger" (
    "id" UUID NOT NULL,
    "player_id" UUID NOT NULL,
    "resource_code" VARCHAR(24) NOT NULL,
    "delta" BIGINT NOT NULL,
    "balance_after" BIGINT NOT NULL,
    "reason_code" VARCHAR(48) NOT NULL,
    "reference_type" VARCHAR(32),
    "reference_id" UUID,
    "idempotency_key" VARCHAR(128) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "resource_ledger_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "starter_claims" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "region_id" UUID NOT NULL,
    "slot" SMALLINT NOT NULL,
    "origin_x" INTEGER NOT NULL,
    "origin_y" INTEGER NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "starter_claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "territories" (
    "id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "tile_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "claim_id" UUID,
    "status" "TerritoryStatus" NOT NULL,
    "claimed_at" TIMESTAMPTZ(3) NOT NULL,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "territories_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "world_sites" (
    "id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "region_id" UUID NOT NULL,
    "tile_id" UUID NOT NULL,
    "site_type" "SiteType" NOT NULL,
    "resource_code" VARCHAR(24),
    "owner_user_id" UUID,
    "reserve" INTEGER NOT NULL,
    "reserve_max" INTEGER NOT NULL,
    "reserve_updated_at" TIMESTAMPTZ(3) NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "world_sites_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "building_definitions" (
    "id" UUID NOT NULL,
    "code" VARCHAR(48) NOT NULL,
    "name_key" VARCHAR(96) NOT NULL,
    "category" VARCHAR(32) NOT NULL,
    "tier" SMALLINT NOT NULL,
    "base_cost" JSONB NOT NULL,
    "production_config" JSONB NOT NULL,
    "dependency_config" JSONB NOT NULL,
    "durability_max" INTEGER NOT NULL,
    "construction_seconds" INTEGER NOT NULL,
    "ruleset_version" INTEGER NOT NULL,
    "is_active" BOOLEAN NOT NULL DEFAULT true,

    CONSTRAINT "building_definitions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buildings" (
    "id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "tile_id" UUID NOT NULL,
    "definition_id" UUID NOT NULL,
    "owner_user_id" UUID NOT NULL,
    "status" "BuildingStatus" NOT NULL,
    "level" SMALLINT NOT NULL DEFAULT 1,
    "durability" INTEGER NOT NULL,
    "efficiency_basis_points" INTEGER NOT NULL DEFAULT 10000,
    "construction_started_at" TIMESTAMPTZ(3),
    "activated_at" TIMESTAMPTZ(3),
    "last_processed_at" TIMESTAMPTZ(3),
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "buildings_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "production_jobs" (
    "id" UUID NOT NULL,
    "user_id" UUID NOT NULL,
    "building_id" UUID,
    "site_id" UUID,
    "job_type" VARCHAR(32) NOT NULL,
    "status" "JobStatus" NOT NULL,
    "started_at" TIMESTAMPTZ(3) NOT NULL,
    "due_at" TIMESTAMPTZ(3) NOT NULL,
    "processed_at" TIMESTAMPTZ(3),
    "input_snapshot" JSONB NOT NULL DEFAULT '{}',
    "output_snapshot" JSONB,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "production_jobs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "world_history" (
    "id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "actor_user_id" UUID,
    "event_type" VARCHAR(48) NOT NULL,
    "subject_type" VARCHAR(32),
    "subject_id" UUID,
    "region_id" UUID,
    "visibility" "HistoryVisibility" NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "ruleset_version" INTEGER NOT NULL,
    "occurred_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "world_history_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "inventories_player_id_resource_code_key" ON "inventories"("player_id", "resource_code");

-- CreateIndex
CREATE UNIQUE INDEX "resource_ledger_idempotency_key_key" ON "resource_ledger"("idempotency_key");

-- CreateIndex
CREATE INDEX "resource_ledger_player_id_created_at_idx" ON "resource_ledger"("player_id", "created_at" DESC);

-- CreateIndex
CREATE INDEX "resource_ledger_reference_type_reference_id_idx" ON "resource_ledger"("reference_type", "reference_id");

-- CreateIndex
CREATE UNIQUE INDEX "starter_claims_user_id_key" ON "starter_claims"("user_id");

-- CreateIndex
CREATE UNIQUE INDEX "starter_claims_region_id_slot_key" ON "starter_claims"("region_id", "slot");

-- CreateIndex
CREATE UNIQUE INDEX "territories_tile_id_key" ON "territories"("tile_id");

-- CreateIndex
CREATE INDEX "territories_owner_user_id_idx" ON "territories"("owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "world_sites_tile_id_key" ON "world_sites"("tile_id");

-- CreateIndex
CREATE INDEX "world_sites_owner_user_id_idx" ON "world_sites"("owner_user_id");

-- CreateIndex
CREATE UNIQUE INDEX "building_definitions_code_key" ON "building_definitions"("code");

-- CreateIndex
CREATE INDEX "buildings_owner_user_id_idx" ON "buildings"("owner_user_id");

-- CreateIndex
CREATE INDEX "buildings_status_last_processed_at_idx" ON "buildings"("status", "last_processed_at");

-- CreateIndex
CREATE INDEX "production_jobs_status_due_at_idx" ON "production_jobs"("status", "due_at");

-- CreateIndex
CREATE INDEX "production_jobs_user_id_status_idx" ON "production_jobs"("user_id", "status");

-- CreateIndex
CREATE INDEX "production_jobs_building_id_idx" ON "production_jobs"("building_id");

-- CreateIndex
CREATE INDEX "world_history_world_id_occurred_at_idx" ON "world_history"("world_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "world_history_actor_user_id_occurred_at_idx" ON "world_history"("actor_user_id", "occurred_at" DESC);

-- CreateIndex
CREATE INDEX "world_history_subject_type_subject_id_idx" ON "world_history"("subject_type", "subject_id");

-- AddForeignKey
ALTER TABLE "inventories" ADD CONSTRAINT "inventories_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "inventories" ADD CONSTRAINT "inventories_resource_code_fkey" FOREIGN KEY ("resource_code") REFERENCES "resources"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_ledger" ADD CONSTRAINT "resource_ledger_player_id_fkey" FOREIGN KEY ("player_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "resource_ledger" ADD CONSTRAINT "resource_ledger_resource_code_fkey" FOREIGN KEY ("resource_code") REFERENCES "resources"("code") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "starter_claims" ADD CONSTRAINT "starter_claims_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "starter_claims" ADD CONSTRAINT "starter_claims_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "starter_claims" ADD CONSTRAINT "starter_claims_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "world_regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territories" ADD CONSTRAINT "territories_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territories" ADD CONSTRAINT "territories_tile_id_fkey" FOREIGN KEY ("tile_id") REFERENCES "world_tiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territories" ADD CONSTRAINT "territories_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "territories" ADD CONSTRAINT "territories_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "starter_claims"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_sites" ADD CONSTRAINT "world_sites_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_sites" ADD CONSTRAINT "world_sites_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "world_regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_sites" ADD CONSTRAINT "world_sites_tile_id_fkey" FOREIGN KEY ("tile_id") REFERENCES "world_tiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_sites" ADD CONSTRAINT "world_sites_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_tile_id_fkey" FOREIGN KEY ("tile_id") REFERENCES "world_tiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_definition_id_fkey" FOREIGN KEY ("definition_id") REFERENCES "building_definitions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "buildings" ADD CONSTRAINT "buildings_owner_user_id_fkey" FOREIGN KEY ("owner_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_building_id_fkey" FOREIGN KEY ("building_id") REFERENCES "buildings"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "production_jobs" ADD CONSTRAINT "production_jobs_site_id_fkey" FOREIGN KEY ("site_id") REFERENCES "world_sites"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_history" ADD CONSTRAINT "world_history_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_history" ADD CONSTRAINT "world_history_actor_user_id_fkey" FOREIGN KEY ("actor_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_history" ADD CONSTRAINT "world_history_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "world_regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
