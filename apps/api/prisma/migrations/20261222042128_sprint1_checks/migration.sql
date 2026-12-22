-- Invariants Prisma cannot express (GDD §14). Kept in their own migration.
ALTER TABLE "player_profiles"
  ADD CONSTRAINT "player_profiles_level_check" CHECK ("level" >= 1),
  ADD CONSTRAINT "player_profiles_creation_xp_check" CHECK ("creation_xp" >= 0),
  ADD CONSTRAINT "player_profiles_legacy_score_check" CHECK ("legacy_score" >= 0),
  ADD CONSTRAINT "player_profiles_display_name_pair_check"
    CHECK (("display_name" IS NULL) = ("display_name_key" IS NULL));

ALTER TABLE "auth_sessions"
  ADD CONSTRAINT "auth_sessions_revoked_pair_check"
    CHECK (("revoked_at" IS NULL) = ("revoked_reason" IS NULL));

-- The audit log is append-only.
CREATE FUNCTION "audit_logs_append_only"() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  RAISE EXCEPTION 'audit_logs is append-only';
END;
$$;

CREATE TRIGGER "audit_logs_no_update_delete"
  BEFORE UPDATE OR DELETE ON "audit_logs"
  FOR EACH ROW EXECUTE FUNCTION "audit_logs_append_only"();
