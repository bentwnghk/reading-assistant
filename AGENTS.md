# AGENTS.md

This document provides essential guidelines and technical references for AI agents (and human developers) working on the **Mr.🆖 ProReader** repository. Adhere to these patterns to ensure consistency, security, and maintainability.

---

## Development Workflow & Commands

The project uses **npm** as the primary package manager (>= 9.8.0, Node >= 18.18.0).

### Core Commands

- **Install Dependencies**: `npm install`
- **Development Server**: `npm run dev` (Runs at `http://localhost:3000` with Turbopack)
- **Build Project**: `npm run build`
- **Static Export**: `npm run build:export` (Generates `out/` directory, sets `NEXT_PUBLIC_BUILD_MODE=export`)
- **Standalone Build**: `npm run build:standalone` (Sets `NEXT_PUBLIC_BUILD_MODE=standalone`)
- **Start Production**: `npm run start`
- **Linting**: `npm run lint`
- **Type Checking**: `npm run typecheck` (runs `tsc --noEmit`)

### Testing

- **App**: No automated tests in the main Next.js app currently.
- **Realtime package**: The `realtime/` package has **Vitest** unit tests (`scoring.test.ts`, `words.test.ts`). Run from `realtime/` with `npm test`.
- **Guideline**: If adding tests to the app, use **Vitest** or **Jest** following standard Next.js patterns. Place test files next to the code they test (e.g., `ComponentName.test.tsx`) or in a `__tests__` directory.

### Docker

- **Main app Dockerfile**: Multi-stage build on `node:20-alpine`, runs `build:standalone`, exposes port 3000.
- **Realtime Dockerfile**: Multi-stage build on `node:20-alpine` at `realtime/Dockerfile`, builds TypeScript → JS, exposes port 3001. Uses a 3-stage layout (deps → builder → prod-deps → runner) for a slim final image.
- **docker-compose.yml**: Three services — `postgres` (PostgreSQL 16 Alpine, port 5432), `reading-assistant` (port 3000, depends on healthy postgres), and `realtime` (port 3001, Socket.io server, depends on healthy postgres, shares `AUTH_SECRET` and `DATABASE_URL`).
- **Build & Run**: `docker compose up --build`

### CI/CD

- **`.github/workflows/docker.yml`**: Pushes multi-arch (amd64/arm64) Docker image to Docker Hub on `main`/`dev` pushes and `v*` tags.
- **`.github/workflows/ghcr.yml`**: Pushes Docker image to GitHub Container Registry on `main`/`db` pushes and `v*` tags. Also builds and pushes a separate `-realtime` image from `realtime/Dockerfile` in a parallel job.
- **`.github/workflows/issue-translator.yml`**: Auto-translates non-English GitHub issues.

---

## Project Structure

```
src/
├── app/                        # Next.js App Router (Pages, API routes, Layouts)
│   ├── api/                    # API route handlers (see Backend section)
│   ├── sw.ts                   # Serwist service worker source
│   └── ...                     # Page routes
├── auth.ts                     # NextAuth v5 full server-side config (PostgreSQL adapter)
├── auth.config.ts              # NextAuth v5 Edge-compatible config (Google OAuth only)
├── middleware.ts                # Request middleware (API key injection, access control)
├── components/
│   ├── ui/                     # Shadcn UI primitives (do not modify directly)
│   ├── Internal/               # Custom shared components
│   ├── ReadingAssistant/       # Core reading assistance feature components (43 files — see Reading Assistant Features section)
│   ├── Vocabulary/             # My Vocabulary page components (table, phrases, flashcards, quiz, spelling, review lists, export, sharing)
│   ├── MagicDown/              # Markdown rendering and editing components
│   ├── Auth/                   # Authentication UI components
│   ├── Dashboard/              # Student dashboard components (session sharing dialogs, SkillProfileCard)
│   ├── TeacherDashboard/       # Teacher dashboard components (includes GrammarGameChart)
│   ├── Leaderboard/            # Leaderboard components (weekly + all-time tables, LeaderboardPage)
│   ├── Subscription/           # Subscription/billing UI components
│   ├── UserManagement/         # User management components
│   ├── Provider/               # Context providers (Theme, I18n)
│   ├── PWAInstallPrompt.tsx    # PWA install dialog (iOS + standard browsers)
│   ├── ServiceWorkerRegistrar.tsx # Service worker registration on mount
│   ├── ReminderPreferences.tsx # Email reminder frequency settings
│   └── Setting.tsx             # Application settings panel
├── hooks/                      # Custom React hooks (see Hooks section)
├── store/                      # Zustand stores (global state, persisted)
├── lib/                        # Server-side data access + realtime client
│   ├── db.ts                   # PostgreSQL connection pool singleton
│   ├── sessions.ts             # Session data access
│   ├── users.ts                # User data access
│   ├── realtime-client.ts      # Singleton Socket.io client (module-scope, SPA-safe)
│   ├── realtime-ticket.ts      # HMAC ticket issuance for realtime server auth
│   ├── vocabulary.ts           # Vocabulary data access (CRUD, stats, SRS, review sessions)
│   ├── review-lists.ts         # Review list CRUD + sharing
│   ├── achievements.ts         # Achievement logic
│   ├── activity.ts             # Activity tracking
│   ├── chatQuestions.ts        # Chat question generation
│   ├── email.ts                # Email sending (Mailtrap)
│   ├── leaderboard.ts          # Leaderboard queries
│   ├── reminders.ts            # Email reminder scheduling
│   ├── repository.ts           # Text repository queries
│   ├── school-subscription.ts  # School subscription logic
│   ├── settings.ts             # App settings queries
│   ├── shared-sessions.ts      # Session sharing CRUD + share target resolution
│   ├── assignments.ts          # Assignment CRUD + stripSessionForAssignment (teacher→student)
│   ├── assignment-presets.ts   # Reusable school-wide student-group presets
│   ├── skill-profile.ts        # Comprehension skill-profile snapshot + cross-session rollup
│   ├── language-check.ts       # Writing Assessment essay CRUD (list is lightweight; images only in getEssay)
│   ├── language-check-schema.ts # Zod schemas for /api/writing-assessment bodies (categories derive from constants)
│   ├── subscription.ts         # Subscription data access
│   └── subscription-email.ts   # Subscription email templates
├── templates/                  # Email template files
├── utils/                      # Client/server helper functions (see Utils section)
├── constants/                  # Application constants (prompts, URLs, locales)
├── locales/                    # I18n translation files (JSON)
└── types.d.ts                  # Shared TypeScript type definitions
scripts/                        # SQL migrations (init-db.sql + incremental migrations)
realtime/                       # Standalone Socket.io server for multiplayer spelling battles
├── Dockerfile                  # Multi-stage build (deps→builder→prod-deps→runner)
├── src/
│   ├── server.ts               # Socket.io bootstrap + room/game orchestration
│   ├── auth.ts                 # HMAC ticket verification
│   ├── config.ts               # Runtime env-driven configuration
│   ├── db.ts                   # PostgreSQL pool + helper queries
│   ├── presence.ts             # Connected-user presence tracker
│   ├── rooms.ts                # Room CRUD, player management, host transfer
│   └── game/
│       ├── engine.ts           # Game loop (countdown→playing→finished)
│       ├── scoring.ts          # Authoritative scoring + timing constants (per-mode, phrase-aware)
│       ├── scoring.test.ts     # Vitest unit tests for scoring/judging
│       ├── types.ts            # Battle types (mirrored from src/types.d.ts)
│       ├── words.ts            # Word/phrase list resolution + per-mode challenge precompute (enrichWords)
│       └── words.test.ts       # Vitest unit tests for word resolution/enrichment
```

---

## Code Style & Conventions

### 1. TypeScript & Types

- **Strict Mode**: `strict: true` is enabled in `tsconfig.json`. Always provide explicit types for function parameters and return values.
- **Global Types**: Core business logic types (e.g., `ReadingSession`, `ReadingTestQuestion`, `GlossaryEntry`, `VocabularyWord`, `VocabularyReviewSession`, `ReviewList`, `UserRole`, `SchoolInfo`, `TextVisibility`, `RepositoryText`) are defined in `src/types.d.ts`. Check this file before creating new interfaces.
- **Explicit Any**: While `@typescript-eslint/no-explicit-any` is currently `off`, avoid `any` unless absolutely necessary for external library compatibility. Prefer `unknown` or specific interfaces.
- **Unused Vars**: `@typescript-eslint/no-unused-vars` is `error`. Prefix intentionally unused variables with `_`.
- **Zod**: Use **Zod** for schema validation, especially for AI response parsing and API request bodies.

### 2. React & Next.js

- **App Router**: This project uses the Next.js App Router.
- **React Compiler**: The experimental React Compiler is enabled (`reactCompiler: true` in `next.config.ts`). Avoid manual memoization (`useMemo`, `useCallback`, `React.memo`) unless there is a specific reason the compiler cannot optimize it.
- **Client Components**: Use `"use client";` at the top of files that require browser APIs or React hooks (state, effects).
- **Dynamic Imports**: Use Next.js `dynamic()` for heavy components or those that rely on browser-only libraries (e.g., `MagicDown`, `Mermaid`).
- **Hooks**: Prefer custom hooks for complex logic (e.g., `useReadingAssistant`, `useAiProvider`, `useDashboardMetrics`, `useTeacherDashboard`, `useSubscription`).
- **All Hooks** (in `src/hooks/`):
  - `useReadingAssistant` — Core reading session business logic (AI generation, games, vocabulary). Returns `activeGenerations` (not a local `status` enum) so loading state survives SPA navigation
  - `useAiProvider` — AI model provider factory for streaming/generation
  - `useDashboardMetrics` — Student dashboard data aggregation
  - `useTeacherDashboard` — Teacher dashboard data aggregation
  - `useSubscription` — Stripe subscription state management
  - `useSchoolSubscription` — School subscription state management
  - `useVocabularySync` — Auto-syncs glossary changes to vocabulary DB on change
  - `useSpellingBattle` — Multiplayer spelling battle state via the non-persisted `battle` store + singleton Socket.io event wiring
  - `useAutoSave` — Auto-saves reading session to localforage history (skips during streaming; excludes `originalImages`/`visualizationImage` from its dependency array because they are lazy-loaded asynchronously — see Architectural Rules §C below)
  - `useMobile` — Responsive breakpoint detection
  - `useAccurateTimer` — High-precision countdown timer for games
  - `useSubmitShortcut` — Keyboard shortcut (Ctrl+Enter) for form submission
  - `useIdleTimer` — Client-side idle timeout with multi-tab sync via BroadcastChannel
  - `usePrintLightTheme` — Forces the light theme for the print window (strips `.dark` + `color-scheme` from `<html>` between `beforeprint`/`afterprint`, restores after); used by the Class Assessment Report so printouts always use the light design

### 3. Components & UI

- **Shadcn UI**: UI primitives are located in `@/components/ui`. Do not modify them directly; extend them or create wrappers in `src/components/Internal`.
- **Styling**: Use **Tailwind CSS** with the `tailwindcss-animate` and `@tailwindcss/typography` plugins. Follow mobile-first responsive design patterns.
- **Dark Mode**: Uses `darkMode: ["class"]`. Ensure all new UI elements support both light and dark modes using Tailwind `dark:` classes.
- **Icons**: Use **lucide-react**.
- **I18n**: All UI strings must use `useTranslation` from `react-i18next`. Use `t("key.path")` for all labels.

### 4. State Management

- **Zustand**: Used for global client-side state and persistence.
- **Stores**: `reading.ts`, `global.ts`, `setting.ts`, `history.ts`, `achievements.ts`, `vocabulary.ts`, `sharing.ts`, `assignments.ts`, `battle.ts`, `languageCheck.ts` — all in `src/store/`.
- **Persistence**: Most stores use the `persist` middleware to save data in `localStorage`. Exceptions: `battle.ts` is **non-persisted** (ephemeral connection state, lives at module scope — see Architectural Rules §A).
- **Radash**: Use **radash** utilities for common operations like `pick`, `isString`, `isObject`, etc.
- **History store lightweight/full split**: The `src/store/history.ts` store tracks sessions in two states. `loadFromAPI` populates the array with **lightweight** entries. `getUserSessions()` (the `/api/sessions` list) strips: `originalImages`/`visualizationImage` (base64 media) **and** the restore-only JSONB arrays (`readingTest`, `grammarQuiz`, `vocabularyQuiz`, `spellingResults`, `grammarResults`, the 4 grammar challenge caches), emitting them as `[]` — dashboards/progress read only the kept scalar scores/flags/timestamps (`preReading`, `collocations`, `grammarTopics`, `analyzedSentences`, `chatHistory`, `glossary`, and all texts STAY because client-side metrics read them). The list is capped at `LIMIT 500` by recency; AuthProvider falls back to a direct `/api/sessions/[id]` fetch when the preferred (`lastOpenedSessionId`) session falls outside the cap. The async `loadFull(id)` method fetches the complete session on demand via `/api/sessions/[id]`, deduplicates concurrent fetches, and merges via `hydrate(id, data)`. A module-level `hydratedSessionIds` Set records which entries already contain full data. Use `loadFull` (not `load`) whenever media or stripped fields are needed (restore, download, assignment snapshots); use `load` only for synchronous reads of already-present text fields. **Sign-in restore hydration gate**: AuthProvider restores the lightweight entry, arms `setPendingFullHydration(id)` (module flag in `store/reading.ts`), then merge-if-still-defaults the stripped fields from `/api/sessions/[id]`; while the flag is set, `useAutoSave` and `syncToHistoryIfNeeded` suppress history writes — otherwise a `backup()` taken in that window persists gutted arrays AND marks the entry hydrated, permanently breaking the `loadFull` fast path if the fetch fails. See Architectural Rules §C below.
- **AI Generation Tracking**: All AI generation loading state lives in the reading store's `activeGenerations: Record<string, boolean>` field (keyed by `GenerationType`). Components read `!!activeGenerations["type"]` for spinners/disabled state. This **must** be store-level (not component-local `useState`) so loading indicators and button-disable survive SPA navigation — the user can navigate to `/leaderboard` mid-generation, come back, and still see the spinner. See [AI Generation Tracking](#ai-generation-tracking-activegenerations) below.

### 5. Imports

- **Path Alias**: Always use the `@/` prefix for absolute imports from the `src` directory.
- **Ordering**:
  1. React/Next.js core
  2. Third-party libraries
  3. Components (Internal/UI)
  4. Hooks & Stores
  5. Utils & Types

---

## Authentication (NextAuth v5)

The project uses **next-auth v5 (beta.30)** with **Google OAuth** as the sole provider.

- **`src/auth.ts`**: Full server-side config with `PostgresAdapter` (pg Pool, max 20 connections). Session strategy is `database` with configurable `SESSION_MAX_AGE` (default: 3 days).
- **`src/auth.config.ts`**: Lightweight Edge-compatible config used by middleware (no pg dependency).
- **`src/middleware.ts`**: Intercepts `/api/:path*` requests. Handles API key injection for AI/search providers and verifies `ACCESS_PASSWORD` via HMAC signature.
- **Roles**: `UserRole` includes `super-admin`, `admin`, `teacher`, `student`. Super-admins can share with any user across schools. Roles are auto-assigned on first sign-in via session callbacks (`ensureUserRole`, `ensureUserSchool`).
- **Session**: Extended to include `user.id` and `user.role` on the client side.

### Session Security

Three layers protect user sessions:

| Feature | Config Var | Default | How it works |
|---------|-----------|---------|--------------|
| **Session max lifetime** | `SESSION_MAX_AGE` (server-side, seconds) | 259200 (3 days) | Hard ceiling — NextAuth rejects sessions after this period from creation. No extension on activity. |
| **Concurrent session limit** | `MAX_CONCURRENT_SESSIONS` (server-side) | 3 | On each sign-in (`events.signIn`), old sessions beyond this count are pruned via `enforceConcurrentSessionLimit()` in `src/lib/session-security.ts`. |
| **Client-side idle timeout** | `SESSION_IDLE_TIMEOUT_MINUTES` (server-side, minutes) | 30 | The `useIdleTimer` hook (`src/hooks/useIdleTimer.ts`) tracks real DOM interaction (mouse, keyboard, touch, click, scroll). On timeout it signs out via the dedicated route `POST /api/auth/idle-timeout` (`src/app/api/auth/idle-timeout/route.ts`), which deletes the `sessions` row by cookie token and clears the session cookies — the deletion **never** relies on next-auth's client `signOut()` (its server-side failures redirect to `/?error=Configuration` without deleting the session; `signOut({ redirect: false })` is called only *after* the route confirms, to refresh the client session cache). The value is exposed to the client at runtime via `/api/config` (NOT `NEXT_PUBLIC_*`) so it can be changed without rebuilding. |

