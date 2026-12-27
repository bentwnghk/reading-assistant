import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  IDLE_NOTICE_WINDOW_MS,
  forgetSession,
  noteSessionActive,
  rememberIdleSignOut,
  signedOutLandingUrl,
  takeIdleSignOut,
} from "./signed-out-notice";

// The landing page's explanation (SignedOutNotice) depends on these markers:
// an idle sign-out names its timeout, and a session the server rejected
// lands on /?reason=expired — once.

beforeEach(() => {
  localStorage.clear();
  sessionStorage.clear();
});

afterEach(() => {
  vi.useRealTimers();
});

describe("signedOutLandingUrl", () => {
  it("sends a visitor who never had a session to plain /", () => {
    expect(signedOutLandingUrl()).toBe("/");
  });

  it("adds ?reason=expired when the browser had a session, and consumes it", () => {
    noteSessionActive();
    expect(signedOutLandingUrl()).toBe("/?reason=expired");
    // Explained once: the next signed-out landing is plain again.
    expect(signedOutLandingUrl()).toBe("/");
  });

  it("forgets the session after an explicit sign-out", () => {
    noteSessionActive();
    forgetSession();
    expect(signedOutLandingUrl()).toBe("/");
  });
});

describe("idle sign-out marker", () => {
  it("names the timeout that was hit, and is read once", () => {
    rememberIdleSignOut(30);
    expect(takeIdleSignOut()).toEqual({ minutes: 30 });
    expect(takeIdleSignOut()).toBeNull();
  });

  it("is forgotten after the 2-minute notice window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-27T10:00:00Z"));
    rememberIdleSignOut(45);
    vi.setSystemTime(Date.now() + IDLE_NOTICE_WINDOW_MS);
    expect(takeIdleSignOut()).toBeNull();
  });

  it("is still shown just inside the notice window", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-12-27T10:00:00Z"));
    rememberIdleSignOut(45);
    vi.setSystemTime(Date.now() + IDLE_NOTICE_WINDOW_MS - 1);
    expect(takeIdleSignOut()).toEqual({ minutes: 45 });
  });

  it("an idle sign-out is never mistaken for an expired session", () => {
    noteSessionActive();
    rememberIdleSignOut(30);
    expect(signedOutLandingUrl()).toBe("/");
  });

  it("ignores a corrupt marker", () => {
    sessionStorage.setItem("idle-timer:signed-out", "not json");
    expect(takeIdleSignOut()).toBeNull();
  });
});
