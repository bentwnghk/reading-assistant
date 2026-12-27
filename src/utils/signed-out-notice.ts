/**
 * State shared between the places that end a session and the landing page
 * that explains why the user is back on it (`SignedOutNotice`).
 *
 * Two ways to arrive on the landing page signed out, each with its own
 * marker:
 *  - the idle timer signed the user out: `useIdleTimer` calls
 *    `rememberIdleSignOut` before it navigates, and the notice reads the
 *    timeout back within IDLE_NOTICE_WINDOW_MS;
 *  - the server rejected the session — SESSION_MAX_AGE reached, or ended by
 *    a sign-in on another device (MAX_CONCURRENT_SESSIONS pruning) — which
 *    lands on /?reason=expired. The session cookie is HttpOnly, so the only
 *    way to tell that apart from a visitor who was never signed in is to
 *    remember, when a session exists, that this browser had one.
 */

/** How long after an idle sign-out the landing page still explains it. */
export const IDLE_NOTICE_WINDOW_MS = 2 * 60_000;

/** `reason` query value for a session the server rejected. */
export const SESSION_EXPIRED_REASON = "expired";

/** sessionStorage: JSON `{ at, minutes }` written on an idle sign-out. */
const IDLE_SIGN_OUT_KEY = "idle-timer:signed-out";
/** localStorage: "1" while this browser has (or had) a session to lose. */
const HAD_SESSION_KEY = "signed-out-notice:had-session";

/** Remembers that this browser had a session — see the module comment. */
export function noteSessionActive(): void {
  try {
    localStorage.setItem(HAD_SESSION_KEY, "1");
  } catch {
    // Storage unavailable: a rejected session then lands on / unexplained.
  }
}

/** Forgets the session — the user asked to sign out, or the rejection was explained. */
export function forgetSession(): void {
  try {
    localStorage.removeItem(HAD_SESSION_KEY);
  } catch {
    // Storage unavailable: nothing was written to forget.
  }
}

function hadSession(): boolean {
  try {
    return localStorage.getItem(HAD_SESSION_KEY) === "1";
  } catch {
    return false;
  }
}

/**
 * Where an unauthenticated visitor on a signed-in page goes: the landing
 * page, with `?reason=expired` when this browser had a session (the server
 * ended it — the landing page then says so), plain when it did not (a
 * visitor who simply is not signed in). Clears the marker either way, so the
 * explanation is given once.
 */
export function signedOutLandingUrl(): "/" | "/?reason=expired" {
  if (!hadSession()) return "/";
  forgetSession();
  return `/?reason=${SESSION_EXPIRED_REASON}`;
}

/**
 * Marks an idle sign-out for the landing page to explain. Also forgets the
 * session: an idle sign-out is expected, so it is never an "expired" notice.
 */
export function rememberIdleSignOut(minutes: number): void {
  forgetSession();
  try {
    sessionStorage.setItem(
      IDLE_SIGN_OUT_KEY,
      JSON.stringify({ at: Date.now(), minutes })
    );
  } catch {
    // Storage unavailable: the user is then simply not told why.
  }
}

/**
 * Whether the user was signed out for inactivity just now, and the timeout
 * they hit. Forgets the marker either way (the notice is shown once).
 */
export function takeIdleSignOut(): { minutes: number } | null {
  try {
    const raw = sessionStorage.getItem(IDLE_SIGN_OUT_KEY);
    if (!raw) return null;
    sessionStorage.removeItem(IDLE_SIGN_OUT_KEY);
    const parsed = JSON.parse(raw) as { at?: unknown; minutes?: unknown } | null;
    const at = Number(parsed?.at);
    const minutes = Number(parsed?.minutes);
    if (!Number.isFinite(at) || Date.now() - at >= IDLE_NOTICE_WINDOW_MS) {
      return null;
    }
    if (!Number.isFinite(minutes) || minutes <= 0) return null;
    return { minutes };
  } catch {
    return null;
  }
}
