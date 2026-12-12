-- Activities (reading-test, vocab-quiz, spelling, grammar-quiz, grammar-game)
-- the teacher requires students to complete. Fixed at creation. An empty
-- array keeps the legacy behavior (completion = 100% progress).
ALTER TABLE assignments
  ADD COLUMN IF NOT EXISTS required_activities JSONB NOT NULL DEFAULT '[]';
