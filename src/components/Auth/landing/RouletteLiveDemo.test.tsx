import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, fireEvent, render, screen } from "@testing-library/react";
import RouletteLiveDemo from "./RouletteLiveDemo";
import en from "@/locales/en-US.json";

/**
 * Drives the scripted 10-round autoplay loop with fake timers and checks the
 * milestones visitors actually see: the spin → question → feedback cycle, the
 * Hot Topic ×2 badge, the deliberate round-4 miss, the result screen with the
 * real scoring totals, and a visitor tap resolving a round by the real rules.
 *
 * Timing note: timers scheduled by a callback that fired during the SAME
 * `advanceTimersByTime` call only fire if strictly inside its window, so each
 * phase (idle / spin / wait-for-answer / hold) advances in its own call.
 */

const { t } = vi.hoisted(() => ({
  t: (key: string, options?: Record<string, unknown>) => {
    const value = key.split(".").reduce<unknown>((node, part) => {
      if (node && typeof node === "object") return (node as Record<string, unknown>)[part];
      return undefined;
    }, en);
    if (typeof value === "string" && options) {
      return value.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options[name]));
    }
    return typeof value === "string" ? value : key;
  },
}));

vi.mock("react-i18next", () => ({ useTranslation: () => ({ t }) }));

// GameFx / motion read matchMedia directly — jsdom has none.
function stubMatchMedia() {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
}

/* Autoplay pacing mirrored from the component (ms per phase). */
const IDLE = 1700;
const SPIN = 3000;
const HOLD_CORRECT = 2500;
const HOLD_WRONG = 3900;
const WAIT = (answerAt: number) => (30 - answerAt) * 1000;
/** idle → spin → question, up to the moment the autoplay answer fires. */
const toAnswer = (answerAt: number) => {
  act(() => vi.advanceTimersByTime(IDLE));
  act(() => vi.advanceTimersByTime(SPIN));
  act(() => vi.advanceTimersByTime(WAIT(answerAt)));
};
/** feedback hold — fires the auto-advance into the next round. */
const finishRound = (correct: boolean) => {
  act(() => vi.advanceTimersByTime(correct ? HOLD_CORRECT : HOLD_WRONG));
};

beforeEach(() => {
  cleanup();
  stubMatchMedia();
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  cleanup();
});

describe("RouletteLiveDemo — scripted live wheel", () => {
  it("runs spin → question → feedback on the real pacing", () => {
    render(<RouletteLiveDemo />);

    // Idle: the spin button invites a tap.
    expect(screen.getByRole("button", { name: "Spin!" })).toBeTruthy();

    act(() => vi.advanceTimersByTime(IDLE));
    expect(screen.getByText("Spinning…")).toBeTruthy();

    act(() => vi.advanceTimersByTime(SPIN));
    // Landed on the scripted slice (wheel label) with its topic pill + question
    // and the arcade countdown running.
    expect(screen.getAllByText("Pres. Perfect").length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText("Which sentence is correct?")).toBeTruthy();
    expect(screen.getByText("30s")).toBeTruthy();

    // The autoplay player answers at the scripted moment (24s left → 6s in).
    act(() => vi.advanceTimersByTime(WAIT(24)));
    expect(screen.getByText("Correct!")).toBeTruthy();
    // Real scoring breakdown: base 100 + time bonus round(24/30·50)=40.
    expect(screen.getAllByText("+100").length).toBeGreaterThan(0);
    expect(screen.getByText("+40")).toBeTruthy();
  });

  it("rewards repeated topics with the Hot Topic ×2 badge", () => {
    render(<RouletteLiveDemo />);
    toAnswer(24); // R1 — Pres. Perfect
    expect(screen.queryByText(/×2/)).toBeNull(); // first hit: no multiplier yet
    finishRound(true);
    toAnswer(26); // R2 — Pres. Perfect again → ×2
    expect(screen.getByText(/×2/)).toBeTruthy();
  });

  it("shows the deliberate round-4 miss: Incorrect + the correct answer in green", () => {
    render(<RouletteLiveDemo />);
    toAnswer(24);
    finishRound(true);
    toAnswer(26);
    finishRound(true);
    toAnswer(21);
    finishRound(true);
    toAnswer(14); // R4 — the autoplay player picks the active-voice twin

    expect(screen.getByText("Incorrect")).toBeTruthy();
    expect(
      screen.getByText("Passive = be + past participle; the receiver comes first: “The window was broken.”"),
    ).toBeTruthy();
    // The correct option is revealed with the green classes; the picked twin is red.
    const correctOption = screen.getByText("The window was broken by the storm.");
    expect(correctOption.className).toContain("border-green-500");
    const pickedOption = screen.getByText("The storm broke the window.");
    expect(pickedOption.className).toContain("border-red-400");
    finishRound(false);
  });

  it("finishes the 10-round game on the result screen with the real totals", () => {
    render(<RouletteLiveDemo />);
    toAnswer(24);
    finishRound(true);
    toAnswer(26);
    finishRound(true);
    toAnswer(21);
    finishRound(true);
    toAnswer(14);
    finishRound(false);
    toAnswer(22);
    finishRound(true);
    toAnswer(25);
    finishRound(true);
    toAnswer(19);
    finishRound(true);
    toAnswer(23);
    finishRound(true);
    toAnswer(20);
    finishRound(true);
    toAnswer(18);
    finishRound(true);

    // 9/10 = 90% → master tier; coins are the sum of computeRoulettePoints
    // across the whole script (140+243+135+0+137+142+132+138+133+230 = 1430).
    expect(screen.getByText("Outstanding Mastery!")).toBeTruthy();
    expect(screen.getByText("1430")).toBeTruthy();
    expect(screen.getByText("90%")).toBeTruthy();
    expect(screen.getByText("9/10")).toBeTruthy();
    // Best streak of 6 — appears in the stats row (and the header flame).
    const streakRow = screen.getByText("Best Streak").parentElement;
    expect(streakRow?.textContent).toContain("6");
    expect(screen.getByRole("button", { name: /Play Again/i })).toBeTruthy();

    // The loop restarts a fresh game on its own (newGame → idle → spin).
    act(() => vi.advanceTimersByTime(9500));
    act(() => vi.advanceTimersByTime(1750));
    expect(screen.getByText("Spinning…")).toBeTruthy();
  });

  it("lets a visitor answer first — the autoplay steps aside, real rules decide", () => {
    render(<RouletteLiveDemo />);
    act(() => vi.advanceTimersByTime(IDLE));
    act(() => vi.advanceTimersByTime(SPIN));

    // The visitor answers instantly → the full 30s counts as time bonus (50).
    fireEvent.click(screen.getByRole("button", { name: "They have eaten dinner." }));
    expect(screen.getByText("Correct!")).toBeTruthy();
    expect(screen.getByText("+50")).toBeTruthy();

    // The pending autoplay answer must not double-resolve: advancing past its
    // scheduled moment lands on round 2 with exactly one award applied.
    finishRound(true);
    toAnswer(26);
    expect(screen.getByText("She has lived here since 2019.")).toBeTruthy();
  });

  it("lets a visitor spin early — the wheel still lands on the scripted topic", () => {
    render(<RouletteLiveDemo />);
    fireEvent.click(screen.getByRole("button", { name: "Spin!" }));
    expect(screen.getByText("Spinning…")).toBeTruthy();
    act(() => vi.advanceTimersByTime(SPIN));
    expect(screen.getAllByText("Pres. Perfect").length).toBeGreaterThanOrEqual(2);
  });
});
