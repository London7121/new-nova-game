-- World invariants Prisma cannot express (GDD §14).
ALTER TABLE "world_tiles"
  ADD CONSTRAINT "world_tiles_local_x_check" CHECK ("local_x" BETWEEN 0 AND 31),
  ADD CONSTRAINT "world_tiles_local_y_check" CHECK ("local_y" BETWEEN 0 AND 31),
  ADD CONSTRAINT "world_tiles_elevation_check" CHECK ("elevation" BETWEEN 0 AND 255),
  ADD CONSTRAINT "world_tiles_hazard_level_check" CHECK ("hazard_level" BETWEEN 0 AND 3);

ALTER TABLE "world_regions"
  ADD CONSTRAINT "world_regions_discovered_at_check"
    CHECK (("state" = 'GENERATED') = ("discovered_at" IS NULL));

-- A region is discovered once; later visitors do not get a second record.
CREATE UNIQUE INDEX "discoveries_region_once"
  ON "discoveries" ("region_id") WHERE "discovery_type" = 'REGION';

-- Discoveries are history: append-only.
CREATE FUNCTION "discoveries_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'discoveries is append-only';
END;
$$;

CREATE TRIGGER "discoveries_no_update_delete"
  BEFORE UPDATE OR DELETE ON "discoveries"
  FOR EACH ROW EXECUTE FUNCTION "discoveries_append_only"();
