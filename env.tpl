# (Optional) Server API Access Password for enhanced security
# Supports multiple passwords separated by commas (e.g., pass1,pass2,pass3)
ACCESS_PASSWORD=

# (Optional) Email addresses/domains granted Free (proxy) AI access automatically
# Comma-separated, case-insensitive. Full addresses match exactly; entries with
# a leading "@" (or bare domains) match every user at that domain. Users signed
# in with a matching Google account get "Free" billing mode with identity-bound
# access — no Access Password entry or sharing needed (the browser holds a
# session-bound ticket cookie instead of the password).
# Example: @school.edu,teacher@gmail.com
FREE_ACCESS_EMAILS=

# ─── Free Trial Access (onboarding wizard "Try free trial" option) ───────────
# Trial length in days for users who start the free trial in the onboarding
# wizard (no Access Password / API key / subscription needed). One trial per
# user, ever. During the trial, visualization generation is limited to
# VISUALIZATION_DAILY_LIMIT_FREE per day. 0 or empty disables the option.
# Example: 7
FREE_TRIAL_DAYS=0

# ─── Session Security Configuration ─────────────────────────────────────────
# Session maximum lifetime in seconds (default: 259200 = 3 days)
SESSION_MAX_AGE=259200
# Maximum concurrent active sessions per user — oldest sessions are pruned on new sign-in (default: 3)
MAX_CONCURRENT_SESSIONS=3
# Client-side idle timeout in minutes — users are signed out after this many minutes of inactivity (default: 30)
SESSION_IDLE_TIMEOUT_MINUTES=30

# PostgreSQL Configuration
POSTGRES_PASSWORD=your_secure_password_here

# Auth.js Configuration
# Generate AUTH_SECRET with: npx auth secret
AUTH_SECRET=
# Get Google OAuth credentials from: https://console.cloud.google.com/apis/credentials
AUTH_GOOGLE_ID=
AUTH_GOOGLE_SECRET=
# Admin email addresses (comma-separated, case-insensitive)
# Admins are school-scoped and can only manage users/classes within their school
ADMIN_EMAILS=admin@example.com,admin2@example.com
# Super-admin email addresses (comma-separated, case-insensitive)
# Super-admins have full system access across all schools (can manage schools, export/import backups)
SUPER_ADMIN_EMAILS=

# Database URL (for Docker Compose)
DATABASE_URL=postgresql://reading_user:your_secure_password_here@postgres:5432/reading_assistant

# (Deprecated) Server-side Gemini API Proxy URL. Default, `https://generativelanguage.googleapis.com`
API_PROXY_BASE_URL=

# (Optional) Server-side Gemini API Key (Required for server API calls)
GOOGLE_GENERATIVE_AI_API_KEY=
# (Optional) Server-side Gemini API Proxy URL. Default, `https://generativelanguage.googleapis.com`
GOOGLE_GENERATIVE_AI_API_BASE_URL=

# (Optional) The Google Cloud project ID that you want to use for the API calls.
GOOGLE_VERTEX_PROJECT=
# (Optional) The Google Cloud location that you want to use for the API calls, e.g. us-central1.
GOOGLE_VERTEX_LOCATION=
# (Optional) The client email from the Google Cloud account.
GOOGLE_CLIENT_EMAIL=
# (Optional) The private key from the Google Cloud account
GOOGLE_PRIVATE_KEY=
# (Optional) The private key ID from the Google Cloud account
GOOGLE_PRIVATE_KEY_ID=

# (Optional) Server-side OpenRouter API Key (Required for server API calls)
OPENROUTER_API_KEY=
# (Optional) Server-side OpenRouter API Proxy URL. Default, `https://openrouter.ai/api`
OPENROUTER_API_BASE_URL=

# (Optional) Server-side OpenAI API Key (Required for server API calls)
OPENAI_API_KEY=
# (Optional) Server-side OpenAI API Proxy URL. Default, `https://api.openai.com`
OPENAI_API_BASE_URL=

# (Optional) Server-side Anthropic API Key (Required for server API calls)
ANTHROPIC_API_KEY=
# (Optional) Server-side Anthropic API Proxy URL. Default, `https://api.anthropic.com`
ANTHROPIC_API_BASE_URL=

# (Optional) Server-side DeepSeek API Key (Required for server API calls)
DEEPSEEK_API_KEY=
# (Optional) Server-side DeepSeek API Proxy URL. Default, `https://api.deepseek.com`
DEEPSEEK_API_BASE_URL=

# (Optional) Server-side XAI API Key (Required for server API calls)
XAI_API_KEY=
# (Optional) Server-side XAI API Proxy URL. Default, `https://api.x.ai`
XAI_API_BASE_URL=

# (Optional) Server-side Mistral API Key (Required for server API calls)
MISTRAL_API_KEY=
# (Optional) Server-side Mistral API Proxy URL. Default, `https://api.mistral.ai`
MISTRAL_API_BASE_URL=

