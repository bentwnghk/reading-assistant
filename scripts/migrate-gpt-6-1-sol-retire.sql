-- Retire "gpt-6.1-sol" across every model setting in user_settings
-- (readingTextModel, languageCheckModel, ...): users on it move to
-- "gpt-6.2-sol", the same-family successor and the default of both fields
-- it appears in (defaultValues in src/store/setting.ts). No ordering
-- constraint with scripts/migrate-sonnet-5-6-helium-rename.sql or
-- scripts/migrate-gemini-4-hydrogen-rename.sql (disjoint ids).
-- Mirrored client-side by RENAMED_MODELS in src/store/setting.ts.
--
-- The settings column is JSONB; the rename below operates on its text form,
-- which is safe because this id only ever appears as a model *value*.
-- Idempotent: re-running is a no-op.

UPDATE user_settings
SET settings = replace(settings::text, '"gpt-6.1-sol"', '"gpt-6.2-sol"')::jsonb,
    updated_at = NOW()
WHERE settings::text LIKE '%"gpt-6.1-sol"%';
