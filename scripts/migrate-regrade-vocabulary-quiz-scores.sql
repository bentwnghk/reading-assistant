-- ─── Data migration: re-grade vocabulary quiz scores (v9.22) ─────────────────
-- The vocabulary quiz's typed questions (`type-blank`) now accept answers that
-- omit the first letter of each word — the letters the hint above the input
-- already shows — matching the spelling game's fill-blanks convention
-- ("at" counts for "cat"; "ice ream" / "ce cream" / "ce ream" for "ice cream").
-- Attempts graded BEFORE that change stored a strict score in
-- reading_sessions.vocabulary_quiz_score, so affected students show lower
-- marks than the current grading would give them. This migration re-grades
-- every stored attempt with the same lenient rule and fixes the score.
--
-- What it does NOT touch (point-in-time data, not "the mark"):
--   - per-word SRS mastery/review counts (PATCHed at play time)
--   - vocabulary_review_sessions rows behind the vocabulary analytics
--   - activity_logs / weekly_stats / leaderboard / achievements
--   - the vocabulary_quiz JSONB itself (only the scalar score changes)
--
-- Requirements: reading_sessions (init-db.sql). The reading_sessions
-- updated_at trigger is disabled inside the transaction so re-graded sessions
-- keep their place in the session list (it orders by updated_at DESC); the
-- ALTER TABLE statements are transactional, so a failure rolls the trigger
-- state back together with the score writes. Needs table ownership (the
-- docker-compose POSTGRES_USER owns the table) and a quiet moment — the
-- trigger toggle takes a brief ACCESS EXCLUSIVE lock.
--
-- Idempotent: safe to run multiple times (a re-run changes 0 rows).
-- No schema changes. The helper functions are dropped at the end.
-- Equivalent JS implementation with richer reporting (dry-run flip listing):
--   scripts/regrade-vocabulary-quiz-score.mts — running either once is enough.

-- Mirrors normalizeTypedAnswer (src/utils/vocabulary.ts): lowercase, collapse
-- whitespace runs to a single space, trim.
CREATE OR REPLACE FUNCTION migrate_norm_typed_answer(value TEXT)
RETURNS TEXT
LANGUAGE sql
IMMUTABLE
AS $$
  SELECT btrim(regexp_replace(lower(value), '\s+', ' ', 'g'));
$$;

