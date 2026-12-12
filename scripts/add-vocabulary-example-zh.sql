-- On-demand Traditional Chinese translations of example sentences.
--
-- example_zh = '' -> not translated yet.
-- example_zh set  -> written by the Languages icon / "Translate Examples"
--                    button (main-page glossary or the /vocabulary tables),
--                    and carried over by glossary sync and word sharing.
--
-- A blank incoming value never clobbers an existing translation: the upserts
-- use COALESCE(NULLIF(EXCLUDED.example_zh, ''), user_vocabulary.example_zh).

ALTER TABLE user_vocabulary ADD COLUMN IF NOT EXISTS example_zh TEXT DEFAULT '';
