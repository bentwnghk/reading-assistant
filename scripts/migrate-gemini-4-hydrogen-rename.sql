-- Retire "gemini-3.8-flash" across every model setting in user_settings
-- (prereadingModel, summaryModel, ..., readingTextModel, languageCheckModel,
-- tutorModel, ...):
--   gemini-3.8-flash -> gemini-4-hydrogen
-- "gemini-4-hydrogen" is re-introduced here as the replacement id; the OLD
-- gemini-4-hydrogen selections were moved to "gemini-helium" by
-- scripts/migrate-sonnet-5-6-helium-rename.sql. Apply that file FIRST:
-- running this one before it (or re-running it after both) would land old
-- gemini-3.8-flash users on gemini-helium instead of gemini-4-hydrogen.
-- Re-running THIS file after the correct order is a no-op.
-- Mirrored client-side by RENAMED_MODELS in src/store/setting.ts.
--
-- The settings column is JSONB; the rename below operates on its text form,
-- which is safe because this id only ever appears as a model *value* (the
-- trailing quote in the pattern keeps gemini-3.8-flash-lite-tts untouched).

UPDATE user_settings
SET settings = replace(settings::text, '"gemini-3.8-flash"', '"gemini-4-hydrogen"')::jsonb,
    updated_at = NOW()
WHERE settings::text LIKE '%"gemini-3.8-flash"%';
