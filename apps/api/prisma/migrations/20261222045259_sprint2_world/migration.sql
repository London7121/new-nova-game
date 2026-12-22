-- CreateEnum
CREATE TYPE "WorldStatus" AS ENUM ('ACTIVE', 'MAINTENANCE');

-- CreateEnum
CREATE TYPE "RegionState" AS ENUM ('GENERATED', 'DISCOVERED', 'MODIFIED');

-- CreateTable
CREATE TABLE "world_configs" (
    "id" UUID NOT NULL,
    "world_key" VARCHAR(32) NOT NULL,
    "world_seed" VARCHAR(128) NOT NULL,
    "generator_version" INTEGER NOT NULL,
    "ruleset_version" INTEGER NOT NULL DEFAULT 1,
    "status" "WorldStatus" NOT NULL DEFAULT 'ACTIVE',
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "world_configs_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "world_regions" (
    "id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "region_x" INTEGER NOT NULL,
    "region_y" INTEGER NOT NULL,
    "seed" VARCHAR(128) NOT NULL,
    "archetype" VARCHAR(32) NOT NULL,
    "generator_version" INTEGER NOT NULL,
    "state" "RegionState" NOT NULL,
    "metadata" JSONB NOT NULL DEFAULT '{}',
    "discovered_at" TIMESTAMPTZ(3),
    "version" INTEGER NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "world_regions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "world_tiles" (
    "id" UUID NOT NULL,
    "region_id" UUID NOT NULL,
    "local_x" SMALLINT NOT NULL,
    "local_y" SMALLINT NOT NULL,
    "terrain" VARCHAR(32) NOT NULL,
    "elevation" SMALLINT NOT NULL,
    "hazard_level" SMALLINT NOT NULL DEFAULT 0,
    "created_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMPTZ(3) NOT NULL,

    CONSTRAINT "world_tiles_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "discoveries" (
    "id" UUID NOT NULL,
    "world_id" UUID NOT NULL,
    "region_id" UUID NOT NULL,
    "tile_id" UUID,
    "discovered_by_user_id" UUID NOT NULL,
    "discovery_type" VARCHAR(32) NOT NULL,
    "payload" JSONB NOT NULL DEFAULT '{}',
    "discovered_at" TIMESTAMPTZ(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "discoveries_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "world_configs_world_key_key" ON "world_configs"("world_key");

-- CreateIndex
CREATE UNIQUE INDEX "world_regions_world_id_region_x_region_y_key" ON "world_regions"("world_id", "region_x", "region_y");

-- CreateIndex
CREATE UNIQUE INDEX "world_tiles_region_id_local_x_local_y_key" ON "world_tiles"("region_id", "local_x", "local_y");

-- CreateIndex
CREATE INDEX "discoveries_discovered_by_user_id_discovered_at_idx" ON "discoveries"("discovered_by_user_id", "discovered_at" DESC);

-- CreateIndex
CREATE INDEX "discoveries_region_id_idx" ON "discoveries"("region_id");

-- AddForeignKey
ALTER TABLE "world_regions" ADD CONSTRAINT "world_regions_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "world_tiles" ADD CONSTRAINT "world_tiles_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "world_regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discoveries" ADD CONSTRAINT "discoveries_world_id_fkey" FOREIGN KEY ("world_id") REFERENCES "world_configs"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discoveries" ADD CONSTRAINT "discoveries_region_id_fkey" FOREIGN KEY ("region_id") REFERENCES "world_regions"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discoveries" ADD CONSTRAINT "discoveries_tile_id_fkey" FOREIGN KEY ("tile_id") REFERENCES "world_tiles"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "discoveries" ADD CONSTRAINT "discoveries_discovered_by_user_id_fkey" FOREIGN KEY ("discovered_by_user_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;
