-- Self-added vocabulary (/vocabulary -> Review Lists -> "Create list").
--
-- manual_added_at = 0          -> not typed in by the learner (reading glossary,
--                                 collocations, shared lists, ...)
-- manual_added_at = <ms epoch> -> the learner typed this word/phrase in themselves;
--                                 shown with the "Added" source tag, counted in the
--                                 Words/Phrases totals, the dashboards and (by the
--                                 timestamp) the Weekly leaderboard vocabulary count.
--
-- Teacher/student sharing still wins for the label: a row with shared_by set is
-- tagged Teacher/Student regardless of this column.

ALTER TABLE user_vocabulary ADD COLUMN IF NOT EXISTS manual_added_at BIGINT NOT NULL DEFAULT 0;

CREATE INDEX IF NOT EXISTS idx_user_vocabulary_manual
  ON user_vocabulary(user_id, manual_added_at) WHERE manual_added_at > 0;