# (Optional) Server-side Azure API Key (Required for server API calls)
AZURE_API_KEY=
# (Optional) Server-side Azure API Version.
AZURE_API_VERSION=
# (Optional) Server-side Azure Resource Name. The resource name is used in the assembled URL: `https://{AZURE_RESOURCE_NAME}.openai.azure.com/openai/deployments`
AZURE_RESOURCE_NAME=

# (Optional) Server-side Compatible with OpenAI API Key (Required for server API calls)
OPENAI_COMPATIBLE_API_KEY=
# (Optional) Server-side Compatible with OpenAI API Proxy URL.
OPENAI_COMPATIBLE_API_BASE_URL=

# ─── Subscription & Stripe Configuration ───────────────────────────────────
# Stripe secret key for server-side API calls. Get from https://dashboard.stripe.com/apikeys
STRIPE_SECRET_KEY=
# Stripe publishable key (used by server-side Checkout Sessions). Get from https://dashboard.stripe.com/apikeys
STRIPE_PUBLISHABLE_KEY=
# Stripe webhook secret for verifying webhook events. Get from https://dashboard.stripe.com/webhooks
STRIPE_WEBHOOK_SECRET=
# Monthly subscription price (in your chosen currency, e.g. 9.99 for USD)
# Yearly price is automatically calculated as monthly_price * 10 (save 2 months)
SUBSCRIPTION_MONTHLY_PRICE=9.99
# Monthly price per seat for school subscriptions (defaults to SUBSCRIPTION_MONTHLY_PRICE if not set)
SCHOOL_SUBSCRIPTION_MONTHLY_PRICE=
# Subscription currency code (e.g. usd, eur, gbp, hkd)
SUBSCRIPTION_CURRENCY=usd
# (Optional) Separate OpenAI-compatible API key for subscription users.
# This allows you to use a different API key/provider for subscription vs EDU users.
OPENAI_COMPATIBLE_SUBSCRIPTION_API_KEY=
# Trial period in days for personal subscriptions (default: 1)
SUBSCRIPTION_TRIAL_PERIOD_DAYS=1
# Trial period in days for school subscriptions (default: 1)
SCHOOL_SUBSCRIPTION_TRIAL_PERIOD_DAYS=1
# Hours before trial ends to send notification email for personal subscriptions (default: 6)
TRIAL_ENDING_NOTIFICATION_HOURS=6
# Hours before trial ends to send notification email for school subscriptions (default: 6)
SCHOOL_TRIAL_ENDING_NOTIFICATION_HOURS=6

# (Optional) Server-side pollinations.ai API Proxy URL. Default, `https://text.pollinations.ai/openai`
POLLINATIONS_API_BASE_URL=

# (Optional) Server-side Ollama API Proxy URL. Default, `http://0.0.0.0:11434`
OLLAMA_API_BASE_URL=

# (Optional) Server-side Tavily API Key (Required for server API calls)
TAVILY_API_KEY=
# (Optional) Server-side Tavily API Proxy URL. Default, `https://api.tavily.com`
TAVILY_API_BASE_URL=

# (Optional) Server-side Firecrawl API Key (Required for server API calls)
FIRECRAWL_API_KEY=
# (Optional) Server-side Firecrawl API Proxy URL. Default, `https://api.firecrawl.dev`
FIRECRAWL_API_BASE_URL=

# (Optional) Server-side Exa API Key (Required for server API calls)
EXA_API_KEY=
# (Optional) Server-side Exa API Proxy URL. Default, `https://api.exa.ai`
EXA_API_BASE_URL=

# (Optional) Server-side Bocha API Key (Required for server API calls)
BOCHA_API_KEY=
# (Optional) Server-side Bocha API Proxy URL. Default, `https://api.bochaai.com`
BOCHA_API_BASE_URL=

# (Optional) Server-side Brave API Key (Required for server API calls)
BRAVE_API_KEY=
# (Optional) Server-side Brave API Proxy URL. Default, `https://api.search.brave.com/res`
BRAVE_API_BASE_URL=

# (Optional) Server-side Searxng API Proxy URL. Default, `http://0.0.0.0:8080`
SEARXNG_API_BASE_URL=

# (Optional) MCP Server AI provider
# Possible values ​​include: google, openai, anthropic, deepseek, xai, mistral, azure, openrouter, openaicompatible, pollinations, ollama
MCP_AI_PROVIDER=
# (Optional) MCP Server search provider. Default, `model`
# Possible values ​​include: model, tavily, firecrawl, exa, bocha, searxng
MCP_SEARCH_PROVIDER=
# (Optional) MCP Server thinking model id, the core model used
MCP_THINKING_MODEL=
# (Optional) MCP Server task model id, used for secondary tasks, high output models are recommended.
MCP_TASK_MODEL=

