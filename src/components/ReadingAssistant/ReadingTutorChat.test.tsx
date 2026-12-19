import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup } from "@testing-library/react";

/**
 * The AI Tutor dialog's empty state shows the 3D tutor greeting clip (a muted,
 * looping <video> with a still poster for reduced-motion users) in the place
 * of the old placeholder icon — and gets out of the way once the conversation
 * has messages. The video files themselves live in public/tutor/.
 */

// jsdom has no matchMedia, and ReadingTutorChat reads it at module scope.
vi.hoisted(() => {
  if (typeof window !== "undefined" && !window.matchMedia) {
    window.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: () => {},
      removeListener: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      dispatchEvent: () => false,
    })) as unknown as typeof window.matchMedia;
  }
});

vi.mock("next-auth/react", () => ({
  useSession: () => ({ status: "unauthenticated", data: null }),
}));

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }),
}));

vi.mock("@/hooks/useReadingAssistant", () => ({
  default: () => ({ askTutor: vi.fn() }),
}));

// Chat bubbles pull in the markdown renderer (mermaid etc.) — not needed here.
vi.mock("./ChatMessageBubble", () => ({ default: () => null }));

import ReadingTutorChat from "./ReadingTutorChat";
import { useReadingStore } from "@/store/reading";

beforeEach(() => {
  cleanup();
  useReadingStore.setState({
    extractedText: "The quick brown fox jumps over the lazy dog.",
    chatHistory: [],
    activeGenerations: {},
    id: "session-1",
    docTitle: "Test text",
  });
});

afterEach(() => {
  cleanup();
});

describe("ReadingTutorChat empty state", () => {
  it("shows the looping 3D tutor greeting video where the placeholder icon used to be", () => {
    const { container } = render(<ReadingTutorChat />);

    const video = container.querySelector("video") as HTMLVideoElement | null;
    expect(video).not.toBeNull();
    expect(video?.getAttribute("src")).toBe("/tutor/ai-tutor-greeting.mp4");
    expect(video?.getAttribute("poster")).toBe("/tutor/ai-tutor-greeting.jpg");
    expect(video?.autoplay).toBe(true);
    expect(video?.muted).toBe(true);
    expect(video?.loop).toBe(true);
    expect(video?.playsInline).toBe(true);
    expect(video?.getAttribute("aria-hidden")).toBe("true");

    // The greeting text and hint stay below the tutor, as before.
    expect(screen.getByText("reading.tutor.welcome")).toBeTruthy();
    expect(screen.getByText("reading.tutor.welcomeHint")).toBeTruthy();
  });

  it("keeps a still poster image for prefers-reduced-motion users", () => {
    const { container } = render(<ReadingTutorChat />);

    const still = container.querySelector('img[src="/tutor/ai-tutor-greeting.jpg"]');
    expect(still).not.toBeNull();
    expect(still?.className).toContain("motion-reduce:block");
    expect(still?.className).toContain("hidden");
  });

  it("hides the greeting video once the chat has messages", () => {
    useReadingStore.setState({
      chatHistory: [
        { id: "m1", role: "user", content: "Hello", timestamp: Date.now() },
      ],
    });
    const { container } = render(<ReadingTutorChat />);

    expect(container.querySelector("video")).toBeNull();
    expect(screen.queryByText("reading.tutor.welcome")).toBeNull();
  });
});
