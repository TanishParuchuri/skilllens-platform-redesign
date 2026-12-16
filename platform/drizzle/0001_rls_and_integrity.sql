-- SkillLens: tenant isolation (Row Level Security), immutable question versions, append-only audit log.
--
-- The application sets these transaction-local settings (set_config(..., true)) inside every
-- transaction that touches tenant data — see src/db/context.ts:
--   app.user_id          uuid of the signed-in user
--   app.institution_id   uuid of the active institution (if any)
--   app.institution_role institution_admin | department_head | teacher | student
--   app.bypass_rls       'on' only for platform-admin and system code paths, after an app-level permission check
-- When nothing is set, institution-owned rows are invisible and cannot be written (fail closed).

CREATE EXTENSION IF NOT EXISTS pg_trgm;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_bypass() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT coalesce(current_setting('app.bypass_rls', true), '') = 'on' $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_user() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.user_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_institution() RETURNS uuid LANGUAGE sql STABLE AS
$$ SELECT nullif(current_setting('app.institution_id', true), '')::uuid $$;
--> statement-breakpoint
CREATE OR REPLACE FUNCTION app_is_staff() RETURNS boolean LANGUAGE sql STABLE AS
$$ SELECT coalesce(current_setting('app.institution_role', true), '') IN ('institution_admin', 'department_head', 'teacher') $$;
--> statement-breakpoint

-- ── Content that is either global (institution_id IS NULL) or owned by one institution ──
-- Anyone may read global rows; institution rows only inside that institution's context.
-- Writes: institution rows only inside their own institution; global rows only via bypass (platform staff).
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY[
    'question_banks', 'questions', 'question_versions', 'answer_options', 'question_status_history',
    'question_reviews', 'question_collection_items', 'media_assets', 'revision_resources', 'flashcards',
    'assessments', 'assessment_questions'
  ] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_read ON %I FOR SELECT
      USING (app_bypass() OR institution_id IS NULL OR institution_id = app_institution())$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_insert ON %I FOR INSERT
      WITH CHECK (app_bypass() OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_update ON %I FOR UPDATE
      USING (app_bypass() OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))
      WITH CHECK (app_bypass() OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_delete ON %I FOR DELETE
      USING (app_bypass() OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))$p$, t);
  END LOOP;
END $$;
--> statement-breakpoint

-- ── Strictly institution-owned organisational data ──
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['departments', 'class_groups', 'assessment_assignments'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_read ON %I FOR SELECT
      USING (app_bypass() OR institution_id = app_institution())$p$, t);
    EXECUTE format($p$CREATE POLICY tenant_write ON %I FOR ALL
      USING (app_bypass() OR (institution_id = app_institution() AND app_is_staff()))
      WITH CHECK (app_bypass() OR (institution_id = app_institution() AND app_is_staff()))$p$, t);
  END LOOP;
END $$;
--> statement-breakpoint

-- Memberships: a user can always see their own memberships (to pick an institution);
-- institution staff can see their institution's; only institution admins (or bypass) can change them.
ALTER TABLE institution_memberships ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE institution_memberships FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY membership_read ON institution_memberships FOR SELECT
  USING (app_bypass() OR user_id = app_user() OR (institution_id = app_institution() AND app_is_staff()));
--> statement-breakpoint
CREATE POLICY membership_write ON institution_memberships FOR ALL
  USING (app_bypass() OR (institution_id = app_institution() AND current_setting('app.institution_role', true) = 'institution_admin'))
  WITH CHECK (app_bypass() OR (institution_id = app_institution() AND current_setting('app.institution_role', true) = 'institution_admin'));
--> statement-breakpoint
ALTER TABLE class_members ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE class_members FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY class_members_read ON class_members FOR SELECT
  USING (app_bypass() OR user_id = app_user() OR (institution_id = app_institution() AND app_is_staff()));
--> statement-breakpoint
CREATE POLICY class_members_write ON class_members FOR ALL
  USING (app_bypass() OR (institution_id = app_institution() AND app_is_staff()))
  WITH CHECK (app_bypass() OR (institution_id = app_institution() AND app_is_staff()));