# (Optional) Disable server-side AI provider usage permissions
# Possible values ​​include: google, openai, anthropic, deepseek, xai, mistral, azure, openrouter, openaicompatible, pollinations, ollama
NEXT_PUBLIC_DISABLED_AI_PROVIDER=
# (Optional) Disable server-side search provider usage permissions
# Possible values ​​include: model, tavily, firecrawl, exa, bocha, searxng
NEXT_PUBLIC_DISABLED_SEARCH_PROVIDER=
# (Optional) Customize the model list, add or delete models
NEXT_PUBLIC_MODEL_LIST=
# (Optional) Fallback model when the primary AI model fails (default: gemini-4-hydrogen)
FALLBACK_MODEL=gemini-4-hydrogen
# (Optional) Default text-to-image model for visualization generation (default: google/gemini-3.1-flash-lite-image)
# Users can override this in Settings → Models with: google/gemini-3.1-flash-lite-image, x-ai/grok-imagine-image-2.0, google/gemini-nano-banana-3, or google/gemini-nano-banana-2.1
# (admins/super-admins and meter-billing "local" mode users can additionally select google/gemini-3.1-flash-image)
# Chat-capable image models (e.g. gemini-*-image-*) use /v1/chat/completions; image-only models
# (e.g. grok-imagine-image-*, dall-e-*, gpt-image-*, flux) automatically use /v1/images/generations
IMAGE_MODEL=google/gemini-3.1-flash-lite-image
# ZenMux API key — primary provider for visualization image generation (comma-separated for load balancing)
ZENMUX_API_KEY=
# (Optional) ZenMux base URL (default: https://zenmux.ai/api/vertex-ai)
ZENMUX_API_BASE_URL=https://zenmux.ai/api/vertex-ai
# (Optional) Google Gemini API key — fallback for visualization image generation (get from https://aistudio.google.com/apikey)
GOOGLE_GENERATIVE_AI_API_KEY=
# Daily visualization generation limit for subscribed students (default: 2)
VISUALIZATION_DAILY_LIMIT_SUBSCRIPTION=2
# Daily visualization generation limit for free-tier students (default: 1)
VISUALIZATION_DAILY_LIMIT_FREE=1
# Word of the Day illustrations (mascot + scene) a non-admin, non-meter user may
# generate per day. Pictures are cached per word in the DB, so repeats are free.
DAILY_WORD_IMAGE_DAILY_LIMIT=12

# (Optional) Injected script code can be used for statistics or error tracking.
HEAD_SCRIPTS=

# ─── Email Reminder Configuration ──────────────────────────────────────────
# Mailtrap API token for sending reminder emails. Create one at https://mailtrap.io/api-tokens
MAILTRAP_API_KEY=
# Sender email address for reminder emails (must be a verified domain in Mailtrap)
MAILTRAP_SENDER_EMAIL=noreply@your-domain.com
# Display name for the sender
MAILTRAP_SENDER_NAME=Mr.🆖 ProReader
# Set to "true" to use Mailtrap Sandbox for testing (emails won't be delivered to real inboxes)
MAILTRAP_USE_SANDBOX=false
# Required only when MAILTRAP_USE_SANDBOX=true — your Mailtrap inbox ID
MAILTRAP_INBOX_ID=
# Secret token to authenticate cron job requests to /api/cron
CRON_SECRET=
# Public URL of the app, used for links in reminder emails (server-side runtime variable, not NEXT_PUBLIC_)
APP_URL=https://your-domain.com

# ─── Realtime / Multiplayer Spelling Battles ────────────────────────────────
# The realtime (Socket.io) server runs as a separate service (see docker-compose.yml).
# It shares AUTH_SECRET and DATABASE_URL with the app.
#
# Port the Socket.io + healthcheck HTTP server listens on (server-side runtime variable).
REALTIME_PORT=3001
# Comma-separated allowed CORS origins — the Next.js app origin(s) (server-side runtime variable).
# Production example: https://read.mr5ai.com
REALTIME_CORS_ORIGIN=http://localhost:3000
#
# Server-side runtime variable (NOT NEXT_PUBLIC_*) — the URL the browser uses to
# connect to the realtime server. Exposed to the client at runtime via /api/config
# so the same Docker image works across environments without rebuilding.
# Empty string disables the multiplayer option in the UI.
# Dev:     http://localhost:3001
# Prod:    wss://battle.your-domain.com  (or https://...  — socket.io upgrades to ws)
REALTIME_URL=http://localhost:3001
#
# Server-side runtime variable (NOT NEXT_PUBLIC_*) — controls whether the PWA
# install prompt dialog is shown. Exposed to the client at runtime via
# /api/config so it can be toggled per deployment without rebuilding.
# true = show prompt (default), false = hide prompt.
PWA_INSTALL_PROMPT_ENABLED=true
