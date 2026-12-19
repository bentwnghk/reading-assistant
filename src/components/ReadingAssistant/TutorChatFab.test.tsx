import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { render, cleanup, fireEvent } from "@testing-library/react";

/**
 * The floating AI Tutor button (bottom-right of the main page) is the 3D
 * tutor's face — a 56px circle using public/tutor/ai-tutor-icon.jpg — rather
 * than the old chat-bubble (MessageCircle) icon + "AI Tutor" pill.
 */

vi.mock("react-i18next", () => ({
  useTranslation: () => ({ t: (key: string) => key, i18n: { language: "en-US" } }),
}));

vi.mock("next/dynamic", () => ({ default: () => () => null }));

// Minimal store doubles: the real useGlobalStore is zustand-persisted to
// localStorage, which the vitest/jsdom environment does not provide.
const globalState = vi.hoisted(() => ({
  openTutorChat: false,
  tutorChatSelectedText: "",
  setOpenTutorChat: vi.fn(),
  setTutorChatSelectedText: vi.fn(),
}));
vi.mock("@/store/global", () => ({
  useGlobalStore: () => globalState,
}));

const readingState = vi.hoisted(() => ({
  extractedText: "The quick brown fox.",
}));
vi.mock("@/store/reading", () => ({
  useReadingStore: () => readingState,
}));

import TutorChatFab from "./TutorChatFab";

beforeEach(() => {
  cleanup();
  globalState.openTutorChat = false;
  globalState.setOpenTutorChat.mockClear();
  globalState.setTutorChatSelectedText.mockClear();
  readingState.extractedText = "The quick brown fox.";
});

afterEach(() => {
  cleanup();
});

describe("TutorChatFab", () => {
  it("shows the 3D tutor icon on the floating button instead of the chat-bubble icon", () => {
    const { container } = render(<TutorChatFab />);

    const button = container.querySelector("button");
    expect(button).not.toBeNull();
    expect(button?.getAttribute("aria-label")).toBe("reading.tutor.title");

    const icon = container.querySelector('img[src="/tutor/ai-tutor-icon.jpg"]');
    expect(icon).not.toBeNull();
    expect(icon?.className).toContain("object-cover");

    // The lucide MessageCircle icon and the "AI Tutor" text pill are gone.
    expect(container.querySelectorAll("svg")).toHaveLength(0);
    expect(button?.textContent?.trim()).toBe("");
  });

  it("toggles the tutor chat when the icon button is clicked", () => {
    const { container } = render(<TutorChatFab />);
    fireEvent.click(container.querySelector("button") as HTMLButtonElement);
    expect(globalState.setOpenTutorChat).toHaveBeenCalledWith(true);
  });

  it("renders nothing until a reading text is loaded", () => {
    readingState.extractedText = "";
    const { container } = render(<TutorChatFab />);
    expect(container.querySelector("button")).toBeNull();
  });
});
