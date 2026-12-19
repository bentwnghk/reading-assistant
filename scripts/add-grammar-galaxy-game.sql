-- Grammar Galaxy 3D game — per-game high score, accuracy, completion counter
-- and AI-generated challenge cache (mirrors the columns of the other five
-- grammar games; see scripts/add-grammar-games.sql and
-- scripts/add-grammar-game-per-game-accuracy.sql).
ALTER TABLE reading_sessions
  ADD COLUMN IF NOT EXISTS grammar_galaxy_high_score INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grammar_galaxy_accuracy INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grammar_galaxy_completed INTEGER DEFAULT 0,
  ADD COLUMN IF NOT EXISTS grammar_galaxy_challenges JSONB DEFAULT '[]'::jsonb;