--> statement-breakpoint

-- ── Student work: owned by the student; visible to staff of the institution it was done for ──
DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['assessment_attempts', 'attempt_questions', 'student_responses', 'question_reports'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY owner_or_staff_read ON %I FOR SELECT
      USING (app_bypass() OR user_id = app_user()
             OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))$p$, t);
    EXECUTE format($p$CREATE POLICY owner_insert ON %I FOR INSERT
      WITH CHECK (app_bypass() OR (user_id = app_user()
                  AND (institution_id IS NULL OR institution_id = app_institution())))$p$, t);
    EXECUTE format($p$CREATE POLICY owner_or_staff_update ON %I FOR UPDATE
      USING (app_bypass() OR user_id = app_user()
             OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))
      WITH CHECK (app_bypass() OR user_id = app_user()
             OR (institution_id IS NOT NULL AND institution_id = app_institution() AND app_is_staff()))$p$, t);
  END LOOP;
END $$;
--> statement-breakpoint

-- Collections: personal (institution_id NULL → owner only) or shared within an institution.
ALTER TABLE question_collections ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE question_collections FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
CREATE POLICY collections_access ON question_collections FOR ALL
  USING (app_bypass() OR owner_id = app_user() OR (institution_id IS NOT NULL AND institution_id = app_institution()))
  WITH CHECK (app_bypass() OR (owner_id = app_user() AND (institution_id IS NULL OR institution_id = app_institution())));
--> statement-breakpoint

-- ── Immutable question versions and their options ──
CREATE OR REPLACE FUNCTION forbid_version_mutation() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF TG_OP = 'DELETE' AND coalesce(current_setting('app.allow_hard_delete', true), '') = 'on' THEN
    RETURN OLD;
  END IF;
  RAISE EXCEPTION '% is immutable: create a new question version instead (% blocked)', TG_TABLE_NAME, TG_OP
    USING ERRCODE = 'check_violation';
END $$;
--> statement-breakpoint
CREATE TRIGGER question_versions_immutable BEFORE UPDATE OR DELETE ON question_versions
  FOR EACH ROW EXECUTE FUNCTION forbid_version_mutation();
--> statement-breakpoint
CREATE TRIGGER answer_options_immutable BEFORE UPDATE OR DELETE ON answer_options
  FOR EACH ROW EXECUTE FUNCTION forbid_version_mutation();
--> statement-breakpoint
CREATE TRIGGER audit_logs_append_only BEFORE UPDATE OR DELETE ON audit_logs
  FOR EACH ROW EXECUTE FUNCTION forbid_version_mutation();
--> statement-breakpoint

-- A question's institution must match its bank's (no smuggling questions across tenants).
CREATE OR REPLACE FUNCTION question_tenant_matches_bank() RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE bank_inst uuid;
BEGIN
  SELECT institution_id INTO bank_inst FROM question_banks WHERE id = NEW.bank_id;
  IF NEW.institution_id IS DISTINCT FROM bank_inst THEN
    RAISE EXCEPTION 'question.institution_id must equal its bank''s institution_id' USING ERRCODE = 'check_violation';
  END IF;
  RETURN NEW;
END $$;
--> statement-breakpoint
CREATE TRIGGER questions_tenant_matches_bank BEFORE INSERT OR UPDATE OF bank_id, institution_id ON questions
  FOR EACH ROW EXECUTE FUNCTION question_tenant_matches_bank();
--> statement-breakpoint

-- Pointers from questions to their versions.
ALTER TABLE questions ADD CONSTRAINT questions_current_version_fk
  FOREIGN KEY (current_version_id) REFERENCES question_versions(id) DEFERRABLE INITIALLY DEFERRED;
--> statement-breakpoint
ALTER TABLE questions ADD CONSTRAINT questions_published_version_fk
  FOREIGN KEY (published_version_id) REFERENCES question_versions(id) DEFERRABLE INITIALLY DEFERRED;
