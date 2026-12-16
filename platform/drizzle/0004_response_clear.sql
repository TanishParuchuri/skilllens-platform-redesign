-- Students may clear (delete) their own answer, but only while that attempt is still in progress.
CREATE POLICY owner_delete_in_progress ON student_responses FOR DELETE
  USING (app_bypass() OR (user_id = app_user() AND EXISTS (
    SELECT 1 FROM assessment_attempts a WHERE a.id = attempt_id AND a.user_id = app_user() AND a.status = 'in_progress')));
