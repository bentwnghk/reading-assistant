import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, waitFor } from "@testing-library/react";

/**
 * Tutor messages in the AI Tutor dialog use the 3D tutor icon
 * (public/tutor/ai-tutor-icon.jpg — the sharp 320px head crop the floating
 * AI Tutor button also uses) as their avatar instead of the old robot (Bot)
 * icon. User messages show the same account avatar as the top-right user
 * dropdown on the main page: the signed-in user's profile picture
 * (session.user.image) with the name's initial as fallback.
 */

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }),
}));

// The markdown renderer is not what these tests are about.
vi.mock("@/components/MagicDown/View", () => ({ default: () => null }));

const sessionState = vi.hoisted(() => ({
  value: null as null | { user?: { name?: string | null; image?: string | null } },
}));
vi.mock("next-auth/react", () => ({
  useSession: () => ({ data: sessionState.value }),
}));

import ChatMessageBubble from "./ChatMessageBubble";

const AVATAR_URL = "https://lh3.googleusercontent.com/a/avatar-test";

/** jsdom never loads images, so Radix's Avatar would stay in "loading".
 *  This fake completes and fires `load` as soon as `src` is assigned. */
class FakeImage extends EventTarget {
  complete = false;
  naturalWidth = 0;
  referrerPolicy = "";
  crossOrigin: string | null = null;
  private _src = "";
  get src() {
    return this._src;
  }
  set src(value: string) {
    this._src = value;
    this.complete = true;
    this.naturalWidth = 1;
    this.dispatchEvent(new Event("load"));
  }
}

beforeEach(() => {
  cleanup();
  sessionState.value = { user: { name: "Ben Ng", image: AVATAR_URL } };
});

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ChatMessageBubble avatar", () => {
  it("shows the 3D tutor icon for assistant messages instead of the robot icon", () => {
    const { container } = render(
      <ChatMessageBubble
        message={{ id: "a1", role: "assistant", content: "Hello!", timestamp: Date.now() }}
      />
    );

    const avatar = container.querySelector('img[src="/tutor/ai-tutor-icon.jpg"]');
    expect(avatar).not.toBeNull();
    expect(avatar?.className).toContain("w-8");
    expect(avatar?.className).toContain("h-8");
    expect(avatar?.className).toContain("rounded-full");
    expect(avatar?.className).toContain("object-cover");

    // The lucide Bot icon is no longer rendered for assistant messages.
    expect(container.querySelectorAll("svg")).toHaveLength(0);
  });

  it("shows the signed-in user's profile picture for user messages (as in the header dropdown)", async () => {
    vi.stubGlobal("Image", FakeImage);
    const { container } = render(
      <ChatMessageBubble
        message={{ id: "u1", role: "user", content: "Hi", timestamp: Date.now() }}
      />
    );

    await waitFor(() => {
      expect(container.querySelector(`img[src="${AVATAR_URL}"]`)).not.toBeNull();
    });
    // The old blue User-icon avatar is gone.
    expect(container.querySelectorAll("svg")).toHaveLength(0);
  });

  it("falls back to the user's initial when the profile has no picture", () => {
    sessionState.value = { user: { name: "Ben Ng", image: null } };
    render(
      <ChatMessageBubble
        message={{ id: "u2", role: "user", content: "Hi", timestamp: Date.now() }}
      />
    );

    expect(screen.getByText("B")).toBeTruthy();
  });

  it("falls back to U for guests with no session", () => {
    sessionState.value = null;
    render(
      <ChatMessageBubble
        message={{ id: "u3", role: "user", content: "Hi", timestamp: Date.now() }}
      />
    );

    expect(screen.getByText("U")).toBeTruthy();
  });
});
