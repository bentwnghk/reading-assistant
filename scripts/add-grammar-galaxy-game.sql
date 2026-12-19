-- Grammar Galaxy 3D game — per-game high score, accuracy, completion counter,
-- AI-generated challenge cache, and the activity type that feeds the
-- leaderboard / My Stats / achievements.
--
-- Mirrors the columns of the other five grammar games (see
-- scripts/add-grammar-games.sql and scripts/add-grammar-game-per-game-accuracy.sql).
-- Re-runnable: every statement is idempotent.
ALTER TABLE reading_sessions
  ADD COLUMN IF NOT EXISTS grammar_galaxy_high_score INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grammar_galaxy_accuracy INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grammar_galaxy_completed INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grammar_galaxy_challenges JSONB DEFAULT '[]'::jsonb;

-- Accept 'grammar_galaxy_complete' in the activity_logs CHECK constraint.
-- Without this the INSERT inside logActivity() fails on the constraint
-- (the error is swallowed as non-fatal), so galaxy games never reach
-- weekly_stats, the leaderboard, My Stats or the achievements counters.
-- Rebuilt with the full current vocabulary (same list as
-- scripts/add-daily-word-activity.sql plus the new type).
ALTER TABLE activity_logs
  DROP CONSTRAINT IF EXISTS activity_logs_activity_type_check;

ALTER TABLE activity_logs
  ADD CONSTRAINT activity_logs_activity_type_check
    CHECK (activity_type IN (
      'session_create',
      'test_complete',
      'quiz_complete',
      'spelling_complete',
      'spelling_battle_win',
      'spelling_hot_streak',
      'flashcard_review',
      'mindmap_generate',
      'adapted_text_generate',
      'simplified_text_generate',
      'sentence_analyze',
      'targeted_practice_complete',
      'glossary_add',
      'grammar_analyze',
      'grammar_quiz_complete',
      'grammar_scramble_complete',
      'grammar_workshop_complete',
      'grammar_surgery_complete',
      'grammar_roulette_complete',
      'grammar_duel_complete',
      'grammar_galaxy_complete',
      'grammar_hot_streak',
      'ai_tutor_question',
      'visualization_generate',
      'reading_text_generate',
      'pre_reading_generate',
      'collocations_generate',
      'assignment_create',
      'assignment_start',
      'assignment_submit',
      'daily_word_complete'
    ));
