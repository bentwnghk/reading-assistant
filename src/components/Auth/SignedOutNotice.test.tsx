import React from "react";
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { SignedOutNotice } from "./SignedOutNotice";
import { rememberIdleSignOut } from "@/utils/signed-out-notice";

// The landing page says, once, why the user is back on it: signed out after
// N minutes of inactivity (an idle sign-out marker), or a session the server
// rejected — /?reason=expired, whose query string is dropped after the toast.

vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(window.location.search),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) =>
      opts
        ? `${key}|${Object.entries(opts)
            .map(([k, v]) => `${k}=${v}`)
            .join(",")}`
        : key,
  }),
}));

vi.mock("sonner", () => ({
  toast: { info: vi.fn(), warning: vi.fn(), dismiss: vi.fn() },
}));

import { toast } from "sonner";

beforeEach(() => {
  cleanup();
  localStorage.clear();
  sessionStorage.clear();
  window.history.replaceState(null, "", "/");
  vi.clearAllMocks();
});

describe("SignedOutNotice", () => {
  it("explains an idle sign-out with the minutes that were configured", () => {
    rememberIdleSignOut(30);
    render(<SignedOutNotice />);
    expect(toast.info).toHaveBeenCalledWith("idle.signedOut|minutes=30");
  });

  it("explains a server-rejected session and drops the reason from the URL", () => {
    window.history.replaceState(null, "", "/?reason=expired");
    render(<SignedOutNotice />);
    expect(toast.info).toHaveBeenCalledWith("idle.sessionExpired");
    expect(window.location.search).toBe("");
  });

  it("says nothing when the landing page was not reached by a sign-out", () => {
    render(<SignedOutNotice />);
    expect(toast.info).not.toHaveBeenCalled();
  });

  it("does not repeat itself on a re-render", () => {
    rememberIdleSignOut(30);
    const { rerender } = render(<SignedOutNotice />);
    rerender(<SignedOutNotice />);
    expect(toast.info).toHaveBeenCalledTimes(1);
  });
});
