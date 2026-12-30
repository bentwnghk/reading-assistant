import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import { UnderstandAdaptedMockup } from "./Mockups";

// Mockups.tsx loads the handwriting face at module scope (next/font/google
// only resolves under the Next build) — same mock as LandingPage.test.tsx.
vi.mock("next/font/google", () => ({
  Kalam: () => ({ variable: "font-handwriting", className: "font-handwriting" }),
}));

// The loop pauses while scrolled out of view (motion's useInView + jsdom has
// no IntersectionObserver) — report the frame visible so the script arms.
// AnimatePresence is passed through as a plain fragment: `mode="wait"` gates
// each swap on an exit animation that never completes under fake timers
// (rAF never fires — the same convention SpellingMixedLiveDemo.test notes),
// so the real one would stall every version swap.
vi.mock("motion/react", async (importOriginal) => {
  const actual = await importOriginal<typeof import("motion/react")>();
  return {
    ...actual,
    useInView: () => true,
    AnimatePresence: ({ children }: { children?: React.ReactNode }) => <>{children}</>,
  };
});

// Regression tests for the scripted Level & readability demo: a visitor
// cursor clicks through Original → Adapted → Simplified forever, and each
// click swaps the passage, the CEFR Word Highlight card (legend counts slide
// down the CEFR scale, words re-tint) and the highlighted difficulty card.
//
// Timing note (same convention as SpellingMixedLiveDemo.test): each phase
// transition flushes at an `act` boundary, so advances are split at the
// dwell → glide → press beats — cramming several transitions into one
// advanceTimersByTime leaves the next phase's ticker un-armed.

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

/* One full scripted click: dwell → glide → press. */
function advanceClick() {
  advance(2600);
  advance(600);
  advance(280);
}

const paragraph = (re: RegExp) => screen.getAllByText(re).length > 0;

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("UnderstandAdaptedMockup — scripted Original → Adapted → Simplified", () => {
  it("starts on Original with its own text, legend counts and pressed tab", () => {
    render(<UnderstandAdaptedMockup />);

    expect(paragraph(/presented plenty of evidence that recycling was costly/)).toBe(true);
    // Original still carries C-level words: C2 = 3 in the legend.
    expect(screen.getAllByText("(3)").length).toBe(1);
    // The Original chip is the pressed one.
    expect(screen.getByRole("button", { name: /Original/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByRole("button", { name: /Adapted/ }).getAttribute("aria-pressed")).toBe("false");
  });

  it("clicks through Adapted and Simplified — text, chip and CEFR card follow", () => {
    render(<UnderstandAdaptedMockup />);

    advanceClick(); // Original → Adapted
    expect(paragraph(/gave a lot of proof that recycling cost too much/)).toBe(true);
    expect(screen.getByRole("button", { name: /Adapted/ }).getAttribute("aria-pressed")).toBe("true");
    // The version chip above the passage follows the click.
    expect(screen.getAllByText(/Adapted text/).length).toBe(1);
    expect(screen.getAllByText(/CEFR B1/).length).toBeGreaterThan(0);
    // C-level words are gone from the adapted text: both legend counts read 0.
    expect(screen.getAllByText("(0)").length).toBe(2);

    advanceClick(); // Adapted → Simplified
    expect(paragraph(/I showed it cost too much/)).toBe(true);
    expect(screen.getByRole("button", { name: /Simplified/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByText(/Simplified text/).length).toBe(1);
    expect(screen.getAllByText(/CEFR A2/).length).toBeGreaterThan(0);
    // Simplified keeps just two B-level word counts (B1 = 4, B2 = 2).
    expect(screen.getAllByText("(4)").length).toBe(1);
    expect(screen.getAllByText("(2)").length).toBe(1);

    advanceClick(); // Simplified → Original (loop wraps)
    expect(paragraph(/presented plenty of evidence that recycling was costly/)).toBe(true);
    expect(screen.getByRole("button", { name: /Original/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByText("(3)").length).toBe(1);
  });

  it("lets the visitor drive: clicking a tab swaps the demo to that version", () => {
    render(<UnderstandAdaptedMockup />);

    act(() => {
      screen.getByRole("button", { name: /Simplified/ }).click();
    });
    expect(paragraph(/I showed it cost too much/)).toBe(true);
    expect(screen.getByRole("button", { name: /Simplified/ }).getAttribute("aria-pressed")).toBe("true");
    expect(screen.getAllByText(/CEFR A2/).length).toBeGreaterThan(0);

    // The script resumes from the chosen version: the next scripted click
    // wraps back to Original.
    advanceClick();
    expect(paragraph(/presented plenty of evidence that recycling was costly/)).toBe(true);
  });
});