-- Lenient typed-answer grading (isQuizAnswerCorrect for type-blank): the same
-- number of words, each typed in full OR without its first letter. An empty
-- word never matches (the app requires word.length > 0); missing answers are
-- never correct.
CREATE OR REPLACE FUNCTION migrate_typed_answer_correct(given TEXT, correct TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
IMMUTABLE
AS $$
DECLARE
  given_words  TEXT[];
  correct_words TEXT[];
  i INTEGER;
  gw TEXT;
  cw TEXT;
BEGIN
  IF given IS NULL OR correct IS NULL THEN
    RETURN FALSE;
  END IF;
  given_words   := string_to_array(migrate_norm_typed_answer(given), ' ');
  correct_words := string_to_array(migrate_norm_typed_answer(correct), ' ');
  IF COALESCE(array_length(given_words, 1), 0) <> COALESCE(array_length(correct_words, 1), 0) THEN
    RETURN FALSE;
  END IF;
  FOR i IN 1 .. COALESCE(array_length(correct_words, 1), 0) LOOP
    gw := given_words[i];
    cw := correct_words[i];
    IF gw IS NULL OR gw = '' THEN
      RETURN FALSE;
    END IF;
    IF gw <> cw AND gw <> substr(cw, 2) THEN
      RETURN FALSE;
    END IF;
  END LOOP;
  RETURN TRUE;
END;
$$;

BEGIN;

-- ─── 1. Compute the re-graded score for every stored attempt ────────────────
-- vocabulary_quiz is only written on quiz completion, one element per question
-- with the stored userAnswer. A question counts toward the total when it is an
-- object with a string correctAnswer (malformed entries are skipped, matching
-- the app). Multiple-choice grading stays an exact string compare.
-- Grading is materialized once so the preview and the UPDATE cannot diverge.
CREATE TEMP TABLE vocabulary_quiz_regrade_plan
ON COMMIT DROP
AS
WITH per_question AS (
  SELECT
    rs.id AS session_id,
    rs.vocabulary_quiz_score AS stored_score,
    elems.question ->> 'type' AS q_type,
    elems.question ->> 'userAnswer' AS given,
    elems.question ->> 'correctAnswer' AS correct,
    -- What the app graded BEFORE the lenient change (strict full-word compare)
    (CASE
       WHEN elems.question ->> 'type' = 'type-blank'
         THEN migrate_norm_typed_answer(elems.question ->> 'userAnswer')
              = migrate_norm_typed_answer(elems.question ->> 'correctAnswer')
       ELSE elems.question ->> 'userAnswer' = elems.question ->> 'correctAnswer'
     END) AS strict_correct,
    -- What the app grades NOW
    (CASE
       WHEN elems.question ->> 'type' = 'type-blank'
         THEN migrate_typed_answer_correct(
                elems.question ->> 'userAnswer',
                elems.question ->> 'correctAnswer')
       ELSE elems.question ->> 'userAnswer' = elems.question ->> 'correctAnswer'
     END) AS lenient_correct
  FROM reading_sessions rs
  CROSS JOIN LATERAL jsonb_array_elements(rs.vocabulary_quiz) AS elems(question)
  WHERE jsonb_array_length(rs.vocabulary_quiz) > 0
    AND jsonb_typeof(elems.question) = 'object'
    AND jsonb_typeof(elems.question -> 'correctAnswer') = 'string'
)
SELECT
  session_id,
  MIN(stored_score) AS stored_score,
  COUNT(*) AS total,
  COUNT(*) FILTER (WHERE lenient_correct IS TRUE) AS lenient_correct,
  COUNT(*) FILTER (WHERE strict_correct IS TRUE) AS strict_correct,
  COUNT(*) FILTER (WHERE strict_correct IS FALSE AND lenient_correct IS TRUE) AS flips,
  string_agg(
    CASE
      WHEN strict_correct IS FALSE AND lenient_correct IS TRUE AND q_type = 'type-blank'
        THEN given || ' → ' || correct
    END,
    '; '
  ) AS flips_detail,
  round(
    (COUNT(*) FILTER (WHERE lenient_correct IS TRUE))::numeric / COUNT(*) * 100
  )::int AS new_score
FROM per_question
GROUP BY session_id;

-- ─── 2. Preview: attempts whose score changes ───────────────────────────────
-- Rows here are exactly what the UPDATE below rewrites. A re-run prints none.
SELECT
  plan.session_id,
  rs.user_id,
  COALESCE(rs.doc_title, '(untitled)') AS doc_title,
  plan.stored_score AS old_score,
  plan.new_score AS new_score,
  plan.flips AS flipped_answers,
  plan.flips_detail AS flipped_answers_detail
FROM vocabulary_quiz_regrade_plan plan
JOIN reading_sessions rs ON rs.id = plan.session_id
WHERE plan.stored_score IS DISTINCT FROM plan.new_score
ORDER BY rs.user_id, rs.id;

-- ─── 3. Apply: update only the rows whose score actually changes ────────────
-- updated_at is preserved by disabling the trigger for this transaction.
ALTER TABLE reading_sessions DISABLE TRIGGER update_reading_sessions_updated_at;

UPDATE reading_sessions rs
SET vocabulary_quiz_score = plan.new_score
FROM vocabulary_quiz_regrade_plan plan
WHERE rs.id = plan.session_id
  AND rs.vocabulary_quiz_score IS DISTINCT FROM plan.new_score;

ALTER TABLE reading_sessions ENABLE TRIGGER update_reading_sessions_updated_at;

COMMIT;

DROP FUNCTION IF EXISTS migrate_typed_answer_correct(TEXT, TEXT);
DROP FUNCTION IF EXISTS migrate_norm_typed_answer(TEXT);

-- ─── Optional post-checks ───────────────────────────────────────────────────
-- Re-run this file after applying: the preview (section 2) must print 0 rows.
--
-- Spot-check one session against its stored answers:
--   SELECT id, vocabulary_quiz_score, vocabulary_quiz
--     FROM reading_sessions
--    WHERE id = '<session id>';
