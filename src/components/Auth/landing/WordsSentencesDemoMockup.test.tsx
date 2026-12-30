import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { WordsSentencesDemoMockup } from "./Mockups";

// Mockups.tsx loads the handwriting face at module scope (next/font/google
// only resolves under the Next build) — same mock as LandingPage.test.tsx.
vi.mock("next/font/google", () => ({
  Kalam: () => ({ variable: "font-handwriting", className: "font-handwriting" }),
}));

// The loop pauses while scrolled out of view (motion's useInView + jsdom has
// no IntersectionObserver) — report the frame visible so the script arms.
// AnimatePresence is passed through as a plain fragment (same convention as
// UnderstandAdaptedMockup.test). The auto-scroll runs on requestAnimationFrame,
// which never fires under fake timers, so the report stays at the top here —
// the assertions below never depend on scroll position.
vi.mock("motion/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("motion/react")>();
  return {
    ...actual,
    useInView: () => true,
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});

// Regression tests for the scripted Words & sentences demo: a visitor cursor
// taps the yellow "flourish" chip (glossary popup), selects the recycling
// passage's long "They pointed to studies…" sentence (selection bar) and taps
// "Analyze sentence" (the scrollable Sentence Analysis report), forever.
// Visitors can drive every step themselves.
//
// Timing note (same convention as UnderstandAdaptedMockup.test): each phase
// transition flushes at an `act` boundary, so advances are split at the
// dwell → glide → press beats — cramming several transitions into one
// advanceTimersByTime leaves the next phase's ticker un-armed.

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/* One full scripted click: dwell → glide → press. */
function advanceClick(dwellMs: number) {
  advance(dwellMs);
  advance(600);
  advance(280);
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("WordsSentencesDemoMockup — scripted words & sentences demo", () => {
  it("starts on the plain passage: no popup, no selection bar, no dialog", () => {
    render(<WordsSentencesDemoMockup />);

    // The passage and its targets are all present.
    expect(screen.getByRole("button", { name: /flourish/ })).toBeTruthy();
    expect(screen.getByRole("button", { name: /pointed to studies/ })).toBeTruthy();
    // None of the three stages is open yet.
    expect(screen.queryByText(/flou·rish/)).toBeNull();
    expect(screen.queryByRole("button", { name: /Analyze sentence/ })).toBeNull();
    expect(screen.queryByText("Sentence Analysis")).toBeNull();
  });

  it("scripted clicks open the popup, the selection bar, then the report", () => {
    render(<WordsSentencesDemoMockup />);

    advanceClick(2800); // idle → word: tapping "flourish" opens the glossary popup
    expect(screen.getByText(/flou·rish/)).toBeTruthy();
    expect(screen.getByText(/蓬勃發展/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Analyze sentence/ })).toBeNull();

    advanceClick(2800); // word → select: the sentence selection + bar
    const analyze = screen.getByRole("button", { name: /Analyze sentence/ });
    expect(analyze).toBeTruthy();
    expect(screen.getByText("Add to vocabulary")).toBeTruthy();
    expect(screen.getByText("Read aloud")).toBeTruthy();
    expect(screen.queryByText(/flou·rish/)).toBeNull(); // popup closed
    expect(screen.queryByText("Sentence Analysis")).toBeNull(); // report not yet

    advanceClick(2800); // select → dialog: "Analyze sentence" opens the report
    expect(screen.getByText("Sentence Analysis")).toBeTruthy();
    expect(screen.getByText("句意概要")).toBeTruthy();
    expect(screen.getByText("詞彙分析")).toBeTruthy();
    expect(screen.getByText("句法分析")).toBeTruthy();
    expect(screen.getByText("語用分析")).toBeTruthy();
    expect(screen.getByText("學習建議")).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Analyze sentence/ })).toBeNull();

    advanceClick(5200); // dialog → idle: the report closes, the loop restarts
    expect(screen.queryByText("Sentence Analysis")).toBeNull();
    expect(screen.queryByText(/flou·rish/)).toBeNull();
  });

  it("lets the visitor drive: tap the word, the sentence, then Analyze", () => {
    render(<WordsSentencesDemoMockup />);

    act(() => {
      screen.getByRole("button", { name: /flourish/ }).click();
    });
    expect(screen.getByText(/flou·rish/)).toBeTruthy();

    act(() => {
      screen.getByRole("button", { name: /pointed to studies/ }).click();
    });
    expect(screen.getByRole("button", { name: /Analyze sentence/ })).toBeTruthy();

    act(() => {
      screen.getByRole("button", { name: /Analyze sentence/ }).click();
    });
    expect(screen.getByText("Sentence Analysis")).toBeTruthy();

    // Closing hands control back to the script: the next scripted click
    // opens the glossary popup again.
    act(() => {
      screen.getByRole("button", { name: /Close sentence analysis/i }).click();
    });
    expect(screen.queryByText("Sentence Analysis")).toBeNull();
    advanceClick(2800);
    expect(screen.getByText(/flou·rish/)).toBeTruthy();
  });
});