**Key design decisions**:
- Idle timeout is **client-side only** — server-side idle detection was removed because background polling (60s pending-shares poll in `Header.tsx`) keeps server-side activity timestamps fresh, making it ineffective.
- `SESSION_IDLE_TIMEOUT_MINUTES` is a **server-side env var** exposed via `/api/config`, not a `NEXT_PUBLIC_*` build-time var, so it can be changed per-deployment without rebuilding the Docker image.
- **Frozen-page robustness** (`useIdleTimer`): locked screens, suspended PWAs and frozen tabs stop JS timers entirely, and screen lock on desktop does not fire `visibilitychange` (iOS PWAs fire it unreliably) — so lifecycle events alone cannot catch thaw races. The hook instead: (1) makes `recordActivity` **self-defending** — if the *previous* clock is already past the limit, the gesture triggers sign-out instead of resetting the clock; (2) persists the clock to `localStorage` on hide/`pagehide`/throttled activity and **resumes from it** on the next page life (discarded tabs, PWA relaunch); (3) fires `navigator.sendBeacon` before the confirm-fetch (beacons are queued even from frozen pages); (4) retries failed POSTs every 10s tick and hard-navigates to the route's **GET** variant (same deletion + 303 to `/`) after 6 consecutive failures; (5) multi-tab sync via `BroadcastChannel`; (6) after a confirmed sign-out it calls next-auth's `signOut({ redirect: false })` purely to flip the client session cache to `unauthenticated` (a missed hard navigation would otherwise leave the page showing as signed-in — page-level guards watch `status === "unauthenticated"`), resets the sign-out guard so a missed navigation is retried on the next 10s tick, then hard-navigates to `/`. Regression tests: `src/hooks/useIdleTimer.test.tsx` (`npm test`).
- **Landing-page explanation** (`SignedOutNotice`, `src/components/Auth/SignedOutNotice.tsx` + `src/utils/signed-out-notice.ts`): an idle sign-out calls `rememberIdleSignOut(minutes)` (sessionStorage marker, also forgets the session flag) before navigating; the notice reads it within 2 minutes and toasts "signed out after N minutes of inactivity". A session the **server** rejected (`SESSION_MAX_AGE` reached, or pruned by `MAX_CONCURRENT_SESSIONS` from a sign-in on another device) moves the user to `/?reason=expired`: the 9 page guards call `router.replace(signedOutLandingUrl())` and `HomeShell` redirects when it flips to `unauthenticated`, where `signedOutLandingUrl()` reads a `localStorage` "had a session" flag (`noteSessionActive` in `AuthStateManager`; the session cookie is HttpOnly) — set on authenticated, cleared by explicit sign-outs (`forgetSession()` in Header/LoginButton/Setting), consumed by the redirect. The notice toasts "Your session has expired or was ended on another device." and strips `reason` via `history.replaceState`. It is mounted in `src/app/layout.tsx` right after `<Toaster>` (sonner drops a toast fired before the Toaster subscribes) inside its own `<Suspense>` boundary (`useSearchParams`). Tests: `src/utils/signed-out-notice.test.ts`, `src/components/Auth/SignedOutNotice.test.tsx`.

---

## Database (PostgreSQL)

The project uses **PostgreSQL 16** as its primary database.

- **Connection**: Singleton `pg.Pool` in `src/lib/db.ts` (max 20 connections, 30s idle timeout, 2s connect timeout).
- **Data Access**: Server-side queries live in `src/lib/*.ts` files. All database operations should go through these modules, not raw SQL in API routes.
- **Migrations**: SQL migration files in `scripts/` (e.g., `init-db.sql`, `add-subscriptions.sql`, `migrate-ai-models.sql`). Apply migrations manually in order.
- **Auth Storage**: next-auth uses the `@auth/pg-adapter` with its own schema managed by the adapter.
- **Session-callback cost**: the NextAuth `session` callback runs on every `auth()` call, and sign-in fires ~7 authenticated requests at once. `auth.ts` therefore calls `provisionSessionUser` (`src/lib/users.ts`), which runs role + domain-school provisioning concurrently, coalesces overlapping calls per user, and TTL-caches the (idempotent) school assignment — `invalidateSchoolProvisioning` must be called by any code that changes `users.school_id` outside `ensureUserSchool`. Keep this callback to the minimum number of queries.
- **Session list index**: `GET /api/sessions` relies on `idx_reading_sessions_user_updated (user_id, updated_at DESC)` (`scripts/add-reading-sessions-user-updated-index.sql`).

---

## Backend & API Patterns

### 1. Error Handling

- Use the `parseError` utility from `@/utils/error.ts` to standardize error messages.
- In async functions, use `try...catch...finally` to manage loading states and error reporting.

### 2. API Routes

API routes are in `src/app/api/`. Key route groups:

- **`ai/*`**: AI provider proxies (Google, Google Vertex, OpenAI, Anthropic, DeepSeek, xAI, Mistral, Azure, OpenRouter, OpenAI Compatible, Pollinations, Ollama).
- **`webhooks/stripe/`**: Stripe webhook handler.
- **`subscription/*`**: Subscription management (checkout, portal, cancel, reactivate, status).
- **`auth/*`**: NextAuth API routes.
- **`users/*` / `user/*`**: User management and profile.
- **`classes/*`**: Class management (teacher/student).
- **`sessions/*`**: Reading session CRUD.
- **`vocabulary/*`**: Vocabulary CRUD, sync, SRS rating, word sharing, review session history.
- **`review-lists/*`**: Named review list CRUD + sharing between users.
- **`leaderboard/*`**: Leaderboard data.
- **`achievements/*`**: Achievement tracking.
- **`activity/*`**: User activity logging.
- **`repository/*`**: Shared text repository.
- **`schools/*`**: School management.
- **`chat-questions/*`**: AI-generated chat questions.
- **`reminders/*`**: Email reminder preferences.
- **`settings/*`**: Application settings.
- **`import/*`**: Data import endpoints.
- **`admin/*`**: Admin-only endpoints.
- **`cron/*`**: Scheduled tasks (email reminders).
- **`config/*`**: Public config endpoints (e.g., fallback model).
- **`shares/*`**: Reading session sharing (create, list pending, accept/reject, get targets).
- **`assignments/*`**: Teacher assignments CRUD, student submissions, view, pending (incomplete) assignment count, and reusable student-group presets (`/presets`).
- **`skill-profile/*`**: Comprehension skill-profile snapshot (per-session + cross-session rollup).
- **`realtime/*`**: HMAC ticket issuance for the standalone Socket.io server (`/realtime/ticket`).

### 3. Provider Proxying

The middleware (`src/middleware.ts`) and `next.config.ts` rewrites proxy requests to external AI and search providers:

- **AI Providers**: Google, Google Vertex, OpenRouter, OpenAI, Anthropic, DeepSeek, xAI, Mistral, Azure, OpenAI Compatible, Pollinations, Ollama.
- **Search Providers**: Tavily, Firecrawl, Exa, Bocha, Brave, SearXNG.
- **Access Control**: All proxied routes require HMAC-signed `ACCESS_PASSWORD`. The middleware replaces client tokens with server-side API keys. Exception: users whose email matches `FREE_ACCESS_EMAILS` are granted identity-bound free access — `/api/free-access/ticket` (Node) issues a 24h httpOnly ticket cookie, HMAC-signed with `AUTH_SECRET` and bound to the caller's NextAuth session token (SHA-256). The Edge middleware (`hasValidFreeAccessTicket` in `src/utils/free-access-ticket.ts`) verifies it without DB access; Node-side verifiers (visualization route, openaicompatible fallback) check the session email via `isFreeAccessEmail`. **The shared Access Password is never sent to whitelisted clients** — a copied ticket is useless without the matching session cookie.
- **Disabled Providers**: `NEXT_PUBLIC_DISABLED_AI_PROVIDER` and `NEXT_PUBLIC_DISABLED_SEARCH_PROVIDER` env vars can disable entire providers. `NEXT_PUBLIC_MODEL_LIST` supports `-all,+model` syntax for fine-grained model control.

### 4. Subscriptions & Billing (Stripe)

- **Stripe Integration**: Full subscription lifecycle (checkout, portal, cancellation, reactivation, webhooks).
- **Plans**: Individual and school subscriptions with configurable pricing and trial periods.
- **Webhook**: `src/app/api/webhooks/stripe/route.ts` handles Stripe events.

### 5. Email System

- **Provider**: Mailtrap for transactional emails.
- **Use Cases**: Reading reminders, subscription expiry notifications.
- **Cron**: `src/app/api/cron/route.ts` triggers scheduled email sends.
- **Templates**: `src/templates/` contains email template definitions.

### 6. Environment Variables

- Refer to `env.tpl` for all available environment variables (~70+ variables).
- **Categories**: AI provider keys/URLs, search provider keys/URLs, auth (NextAuth + Google OAuth), database (`DATABASE_URL`, `POSTGRES_PASSWORD`), Stripe/billing, email (Mailtrap), access control (`ACCESS_PASSWORD`, `FREE_ACCESS_EMAILS`, `ADMIN_EMAILS`, `SUPER_ADMIN_EMAILS`), session security (`SESSION_MAX_AGE`, `MAX_CONCURRENT_SESSIONS`, `SESSION_IDLE_TIMEOUT_MINUTES`), MCP server config, feature flags (`NEXT_PUBLIC_DISABLED_AI_PROVIDER`, `NEXT_PUBLIC_DISABLED_SEARCH_PROVIDER`, `NEXT_PUBLIC_MODEL_LIST`).
- **Never commit** `.env` or `.env.local` files.
- **CRITICAL — Runtime vs Build-time**: `NEXT_PUBLIC_*` env vars are **inlined at build time** — changing them requires a rebuild. For values that should be configurable at deployment/runtime (e.g., timeouts, limits, feature toggles), use **server-side env vars** (no `NEXT_PUBLIC_` prefix) and expose them to the client via an API route (e.g., `/api/config`). The Docker image is built once and deployed with different env var values across environments, so avoid `NEXT_PUBLIC_*` for anything that varies per deployment.

---

## PWA (Serwist)

The project uses **Serwist** (Workbox successor) for service worker support.

- **Source**: `src/app/sw.ts` — configured with `skipWaiting`, `clientsClaim`, `navigationPreload`, and runtime caching via `defaultCache`.
- **Build**: During `PHASE_PRODUCTION_BUILD`, `next.config.ts` wraps the config with `withSerwistInit` (swSrc → swDest: `public/sw.js`).
- **TypeScript**: `tsconfig.json` includes `"webworker"` in `lib` for service worker type support.

---

## My Vocabulary Page (`/vocabulary`)

A dedicated auth-gated page for systematic vocabulary review across all reading sessions. Accessible via the Header `BookOpen` icon (after Bell icon) and a link inside the Glossary section on the main page.

### Database Tables

- **`user_vocabulary`**: Per-user word bank. Columns: `user_id`, `word` (unique per user), `entry_type` (`'word'` | `'phrase'`, default `'word'` — drives the Words vs. Phrases tab split), `syllabification`, `part_of_speech`, `english_definition`, `chinese_definition`, `example`, `source_session_ids` (JSONB), `shared_by` (FK to `users.id`, NULL = "own"), `srs_counts` (JSONB `{"hard":N,"medium":N}`), `rating` (derived: easy/hard/medium), `mastery_level` (0-5), `review_count`, `correct_count`, `last_reviewed_at`, `next_review_at`.
- **`vocabulary_review_sessions`**: Review session history. Columns: `id`, `user_id`, `mode` (flashcard/quiz/spelling), `entry_type` (`'word'` | `'phrase'` — review sessions are type-scoped so phrases get their own queue), `word_count`, `correct_count`, `rating_counts` (JSONB `{"again":N,"hard":N,"good":N,"easy":N}`), `results` (JSONB array), `assignment_id` (TEXT soft link — set when the round was completed on an assignment working copy; resolved server-side from the caller's own `reading_sessions` row), `created_at`.
- **`review_lists`**: Named word lists. Columns: `id`, `name`, `words` (JSONB array of `ReviewListWord`), `word_count`, `created_by`, `created_at`, `updated_at`.
- **`shared_review_lists`**: Pending/accepted/rejected review list shares. Columns: `id`, `sender_id`, `recipient_id`, `review_list_id`, `review_list_name`, `word_count`, `status`, `created_at`, `updated_at`.

### Migrations (apply in order)

1. `scripts/add-user-vocabulary.sql` — creates `user_vocabulary` table
2. `scripts/add-vocabulary-shared-by.sql` — adds `shared_by` column
3. `scripts/add-vocabulary-review-sessions.sql` — creates `vocabulary_review_sessions` table
4. `scripts/add-review-lists.sql` — creates `review_lists` and `shared_review_lists` tables
5. `scripts/add-review-session-rating-counts.sql` — adds `rating_counts` JSONB + `rating` TEXT
6. `scripts/add-srs-counts.sql` — adds `srs_counts` JSONB to `user_vocabulary`
7. `scripts/add-phrases.sql` — adds `entry_type` to `user_vocabulary`/`vocabulary_review_sessions` + `collocations` columns on `reading_sessions`
8. `scripts/migrate-multi-word-to-phrases.sql` — reclassifies legacy multi-word entries (containing a space) from `'word'` to `'phrase'`; hyphenated compounds stay `'word'`
9. `scripts/backfill-user-vocabulary.sql` — backfills words from existing sessions
10. `scripts/add-review-session-assignment.sql` — adds `assignment_id` to `vocabulary_review_sessions` (attribution for teacher dashboards)

`scripts/init-db.sql` includes all tables for fresh installs.

### SRS (Spaced Repetition) System

- **Algorithm**: Leitner 5-box in `src/utils/srs.ts`
- **Intervals**: 0 (immediate), 1d, 3d, 7d, 14d, 30d
- **Rating**: Derived from cumulative `srs_counts`: `again`/`hard` presses → `hard` count, `good` presses → `medium` count, `easy` is dismissal (not counted). Rating logic: both 0 → "easy", hard ≥ medium → "hard", medium > hard → "medium"
- **Actions**: `recordSRSAction` in `src/lib/vocabulary.ts` auto-inserts words not yet in DB (with `wordData` payload), then updates `srs_counts` via `jsonb_set`
- **Due for Review**: Words where `next_review_at = 0` (never reviewed) OR `next_review_at <= now()`
- **Unified flow**: Both main page and vocabulary page flashcards use `onWordAction`, which fires `recordSRSAction` (rating/srs_counts) **plus** a review PATCH that advances `mastery_level`, review/correct counts, `last_reviewed_at` and `next_review_at` ("again"/"hard" = incorrect, "good"/"easy" = correct). The /vocabulary page computes the new level client-side via `store.updateWordReview`; the main page (Glossary) PATCHes `{word, correct}` so the server computes it from the authoritative DB mastery (its vocabulary store `words` may be unloaded)

### Key Components

| Component | Purpose |
|-----------|---------|
| `VocabularyContainer.tsx` | Main container — tabs (Table, Phrases, Flashcards, Quiz, Spelling, Review Lists, History), stats cards, word/phrase selection |
| `VocabularyTable.tsx` | Sortable/filterable word table with source column, bulk selection, review list filtering |
| `PhrasesTab.tsx` | Phrase table (filters `user_vocabulary` by `entry_type='phrase'`), pronunciation playback, syllable display |
| `AutoSelectPanel.tsx` | 5 auto-select strategies (due for review, hard words, random, new, oldest reviewed) |
| `ExportPanel.tsx` | Export to PDF, Word, CSV, text-as-image |
| `ReviewListsTab.tsx` | CRUD for named review lists, pagination, share button (teachers/admins only) |
| `ReviewHistory.tsx` | Paginated review session history with per-rating counts, delete with confirmation |
| `ShareVocabularyDialog.tsx` | Share individual words with same-school users (teachers/admins/super-admins) |
| `AddToReviewListDialog.tsx` | Add selected words to a review list |
| `ReviewListShareDialog.tsx` | Share named review lists with same-school users |

### API Routes

| Route | Methods | Purpose |
|-------|---------|---------|
| `/api/vocabulary` | GET | Fetch user's vocabulary with stats |
| `/api/vocabulary/sync` | POST | Sync words from reading sessions to DB |
| `/api/vocabulary/word` | PATCH | SRS action (rate word), auto-insert if missing |
| `/api/vocabulary/share` | POST | Share words with other users |
| `/api/vocabulary/review-sessions` | GET, POST, DELETE | Review session CRUD |
| `/api/review-lists` | GET, POST, PATCH, DELETE | Review list CRUD |
| `/api/review-lists/[id]` | GET | Get single review list |
| `/api/review-lists/share` | POST | Share review list with users |
| `/api/review-lists/share/pending` | GET | List pending shares (or count) |
| `/api/review-lists/share/[id]` | PUT | Accept/reject a share |

### Sharing Rules

- **Vocabulary sharing**: Teachers/admins/super-admins can share individual words with same-school users. Super-admins can share with any user.
- **Review list sharing**: Teachers/admins/super-admins can share named review lists (same-school users / any user for super-admins). **Students** can also share review lists — with their classmates and the teachers of their classes (the `student` branch of `getShareTargets`).
- **Accept flow**: When a recipient accepts a shared review list, words are written to `user_vocabulary` with `shared_by = sender_id` (sender may be staff or a student) AND to `review_lists` (recipient's copy).
- **Role gating**: UI shows share controls conditionally; the vocabulary word-share and session-share APIs reject student requests, while the review-list share API (`/api/review-lists/share`) allows all four roles.

### Important Implementation Notes

- **Review sessions follow the assignment's teacher visibility**: rounds completed on an assignment working copy (main-page glossary games — flashcard / vocab quiz / spelling) are attributed to that assignment: `Glossary.handleGameComplete` sends `readingSessionId` (the open session's id), and `createReviewSession` resolves `assignment_id` server-side from the caller's own `reading_sessions` row (the client never names the assignment; other users' session ids attribute to nothing). Dashboard routes pass the viewer id to `getReviewSessionsForUsers(userIds, viewerId)` exactly where session visibility applies (`mine` / teacher scopes; never on admin school-wide aggregates, mirroring `getTeacherDashboardData*`), and the query excludes rounds whose assignment belongs to another teacher — the mirror of `teacherSessionVisibilitySql`. So assignment quiz/spelling/flashcard activity appears under All Classes / the assigning teacher only, matching reading-test and grammar activity; vocabulary-page, battle and daily-word rounds stay untagged and visible wherever the student is visible.
- `recordSRSAction` uses `jsonb_set(srs_counts, ARRAY[$3], ...)` — the `ARRAY[]` wrapper is required to avoid PostgreSQL `text vs text[]` type conflict.
- `loadReviewListIntoQueue` deduplicates by word text (case-insensitive), not by ID, to prevent duplicate entries.
- Accepted shared review list words are persisted to `user_vocabulary` on accept (not deferred to first review), so source attribution is correct immediately.
- The `acceptedReviewListWords` store field bridges the main page to the vocabulary page for review list workflows.
- Pagination: Table tab uses 25/50/75/100 per page; Review Lists & History tabs use 10/20/30/50.
- **Phrases**: `entry_type` is set automatically on sync — multi-word entries (lowercased word contains whitespace) become `'phrase'`; hyphenated compounds (e.g. `well-known`) stay `'word'`. On upsert, `'phrase'` is sticky: once a row is a phrase (or the new row is a phrase) it stays a phrase. Flashcard/spelling/quiz are unified across words and phrases; review sessions and queues are **type-scoped** so phrases never mix into the word queue.

