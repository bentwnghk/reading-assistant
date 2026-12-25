-- Retire two model ids across every model setting in user_settings
-- (prereadingModel, summaryModel, ..., readingTextModel, languageCheckModel,
-- tutorModel, ...):
--   claude-sonnet-5-5 -> claude-sonnet-5-6 (also the new restricted Claude)
--   gemini-4-hydrogen -> gemini-helium
-- The restriction policy is unchanged: claude-sonnet-5-6 replaces
-- claude-sonnet-5-5 in RESTRICTED_MODELS/RESTRICTED_TUTOR_MODELS, so rows
-- migrated to it keep working for admins/super-admins/meter-billing users,
-- while non-privileged users are reset to defaults client-side by
-- enforceRestrictedModels(). Mirrored client-side by RENAMED_MODELS in
-- src/store/setting.ts.
--
-- The settings column is JSONB; the renames below operate on its text form,
-- which is safe because these ids only ever appear as model *values*.
-- Idempotent: re-running is a no-op. Apply BEFORE
-- scripts/migrate-gemini-4-hydrogen-rename.sql, which re-introduces
-- "gemini-4-hydrogen" as the replacement of "gemini-3.8-flash" — re-running
-- this file after that one would wrongly move those rows on to
-- "gemini-helium".

UPDATE user_settings
SET settings = replace(settings::text, '"claude-sonnet-5-5"', '"claude-sonnet-5-6"')::jsonb,
    updated_at = NOW()
WHERE settings::text LIKE '%"claude-sonnet-5-5"%';

UPDATE user_settings
SET settings = replace(settings::text, '"gemini-4-hydrogen"', '"gemini-helium"')::jsonb,
    updated_at = NOW()
WHERE settings::text LIKE '%"gemini-4-hydrogen"%';
