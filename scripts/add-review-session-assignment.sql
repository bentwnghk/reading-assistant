-- Review sessions completed on an assignment working copy are soft-linked to
-- the assignment (mirrors reading_sessions.assignment_id — plain TEXT, no FK,
-- so the history survives assignment deletion). Teacher dashboards then apply
-- the same session-visibility rule to review activity as to the working copy
-- itself: assignment-linked vocab-quiz / spelling / flashcard rounds are
-- attributed to the ASSIGNING teacher, so they no longer leak into the
-- "My Classes" aggregates of the student's other teachers (they still appear
-- in school-wide admin scopes and in the student's own history).

ALTER TABLE vocabulary_review_sessions
  ADD COLUMN IF NOT EXISTS assignment_id TEXT;

CREATE INDEX IF NOT EXISTS idx_review_sessions_assignment
  ON vocabulary_review_sessions(assignment_id);