---

## Reading Assistant Features

The main reading page (`src/app/page.tsx`) is a multi-step workflow driven by `useReadingAssistant` and the Zustand `reading` store. Each step has a corresponding component in `src/components/ReadingAssistant/`.

### Workflow Steps

| Step | Component | Description |
|------|-----------|-------------|
| Student Info | `StudentInfo.tsx` | Age/grade slider for adaptive content |
| Image Upload | `ImageUpload.tsx` | Upload images, PDFs, or paste URLs; OCR extraction |
| Text Difficulty | `TextDifficultyAnalyzer.tsx` | Multi-metric readability (Flesch, Flesch-Kincaid, ARI, Coleman-Liau, SMOG, CEFR) with interactive highlighting |
| CEFR Highlighting | `CefrTextHighlighter.tsx` | Color-coded word difficulty overlay per CEFR level |
| Pre-Reading | `PreReading.tsx` | AI-generated scaffolding (activation prompts, prediction, purpose, pre-teach words, background note); captures the student's prediction |
| Summary | `Summary.tsx` | AI-generated text summary |
| Adapted Text | `AdaptedText.tsx` | AI-simplified version of the text; includes sentence-by-sentence **read-along** (TTS + highlight) and Sentence Analysis |
| Mind Map | `MindMap.tsx` | AI-generated Markdown mind map (rendered via `MagicDown`) |
| Visualization | `Visualization.tsx` | AI-generated image visualization of the text |
| Reading Test | `ReadingTest.tsx` | Multi-type comprehension questions (MC, T/F/NG, short answer, inference, vocab-context, referencing); each question is tagged with a `skillTested` (skill-profile) and `difficultyLevel` |
| Glossary | `Glossary.tsx` | Extracted vocabulary with definitions, syllabification, examples, and SRS rating |
| Collocations | `Collocations.tsx` | AI-extracted chunk-level collocations (pattern, meaning, contrast note, example) stored per-session |
| Grammar | `Grammar.tsx` | AI grammar topic extraction, interactive quiz, Word export, grammar-specific text highlighting |
| Grammar Games | `GrammarGames.tsx` | Hub for 6 gamified grammar exercises (see Grammar Games below) |
| Vocabulary Flashcard | `VocabularyFlashcard.tsx` | In-session flashcard review with SRS integration |
| Vocabulary Quiz | `VocabularyQuiz.tsx` | In-session quiz — word-to-definition / definition-to-word / fill-blank (multiple choice) plus ~1/3 typed `type-blank` questions (graded by `isQuizAnswerCorrect` in `utils/vocabulary.ts`) |
| Vocabulary Spelling | `VocabularySpelling.tsx` | Spelling game with listen-type, scramble, and fill-blanks modes |
| Spelling Battle Arena | `SpellingBattleArena.tsx` | Real-time multiplayer spelling along-side arena (word display, answer input, live ranking) |
| Spelling Battle Lobby | `SpellingBattleLobby.tsx` | Multiplayer room create/join, word source selection, class-battle toggle |
| Spelling Battle Flow | `SpellingBattleFlow.tsx` | Orchestrator: lobby → countdown → arena → results |
| Spelling Battle Results | `SpellingBattleResults.tsx` | Final ranking, tier badges, accuracy, rematch button |
| Reading Tutor | `ReadingTutorChat.tsx` | AI-powered reading comprehension tutor (accessed via `TutorChatFab.tsx`) |

### Grammar Games (6 games)

All games are launched from `GrammarGames.tsx` hub. Each game stores high scores and per-game accuracy in the reading store and persists to `reading_sessions` DB table.

