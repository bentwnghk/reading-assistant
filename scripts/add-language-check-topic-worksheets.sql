-- Writing Assessment: pre-writing worksheet of a Topic Library entry (staff).
--
-- One worksheet per topic, shared by every staff member who can see the
-- topic. The JSONB holds the generation settings, a snapshot of the task and
-- the five sections, so it can be previewed, printed and exported to Word on
-- any device without a new AI run. `saved_at` (ms) doubles as the revision
-- that guards against two teachers overwriting each other.

CREATE TABLE IF NOT EXISTS language_check_topic_worksheets (
  topic_id   TEXT PRIMARY KEY REFERENCES language_check_topics(id) ON DELETE CASCADE,
  user_id    TEXT REFERENCES users(id) ON DELETE SET NULL,
  worksheet  JSONB NOT NULL,
  saved_at   BIGINT NOT NULL
);
