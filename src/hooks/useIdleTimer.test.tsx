import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { renderHook, cleanup } from "@testing-library/react";
import { useIdleTimer } from "./useIdleTimer";
import {
  noteSessionActive,
  signedOutLandingUrl,
  takeIdleSignOut,
} from "@/utils/signed-out-notice";

// Regression tests for the client-side idle session timeout. Each test maps
// to a production failure mode that previously kept users signed in:
//  1. plain visible-tab idle must sign out at the limit;
//  2. a frozen page (locked screen / suspended PWA) must sign out on the
//     returning gesture instead of letting the gesture reset the clock;
//  3. failed sign-out POSTs must be retried, with a hard-navigation
//     fallback after repeated failures;
//  4. a discarded/relaunched page must resume the persisted idle clock;
//  5. genuine activity must keep the session alive indefinitely;
//  6. after a confirmed sign-out the client session cache must flip to
//     "unauthenticated" (so page-level guards redirect), and a missed
//     navigation must be retried on the next tick.

const { signOutMock } = vi.hoisted(() => ({
  signOutMock: vi.fn(async (_options?: { redirect?: boolean }) => ({})),
}));

vi.mock("next-auth/react", () => ({
  useSession: () => ({
    status: "authenticated",
    data: { user: { id: "user-1" } },
  }),
  signOut: (options?: { redirect?: boolean }) => signOutMock(options),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key }),
}));

vi.mock("sonner", () => ({
  toast: {
    warning: vi.fn(),
    dismiss: vi.fn(),
    message: vi.fn(),
  },
}));

const IDLE_URL = "/api/auth/idle-timeout";
const IDLE_TIMEOUT_MS = 30 * 60 * 1000;
const LAST_ACTIVITY_KEY = "idle-timer:last-activity";

let postOk: boolean;
let idlePostCount: number;
let sendBeaconMock: ReturnType<typeof vi.fn>;
let locationMock: { href: string };

async function flush() {
  await vi.advanceTimersByTimeAsync(0);
}