| Game | Component | Description |
|------|-----------|-------------|
| Grammar Roulette | `GrammarRoulette.tsx` | Spinning wheel selects a grammar topic; answer MCQs. Practice/Arcade/Mastery modes. |
| Error Surgery 3D | `GrammarErrorSurgery.tsx` (+ `grammarSurgeryScene.ts`, `grammarSurgeryRigs.ts`, `grammarSurgeryLayout.ts`) | AI generates sentences with one grammar error; **two-step** — scan the wrong word, then pick the fix from 4 options (both must be right). With WebGL it plays in a Three.js **operating theatre** modelled on the supplied surgical-team reference illustration: two human surgeons (scrubs, caps, masks, gloves) work over a human patient on the table, with the sentence floating above them as a hologram of word cards on the tiled back wall (wrapped / shrunk to fit by `fitSentence`); a scanner sweep marks the diagnosed word, four implants rise on the tray (anchored near the bottom edge) and the chosen one replaces the bad card so the sentence re-flows; the vitals monitor races as the 20 s runs out. ← → move the scanner, Enter scans, 1–4 pick the fix, or tap a card / an implant / a chip. Without WebGL it falls back to the original 2D sentence. Rules, timer and `computeSurgeryPoints` are unchanged. **Mastery = the critical patient**: a 12 s clock (Arcade 20 s), no grammar-topic badge (it is a hint) and red alarm lighting in the theatre (`scene.setCritical(true)`) — Arcade alone pays the speed bonus. See "Error Surgery 3D" below. |
| Grammar Workshop | `GrammarWorkshop.tsx` | Fill-in-the-blank sentences with word bank (slot-fill challenges). |
| Grammar Duel 3D | `GrammarDuel.tsx` (+ `grammarDuelScene.ts`, `grammarDuelRigs.ts`, `grammarDuelArena.ts`, `grammarDuelBoss.ts`) | Three.js 3D **boss battle**: a procedural hero faces the boss the difficulty fields — Easy = Giant Slime, Medium = Goblin Brute, Hard = Elder Dragon — on a torch-lit dais, with the four answers as spell tablets in front (tap a tablet, tap an answer chip, or press 1–4). Rules are unchanged (100 HP, 10 damage / 20 on a Power Move, race against the AI's think time). Without WebGL it falls back to the original 2D duel. See "Grammar Duel 3D" below. |
| Word Scramble | `GrammarWordScramble.tsx` | Reorder scrambled words to form a grammatically correct sentence. |
| Grammar Galaxy 3D | `GrammarGalaxy.tsx` (+ `grammarGalaxyScene.ts`, `grammarGalaxyScore.ts`) | Three.js 3D continuous space-runner: gate walls (4 holographic answer gates each) stream at the ship non-stop — the lane the ship is in when a wall reaches the ship plane is the answer (no Continue step; next wall is pre-spawned while the current one approaches). Steer with ← → / 1–4 / click a gate / tap an answer chip. **Launch!** (Enter/Space or the button, one shot per wall) warps the wall in instantly (`scene.launchWall`) and pays the Arcade speed bonus (`computeLaunchBonus`: +50 at progress 0 → 0 at the ship plane; no bonus outside Arcade). Wall speed ramps with the streak in Arcade/Mastery; Scanner hint (Practice/Arcade) removes wrong gates. Three.js is loaded on demand (`next/dynamic`, `ssr: false`) so the hub bundle is unaffected. |

- **Shared UI**: `GameResultScreen.tsx` provides celebration animations (canvas-confetti), performance tiers, and replay for all games.
- **Game modes** (`GameModeSelector`, shared): Practice — no timer, hints on. Arcade — timed, speed bonus (up to +50 for answering fast), hints on. Mastery — timed, hints off, **no speed bonus** (streak bonuses apply in every mode). Per game: Galaxy's walls arrive faster in Mastery (7 s vs 9 s) and Launch pays nothing; Error Surgery's Mastery is the critical patient (below). No game implements a target score.

- **Grammar Duel 3D** — the same split as Galaxy: the React component owns every rule and the `DuelScene` class only stages a round.
  - **Wiring**: the scene lives only while `gameStatus === "playing"`. It is told the tier (`setBossTier`) and each question's options (`showRunes`, once per `queueIndex`), mirrors the boss's charge (`setCharge`), and is told the outcome via `resolveRound(outcome, correctIndex, chosenIndex, lethal)` at the **same two record sites** that push `grammarResults` (`handleAnswer` + the AI think-timer callback — exactly once per resolved round). Scene animation runs on the scene clock (clamped `dt`), so nothing in it affects game timing.
  - **Charge bar model**: the strike moment is a random roll inside `aiThinkTime`. The HTML charge bar and the in-scene wind-up are paced by the tier's *latest* strike time (`bossChargeProgress` in `grammarDuelBoss.ts` — pure, unit-tested, and where `DUEL_DIFFICULTY` now lives), so the bar is a deadline the boss never outlasts without revealing the roll.
  - **WebGL fallback**: `canUseWebGL()` (probe, cached — in `grammar3dShared.ts`) is consulted in `startGame`. Without WebGL — or if `DuelScene` throws — the component renders the original 2D duel (HP cards + option buttons), so play is never blocked. Both layouts share one rules engine and one feedback component; keep it that way rather than forking rules per layout.
  - **Layout**: two compositions (`WIDE` / `COMPACT`, chosen by aspect ratio). The lens fits the tablet row horizontally and zooms no further than the boss's framing height allows (`BOSS_FRAME_NDC`), so a tall boss gets a wider lens and still looms. Every boss dimension the camera relies on is declared in `BOSS_TIERS` (`scale`, `height`, hit/mouth points) — change the model there, not in the scene.
  - **Shared 3D helpers** (`roundRectPath`, `wrapLines`, `fitText`, `roundedRect`, `makeGlowTexture`, easing / `damp`, the `canUseWebGL` probe, and the rig base `Rig` / `ActorRig` / `disposeRig`) live in `grammar3dShared.ts` and are imported by all three 3D games — extend that module rather than copying out of a scene.
  - **Tests**: `grammarDuelBoss.test.ts` (pure) and `GrammarDuel.test.tsx` (the real component with `./grammarDuelScene` mocked — jsdom has no WebGL).

- **Error Surgery 3D** — the same split: the React component owns every rule and the `SurgeryScene` class only stages a round.
  - **Framing & reactions**: the implant row is bottom-anchored (`trayBottomNdc` in the layout, clamped above the floor plane) so almost no vertical space is wasted below the four implants; the freed height lets the surgical team be scaled up (`TEAM_SCALE` in `grammarSurgeryRigs.ts`) for a closer view of the patient, surgeons and table. One-shot reactions for heal / wrong / timeout are exaggerated for both the patient and the two surgeons (`MOOD_DURATION` shared by `grammarSurgeryScene.ts` and `grammarSurgeryRigs.ts`), with extra heart bursts and a brief camera zoom/shake.
  - **Wiring**: the scene lives only while `gameStatus === "playing" && use3D`. It is told the tokens (`showSentence`, once per `roundIndex`), mirrors the diagnosis (`setSelectedSpan`), the tray (`showTray` / `hideTray`) and the clock (`setVitals(timeLeft / 20)`, `null` when untimed or decided), and is told the outcome via `resolveRound(outcome, correctSpan, pickedIndex, correctIndex)`. That call is made from an **effect on `result`** — never from inside the timeout path's `setTimeLeft` updater (StrictMode double-invokes it) — guarded by a per-round ref, so both ways a round can end (a picked fix, a timeout: `pickedIndex === null`) go through the one site. Scene callbacks (`onWordPick`, `onTrayPick`) and the keyboard scanner (← → + Enter, `moveScanCursor`) call the **same** `handleWordClick` / `handleCorrectionSelect` as the 2D buttons; 1–4 and the HTML chips answer like the other 3D games.
  - **No early reveal**: every word card is drawn identically and nothing in the scene says whether the diagnosed word is the error until the fix is chosen — the component does not know yet either. A multi-word `errorWord` expands the selection on tap (`computeErrorSpan`), never by pre-grouping cards.
  - **Readable first**: the sentence stays flat and still — one camera-facing card per word on a `CanvasTexture` (no `TextGeometry` / font asset), sized so it wraps into at most 3 lines (5 on portrait) before the type shrinks (`SURGERY_WIDE` / `SURGERY_COMPACT`, pure and unit-tested in `grammarSurgeryLayout.ts`); a heal re-runs the fit with the replaced token and every card glides to its new place. The 3D-ness is the theatre (`grammarSurgeryRigs.ts`: the bright tiled operating room [pale-blue tile walls, blue floor, glazed supply cabinet, sink counter with microscope, plant shelf, wall clock, lightbox panel, rolling trolley], two human surgeons [IK-aimed arms, masks, caps, gloves], a human patient lying under a teal drape, the surgical lamp, vitals monitor and IV stand — all procedural), the scan sweep and the heal / hurt choreography.
  - **WebGL fallback**: identical to Duel — `canUseWebGL()` at `startGame`, the 2D sentence layout when the probe fails or `SurgeryScene` throws. One rules engine, two layouts.
  - **Mastery — the critical patient**: the only ways Mastery differs from Arcade. `ROUND_SECONDS.mastery = 12` (Arcade 20 — `computeSurgeryPoints` still assumes 20 for its Arcade speed bonus, which Mastery never receives), the topic badge is replaced by a pulsing `CRITICAL PATIENT` plate (the topic is a hint; hidden in **both** layouts, since it is a mode rule), and the scene is told `setCritical(true)` for the whole game: the lamp / wall lightbox / room tint turn red under a pulsing alarm light (`updateTheatre(..., alarm)` in `grammarSurgeryRigs.ts`, eased by the scene), the patient waits anxious (glancing, frowning, fast blink) and the monitor never settles below an amber racing trace (`CRITICAL_TONE`). The round opens with the `criticalIntro` briefing in the instruction strip until the first scan (or 4 s). `GameModeSelector` takes per-game `descriptions` so the selector can say what Mastery means here.
  - **Tests**: `grammarSurgeryLayout.test.ts` (pure), `GrammarErrorSurgery.test.tsx` (the real component with `./grammarSurgeryScene` and `./grammar3dShared` mocked) and `grammarSurgeryScene.test.ts` (the **real scene** run through a whole round with only `WebGLRenderer` and the 2D contexts stubbed — taps are aimed through real raycasts; extend it when touching geometry or choreography).

### Grammar Database Columns

Grammar data is stored on the `reading_sessions` table:
- `grammar_topics` (JSONB) — AI-extracted grammar topics
- `grammar_quiz` (JSONB) — Quiz questions
- `grammar_quiz_score`, `grammar_quiz_completed`, `grammar_quiz_earned_points`, `grammar_quiz_total_points`
- `grammar_highlight_enabled`, `grammar_highlight_topic_id` — Text highlight state
- Per-game high scores: `grammar_scramble_high_score`, `grammar_workshop_high_score`, `grammar_surgery_high_score`, `grammar_roulette_high_score`, `grammar_duel_high_score`, `grammar_galaxy_high_score`
- Per-game accuracy: `grammar_scramble_accuracy`, etc.
- Per-game completion count: `grammar_scramble_completed`, etc.
- Challenge caches: `grammar_scramble_challenges`, `grammar_workshop_challenges`, `grammar_game_questions`, `grammar_error_challenges`, `grammar_galaxy_challenges`

### Grammar Migrations (apply in order)

1. `scripts/add-grammar-columns.sql` — Base grammar analysis + quiz columns
2. `scripts/add-grammar-games.sql` — High scores, error challenges, activity types
3. `scripts/add-grammar-game-challenges.sql` — AI-generated challenge caches
4. `scripts/add-grammar-game-accuracy.sql` — Overall grammar game accuracy
5. `scripts/add-grammar-game-per-game-accuracy.sql` — Per-game accuracy + completion counts
6. `scripts/add-grammar-game-completed-at.sql` — Completion counters + timestamp
7. `scripts/add-grammar-game-leaderboard.sql` — Leaderboard columns in `weekly_stats`
8. `scripts/add-grammar-leaderboard.sql` — Grammar quiz leaderboard
9. `scripts/add-grammar-achievements.sql` — Grammar achievement types
10. `scripts/add-grammar-games-achievements.sql` — Grammar games achievement type
11. `scripts/add-grammar-activities.sql` — Grammar activity types
12. `scripts/add-grammar-quiz-mode.sql` — Quiz navigation mode
13. `scripts/add-grammar-galaxy-game.sql` — Grammar Galaxy 3D high score, accuracy, completion count + challenge cache, and rebuilds the `activity_logs` activity-type CHECK so `grammar_galaxy_complete` reaches weekly_stats / leaderboard / achievements

### Other Key ReadingAssistant Components

| Component | Purpose |
|-----------|---------|
| `LearningRecommendationDialog.tsx` | Adaptive dialog suggesting next learning activities based on session progress |
| `RepositoryUploadDialog.tsx` | Upload extracted text to the shared text repository |
| `SectionNavSheet.tsx` (in `Internal/`) | Slide-in section navigation drawer opened from the Header hamburger on **every** page (reading-workflow rows deep-link to `/?goto=<id>` off the home page; add new page entries to `pageLinks[]`); its rows carry ✓/乄 completion marks with a per-section help popover, and a "Current reading task" box under Grammar shows the `calculateProgress` percentage |
| `TutorChatFab.tsx` | Floating button to open AI reading tutor chat |
| `QuickQuestions.tsx` | Suggested questions for the reading tutor |
| `ChatMessageBubble.tsx` | Renders individual chat messages with markdown |
| `ParagraphWithNav.tsx` | Paragraph display with navigation |

### Visualization & Mind Map

Both features use AI image generation from the extracted text:
- **Visualization** (`Visualization.tsx`): Generates an image via AI. Supports Chinese/English toggle. Downloadable as PNG.
- **Mind Map** (`MindMap.tsx`): Generates a Markdown mind map rendered with `MagicDown`. Supports Chinese/English toggle.
- **DB columns**: `visualization_image` (TEXT, base64 data URL), `visualization_generated_at` (BIGINT).

### Text Difficulty Analysis

`TextDifficultyAnalyzer.tsx` and `src/utils/textDifficulty.ts` provide multi-metric readability analysis:
- **Readability formulas**: Flesch Reading Ease, Flesch-Kincaid Grade, Automated Readability Index, Coleman-Liau Index, SMOG Index
- **CEFR analysis**: Uses `cefr-analyzer` for word-level CEFR classification (A1–C2) with color-coded highlighting
- **Libraries**: `flesch`, `flesch-kincaid`, `automated-readability`, `coleman-liau`, `smog-formula`, `syllable`, `cefr-analyzer`
- Types: `TextDifficultyResult`, `CEFRLevel`

### Pre-Reading & Collocations (DB columns on `reading_sessions`)

- `pre_reading` (JSONB `PreReadingData`: activation prompts, prediction prompt, purpose, pre-teach words, background note), `pre_reading_generated_at` (BIGINT) — AI scaffolding shown before reading.
- `student_prediction` (TEXT — the student's free-text prediction; **per-user, zeroed on share**), `prediction_rating` (INTEGER — teacher/self rating of the prediction).
- `collocations` (JSONB array of `CollocationChunk`: id, chunk, pattern, meaning, meaningZh, contrastNote, example), `collocations_generated_at` (BIGINT).
- Migrations: `scripts/add-pre-reading.sql`, `scripts/add-skill-profile.sql`, `scripts/add-phrases.sql` (collocations columns).

### Comprehension Skill Profile

Each `ReadingTestQuestion` carries `skillTested: ReadingTestSkill` (`"main-idea" | "detail" | "inference" | "vocabulary" | "purpose"`) and a `difficultyLevel`. When a test completes, a per-session `skill_breakdown` JSONB snapshot is written to `reading_sessions`, and a cross-session rollup is upserted into the `user_skill_profile` table (`{skill: {earned,total,correct,count,sessions}}`, plus `weakest_skill`). The dashboard `SkillProfileCard.tsx` reads the rollup. Data access lives in `src/lib/skill-profile.ts`; API at `/api/skill-profile`.

---

## AI Generation Tracking (`activeGenerations`)

All AI generation loading state is tracked in the reading store via `activeGenerations: Record<string, boolean>`, keyed by `GenerationType`. This replaces the former component-local `useState<ReadingStatus>` and per-component `isGenerating`/`isLoading` flags. The store-level design ensures loading indicators survive SPA navigation (e.g., user navigates to `/leaderboard` mid-generation, returns, and still sees the spinner + disabled button).

### `GenerationType` Values

| Type | Generation Function | Hook or Component |
|------|-------------------|-------------------|
| `"extracting"` | `extractTextFromImage` | Hook |
| `"title"` | `generateTitle` | Hook |
| `"summary"` | `generateSummary` | Hook |
| `"pre-reading"` | `generatePreReading` | Hook |
| `"adapted-text"` | `adaptText` | Hook |
| `"simplified-text"` | `simplifyText` | Hook |
| `"reading-text"` | `generateReadingText` | Hook |
| `"mindmap"` | `generateMindMap` | Hook |
| `"visualization"` | `generateVisualization` | Hook |
| `"reading-test"` | `generateReadingTest` | Hook |
| `"targeted-practice"` | `generateTargetedPractice` | Hook |
| `"glossary"` | `generateGlossary` | Hook |
| `"vocabulary-suggest"` | `suggestVocabulary` | Hook |
| `"collocations"` | `generateCollocations` | Hook |
| `"grammar-topics"` | `analyzeGrammarTopics` | Hook |
| `"grammar-quiz"` | `generateGrammarQuiz` | Hook |
| `"grammar-scramble"` | `generateGrammarScrambleContent` | Hook |
| `"grammar-workshop"` | `generateGrammarWorkshopContent` | Hook |
| `"grammar-surgery"` | `generateErrorSurgeryContent` | Hook |
| `"grammar-questions"` | `generateGrammarQuestions` | Hook (shared by Roulette + Duel) |
| `"grammar-lesson"` | `generateGrammarLesson` | Hook |
| `"sentence-analysis"` | `handleAnalyzeSentence` | `AdaptedText.tsx` (direct `generateText`) |
| `"tutor"` | `askTutor` | Hook |

### Store API

- **`activeGenerations: Record<string, boolean>`** — in the reading store. Not persisted to localStorage or DB (excluded from `partialize`, reset to `{}` in `onRehydrateStorage` and `restore()`).
- **`setGenerating(type: GenerationType, active: boolean)`** — sets the flag. When `active=true`, also clears `error` (matching the old `setStatus` error-clearing behavior).
- **Legacy `status: ReadingStatus`** — kept in the store for DB backward compatibility (`sessions.ts` maps it as `"idle"`), but **no longer drives UI**. Do not read it in components.

### How to Use

**In generation functions** (hook or component):
```ts
// Guard at start — prevents duplicate concurrent generation
if (useReadingStore.getState().activeGenerations["my-type"]) return;

setGenerating("my-type", true);
try {
  // ... AI call ...
} finally {
  setGenerating("my-type", false);
}
```

**In components** — read flags for spinners/disabled state:
```tsx
const { activeGenerations } = useReadingStore();
// or from the hook: const { activeGenerations } = useReadingAssistant();
const isGenerating = !!activeGenerations["my-type"];
```

**Grammar games `isAutoGenerating` pattern** — derived from the flag + cache emptiness:
```tsx
const isGenerating = !!activeGenerations["grammar-surgery"];
const isAutoGenerating = isGenerating && challenges.length === 0;
```

### What NOT to move to `activeGenerations`

These remain component-local because they are not AI generation state:
- `isTTSLoading` (text-to-speech playback)
- `evaluatingId` / `evaluatingShortAnswer` (per-question evaluation, granular)
- `isAiThinking` (game logic timing in GrammarDuel)
- `streamingContent` (ephemeral live-stream text in tutor chat)
- `isProcessingPdf` (PDF parsing, not AI)

---

## Session Sharing

Teachers and admins can share completed reading sessions with students. Shared sessions strip user-specific data (answers, scores, chat history) and create a clean copy for the recipient.

### Database Table

- **`shared_sessions`**: Columns: `id`, `sender_id`, `recipient_id`, `session_id`, `session_data` (JSONB), `status` (pending/accepted/rejected), `doc_title`, `created_at`, `updated_at`.

### Migration

- `scripts/add-shared-sessions.sql` — Creates `shared_sessions` table with indexes

### Key Modules

| Module | Purpose |
|--------|---------|
| `src/lib/shared-sessions.ts` | CRUD for shared sessions + share target resolution by role |
| `src/store/sharing.ts` | Client-side state for pending shares (non-persisted Zustand store) |
| `src/components/Dashboard/ShareSessionDialog.tsx` | Dialog to select recipients and share a session |
| `src/components/Dashboard/SharedSessionDialog.tsx` | Dialog to accept/reject incoming shared sessions |

### API Routes

| Route | Methods | Purpose |
|-------|---------|-------------|
| `/api/shares` | GET, POST | List pending shares / create shared sessions |
| `/api/shares/[id]` | PUT | Accept or reject a shared session |
| `/api/shares/targets` | GET | Get available share targets for current user (grouped by class/school) |

### Share Target Resolution

`getShareTargets` in `src/lib/shared-sessions.ts` resolves available recipients based on role:
- **super-admin**: All users across all schools, grouped by class and school
- **admin**: All users in the same school, grouped by class
- **teacher**: Students in the teacher's classes
- **student**: Classmates in the same class, plus the teachers of those classes (one combined "Teachers" group — a stable sentinel label translated client-side by `RecipientPicker`, like the teacher branch's "Staff" group)

### Data Stripping

When sharing, `stripUserData` removes: `userAnswer`, `earnedPoints` from test questions; resets `testScore`, `testCompleted`, `vocabularyQuizScore`, `spellingGameBestScore`, `flashcardReviewDates`, `glossaryRatings`, `chatHistory`, `status`, `error`; strips `id`, `createdAt`, `updatedAt`. On accept, a new `id` and timestamps are assigned.

> **Every score/progress field added to the reading store must also be zeroed here** (or it leaks to students — see Architectural Rules §C). This now includes all grammar-game scores/accuracies/completion counts and `grammarQuiz` per-item `userAnswer`/`earnedPoints`.

---

## Assignments (Teacher → Student)

Teachers create assignments from one of their **own** reading sessions — the create-assignment POST resolves `sourceSessionId` via `getReadingSession(caller)`, so sessions from the text repository or other users cannot be assigned. Entry points: the "Create assignment" button on `/assignments` opens the two-step `CreateAssignmentDialog` wizard (① choose session → ② set up & assign), and the graduation-cap "Assign as homework" action in the Learning Journey Sessions tab opens the same wizard pre-seeded with the session, landing on step 2. Each student receives a **stripped copy** (`stripSessionForAssignment`) with all AI content preserved and every per-student attempt field reset. Students work the assignment; their scores are cached on `assignment_submissions` and surfaced in the teacher dashboard.

### Database Tables

- **`assignments`**: Teacher-created assignments. Columns: `id`, `teacher_id`, `title`, `description`, `subject`, `source_session_id`, `source_doc_title`, `due_date`, `status` (`'active'`|`'archived'`), `student_ids` (JSONB array), `created_at`, `updated_at`.
- **`assignment_submissions`**: Per-student working state. Columns: `id`, `assignment_id` (FK cascade), `student_id`, `student_session_id`, `progress`, cached score columns (`test_score`, `vocabulary_quiz_score`, `spelling_game_best_score`, `grammar_quiz_score`, `grammar_game_best_score`, etc.), `test_completed`, `last_viewed_at`, `submitted_at`, `created_at`.
- **`assignment_presets`**: Reusable, **school-wide** student-group presets. Columns: `id`, `teacher_id` (creator — always an admin/super-admin), `school_id`, `name`, `description`, `student_ids` (JSONB array), `student_count`, `created_at`, `updated_at`. Shared across the school; only admins/super-admins can create/edit/delete — teachers can view and apply them when creating assignments. **Preset members are assignable even when not in the teacher's own classes**: the create-assignment POST carries the applied `presetId`, and `resolveValidStudentIds` unions own-class members with *that one preset's* members (validated to be in the teacher's school). Hand-picking students from presets that were not applied is rejected.

### Key Modules

| Module | Purpose |
|--------|---------|
| `src/lib/assignments.ts` | Assignment CRUD, submission scoring, **`stripSessionForAssignment`** |
| `src/lib/assignment-presets.ts` | Preset CRUD |
| `src/store/assignments.ts` | Client state (pending assignment count, current assignment) |
| `src/utils/progress.ts` | `calculateProgress` — shared completion proxy used here + dashboards |

### `stripSessionForAssignment` vs `stripUserData`

`stripSessionForAssignment` (in `assignments.ts`) is **forked from** `stripUserData` (`shared-sessions.ts`) but resets **more** state — all grammar-game scores/completion, spelling accuracy, and `studentPrediction`/`predictionRating`. Session sharing leaves grammar/spelling state untouched; assignments reset everything per-student. Keep both stripping functions in sync when adding new score/progress fields (same rule as Architectural Rules §C).

### API Routes

| Route | Methods | Purpose |
|-------|---------|---------|
| `/api/assignments` | GET, POST | List/create assignments |
| `/api/assignments/[id]` | GET, PATCH, DELETE | Assignment CRUD |
| `/api/assignments/[id]/submissions` | GET | List student submissions |
| `/api/assignments/[id]/view` | GET | Student fetches their stripped working copy |
| `/api/assignments/pending/count` | GET | Student pending (active, incomplete) assignment count (Header badge) |
| `/api/assignments/targets` | GET | Assignable students (teacher's classes) |
| `/api/assignments/presets` | GET, POST | Preset CRUD |
| `/api/assignments/presets/[id]` | GET, PATCH, DELETE | Single preset |

Activity types added: `assignment_create`, `assignment_start`, `assignment_submit`.

---

### Self-added vocabulary (`/vocabulary` → Review Lists → "Create from my own words")

Learners type words/phrases one by one (plus an optional paste box), AI fills syllables / part of speech / EN + ZH definitions / example (`generateManualVocabularyPrompt`, client-side via `useManualVocabulary`, batches of `MANUAL_VOCABULARY_AI_BATCH`, fallback-model retry, lenient per-item parse in `utils/vocabularyManual.ts`), the learner edits the result, and `POST /api/vocabulary/manual` writes both the review list and the bank.

- **Source tag**: `user_vocabulary.manual_added_at` (BIGINT, 0 = not self-added; `scripts/add-vocabulary-manual-source.sql` + `init-db.sql`). `VocabularySource` is `own | manual | teacher | student`; `deriveVocabularySource` returns `manual` only when `shared_by IS NULL AND manual_added_at > 0` (sharing still wins). UI label "Added" / 自行新增, emerald badge, own filter + count on the Total Words/Phrases cards (`manualWords` in `VocabularyStats`, `computeWordStats`, `phraseStats`). Any new `source` consumer must handle `manual`.
- **Spell check (step 1)**: a debounced background AI call (`checkManualTermsPrompt` → `useManualVocabulary().checkTerms`, 0.9 s idle, batches of 30, fallback model) flags terms that are probably misspelled / not English. The chip turns amber with the suggestion; tapping it replaces the term (never creating a duplicate); the learner can also remove it. "Generate" is disabled while flagged items remain or a check is running. `parseSpellCheck` is fail-open: only an explicit `valid: false` matched by word / suggestion / exact-length position ever flags a term, so a broken or truncated reply never blocks the learner.
- **Write path**: `addManualVocabulary` (`lib/vocabulary.ts`) — visible duplicates are left untouched (SRS + source kept, counted as `skipped`), soft-deleted rows are revived and tagged, new rows are inserted. Logs a `words_added` ledger event (`source: "manual"`).
- **Counting** — "total vocabulary" is ONE definition everywhere: `COUNTED_VOCABULARY_SQL` (`lib/vocabulary.ts`) = `hidden_at = 0`, i.e. every visible bank item — **words and phrases, every source** (reading glossary, collocations, self-added, shared). Used by Learning Journey Overview (`getVocabularyStats.totalVocabulary`), Teacher Dashboard (`getVocabularyCountsForUsers`), and `leaderboard.ts` (weekly + all-time + My Stats import the constant). The weekly figure used to be a glossary-array sum over that week's sessions; it now reads the bank like everything else. The route logs `glossary_add {wordCount}` (new rows only) so the Vocabulary Collected achievement, streak and weekly/all-time refresh follow the existing pipeline.

---

### Word of the Day (`/vocabulary`)

A fifth stats card (`DailyWordCard.tsx`, hidden in the staff student view) shows one Words-bank entry per calendar day and opens a calendar-page dialog (front: date, mascot picture, word, example, collocations; back: quote, scene picture, decoder, word family, associations, note box). Users can step back/forward (`MAX_BACK`/`MAX_AHEAD`).

- **Pure logic**: `src/utils/dailyWord.ts` (+ tests) — local-day keys, deterministic pick (hash order, no repeats until the bank is exhausted), streaks. **Only on-time learning (same day) extends the streak**; catching up / studying ahead is bonus.
- **State is in the DB** (`scripts/add-daily-word.sql` + `init-db.sql`): `daily_word_progress` (day → pinned word, learned_at, on_time, note; first writer wins so devices agree), `daily_word_content` (AI page JSON per user+word), `daily_word_images` (mascot/scene WebP data URLs, separate table so content reads stay light). Data access `src/lib/daily-word.ts`; API `/api/vocabulary/daily-word` (GET, POST `pin|learn|note`), `/content` (GET, PUT), `/image` (POST). The server validates the word is in the caller's bank, the day is in range, and downgrades `on_time` unless the day is within ±1 day of UTC today (anti-backdating).
- **Client store** `src/store/dailyWord.ts` is non-persisted (optimistic + rolled back on failure; notes debounced; module-scope in-flight maps per §A; reset in `AuthProvider` on sign-out/account switch).
- **The "I learned it" step is deliberately unmissable** (most users used to read the page and close the dialog without ever finding the button, silently losing the day). Three affordances, all client-only — the `learn` action is unchanged: (1) the CTA lives in a compact action bar pinned OUTSIDE the dialog's scroll area (never below the fold; Print sits left of it with its label always visible, even on phones; the dialog height caps at 92dvh with a plain-vh fallback via `.daily-word-dialog` in `globals.css`, because phone-landscape browser toolbars make 100vh taller than the visible screen and pushed the bar under them); (2) closing (X / ESC / backdrop) a day that was READ but not marked — today's page on screen ≥ `VIEWED_DWELL_MS` — asks "Mark today's word as learned?" instead of dismissing (the stacked confirm needs the parent `onInteractOutside` guard, §O; a failed save keeps the confirm open rather than silently becoming "Not yet"); (3) the card itself switches to "You read it — mark it learned" with a direct button, driven by the store's `viewedDay` (UI-only, survives SPA navigation per §A). All three share `completeDay()` (learn + confetti + streak/milestone toast). **Never auto-mark a day on open**: the streak is school-wide leaderboard data and the server deliberately guards `on_time`. Tests: `DailyWordCard.test.tsx`.
- **Images**: the AI page includes `mascotPrompt`/`scenePrompt`; `/image` reads them from the STORED content (never from the client), generates once through `generateImageWithProviders` (`src/lib/image-generation.ts`, shared with `/api/ai/visualization`), compresses with sharp and caches. Capped by `DAILY_WORD_IMAGE_DAILY_LIMIT` per user per day (admins/meter-billing exempt). The emoji stays as fallback while loading/failed.
- **Counts toward the leaderboard streak + achievements**: the learn route logs a `daily_word_complete` activity **server-side, only when a day transitions to learned** (`markDailyWordLearned` returns `newlyLearned`; replays/second devices return false), then refreshes weekly/all-time stats and checks achievements exactly like `POST /api/activity`. `getReadingStreak` counts any activity date, so daily-word days feed the leaderboard streak automatically. New achievement `daily_words_learned` (icon CalendarDays, colour `stone`, milestones from 7 doubling). `scripts/add-daily-word-activity.sql` widens both CHECK constraints and backfills one activity per already-learned day at its `learned_at`. The unlock dialog is triggered client-side via `showUnlockedAchievements` (`store/achievements.ts`) because the activity is logged server-side. Labels: `achievements.types.daily_words_learned` + `leaderboard.help.achievements.types.daily_words_learned` in both locales.
- **Completing a day is a correct SRS review + a History entry**: on the same `newlyLearned` transition the learn route advances the word one Leitner box (`calculateNextReview(currentLevel, true)` from the authoritative DB level, same math as `PATCH /api/vocabulary/word {correct:true}` incl. the insert-on-missing fallback), bumps review/correct counts, and creates a `vocabulary_review_sessions` row with **mode `'daily-word'`** (1 word, correct — shows in the History tab and staff vocabulary analytics; `scripts/add-daily-word-review-mode.sql` widens the mode CHECK). The response returns `srs {newMastery, nextReviewAt}`; the client store mirrors it into the vocabulary store's word row (never PATCHes again — that would double-advance). Review-mode is a 4-value domain (`flashcard|quiz|spelling|daily-word`): `VocabularyReviewMode` (types.d.ts), review-sessions POST Zod, analytics `Mode`/modeOrder/wire/schema, `MODE_ICON`, `vocabulary.reviewHistory.dailyWord`, `vocabulary.analytics.mode.daily-word`. Dashboard daily-activity charts deliberately IGNORE daily-word review sessions (the `dailyWord` series comes from `daily_word_progress` — counting both would double-count).
- Strings: `vocabulary.dailyWord.*` in both locales.

---

## Vocabulary Analytics (staff, `/vocabulary?view=analytics`)

Teachers/admins/super-admins get a **Student analytics** view next to their own vocabulary (`VocabularyHome.tsx` is the `/vocabulary` entry; students see `VocabularyContainer` unchanged). Modelled on the Writing Assessment "Student learning" tab and reuses its pieces: `StaffFilterBar` (class + student, `studentsEndpoint` prop, `allowMine` — "My Classes" offered + default exactly like the Writing Assessment staff tabs, `"__mine__"` travels as `mine=1`), `SegmentedTabs`, `LearnRangeTabs`, `Stat`/`Delta`/`PercentBadge`, `requireStaff` (scope: teacher → classes, admin → school, super-admin → all).

- **Ledger**: `vocabulary_activity_events` (`scripts/add-vocabulary-activity.sql`, backfills existing sessions/words, + `init-db.sql`). Types in `VOCABULARY_ACTIVITY_EVENT_TYPES` (`constants/vocabularyActivity.ts`): `session_completed` (written by `createReviewSession`, key `rs:<id>`) and `words_added` (glossary sync / phrases, only genuinely NEW rows; teacher-shared words are not the student's activity). `logVocabularyActivity` is fire-and-forget and idempotent via `event_key`.
- **Data**: `src/lib/vocabulary-activity.ts`. Every query starts from a scope CTE (`sc`: students only, not banned, role/class/student filtered), so a filter can never reach outside the staff member's scope. All four staff queries also accept `mineTeacherId` (`mine=1` → the caller's own classes, narrowed inside the same CTE — the dashboard's student table, filter-bar user list, sessions and activity feed all narrow). Word-bank figures (`snapshot`, per-student bank columns) are the CURRENT state (hidden words excluded); sessions/accuracy/activity respect the time range. Review sessions come from `vocabulary_review_sessions` (source of truth), the ledger only adds `words_added`.
- **API** (`/api/vocabulary/analytics/{dashboard,activity,sessions,students}`, staff-only, Zod in `lib/vocabulary-analytics-schema.ts`). Read-only session detail reuses `/api/vocabulary/review-sessions?id=&userId=` (already permission-checked). "Open vocabulary" on a student row calls `fetchVocabulary(userId, name)` and returns to the read-only student view.
- **Tests**: `auth.test.ts` always runs; `vocabulary-activity.pg.test.ts` runs the real SQL and **skips unless** `npm i --no-save @electric-sql/pglite`.
- **i18n**: `vocabulary.analytics.*` in both locales.

---

## Writing Assessment (`/writing-assessment`)

Standalone essay error-correction tool, reachable from the hamburger menu (`SectionNavSheet` → `pageLinks[]`). **Independent of reading sessions**: own table, store, API, hook and components — it must never read/write `reading.ts`, `history.ts` or `reading_sessions`.

**Flow**: upload images/PDF → `downscaleImage` (`utils/image.ts`, ≤2000px JPEG) → `POST /api/writing-assessment` → vision-model OCR (`ocrModel` setting — separate from `visionModel`, which stays on reading-assistant uploads; both are in `RESTRICTED_MODEL_FIELD_NAMES`, so claude-haiku-5-5 is admin/super-admin/meter-billing only (see `RESTRICTED_VISION_MODELS`) while `gpt-6-luna` is the default for everyone; see §G: introduced with no migration via `user_settings` JSONB + `validateSettings` default; `scripts/migrate-vision-ocr-default-gpt-6-luna.sql` forced both to the `gpt-6-luna` default, `scripts/migrate-vision-ocr-models-haiku-default.sql` moved `ocrModel` to `claude-haiku-5-5` and retired `gpt-5.6-luna`, and `scripts/migrate-haiku-vision-ocr-tutor-admin-only.sql` then restricted claude-haiku-5-5 (visionModel/ocrModel/tutorModel) to admins/super-admins/meter-billing, moving everyone else back to `gpt-6-luna`) with the **verbatim** prompt `extractHandwrittenEssayPrompt` + `transcriberSystemPrompt`, one call per page, never a teacher system prompt so mistakes are not fixed → user reviews transcript beside the zoomable scan (`ReviewStage`) → `runCheck` with `languageCheckModel` → inline highlights + popover + side cards (`ResultsView`, `ErrorSpan`, `CorrectionCard`) → optional `.docx` export.

| Piece | Location |
|-------|----------|
| Category taxonomy (single source: Zod enum, colours, labels, statuses, caps) | `src/constants/languageCheck.ts` — `LANGUAGE_CHECK_CATEGORIES`; i18n labels `languageCheck.categories.<id>` |
| Pure logic (paragraphs, chunking, anchor resolver, segments, word diff, context) + Vitest | `src/utils/languageCheck.ts`, `languageCheck.test.ts` |
| Prompts | `readingPrompts.ts`: `extractHandwrittenEssayPrompt`, `languageCheckSystemPrompt`, `languageCheckPrompt` |
| AI actions (OCR + check, fallback model retry) | `src/hooks/useLanguageCheck.ts` |
| Store (cache + generation state; only `explanationLanguage` persisted) | `src/store/languageCheck.ts` |
| Data access / API | `src/lib/language-check.ts`; `/api/writing-assessment`, `/api/writing-assessment/[id]` |
| Staff essay log (teachers/admins/super-admins) | `src/components/LanguageCheck/StaffEssayLog.tsx`; API `/api/writing-assessment/staff` (list+stats+filter users), `/api/writing-assessment/staff/[id]` (read-only detail + PATCH staff rename of the essay title — in-scope staff only, never the Topic Library entry — and **DELETE**, see "Delete a student's essay" below), `/api/writing-assessment/staff/[id]/topic` (PUT staff re-link to a Topic Library entry, or **unlink** via a null topicId — topic resolves against the CALLER's own/class-visible topics, its task/essay type/question image are re-snapshotted, the essay title is untouched; rows carry the live `topicTitle` for the re-link dialog), `/api/writing-assessment/staff/[id]/assessment` (PUT assessment) and `/api/writing-assessment/staff/[id]/recheck` (POST staff re-check results); scope resolution + `listStaffEssays`/`getStaffEssay`/`renameStaffEssay`/`relinkStaffEssay`/`staffRecheckEssay`/`deleteStaffEssay` (+ the `canDeleteStudentEssays` role gate) in `src/lib/language-check.ts` |
| Docx export | `src/utils/languageCheckExport.ts` |
| Setting | `ocrModel` (`OCR_MODELS` = claude-haiku-5-5, gpt-6-luna; default `gpt-6-luna`; in `RESTRICTED_MODEL_FIELD_NAMES` via `RESTRICTED_VISION_MODELS`, so claude-haiku-5-5 is admin/super-admin/meter-billing only — `scripts/migrate-haiku-vision-ocr-tutor-admin-only.sql` moved non-privileged users onto the default), `languageCheckModel` (`READING_TEXT_MODELS` = claude-sonnet-5-6, gpt-6.2-sol, gpt-6.1-terra, deepseek-flash, gemini-helium, gemini-4-hydrogen; default `gpt-6.2-sol` — the same list and default as `readingTextModel` since `scripts/migrate-gpt-6-2-sol-default.sql`; in `RESTRICTED_MODEL_FIELD_NAMES`, so claude-sonnet-5-6 is admin/super-admin/meter-billing only while gpt-6.2-sol/gpt-6.1-terra/deepseek-flash/gemini-helium/gemini-4-hydrogen are open to everyone) for the check |

**Database**: `language_check_essays` (`scripts/add-language-check.sql` + `init-db.sql`). Columns: `images` JSONB (downscaled JPEG data URLs), `transcript`, `status` (`draft`/`transcribed`/`checked`), `checked_text` (snapshot the offsets refer to), `corrections` JSONB (`LanguageCheckError[]`), `ocr_model`, `check_model`, `dropped_count`, `uploaded_by` (staff uploader for teacher-uploaded essays, NULL = self-uploaded; `scripts/add-language-check-uploaded-by.sql`). `listEssays` never selects images/transcript/corrections (lightweight/full split, like the history store). Caps: 100 essays/user, 10 pages/essay, ~3.5M chars/page. Scans are purged 30 days after upload (`LANGUAGE_CHECK_RETENTION_DAYS` in `constants/languageCheck.ts`) — **checked** essays keep their record forever (transcript, corrections and models stay, so students can review and staff can track work), while expired **never-checked** essays (`status <> 'checked'`) are deleted entirely. `sweepExpiredEssays()` runs both steps (sweeps on `listEssays`/`countEssays`/`listStaffEssays`; `getEssay` applies them to the id on direct access; `updated_at` is NOT bumped — it orders the list). The results page computes expiry client-side (`createdAt + RETENTION_DAYS * 86_400_000`) and disables **Original scan / Edit transcript / Check again** for expired essays, showing a notice that the scan was removed.

- **Teacher upload ("Check an essay for")**: staff see a class dropdown (`ClassCombobox` from `/api/classes`, with `allowAll` "All Classes" + `allowMine` "My Classes") plus a student dropdown (`StudentCombobox`) above the upload drop-zone in `EssayList`/`LanguageCheckContainer` — the class narrows the student options (and resets the pick), like the Teacher Dashboard filters. **Nothing is pre-selected in the student dropdown** (neutral "Select student…" placeholder): teachers/admins are overwhelmingly scanning for a STUDENT, and the old silent "Myself" default filed forgotten picks under the teacher's account. Uploading/dropping/pasting and "Transcribe essay" are **blocked until the staff member actively picks a student or actively chooses "Myself"** (an explicit opt-in pinned BELOW the students via `StudentCombobox`'s `mineValue` sentinel `ESSAY_FOR_SELF` in `LanguageCheckContainer` — the filter bars keep the legacy null-means-mine mode). The blocker lifts only when the SCOPE has shown nobody at all (`hasScopeStudents` sticky flag in `LanguageCheckContainer`, seeded by a fire-once scope-wide `?all=1` existence check and kept true by any later response with users) — **never** merely because the selected class narrowed to an empty list (empty class, or members outside the caller's school scope), which would silently re-open the "Myself" default; so uploads never hard-block for a genuinely student-less staff account. `EssayList` takes `uploadDisabledMessage` (already translated) so a blocked attempt toasts the RIGHT reason (topic vs. student pick). **"My Classes" (classes with `teacherId === session user id`, same derivation as the Teacher Dashboard) is the DEFAULT** once options arrive, when the caller teaches anything — so admins/super-admins land on their own class's students instead of every learner in scope; the default only applies while nothing has been picked. Student options come from `GET /api/writing-assessment/staff/students?all=1` with `&classId=<id>` (one class) or `&mine=1` (caller's own classes) → `listAllStaffStudents` (EVERY in-scope student — the shared filter bar's default list only includes learners with existing essays/events, useless for a FIRST upload). `POST /api/writing-assessment` with `studentId` (staff-only, `canUploadForStudent` scope check: teacher → own classes, admin → school, super-admin → all; target must be a current non-banned student — roles live in the `user_roles` TABLE, there is NO `users.role` column; use `LEFT JOIN user_roles ur … COALESCE(ur.role, 'student') = 'student'` + `COALESCE(u.banned, FALSE) = FALSE` like `users.ts`) creates the row with `user_id = student` + `uploaded_by = caller`, and the 100-essay cap counts against the STUDENT. **`user_id` stays the student** — the essay lists/opens/re-checks in their "My essays" exactly as a self-upload, and "Learn from mistakes" works for them because `startSession` matches `essay.user_id`. The uploader keeps owner-level access via the `(user_id = $ OR uploaded_by = $)` predicate in `getEssay`/`updateEssay`/`deleteEssay` (OCR + check PATCH the row; retention sweeps use the same predicate), sees the row in their own list with a "For {name}" chip (`ownerId !== session user id`; summaries/full essays carry `ownerId`/`ownerName` via a `LEFT JOIN users`), and it shows in the staff essay log automatically. The Learn button is HIDDEN for the uploader (`ownedByViewer` in `LanguageCheckContainer`) — learn sessions are personal to the owner. After a successful start the picker resets to **unpicked** (`null`) so the next upload must state its target again — it can never be silently filed under the previous student or under "Myself".
- **Move to a student (mis-attribution remediation)**: staff rows in `EssayList` carry an `ArrowRightLeft` "Move to a student" action (`MoveEssayDialog` — class + `StudentCombobox` with the same "My Classes" default adoption as the upload picker, nothing pre-selected; a pick equal to the current owner is a disabled no-op). It covers both real mistakes: an essay stuck under "Myself" (caller owns it) and a teacher upload aimed at the wrong learner (caller uploaded it). Server: `PATCH /api/writing-assessment/[id]/owner` (`moveOwnerSchema` = `studentId` only) → `moveEssayOwnership` in `src/lib/language-check.ts` — caller must be owner-or-uploader (same predicate as `getEssay`), target must pass `canUploadForStudent`, then `SET user_id = student, uploaded_by = caller`. **Only ownership moves** — transcript, corrections, assessment and scans stay, so the check is never wasted; `updated_at` (trigger-bumped) re-sorts the essay to the top. The store action `moveEssay` mirrors `ownerId`/`ownerName` into the list summary and the open essay. Route outcomes: `404` not owner/uploader, `403` target not an in-scope student (or non-staff caller), `400` same-owner.

- **Delete a student's essay (in-scope staff)**: every staff role gets a `Trash2` button in each row of the Student essays table (`StaffEssayLog`), behind a confirm dialog naming the essay and its writer — teachers delete within their classes, admins their school, super-admins everywhere, i.e. exactly the rows the table already shows them. Server: `DELETE /api/writing-assessment/staff/[id]` gates the role with `canDeleteStudentEssays` (= `isStaffRole`) BEFORE any query (a student gets the same 403 with no database access), resolves `resolveStaffScope`, then calls `deleteStaffEssay` in `src/lib/language-check.ts` — ONE atomic `DELETE … USING users u` carrying the same `scopeConditions` fragments as the staff reads (teacher → the class-membership EXISTS clause, admin → `u.school_id`, super-admin → no clause), so there is no check-then-write window and an essay outside the caller's scope answers 404 exactly like a missing one (the other staff writers use check-then-write via `getStaffEssay`; this one must not). The scope is the caller's ROLE scope, never the table's class / student / status / topic filters (those only narrow the view). Deleting removes scans, transcript, corrections, assessment and enhanced essays; learning sessions built from it stay (`essay_id` is ON DELETE SET NULL) and so does the activity ledger. Client: a row's delete is disabled while a marking / OCR is running on that essay (`generatingEssayId` + `activeGenerations`, hint `languageCheck.staff.deleteBusy`); on success it toasts, refreshes the caller's own essay list (a teacher-uploaded essay stays in the uploader's list via `uploaded_by`, and a school scope includes its own staff) and re-fetches the table — stepping back a page instead when the deleted row was the last one on a page other than the first (that page no longer exists). The client simply uses its existing `isStaff` check — no separate role mirror. Tests: route (`staff/[id]/route.test.ts`), component (`StaffEssayLog.test.tsx` → "delete") and real SQL (`lib/language-check.pg.test.ts`, pglite).

- **Staff essay log**: list/detail are `GET`-only, rendered under "Your essays" on `/writing-assessment` (returns `null` client-side for students). Scope: teacher → students in their classes (`class_members` × `classes.teacher_id`), admin → their school, super-admin → everyone (`resolveStaffScope`). The staff detail query never selects `images` — staff see transcript + corrections, not scans; for checked essays the dialog renders the student `ResultsView` verbatim (`ResultsView` never reads `images`, so the staff detail object is passed to it with `images: []`) — do not fork a second corrections UI for staff. The view dialog also offers **Check again**: `runStaffCheck` (in `useLanguageCheck`) reuses the exact `runCheck` pipeline (`runCheckPipeline` — chunk → AI → anchor, store-level generation flags, abort, one check at a time app-wide) but persists through `POST /api/writing-assessment/staff/[id]/recheck` (`staffRecheckSchema` accepts ONLY check-produced fields; the route re-validates staff scope and forces `status = 'checked'` + resets the assessment, mirroring an owner re-check). Disabled for expired essays / empty transcripts, same archive semantics as the owner workspace; on success the dialog, the staff table and the caller's own essay list all refresh. `isStaffRole` lives in the lib (server) because it imports nothing client-safe — client components must NOT import from `src/lib/language-check.ts` (it pulls `pg`); inline the role check instead. The staff list also runs the retention sweep. Filter semantics: rows, count AND stats all narrow by every filter (`classId`, `userId`, `status`, `q`) so the cards always describe exactly what the table shows (only `page`/`pageSize` are excluded, keeping cards stable while paging); the student-filter options narrow by scope + `classId` ONLY — never by `userId`/`status`/`q` — so the picker stays switchable while those filters are active. The class picker reuses `ClassCombobox` fed by `/api/classes` (same source as the Student Data tab) — grouping, search and "All Classes" come free; selecting a class resets the student filter. Like the "Check an essay for" picker, `LanguageCheckHome` passes `allowMine` so the shared `StaffFilterBar` also offers **"My Classes"** (classes with `teacherId === session user id`) and adopts it as the DEFAULT once options arrive, when the caller teaches anything (vocabulary analytics reuses the bar without `allowMine`, so it is unchanged). The shared selection's `"__mine__"` sentinel travels as `mine=1` (never `classId`) to every consumer: the bar's own students fetch, `StaffEssayLog` (`/api/writing-assessment/staff`) and `StaffLearning` (`/learn/staff/{dashboard,sessions,activity}`) — each route resolves it server-side to `mineTeacherId = session user id`, which narrows to the students of the caller's own classes via `class_members × classes.teacher_id` (intersecting the staff scope, so nothing leaks; rows, stats AND student options all narrow, same as `classId`).

**Topic Library (writing task)**: every upload requires a topic — title, full prompt, optional question image, essay type (`LANGUAGE_CHECK_ESSAY_TYPES`: `dse-part-a` / `dse-part-b`; guidance text in `LANGUAGE_CHECK_ESSAY_TYPE_GUIDANCE`), and an optional **class target** (`class_id`, `scripts/add-language-check-topic-class.sql`). Topics live in `language_check_topics` (`scripts/add-language-check-topics.sql` + `init-db.sql`). Besides the creator's own library, every user also sees topics created for the classes they are in / teach / supervise (students → classes they belong to, teachers → classes they teach, admins → their school's classes, super-admins → all — the same scope as `GET /api/classes`, mirrored in `visibleClassIds`): a teacher creates a topic for their class and its students can select it in `TopicPicker` / see it in `TopicLibrary`. A class target must be within the caller's scope (`canAssignTopicClass`); edit/delete belong to the creator and — under the widened `topicWriteScope` — also to admins/super-admins: the class topics their library shows (the list's `visibleClassIds` scope) **plus "No class" topics created inside the admin's school** (super-admins: every topic, classed or not), because the essay-driven Topic reports tabs surface unclassed topics the library list hides and they must stay deletable/editable there (an out-of-scope topic is a plain 404; the library LIST itself still shows own + class-visible topics only). Editing never changes ownership. The read-back after a write is by id alone because an admin's edit may just have made another user's class topic personal, which drops it out of the admin's own library — for the same reason the client store re-syncs the list after an edit. Client components inline the role check (`TopicLibrary`). The per-user `LANGUAGE_CHECK_MAX_TOPICS` cap counts OWN topics only (the list orders own-first so shared topics never push them off). `POST /api/writing-assessment` takes `topicId` resolved against the caller's own OR class-visible topics (a teacher scanning for a student uses their own library). Managed on `/writing-assessment?tab=topics` (`TopicLibrary`, `TopicFormDialog` — the form's class dropdown defaults students to an English class; staff start unassigned, and the classes the caller teaches (`teacherId === session user id`, the same "My Classes" derivation as the upload picker) surface first in a leading "My Classes" group via `ClassCombobox`'s `mineIds` prop — the combobox's subject grouping would otherwise discard any pre-sorted order; `TopicPicker` sits above the drop zone, grouped "My topics" / "Class topics", and blocks upload until one is chosen). The library table's class filter additionally offers a "My Classes" option (`__mine__` — admins/super-admins who teach only, same `teacherId === session user id` derivation as the "Check an essay for" picker; filters classed topics client-side to the taught classes' ids) and adopts it as the DEFAULT once the options arrive, only while nothing has been picked — same adoption rule as the picker. API: `/api/writing-assessment/topics[/id]`; data access `src/lib/language-check-topics.ts` (list never selects the image). On upload the topic is **snapshotted** onto the essay (`topic_id`, `topic`, `essay_type`, `question_image`; the topic title becomes the default essay title), so editing/deleting a library entry never changes an already-checked essay. `taskOf(essay)` in `useLanguageCheck` feeds `languageCheckTaskBlock` into `languageCheckPrompt` / `languageAssessmentPrompt` (and attaches the question image to the check/assessment call) — owner check, staff re-check and assessment all pass it. Old essays have empty task fields → no task block.

**Pre-writing worksheet** (`/writing-assessment/worksheet?topic=<id>`, staff only): the "Pre-writing worksheet" button on a Topic Library row generates a printable worksheet for that task — (1) purpose/audience/tone, (2) annotated model text + language features, (3) useful language, (4) mind map / flowchart, (5) plan + draft with guiding questions. Settings: student age, Light/Standard/Extra help for each of sections 3–5, model text on a parallel or the same topic, organiser, Chinese glosses.

- **Files**: schemas + shared layout logic `src/utils/prewriting.ts`; prompts `src/constants/prewritingPrompts.ts`; printed wording + colours `src/constants/prewritingLabels.ts` (document content — always English with optional Chinese glosses, deliberately NOT i18n; UI strings are `languageCheck.prewriting.*`); generation `src/hooks/usePrewriting.ts`; store `src/store/prewriting.ts` (non-persisted, survives SPA navigation, reset by `useLanguageCheckStore.reset()`); UI `src/components/LanguageCheck/Prewriting/*`; API `/api/writing-assessment/topics/[id]/worksheet` (GET, PUT).
- **Two renderers, one worksheet**: `PrewritingSheet.tsx` (screen + browser print) and `prewritingExport.ts` (Word: tables and paragraphs only, so everything is editable). Change both together; put layout decisions in `prewriting.ts`.
- **Teacher's version** (`teacher` flag in both renderers; Word download option) adds the answer key — PAT ticks + explanations, block labels, all feature examples/highlights, gap-fill answers — plus the teacher-only sample answers stored in the same sections: `ideas.nodes[].sampleNotes`, `language.patterns[].frameAnswer`, `plan.stages[].sampleNotes` and `plan.stages[].sampleDraft` (all optional/defaulted, so worksheets saved before they existed still render; students never see them).
- **Generation** = one shared analysis call (`brief`), then the five sections in parallel with `languageCheckModel`; a malformed reply is retried once and a section that still fails is stored as `null` and can be redone alone. Highlights are anchored by exact whole-word search — examples not found in the model text are dropped.
- **Same parts in sections 2 and 5**: the model text blocks and the plan stages are one per `brief.stages`, in order. `parseSection(section, json, brief)` renames them after the stages and rejects a different count, so always pass the brief. Section 2 is drawn through `unnumberedStructure` (drops "Body 1:" etc. so the labelling task is not given away); both renderers must use it.
- **Storage**: `language_check_topic_worksheets` (`scripts/add-language-check-topic-worksheets.sql` + `init-db.sql`), ONE row per topic shared by all staff who can see the topic (`getTopic` scope). `saved_at` is the revision: a stale save answers 409 and the page offers "Replace with mine" / "Open theirs". The JSON contains the answers, so never expose this route to students.

**Learn from your mistakes** (`/writing-assessment/learn`): a **Learn from mistakes** button in the results toolbar opens `LearnSetupDialog` (pick up to `LANGUAGE_CHECK_LEARN_MAX_CATEGORIES` = 6 categories from the essay's corrections + the learner's level, an age slider 8–18 persisted as `learnAge` on the languageCheck store) and routes to a separate page. Each chosen category becomes a **unit** with three stages that unlock in order — **Lesson** (starts from the learner's own mistakes, then rules with a pattern + examples, wrong/right contrasts, a Cantonese/Chinese-transfer note, self-check tips) → **Practice** (supported: hint, retry, show answer, instant feedback; only the FIRST attempt is scored; "More exercises" appends a fresh non-repeating set) → **Quiz** (independent: no hints, one submission per question, review with explanations at the end, "New quiz" asks for different questions) — then a **summary** with per-category mastery (secure ≥ 80, developing ≥ 50, else needs review). Exercise formats: `choice`, `fill-blank`, `reorder`, `error-correction` (1 error), `proofread` (3–4 errors, tap-to-mark + type the fix), `rewrite`, `compose`.

| Piece | Location |
|-------|----------|
| Per-category teaching scope (`LEARN_CATEGORY_FOCUS`), which exercise formats suit each category (`LEARN_CATEGORY_TYPES`), strict-case categories, limits | `src/constants/languageCheck.ts` (both Records are typed over `LanguageCheckCategory`, so a new category **must** get an entry) |
| Prompts (level-adapted lesson / exercises / open-answer evaluation; `learnExercisePlan` picks count + types per phase and age) | `readingPrompts.ts`: `learnSystemPrompt`, `learnLessonPrompt`, `learnExercisesPrompt`, `learnEvaluatePrompt`, `learnExercisePlan` |
| Lenient Zod parsing (item by item), proofreading anchoring, learner-mistake samples | `src/utils/languageCheckLearn.ts` |
| Deterministic grading (+ partial credit, proofread detect/fix scoring), `gradeAnswer`/`answerReady`/`emptyAnswer` | `src/utils/languageCheckLearnGrade.ts` |
| Session store (non-persisted-to-server; mirrored to `sessionStorage`; abort controller at module scope) | `src/store/languageCheckLearn.ts` |
| Progressive generation (`begin`, `ensureLesson/Practice/Quiz`, `evaluateOpen`) | `src/hooks/useLanguageCheckLearn.ts` |
| UI | `src/components/LanguageCheck/Learn/*`, page `src/app/writing-assessment/learn/` |

- **Reuses the Writing Assessment stack, not the reading store.** Generation uses `languageCheckModel` through `useLanguageCheck().generate` (fallback-model retry); the explanation-language switch is the same `explanationLanguage` pref. `useLanguageCheckStore.reset()` (sign-out / account switch) also resets the learn store.
- **Persisted, resumable, teacher-visible** (`scripts/add-language-check-learn.sql` + `init-db.sql`). The DATABASE is the source of truth; the learn store is the in-memory working copy plus a sync engine. Tables: `language_check_learn_sessions` (units JSONB = lesson/practice/quiz content + answers; `summary` JSONB + `unit_count`/`units_completed`/`avg_quiz_percent` so lists never read `units`; `essay_id` is `ON DELETE SET NULL` so deleting the essay keeps the learning), `language_check_learn_rounds` (every FINISHED quiz round with its items and answers — a retake never overwrites it) and `language_check_learn_events` (append-only activity ledger behind both dashboards; survives deleting a session). A session lives at `/writing-assessment/learn?session=<id>` and opens on any device; `POST /api/writing-assessment/learn` builds units **server-side from the stored essay** (`planLearnUnits`, shared with the client) and resumes an unfinished session with the same selection (advisory-locked, so two devices cannot create two).

| Piece | Location |
|-------|----------|
| Data access, event derivation, dashboards (SQL) | `src/lib/language-check-learn.ts` (+ `-schema.ts`, `-http.ts`) |
| API | `/api/writing-assessment/learn` (list, start/resume), `/learn/[id]` (GET, PATCH delta, DELETE), `/learn/dashboard`, `/learn/activity`, `/learn/staff/{dashboard,activity,sessions,sessions/[id]}` |
| Client store + sync engine | `src/store/languageCheckLearn.ts` |
| Wire types / merge rules / progress maths / stored-content Zod | `src/utils/languageCheckLearn{Wire,Merge,Progress,Stored}.ts` |
| UI | `Learn/MyLearning.tsx` (student), `Learn/StaffLearning.tsx` (staff), `LearnDashboardView`, `LearnActivityLog`, `LearnSessionDetail`, `LearnRangeTabs`; mounted in `LanguageCheckContainer` list view |

- **Sync = delta + server merge, converge both ways.** Every store mutation marks what changed; changes coalesce (700 ms), go out as `PATCH` deltas, and the response (the merged state) is reconciled back with the same `mergeUnit` used on the server — so two devices never overwrite each other. Rules (`languageCheckLearnMerge.ts`): content is never deleted (the longer practice list wins only if the shorter is a prefix by id), lesson/practice progress only moves forward, the first practice score stands, a quiz answer is final within a round, a HIGHER `quizRound` (retake) replaces the quiz, a lower one (stale device) is ignored. Failures retry with backoff; 400/413 stop (would loop), 404 (deleted elsewhere) stops; `visibilitychange`/`pagehide` flush with `keepalive`. Exercise ids carry a random tag (`p0x7k2-1`) so two devices generating at once never reuse an id for a different question. A retake `flush()`es first and aborts (toast) if the finished round could not be saved. **Pending saves/abort controller live at module scope (§A)** — a lesson keeps generating AND saving after navigating away.
- **Integrity — the client cannot type in a score.** Quiz answers are **re-graded server-side** from the stored item (`gradeAnswer`) and a quiz may only contain exactly-gradable formats (open `rewrite`/`compose` → 400). The client may only report `session_resumed` / `summary_viewed` / `generation_failed` events; every outcome event (`quiz_completed`, `practice_completed`, `session_completed`, …) is **derived by the server from the difference between stored and merged state** with deterministic idempotency keys (`event_key`, unique per user), so a replayed/parallel save cannot double-count. Practice scores are self-reported (open answers are AI-judged in the browser) — the dashboards say so. Add an event type = extend `LANGUAGE_CHECK_LEARN_EVENT_TYPES` (+ `…_CLIENT_EVENT_TYPES` only if the browser reports it) + `deriveEvents` + `languageCheck.learnData.events.*` in both locales (§M; there is deliberately no SQL CHECK).
- **Dashboards come from the ledger, not the sessions** (so history survives deleting a session/essay). Student: `/learn/dashboard` (own only — any `userId` in the query is ignored). Staff: same scope as the essay log (`resolveStaffScope`: teacher → students in their classes, admin → school, super-admin → all) with `classId`/`userId` filters; the student picker narrows by scope + class only. Metrics: sessions, practice accuracy, quizzes, avg score, **improvement = mean(latest − first quiz %) over topics retaken** (null when nothing was retaken — no fake zero), secure/developing/review topic buckets (latest quiz per learner×topic, same cut-offs as the UI via `LANGUAGE_CHECK_LEARN_MASTERY_*`), active days and time on task (gaps ≤ `LANGUAGE_CHECK_LEARN_ACTIVE_GAP_SECONDS`), per-topic table, per-student table, quiz-score history. Day/week buckets use the viewer's IANA zone (`tz`, validated, else UTC). Staff can open any in-scope session read-only (`LearnSessionDetail`: lesson, practice, every quiz round with the learner's answers). Self-contained: nothing here touches `activity_logs`, achievements, the leaderboard or the reading/teacher dashboards.
- **Word export (`.docx`) of a session** (`LearnExportMenu`, shown on the learning page, the student session list and the staff session table). Dropdown: **Student worksheet** (blank answers, writing lines) and **With model answers** (correct option / filled gaps / model answers / explanations). Builder is pure and testable: `src/utils/languageCheckLearnExport.ts` (`buildLearnDocx`; cover → per topic Lesson, Practice, Quiz on their own pages, mirroring the on-screen cards, colours and category bar; hints appear in practice only, like the UI). **Who may export is enforced server-side**: `GET /api/writing-assessment/learn/[id]/export` returns the full session only if `canExportLearnSession(role, status)` (`languageCheckLearnProgress.ts`) — learners only when `status === "completed"`, teachers/admins/super-admins always. Never route a learner's export through `/learn/[id]/review` (redacted) or ungated `/learn/[id]`. Staff export other learners' sessions through the existing scoped `/learn/staff/sessions/[id]`. The exercise-type/instruction locale-key helpers (`exerciseTypeKey`, `exerciseInstructionKey`) live in `languageCheckLearn.ts` and are shared with `ExerciseCard`. Strings: `languageCheck.learnExport.*` in both locales. Adding an exercise format = also handle it in `answerArea` / `prompt` / `solutionNotes` of the exporter.
- **The history "View" dialog must not leak unfinished material.** `MyLearning` opens sessions through `GET /api/writing-assessment/learn/[id]/review` (`getSessionForReview` → `redactUnitForReview`), which withholds a topic's practice until every exercise is completed and its CURRENT quiz round until every question is answered (finished rounds are archived and always shown; lessons and progress counts stay visible; units carry `hidden` with the progress so the UI shows a lock). Redaction happens **server-side before the response** — never hide it in the UI only. `GET /learn/[id]` stays unredacted because the learning page has to hold the exercises it is about to run; never use it for a read-only view. Staff views (`/learn/staff/sessions/[id]`) intentionally show everything.
- **A save is written whenever the merged state differs from the stored state**, not only when it implies a ledger event (a wrong answer retried correctly while other items are open implies no event but is progress). Dashboard/progress text must use `percentSoFar` for mid-way scores — `percent` is `null` until a stage is finished, and rendering that as 0% is wrong.
- **Tests**: pure logic always runs (`languageCheckLearn{Merge,Stored}.test.ts`, `language-check-learn.events.test.ts`, route auth tests, component tests). `language-check-learn.pg.test.ts` and `store/languageCheckLearn.sync.pg.test.ts` run the real SQL / sync engine against an in-process Postgres and **skip unless** `npm i --no-save @electric-sql/pglite` (deliberately not a project dependency).
- **Progressive, not eager.** Opening a lesson requests it; a finished lesson warms its practice, finished practice warms the quiz **and prefetches only the next unit's lesson**. Never generate the whole session up front — most learners will not finish it.
- **Correctness over cleverness.** Every exercise is validated (choice answer must be one of the options, fill-blank gap count must match `answers`, proofread `wrong` spans must anchor in the passage, quizzes drop `rewrite`/`compose`); invalid items are dropped individually and a stage needs ≥ 3 valid items. Grading is deterministic and local; only `rewrite` answers that match no known rewrite, and `compose`, go to the AI (`evaluateOpen`) — never mark an open answer wrong merely because it differs from the listed ones. Capitalisation / punctuation categories compare exactly (`LEARN_STRICT_CATEGORIES`); all others ignore case and final punctuation.
- **Recall inputs suppress keyboard assistance** (`NO_ASSIST` in `ExerciseInputs.tsx`, §K). The proofreading input tokenises the passage once (`tokenizePassage`); tapped adjacent tokens form one "run" = one suspected error, and a fix is judged over the union of the run and the planted error so a slightly wide/narrow mark still counts when the edit is right.
- **Adding an exercise format** = extend `LEARN_EXERCISE_TYPES` + its Zod schema + `EXERCISE_SPECS` prompt spec + an input component + `gradeAnswer`/`answerReady`/`emptyAnswer`/`answerText` + `LEARN_CATEGORY_TYPES` + `languageCheck.learn.exercise.{types,instructions}` in both locales.

**Useful language (Enhanced Essays tab)**: "Highlight useful language" annotates the viewed version (light/heavy) on first click, then toggles it. Stored in `enhanced.highlights.{light,heavy}` (no migration) via `PUT /api/writing-assessment/[id]/highlights` (and `/staff/[id]/highlights`), which merges with `jsonb_set` only if `generatedAt` still matches; students cannot replace saved highlights. Items hold no offsets — `utils/usefulLanguage.ts` anchors them at render and export time. Words/phrases are tints, patterns/grammar underlines, so the layers can nest. The essay text itself is never altered, so "Use as reading text" loads plain text. "Add to new review list" (owner only, in the highlight toolbar) opens `AddToReviewListDialog` with the version's highlighted vocabulary and expressions and creates the list via `POST /api/review-lists`; nothing is written to the word bank.

**Page layout (`LanguageCheckHome.tsx`)**: the landing view has ONE structure for both audiences. Students see section tabs **My essays | My learning**. Staff additionally get a scope switch **My work | My students**; under *My students* the same two sections become **Student essays | Student learning**, with a single shared class + student filter (`StaffFilterBar`, state held in `LanguageCheckHome`) so a teacher picks a student once and flips between essays and learning progress. Scope and section live in the URL (`?view=students&tab=learning`), so reload / back / shared links keep the place; `LearnContainer`'s fallback redirects (no/invalid session) go to `?tab=learning`, while its "Back to results" button returns to plain `/writing-assessment` (the essay is still open in the store). `StaffEssayLog` and `StaffLearning` are controlled by the shared `classId`/`userId` props (they keep only their own filters — essay status/title search, learning time range) and no longer render their own card/heading/pickers. Student options come from `GET /api/writing-assessment/staff/students` (`listStaffStudents`: scope + class only, includes learners who only have learning history). The page header and help dialog (`HelpDialog.tsx`) live in the Home component, not `EssayList`. Shared UI primitives (`SegmentedTabs`, `ExplanationLanguageToggle`) are in `LanguageCheck/shared.tsx` — reuse them rather than hand-rolling pill tabs / the EN↔中文 switch. The essay workspace shows a **Scan → Review transcript → Assessment** step indicator; the results toolbar keeps the primary actions (Learn from mistakes, Export) and tucks Original scan / Check again into a "More" menu.

**Rules**:
- **Staging tray before upload**: picked/captured/pasted files do NOT go straight to OCR. `LanguageCheckContainer` holds them in component-local `staged` state (ephemeral, nothing persisted or sent until "Transcribe essay"), rendered by `PageStaging` (crop / reorder / remove / add more). Each `StagedPage` keeps `original` (≤`LANGUAGE_CHECK_STAGING_MAX_SIDE` px, so re-cropping always starts from the full page) and `src` (the crop, via `cropImage` in `utils/image.ts`, percent-based so it is resolution independent). Only on start is each `src` run through `preparePage` (the ≤2000px / size-cap ladder). `CropDialog` uses `react-image-crop`. `PageSourceButtons` adds a `capture="environment"` camera input on `(pointer: coarse)` devices; a camera input yields ONE photo per tap, so multi-page capture works by re-tapping "Take another photo" while the tray accumulates (cap `LANGUAGE_CHECK_MAX_PAGES`). Re-encoding through the canvas bakes in EXIF orientation of phone photos.
- **LLM offsets are never trusted.** The model returns `{paragraph, before, original, correction, category, explanation, explanationZh}`; `resolveErrors` anchors `original` by exact-substring search (paragraph-scoped, `before` disambiguates, case-insensitive fallback). Unanchorable/overlapping/no-op errors are dropped and counted in `droppedCount`. Resolved `{start,end}` refer to `checkedText`, **not** the live transcript — always render from `checkedText`, so editing the transcript after a check never misaligns highlights.
- **Two tiers, one taxonomy.** `LANGUAGE_CHECK_CATEGORIES` has Tier 1 *errors* (15+ grammar/mechanics categories) and Tier 2 *expression* categories (`unclear-phrasing`, `chinglish`, `concision`, `vocabulary-upgrade`; group `"expression"`, test with `isExpressionCategory`). Suggestions are optional polish, so: they render with a dotted underline + a "Suggestion" tag, the legend splits into Errors / Suggestions rows, `applyCorrections` skips them unless `{ includeExpression: true }` (the docx has a separate "Polished essay"), and `resolveErrors` processes Tier 1 first so a suggestion can never hide a genuine error beneath it (overlapping suggestions are dropped). `alternatives` (≤ `LANGUAGE_CHECK_MAX_ALTERNATIVES`) is only kept for Tier 2; it is stored inside the `corrections` JSONB (no migration) and **must** stay in `errorSchema` in `language-check-schema.ts` — Zod strips unknown keys (§M). Old essays have no `alternatives`; treat as `[]`. The 4 Tier 2 colours are bespoke hex (all 19 Tailwind hues are taken).
- **Verbatim OCR**: never add a correcting/teacher system prompt to the OCR call. Only `transcriberSystemPrompt()` (mechanical-transcriber persona + few-shot, described in words so the model cannot copy example text) is allowed. Vision models are trained to return clean text, so the prompt alone is not enough; the optional second pass (`verifyTranscription` pref on the languageCheck store, persisted; `verifyTranscriptionPrompt` shows the model its own draft) reverts silent fixes. Its output goes through `acceptVerifiedTranscript` (`utils/languageCheck.ts`), which falls back to the first-pass draft if the verifier drops text, adds commentary, floods `[?]` or loses paragraphs; a failed verify call also keeps the draft. `temperature` is NOT set: the AI SDK v4 already sends 0, and Claude-5 models reject the parameter (`provider.ts` strips it).
- **Illegible marker**: `LANGUAGE_CHECK_ILLEGIBLE_MARKER` (`[?]`, in `constants/languageCheck.ts`) is shared by the OCR, verify and check prompts; `resolveErrors` also drops any error whose `original` contains it. Change it in that one place only.
- **Image fidelity**: pages are downscaled to ≤2000px JPEG at quality 0.92 first (falls to 0.8, then 1400px/0.7, only if over `LANGUAGE_CHECK_MAX_IMAGE_CHARS`) and sent with OpenAI `imageDetail: "high"`. Lossy artefacts blur thin pen strokes and make the model guess.
- **Derive enums**: any schema over categories uses `z.enum(LANGUAGE_CHECK_CATEGORIES)` (§M). Adding a category = extend the array + `LANGUAGE_CHECK_CATEGORY_GROUP` + `LANGUAGE_CHECK_CATEGORY_STYLES` (unique hue) + the AI prompt category list + both locales.
- **Generation state is store-level** (`activeGenerations` keys `ocr` / `language-check`, module-level abort controllers, `generatingEssayId`) so it survives SPA navigation; results are saved against the essay **id** that started the job (never "whatever is open").
- **Reset on account change**: `AuthProvider` calls `useLanguageCheckStore.getState().reset()` on sign-out and account switch (essays are per-account server data cached in-memory).
- Popover is a hand-composed Radix `Popover` (no hover-card dependency), extracted as the shared `HighlightPopover` shell in `LanguageCheck/shared.tsx` and used by BOTH `ErrorSpan` (Corrections & Explanations) and the useful-language marks (`UsefulLanguageView`) — extend that shell, never fork a second popover: hover-intent for mouse, tap/Enter for touch/keyboard; on the stacked (<lg) layout with touch/pen input a tap opens the popover only — the jump to the matching card fires when the popover itself is tapped (then closes); `onOpenAutoFocus` prevented (no scroll jump), `onInteractOutside` ignores the anchor.
- **Category filter** (`ResultsView`): the legend chips are `aria-pressed` toggle buttons backed by component-local `hidden` state (ephemeral view state — not persisted, reset on essay switch). Hidden categories are skipped at render time only; numbering always comes from the full `essay.corrections` index so highlights, cards and popovers keep matching numbers, and `exportLanguageCheckDocx` ignores the filter. Never filter `corrections` before `buildSegments` (it numbers by array index).
- Transcript textarea and OCR output suppress spell-check/autocorrect (it is the proofreading target).

---

## App Routes

Next.js App Router pages in `src/app/`:

| Route | Purpose |
|-------|---------|
| `/` (`page.tsx`) | Main reading assistant page (core workflow) |
| `/vocabulary` | My Vocabulary page (auth-gated) |
| `/leaderboard` | Leaderboard + achievements page (auth-gated) |
| `/writing-assessment` | Writing Assessment: essay OCR + inline error correction (auth-gated, noindex) |
| `/writing-assessment/worksheet` | Pre-writing worksheet of a topic: generate, preview, print, Word export (staff) |
| `/image-viewer` | Standalone image viewer with zoom/pan |
| `/privacy-policy` | Privacy policy page |
| `/terms-of-service` | Terms of service page |
| `/unsubscribe` | Email unsubscribe handler |

---

## Utils (`src/utils/`)

| Module | Purpose |
|--------|---------|
| `textDifficulty.ts` | Multi-metric readability analysis (Flesch, CEFR, etc.) |
| `vocabularyExport.ts` | Export vocabulary to PDF, Word (docx), CSV, text-as-image |
| `vocabulary.ts` | Glossary sorting and priority helpers |
| `srs.ts` | Leitner SRS algorithm for spaced repetition |
| `reading-assistant/provider.ts` | AI provider factory (creates Vercel AI SDK provider instances) |
| `parser/` | File content extraction (`pdfParser.ts`, `officeParser.ts`, `textParser.ts`) |
| `crawler.ts` | Web page content extraction via Jina Reader |
| `learningActivities.ts` | Learning activity definitions for recommendation engine |
| `activityLogger.ts` | Log user activities to API |
| `chatQuestionLogger.ts` | Log tutor chat questions to API (silent, non-blocking) |
| `artifact.ts` | AI artifact modification prompt templates |
| `progress.ts` | `calculateProgress` — shared completion proxy (assignments + dashboards) |
| `sessionMetrics.ts` | Aggregate session metric helpers (e.g. `grammarGameBestScore`) |
| `sentences.ts` | Sentence splitting for read-along / Sentence Analysis |
| `skillProfile.ts` | Comprehension skill-profile helpers (mirrors `src/lib/skill-profile.ts` rollup logic) |
| `tts.ts` | Single Web Audio `AudioContext` TTS engine: `speakWord`, `readAlong`, `unlockAudio` (see Architectural Rules §K) |
| `error.ts` | `parseError` utility for standardized error messages |
| `style.ts` | `cn()` Tailwind class merge utility |
| `file.ts` | File download and size formatting |
| `formatDate.ts` | Date formatting helpers |
| `url.ts` | URL completion utilities |
| `vertexAuth.ts` | Google Vertex AI authentication helpers |
| `storage.ts` | Localforage storage helpers |
| `markdown.ts` | Markdown processing |
| `animate-text.ts` | Rehype plugin: splits text into animated spans |
| `model.ts` | AI model list and configuration utilities |
| `text.ts` | Text processing helpers |
| `signature.ts` | HMAC signature generation for API access |
| `dashboardMetrics.ts` | Student dashboard data aggregation |
| `teacherDashboardMetrics.ts` | Teacher dashboard data aggregation |
| `excelExport.ts` | Student data Excel export |
| `teacherDashboardExcel.ts` | Teacher dashboard Excel export |
| `i18n.ts` | i18n configuration |

---

## Security & Safety

- **Secrets**: Do not hardcode API keys or credentials.
- **Sanitization**: Use Zod to sanitize and validate all external inputs (user input, file uploads).
- **API Access**: All AI/search proxy routes are protected by HMAC-signed `ACCESS_PASSWORD` verification in middleware.
- **RBAC**: Role-based access control (super-admin/admin/teacher/student) is enforced via NextAuth session callbacks and API route checks.
- **Destructive Actions**: Avoid `rm -rf` or history rewriting in git unless explicitly requested.

---

## Agent Instructions

- **Read First**: Always read the relevant file and its neighbors before proposing edits.
- **Follow Patterns**: If adding a new component, look at existing components in the appropriate `src/components/` subdirectory for reference implementations.
- **Keep it Focused**: Make small, cohesive changes. Avoid unrelated refactors.
- **Validate**: Run `npm run lint` and `npm run typecheck` to ensure your changes don't introduce lint errors or type errors. Do not run `npm run build` as part of routine validation — it is slow and redundant with typecheck.
- **Database Changes**: If modifying database schema, create a new SQL migration file in `scripts/` following the existing naming convention. Update the corresponding `src/lib/*.ts` data access module.
- **API Routes**: New API routes should follow existing patterns — use `parseError` for error handling, Zod for input validation, and the `getPool()`/`getClient()` helpers from `src/lib/db.ts` for database access.
- **Communication**: Summarize what changed, where, and why. Call out tradeoffs, assumptions, and known limitations. If validation could not be run, say so explicitly.
- **Clarity**: Prefer clarity and simplicity over cleverness. Preserve existing behavior unless the task explicitly requires changes.
- **UI Consistency**: Ensure all new UI elements support both light and dark modes using Tailwind `dark:` classes.

---

## Architectural Rules & Lessons Learned

Hard-won constraints. Violating each caused real production bugs; the **rule** is what matters, not the history. Apply these when adding features or touching the listed subsystems.

### A. State that spans SPA navigation must live at module/store scope

The reading store is a module-level singleton that survives client-side route changes. Any state whose lifecycle spans component unmount/remount must live there too — **not** in `useState`/`useRef`, which reset when the component unmounts (e.g. on navigating to `/leaderboard` mid-generation):

| Concern | Wrong | Right |
|---|---|---|
| AI generation loading | `useState<ReadingStatus>` in the hook | `activeGenerations` in the reading store (see that section) |
| One-shot side-effect guards ("persist battle results once") | `useRef<boolean>` | Store flag reset on phase change (`resultPersisted` on `battle` store) |
| Realtime socket connection | Created in a hook/component | Singleton in `src/lib/realtime-client.ts`; `battle` store is non-persisted |
| `AudioContext` for TTS | Per-component | Module singleton in `src/utils/tts.ts` |

Component-local state is fine **only** for ephemeral UI (popups, selection, streaming preview) that has no meaning after unmount.

**Converse footgun — cross-page bleed**: because the store survives navigation, `useReadingStore().id` stays set even on `/vocabulary`. Components reused across pages that read a page-specific store field must accept an explicit override prop (e.g. `disableSessionGlossary`) or receive data via props — don't trust the store value on a page it doesn't belong to.

**Lightweight alternative**: for a one-shot UI flag that must reset on full reload but survive navigation and needs no persistence, a module-level boolean + getter/setter (e.g. `isStudyPlanDialogChecked()` in `vocabulary.ts`) is simpler than a store field. Do **not** use this for any user data (scores, progress, settings).

### B. `next/dynamic()` components need a local `<Suspense>` boundary

`next/dynamic(() => import(...))` without a `loading` option suspends on **first** render (the chunk loads). With no local `<Suspense>`, the suspension bubbles to the root `<Suspense fallback={null}>` in `page.tsx` and the **entire page blanks** for ~100–400ms. Symptom signature: "scroll jumps to top / page flashes blank" that happens **only once per page load** (the import promise is cached afterwards).

Always wrap dynamic components (especially `MagicDown`) in a local `<Suspense>`:
```tsx
<Suspense fallback={<LoadingSpinner />}>
  <MagicDown value={...} onChange={...} hideTools />
</Suspense>
```
Note: Radix `onOpenAutoFocus={(e) => e.preventDefault()}` does **not** fix this — that guards a different (focus-driven) scroll issue. Known call sites: `AdaptedText.tsx` (Sentence Analysis dialog — fixed), `Summary.tsx`, `MindMap.tsx`.

### C. Persistence layer — full write AND read path for store fields

A store field is not persisted automatically. When adding one, update **all** of:

| Layer | File | Check |
|---|---|---|
| DB schema | `scripts/init-db.sql` + new migration | Column exists with correct type/constraints |
| Create | `src/lib/sessions.ts` `createReadingSession()` | Column in INSERT list **and** `$N` placeholder in VALUES **and** value in the JS array **and** ON CONFLICT update |
| Update | `src/lib/sessions.ts` `updateReadingSession()` | Field in `fieldMappings` with correct (JSON vs raw) serialization |
| Read | `src/lib/sessions.ts` `getUserReadingSessions()` / `getReadingSession()` | Mapped from `row.column` with a fallback default |

**SQL INSERT sync**: when editing a hand-written INSERT, the column list, the `$N` placeholders, and the JS values array must change together — a count mismatch throws `INSERT has more target columns than expressions` at runtime, and the three parts are far apart in the file.

**Read-path mirror — lazy-loaded fields**: `originalImages` and `visualizationImage` are stripped from the list query (`getUserSessions()`) for performance and fetched on demand via `loadFull(id)`. Before stopping eager-load of any column, audit every consumer:
- Anything using `!!row.visualization_image` as a completion proxy must switch to the lightweight proxy that **is** returned — `visualization_generated_at > 0`. Update **every** `calculateProgress` copy: `dashboardMetrics.ts`, `Dashboard/SessionsTab.tsx`, `users.ts` (`getStudentSessions*` must also `SELECT` the timestamp).
- `useAutoSave` must **not** have lazy-loaded media in its dependency array (they arrive async and trigger a clobbering write).
- `AuthProvider`'s background merge is guarded against account switching (`syncedUserIdRef`) and session switching (`store.id !== id`).

Rule of thumb: "If I stop returning this column from the list query, what else reads it?" Answer *before* merging the query change.

**`stripUserData` / `stripSessionForAssignment` for sharing & assignments**: every score/progress/completion field added to the reading store must be zeroed in `stripUserData` (`src/lib/shared-sessions.ts`) **and** `stripSessionForAssignment` (`src/lib/assignments.ts`), or it leaks to students/recipients. JSONB arrays of questions (`grammarQuiz`, `readingTest`) need per-item `userAnswer`/`earnedPoints` stripping, not just a scalar zero. Keep both stripping functions in sync.

### D. Database migration best practices

- Each feature gets its **own** incremental migration (`scripts/add-*.sql`); never edit an already-applied migration. Also update `scripts/init-db.sql` so fresh installs match.
- Adding a value to a `CHECK` constraint (`achievement_type`, `activity_type`): `DROP CONSTRAINT IF EXISTS` then recreate with the **full** list of values.
- Test both paths: incremental migration on an existing DB, and `init-db.sql` on a fresh DB.

### E. Zustand `persist` hydration is async

On first render the store returns defaults, then hydrates from localStorage via `setTimeout`. Any value that drives initial render output (language, theme) must be read from `localStorage.getItem(...)` directly in the first `useLayoutEffect`, not from the store. And when the user changes such a value, write to localStorage explicitly (persist's `setItem` is also async; the next `getItem` won't reflect it until flushed).

### F. Env vars: runtime vs build-time

`NEXT_PUBLIC_*` is inlined at **build time** (changing it needs a rebuild). For per-deployment values (timeouts, limits, toggles, `REALTIME_URL`, `SESSION_IDLE_TIMEOUT_MINUTES`), use server-side env vars (no prefix) exposed via `/api/config`. The Docker image is built once and reused across environments.

### G. AI model settings — reuse lists; changing a default needs only SQL

- **Reuse** existing model lists (`AVAILABLE_MODELS`, `TUTOR_MODELS`, `VISION_MODELS`) for any new model setting. The Settings form schema uses `z.enum(<ARRAY>)`, so it picks up list changes automatically — do **not** hand-maintain a parallel literal. Per-feature lists cause Zod enum mismatch bugs.
- **Changing a default**: update the list + `defaultValues` in `src/store/setting.ts`. Authenticated users load settings from the DB (`user_settings.settings` JSONB) via `loadFromServer` on each sign-in — localStorage is never read for them. So forcing existing users to a new default needs **only** a SQL migration (`jsonb_set` on `user_settings`); a client-side localStorage migration is dead code.
- **Dropdown ordering — newest generation first within a family**: whenever adding a model to any list, place it **before older generations of the same family** (e.g. `gemini-nano-banana-3` above `gemini-nano-banana-2.1` in `IMAGE_MODELS`). Different families keep their own order; only same-family generations are re-sorted (existing precedent: `READING_TEXT_MODELS` lists `gpt-6.2-sol` before `gpt-6.1-terra`). Mirror the order wherever the list is restated: the server-side allowlist (`IMAGE_MODEL_OPTIONS` in `lib/image-generation.ts` for image models), the `env.tpl` comment above the env var, and the model rows in `public/docs/user-manual-en.html` / `user-manual-zh-hk.html`. Dropdown position is cosmetic — defaults, validation and `resolveImageModel` match by membership, never by position.

### H. Multi-system integration checklists

A major feature touches many subsystems; missing any one causes runtime errors or silent data inconsistency.

#### H.1 Major reading-assistant feature
Touch all of: types (`types.d.ts`) → store (`reading.ts`) → hook (`useReadingAssistant`) → prompts (`readingPrompts.ts`) → components (`ReadingAssistant/`) + barrel export → `page.tsx` render → workflow (`SectionNavSheet` — plus `utils/progress.ts` when a step affects the 15-step completion percentage) → session persistence (`sessions.ts`) → DB migration (`scripts/` + `init-db.sql`) → achievements (`achievements.ts` + `AchievementMedal`) → activity logging (`activity.ts`, `activityLogger.ts`) → leaderboard (`leaderboard.ts`, `LeaderboardTable`, `PersonalStatsCard`) → dashboards (`dashboardMetrics.ts`, `OverviewTab`, `SessionsTab`, `teacherDashboardMetrics.ts`, `TeacherDashboard`) → Excel exports (`excelExport.ts`, `teacherDashboardExcel.ts`) → user data (`users.ts`, `StudentDataView`) → settings (`setting.ts`, `Setting.tsx`) → **strip functions** (`stripUserData` + `stripSessionForAssignment` — §C) → **skill-profile** (`skill-profile.ts`, if questions are tagged) → i18n (both locales) → landing page + About dialog. **Landing "Powerful Features" ↔ About-dialog parity is code-enforced**: both render `ABOUT_FEATURES` from `src/constants/aboutFeatures.ts` — add a card there (plus `header.about.features.<key>.{title,desc}` in both locales), never hand-list cards in either component.

#### H.2 Realtime feature (additions to H.1)
Types mirrored in `realtime/src/game/types.ts` (sync comment both sides) → non-persisted store (`battle.ts`) → hook with singleton event-wiring guard (`useSpellingBattle`) → socket client (`realtime-client.ts`) → ticket API (`/api/realtime/ticket`) → realtime package build/Dockerfile → `docker-compose.yml` service → env vars (`REALTIME_*`) → CI parallel job (`ghcr.yml`) → `ClassBattlePoller` in root layout → Header bell badge + About dialog → landing page → i18n → user manuals → README/FAQs.

#### H.3 Extending a multiplayer game's modes
Types (both sides) → word resolution (`words.ts` `enrichWords`) → scoring (`scoring.ts` per-mode durations + `judgeAnswer`) → engine (`engine.ts` `actualMode`, `submitAnswer`, `startWord` payload) → room creation (`rooms.ts`, `server.ts`) → lobby UI (mode picker) → arena UI (per-mode rendering + optimistic `checkAnswer`) → poller (`ClassBattlePoller`) → invite dialog → i18n.

### I. Realtime service patterns (`realtime/`)

- **Standalone package**: own `package.json`/`tsconfig`/build/Dockerfile/CI. Main app `tsconfig.json` must `exclude: ["realtime"]`. No imports from `src/` — types are mirrored manually with a sync comment on both sides. Also mirror any **gameplay constants** the client needs for UI (e.g. `MAX_HINTS_PER_WORD`, `HINT_COSTS`).
- **HMAC-ticket auth** (not shared sessions): `/api/realtime/ticket` signs `{userId,name,image,role,schoolId,classId,exp}` with `AUTH_SECRET`; the client fetches a fresh ticket on every connection/reconnect (30s TTL is enough); the server verifies HMAC + exp. Stateless — no DB lookup per connection.
- **Module-scope socket**: singleton in `realtime-client.ts`; `socket.io-client` is dynamically imported inside `connectRealtime()` to keep it out of the SSR bundle. Event wiring uses a module-level `eventsWired` guard (register listeners once).
- **Two-channel notifications**: socket event (real-time, connected users) + HTTP poll (`ClassBattlePoller` in root layout, 60s, all users). Raw HTTP routes need explicit `setCorsHeaders()` — a separate CORS handshake from Engine.IO.
- **Grace-based reconnection**: new joiners only in lobby; reconnecting members re-bind their seat in any phase. On disconnect, mark `disconnected` + 15s grace; a game dropping below 2 present players cancels back to lobby.
- **Authoritative server scoring + input clamping**: the server clock is authoritative; clients send answer + hint count only. **Every client-reported scoring input must be server-clamped** to its valid range (`clampHintsUsed`) before scoring — the client UI is a suggestion, the server is the law.
- **CI/CD**: two parallel jobs publish `ghcr.io/owner/repo` and `.../-realtime`.

### J. Multiplayer game-mechanic rules

- **Per-mode time constants**: when a game supports multiple input mechanics (listen-type vs scramble vs fill-blanks), word durations must be per-mode (`Record<GameMode, Record<Difficulty, number>>`), not global. Scramble needs longer than transcription.
- **Server-precomputed randomness**: in "mixed" mode each word's mode + `blankPositions`/`shuffledLetters` is assigned server-side in `enrichWords()` and stored on `room.canonicalWords`. Never compute randomized per-challenge data on the client.
- **Mode-aware judging (mirrored)**: `judgeAnswer()` on the server must mirror the client's optimistic `checkAnswer()`. fill-blanks compares only the missing letters (no trim); listen-type/scramble compare whole words (normalized).
- **Tie ranking**: equal scores get the same rank (track `prevScore`/`prevCorrect`, increment rank only on change).
- **Scoring balance**: audit the min/max of **every** input (hint count, time, streak). Flat penalties break at the edges and compound mechanics amplify it. The hint policy: `MAX_HINTS_PER_WORD = 3`, escalating `HINT_COSTS = [10, 20, 30]`, and hint-aided correct answers do not advance the streak. Net result: clean correct (100) > hint-aided (40) > wrong (0).

### K. Spelling-game specifics

- **SRS integration is mandatory**: any game/quiz generating word-results needs `onWordResult(word, correct)` → `PATCH /api/vocabulary/word` and `onComplete(results)` → `POST /api/vocabulary/review-sessions`. Without it, play doesn't feed spaced repetition.
- **Phrase-aware**: solo + multiplayer spelling are unified across words and phrases. Phrase answers use multi-word judging (whole-phrase normalized comparison); the realtime `scoring.ts`/`words.ts` resolve phrase challenges server-side. Word sources include glossary, vocabulary (incl. phrases), and review lists.
- **Suppress keyboard suggestions** on recall-testing inputs: `autoComplete="off"`, `autoCorrect="off"`, `autoCapitalize="off"`, `spellCheck={false}`, plus `writingsuggestions="false"` (spread via cast — not in React types). Omit any one and the browser spoils the answer.
- **iOS Safari audio**: `HTMLAudioElement` gesture-blessing is per-element and non-transferable, and `setTimeout`/`await` breaks the gesture chain. Use a single Web Audio `AudioContext` (`src/utils/tts.ts`): `ctx.resume()` once inside a gesture unlocks it for the page lifetime; schedule buffers via `source.start()` afterwards, no further gestures needed. `speakWord()` short-circuits before fetch if not unlocked (don't waste TTS calls). UX: one **persistent pulsing speaker button** (never an ephemeral toast) as the unlock + replay affordance. **Server-paced** features (multiplayer) hit this deterministically; user-paced ones may slip through but are still fragile. Keep exactly one TTS implementation — import from `@/utils/tts`, never fork per feature.
- **Toast action buttons**: persistent toasts (`duration: Infinity`) must carry a navigation action. Use a store flag (`shouldOpenBattle`) to bridge the poller/dialog (runs anywhere) to the flow component (renders only on `/`).

### L. Color & commit hygiene

- **Colors**: audit existing chart/badge/category colors before choosing one for a new feature (`dashboardMetrics.ts`, `teacherDashboardMetrics.ts`, `AchievementMedal.tsx`, landing/About cards). Each feature's chart color must be unique within its chart.
- **Commits**: split major features into independently-buildable commits (data → AI → UI → persistence → metrics → i18n/presentation). A single 1,500-line commit makes bugs hard to isolate and revert.

### M. Derive validation enums from the canonical list — never parallel literals

`/api/activity` once validated `activityType` against a hand-maintained Zod enum that had drifted behind `ActivityType` in `src/lib/activity.ts`. New activity types were POSTed by the client but silently 400-rejected — `logActivity` swallows errors by design (fire-and-forget) — so rows were never inserted, `checkAndUnlockAchievements` never ran, and achievements quietly never unlocked. The same drift had been silently dropping other activity types for a long time. Symptom signature: "feature logs data / unlocks achievements… sometimes nothing happens, no errors anywhere."

- The canonical list is `ACTIVITY_TYPES` in `src/lib/activity.ts`; the route schema uses `z.enum(ACTIVITY_TYPES)`. Adding an activity type = extend that array (+ the SQL CHECK-constraint migration, §D) — nothing else.
- Same rule as §G's model lists, generalized: any `z.enum([...])` over a domain that HAS a canonical array (models, activity types, game modes) must be **derived** (`z.enum(ARRAY)`), never retyped as a literal. Hand-maintained copies drift silently because the failure is a quiet 400 in a fire-and-forget path.
- **Finding every list to update**: when adding a value to a domain enum, grep for an existing sibling value (e.g. `grammar_duel_complete`) — every match is a list/CHECK that enumerates the domain: API Zod schema, TS unions (`lib/activity.ts` + the client mirror in `utils/activityLogger.ts`), SQL CHECK constraints (§D), realtime mirrored types (§I).
- **Nested-schema drift**: Zod **strips** unknown object keys by default — a `details` sub-schema missing fields (`multiplayer`, `opponentCount`, `rank`) doesn't reject the request, it silently deletes the data. When enriching a payload, extend the nested schema too, not just the enum.

### N. One-shot completion effects need a ref guard when deps include function props

A state-watching effect (`if (gameStatus === "completed") …`) whose dep array includes function props (`onComplete`, `onWordResult`) re-runs whenever the parent re-renders with a fresh callback identity — e.g. inline factories in JSX like `onComplete={handleGameComplete("spelling")}` (`Glossary.tsx`). The loop closes on itself: effect calls a store setter → parent re-renders → new callback identity → effect re-runs → … Symptom signature: **React error #185 (max update depth) on game completion + duplicate "Achievement Unlocked!" dialogs + inflated /leaderboard progress** (achievements are COUNT-based over `activity_logs`, and each duplicate `logActivity` POST silently unlocks another milestone). Fixed in `VocabularySpelling.tsx`; the same class was fixed in `VocabularyQuiz.tsx` (v4.11).

- Fix pattern: one-shot ref guard (`completionFiredRef`), reset when leaving the completed state — same pattern as `newBestFiredRef`/`confettiFiredRef`, and it also survives StrictMode double-invoked effects.
- Better still: fire completion side effects from an event handler / a timer-expiry effect, not a state-watching effect; keep completion-effect deps to stable primitives (the grammar games use `[gameStatus]` only).
- Any `logActivity` inside an effect is a duplication risk by construction — it's fire-and-forget, so duplicates never error.

### O. Stacked Radix dialogs: guard the PARENT against the touch close race

When a child `Dialog` is opened on top of another modal `Dialog` and closed by a tap on a button **inside** it (Cancel / X / Confirm), on **touch** devices the parent dialog dismisses too — the user is dropped out of both dialogs back to the page. Mechanism: Radix `DismissableLayer` defers a dialog's outside-pointer check from `pointerdown` to the following `click` when `pointerType === "touch"`. The button's `onClick` runs first, and a conditionally-mounted child (`{open && <ChildDialog open={open}>}`) unmounts its layer **synchronously inside that same click** — so the parent is the top layer again when its deferred check runs, and the tap (whose target was just removed from the DOM) reads as an outside interaction on the parent. Mouse clicks are unaffected (the outside check fires immediately at `pointerdown`, while the child layer still shields the parent), which is why QA on desktop never sees it.

**Rule**: any Dialog stacked over another Dialog puts an `onInteractOutside` guard on the **parent** `DialogContent` (see the staff view dialog in `StaffEssayLog.tsx`):

```tsx
onInteractOutside={(e) => {
  // Child dialog stacked on top: outside interactions belong to it.
  if (childOpen) { e.preventDefault(); return; }
  // Touch race: the tap that closed the child unmounted it mid-event, so
  // its target is already detached from the DOM — ignore the stale tap.
  const target = e.detail.originalEvent.target as Node | null;
  if (target && !target.isConnected) e.preventDefault();
}}
```

- Guarding the parent protects **every** child stacked on it — the one guard on the staff view dialog covers both the Export dialog and the Enhanced-Essays confirm dialog.
- A genuine tap on the parent's own overlay targets a *connected* element → still dismisses normally. Never blanket-prevent all outside interactions.
- Do NOT rely on keeping the child mounted (`<Dialog open={open}>` without the conditional) instead: Presence's exit animation usually keeps the layer alive through the click, but with `prefers-reduced-motion` (or missing animation) it unmounts immediately and the race returns. The guard is the deterministic fix.
- jsdom cannot reproduce the race (event/passive-effect ordering differs) — regression-test the guard's branches directly (dispatch an outside `pointerdown` on a target a capture-phase listener detaches mid-event; see `StaffEssayLog.test.tsx` "mid-event" test), and prove the end-to-end behavior in a real browser via CDP (`Input.dispatchTouchEvent`) if needed.
- Symptom signature: "closing/canceling a dialog opened from inside another dialog closes both / kicks me back to the page" — reported from tablets/iPads (this is a classroom touch app), never reproducible with a mouse or in unit tests. Existing precedent: the `battleActive` guard in `Header.tsx`.

