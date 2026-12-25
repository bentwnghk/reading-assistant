-- ─── Data migration: re-grade assignment submission quiz scores (v9.22) ─────
-- Follow-up to migrate-regrade-vocabulary-quiz-scores.sql. That migration
-- corrected reading_sessions.vocabulary_quiz_score for attempts graded under
-- the strict typed-answer rule, but the teacher assignment detail page (and
-- the student scores summary card) read the CACHED scores on
-- assignment_submissions — written only when the student saves
-- (syncSubmissionMetrics, src/lib/assignments.ts). Those caches still hold the
-- strict scores, so affected students keep showing their old marks.
--
-- This migration re-syncs assignment_submissions.vocabulary_quiz_score from
-- the corrected session rows, applying exactly the cache rule the app itself
-- uses: the session's score when reading_sessions.vocab_quizzes_completed > 0
-- (COALESCE to 0), otherwise NULL ("not started", renders as "-"). Rows whose
-- cache already matches are left untouched; submissions without a live
-- working copy (student_session_id NULL) are out of reach and keep theirs.
--
-- The cached progress column is NOT touched: getAssignment re-syncs it from
-- the live session rows on every read (syncAssignmentProgressCache), so it
-- self-heals the next time the assignment is opened. Other cached score
-- columns are untouched — only the vocabulary quiz grading changed.
--
-- Requires: migrate-regrade-vocabulary-quiz-scores.sql (sessions must already
-- hold their corrected scores) and add-assignments.sql. No trigger handling
-- needed — assignment_submissions has no updated_at column or trigger.
-- Idempotent: safe to run multiple times (a re-run changes 0 rows).
-- No schema changes.

BEGIN;

-- ─── 1. Preview: cached scores that will change ─────────────────────────────
-- Rows here are exactly what the UPDATE below rewrites. A re-run prints none.
SELECT
  sub.assignment_id,
  sub.student_id,
  sub.vocabulary_quiz_score AS old_cache,
  CASE
    WHEN rs.vocab_quizzes_completed > 0 THEN COALESCE(rs.vocabulary_quiz_score, 0)
  END AS new_cache
FROM assignment_submissions sub
JOIN reading_sessions rs ON rs.id = sub.student_session_id
WHERE sub.vocabulary_quiz_score IS DISTINCT FROM (
  CASE
    WHEN rs.vocab_quizzes_completed > 0 THEN COALESCE(rs.vocabulary_quiz_score, 0)
  END
)
ORDER BY sub.assignment_id, sub.student_id;

-- ─── 2. Apply: re-sync the cached quiz score from the corrected session ─────
UPDATE assignment_submissions sub
SET vocabulary_quiz_score = (
  CASE
    WHEN rs.vocab_quizzes_completed > 0 THEN COALESCE(rs.vocabulary_quiz_score, 0)
  END
)
FROM reading_sessions rs
WHERE rs.id = sub.student_session_id
  AND sub.vocabulary_quiz_score IS DISTINCT FROM (
    CASE
      WHEN rs.vocab_quizzes_completed > 0 THEN COALESCE(rs.vocabulary_quiz_score, 0)
    END
  );

COMMIT;

-- ─── Optional post-checks ───────────────────────────────────────────────────
-- Re-run this file after applying: the preview (section 1) must print 0 rows.
--
-- Spot-check one assignment's roster against the students' sessions:
--   SELECT s.student_id, s.vocabulary_quiz_score AS cache,
--          r.vocabulary_quiz_score AS session_score, r.vocab_quizzes_completed
--     FROM assignment_submissions s
--     LEFT JOIN reading_sessions r ON r.id = s.student_session_id
--    WHERE s.assignment_id = '<assignment id>';
