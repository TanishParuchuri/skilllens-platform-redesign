-- Phase 5: tenant isolation for invitations and shared question collections.

ALTER TABLE institution_invitations ENABLE ROW LEVEL SECURITY;
--> statement-breakpoint
ALTER TABLE institution_invitations FORCE ROW LEVEL SECURITY;
--> statement-breakpoint
-- Only staff of the inviting institution (or trusted system code that verified a token) can see or change invitations.
CREATE POLICY invitations_staff ON institution_invitations FOR ALL
  USING (app_bypass() OR (institution_id = app_institution() AND app_is_staff()))
  WITH CHECK (app_bypass() OR (institution_id = app_institution() AND app_is_staff()));
--> statement-breakpoint

-- Collections: the owner always; other staff of the same institution only when shared.
DROP POLICY IF EXISTS collections_access ON question_collections;
--> statement-breakpoint
CREATE POLICY collections_read ON question_collections FOR SELECT
  USING (app_bypass() OR owner_id = app_user()
         OR (institution_id IS NOT NULL AND institution_id = app_institution() AND visibility = 'institution' AND app_is_staff()));
--> statement-breakpoint
CREATE POLICY collections_write ON question_collections FOR ALL
  USING (app_bypass() OR owner_id = app_user())
  WITH CHECK (app_bypass() OR (owner_id = app_user() AND (institution_id IS NULL OR institution_id = app_institution())));
--> statement-breakpoint

CREATE INDEX IF NOT EXISTS attempts_assessment_idx ON assessment_attempts (assessment_id, user_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS assignments_class_idx ON assessment_assignments (class_id);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS memberships_inst_role_idx ON institution_memberships (institution_id, role, status);
