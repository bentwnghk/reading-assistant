-- Writing Assessment: suggested length per writing task. 0 = use the default
-- for the essay type (see LANGUAGE_CHECK_DEFAULT_SUGGESTED_WORDS). Essays
-- snapshot the value at upload like the rest of the task.

ALTER TABLE language_check_topics
  ADD COLUMN IF NOT EXISTS suggested_words INTEGER NOT NULL DEFAULT 0;

ALTER TABLE language_check_essays
  ADD COLUMN IF NOT EXISTS suggested_words INTEGER NOT NULL DEFAULT 0;