beforeEach(() => {
  vi.useFakeTimers();
  // The retry-fallback test intentionally fails sign-out POSTs; the hook's
  // real console.error would flood the output with expected stderr noise.
  vi.spyOn(console, "error").mockImplementation(() => {});
  localStorage.clear();
  sessionStorage.clear();
  postOk = true;
  idlePostCount = 0;
  signOutMock.mockReset();
  signOutMock.mockResolvedValue({});

  sendBeaconMock = vi.fn();
  Object.defineProperty(navigator, "sendBeacon", {
    configurable: true,
    value: sendBeaconMock,
  });

  locationMock = { href: "" };
  Object.defineProperty(window, "location", {
    configurable: true,
    value: locationMock,
  });

  global.fetch = vi.fn(
    async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url === "/api/config") {
        return {
          ok: true,
          json: async () => ({ idleTimeoutMinutes: 30 }),
        } as Response;
      }
      if (url === IDLE_URL) {
        idlePostCount += 1;
        expect(init?.method).toBe("POST");
        return {
          ok: postOk,
          status: postOk ? 200 : 500,
          json: async () => (postOk ? { ok: true } : { error: "boom" }),
        } as Response;
      }
      throw new Error(`unexpected fetch: ${url}`);
    }
  ) as unknown as typeof fetch;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("useIdleTimer", () => {
  it("signs out after the idle timeout in a visible tab", async () => {
    renderHook(() => useIdleTimer());
    await flush();

    // Just below the limit: still signed in.
    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS - 1000);
    expect(idlePostCount).toBe(0);

    // Crossing the limit: sign-out POST, beacon, and navigation.
    await vi.advanceTimersByTimeAsync(20_000);
    expect(sendBeaconMock).toHaveBeenCalledWith(IDLE_URL);
    expect(idlePostCount).toBeGreaterThanOrEqual(1);
    await flush();
    expect(locationMock.href).toBe("/");
    // The landing page is told why the user is there: the timeout that was hit.
    expect(takeIdleSignOut()).toEqual({ minutes: 30 });
  });

  it("marks the idle sign-out for the landing page, not as an expired session", async () => {
    noteSessionActive();
    renderHook(() => useIdleTimer());
    await flush();

    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS + 20_000);
    await flush();

    // The explanation is the idle one — the session flag was forgotten, so
    // no /?reason=expired ("ended on another device") notice afterwards.
    expect(signedOutLandingUrl()).toBe("/");
    expect(takeIdleSignOut()).toEqual({ minutes: 30 });
  });

  it("signs out on the returning gesture after the page was frozen (lock/suspend race)", async () => {
    renderHook(() => useIdleTimer());
    await flush();

    // Simulate a frozen page: wall-clock jumps past the timeout WITHOUT any
    // interval tick running (screen locked, PWA suspended, tab frozen).
    vi.setSystemTime(Date.now() + IDLE_TIMEOUT_MS + 60_000);

    // The user's first returning gesture must trigger sign-out — not reset
    // the idle clock (the original production bug).
    window.dispatchEvent(new Event("mousemove"));
    await flush();

    expect(idlePostCount).toBeGreaterThanOrEqual(1);
    expect(locationMock.href).toBe("/");
  });

  it("retries failed sign-out POSTs, then hard-navigates to the GET fallback", async () => {
    postOk = false;
    renderHook(() => useIdleTimer());
    await flush();

    vi.setSystemTime(Date.now() + IDLE_TIMEOUT_MS + 60_000);

    // Each 10s tick retries the POST; after 6 consecutive failures the hook
    // falls back to a top-level navigation to the GET variant.
    await vi.advanceTimersByTimeAsync(90_000);

    expect(idlePostCount).toBeGreaterThanOrEqual(6);
    expect(locationMock.href).toBe(IDLE_URL);
  });

  it("resumes the persisted idle clock after a discard/relaunch", async () => {
    // A previous page life persisted last activity past the idle limit.
    localStorage.setItem(
      LAST_ACTIVITY_KEY,
      String(Date.now() - IDLE_TIMEOUT_MS - 60_000)
    );

    renderHook(() => useIdleTimer());
    await flush();

    // The first interval tick after boot already sees the true idle time.
    await vi.advanceTimersByTimeAsync(15_000);
    expect(idlePostCount).toBeGreaterThanOrEqual(1);
    await flush();
    expect(locationMock.href).toBe("/");
  });

  it("keeps the session alive while the user is active", async () => {
    renderHook(() => useIdleTimer());
    await flush();

    // 60 minutes of activity every 5 minutes — never crosses the limit.
    for (let i = 0; i < 12; i++) {
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      window.dispatchEvent(new Event("mousemove"));
      await flush();
    }

    expect(idlePostCount).toBe(0);
    expect(locationMock.href).toBe("");
  });

  it("flips the client session cache after a confirmed sign-out (the page's own guard can redirect)", async () => {
    renderHook(() => useIdleTimer());
    await flush();

    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS + 20_000);
    await flush();

    expect(idlePostCount).toBeGreaterThanOrEqual(1);
    // signOut({ redirect: false }) refetches /api/auth/session -> null ->
    // status "unauthenticated", which is what the per-page
    // `router.replace("/")` guards watch for.
    expect(signOutMock).toHaveBeenCalledWith({ redirect: false });
    expect(locationMock.href).toBe("/");
  });

  it("retries the sign-out on the next tick when the page did not actually leave", async () => {
    renderHook(() => useIdleTimer());
    await flush();

    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS + 20_000);
    await flush();
    expect(locationMock.href).toBe("/");
    const postsAfterFirstSignOut = idlePostCount;

    // The browser missed the navigation (the page is still alive): the next
    // 10s tick must retry — the sign-out guard must not block it forever.
    await vi.advanceTimersByTimeAsync(20_000);
    await flush();

    expect(idlePostCount).toBeGreaterThan(postsAfterFirstSignOut);
    expect(signOutMock).toHaveBeenCalledWith({ redirect: false });
    expect(locationMock.href).toBe("/");
  });

  it("still navigates to / when refreshing the client session fails", async () => {
    signOutMock.mockRejectedValueOnce(new Error("boom"));
    renderHook(() => useIdleTimer());
    await flush();

    await vi.advanceTimersByTimeAsync(IDLE_TIMEOUT_MS + 20_000);
    await flush();

    expect(idlePostCount).toBeGreaterThanOrEqual(1);
    expect(locationMock.href).toBe("/");
  });
});
