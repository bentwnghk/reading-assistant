import React from "react";
import { describe, it, expect, vi } from "vitest";
import { render } from "@testing-library/react";

/**
 * Tutor messages in the AI Tutor dialog use the 3D tutor icon
 * (public/tutor/ai-tutor-icon.jpg — the sharp 320px head crop the floating
 * AI Tutor button also uses) as their avatar instead of the old robot (Bot)
 * icon. The user bubble keeps its blue user avatar.
 */

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }),
}));

// The markdown renderer is not what these tests are about.
vi.mock("@/components/MagicDown/View", () => ({ default: () => null }));

import ChatMessageBubble from "./ChatMessageBubble";

describe("ChatMessageBubble avatar", () => {
  it("shows the 3D tutor still for assistant messages instead of the robot icon", () => {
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

  it("keeps the blue user avatar for user messages", () => {
    const { container } = render(
      <ChatMessageBubble
        message={{ id: "u1", role: "user", content: "Hi", timestamp: Date.now() }}
      />
    );

    expect(container.querySelector('img[src="/tutor/ai-tutor-icon.jpg"]')).toBeNull();
    expect(container.querySelector("svg")).not.toBeNull();
  });
});
