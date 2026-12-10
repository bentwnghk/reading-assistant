-- The Reading Test Model (readingTestModel) default is now "gpt-6.1-terra"
-- (defaultValues in src/store/setting.ts), and "gpt-6-luna" was replaced by
-- "gpt-6.1-terra" in the Reading Test Model list (READING_TEST_MODELS) —
-- gpt-6-luna is no longer a valid selection for this field. The other
-- general model fields are unaffected and keep gpt-6-luna (still in
-- AVAILABLE_MODELS), so ONLY readingTestModel is touched here.
--
-- Authenticated users load settings from user_settings.settings (JSONB) on
-- each sign-in, so a SQL migration is the only way to move them onto the new
-- default. Unconditional, mirroring
-- scripts/migrate-tutor-model-gpt-6-luna-default.sql and
-- scripts/migrate-language-check-model-sonnet-default.sql: the rollout
-- requires every existing user to land on the new default, including users
-- who had explicitly kept the old default ("gpt-6-luna") or another model.
-- Rows where the key is absent need no update: the app then falls back to
-- defaultValues ("gpt-6.1-terra") anyway. Client-side sanitizeModelSettings
-- applies the same fallback for stale localStorage selections.
--
-- Idempotent: re-running is a no-op for users already on the new default.

UPDATE user_settings
SET settings = jsonb_set(settings, '{readingTestModel}', '"gpt-6.1-terra"'::jsonb),
    updated_at = NOW()
WHERE settings IS NOT NULL;
