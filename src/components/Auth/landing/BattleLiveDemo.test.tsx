import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import BattleLiveDemo from "./BattleLiveDemo";
import en from "@/locales/en-US.json";

// Regression tests for the scripted battle demo: they walk the whole autoplay
// with fake timers and assert that every score follows the mirrored
// `realtime/src/game/scoring.ts` rules (speed bonus, hint penalties, the
// hint-aided streak skip, the ×3 milestone and the loop reset).
//
// Timing note: each phase transition flushes at an `act` boundary, so every
// `advance()` must be split at phase boundaries (e.g. the 3-2-1 countdown is
// three 1s advances, not one 3s advance) and the scripted beats land exactly
// on 100ms tick multiples. The early-send test relies on the same math:
// elapsed 2800ms → speed bonus floor((20_000 − 2_800) / 20_000 × 50) = 43.

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    i18n: { language: "en-US", changeLanguage: vi.fn() },
    t: (key: string, options?: Record<string, unknown>) => {
      const value = key.split(".").reduce<unknown>((node, part) => {
        if (node && typeof node === "object") return (node as Record<string, unknown>)[part];
        return undefined;
      }, en);
      if (options?.returnObjects) return value;
      if (typeof value !== "string") return key;
      return value.replace(/\{\{(\w+)\}\}/g, (_, name) => String(options?.[name] ?? ""));
    },
  }),
}));

/* Script schedule (ms on the shared word clock) */
const ANSWER_AT = [12_000, 11_000, 13_000, 12_000, 10_000, 7_000];
const FEEDBACK = [2_600, 2_600, 3_200, 2_600, 2_600, 2_600];

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("BattleLiveDemo — scripted autoplay", () => {
  it("runs countdown → six words → milestone → loop reset", () => {
    render(<BattleLiveDemo />);

    // Pre-battle countdown: 3 · 2 · 1 · Go (1s steps, like the engine).
    // Stepped in 1s advances so each tick flushes at a boundary (act).
    expect(screen.getByText("3")).toBeDefined();
    advance(1_000);
    expect(screen.getByText("2")).toBeDefined();
    advance(1_000);
    expect(screen.getByText("Get ready!")).toBeDefined();
    advance(1_000);
    // ── Word 1: guitar — clean answer at 12s → +120 (100 + 20 speed)
    advance(2_500);
    expect(screen.getByText("Word 1 of 6")).toBeDefined();
    const input = screen.getByTitle("Type the word you hear...");
    advance(6 * 300); // six letters at the 300ms cadence
    expect(input.textContent).toContain("guitar");
    advance(12_000 - 2_500 - 6 * 300);
    expect(screen.getByText(/Correct!/)).toBeDefined();
    expect(screen.getByText("+120")).toBeDefined();
    expect(screen.getByText("+130")).toBeDefined(); // Bob banks more
    expect(screen.getByText("112")).toBeDefined(); // Carol's total
    expect(screen.queryByText("away")).toBeNull();

    // ── Word 2: delicious — definition hint (−10) → +112, streak stays
    advance(FEEDBACK[0]);
    expect(screen.getByText("Word 2 of 6")).toBeDefined();
    advance(6_000); // scripted definition hint
    expect(screen.getByText("tasting or smelling very good")).toBeDefined();
    expect(screen.getByText("Use Hint (−20 pts)")).toBeDefined();
    advance(ANSWER_AT[1] - 6_000);
    expect(screen.getByText("+112")).toBeDefined(); // 100 + 22 − 10

    // ── Word 3: necessary — the deliberate miss
    advance(FEEDBACK[1]);
    expect(screen.getByText("Word 3 of 6")).toBeDefined();
    expect(screen.getByText("away")).toBeDefined(); // Dave disconnected
    advance(5_000);
    expect(screen.getByText("needed; that you must have or do")).toBeDefined();
    advance(3_000); // letter hint reveals one position
    expect(screen.getAllByText("_").length).toBeGreaterThanOrEqual(7);
    advance(ANSWER_AT[2] - 8_000);
    expect(screen.getByText("Answer:")).toBeDefined();
    expect(screen.getByText("necessary")).toBeDefined();
    expect(screen.getByText("+142")).toBeDefined(); // Bob only
    expect(screen.queryByText("+0")).toBeNull();

    // ── Words 4-5: the climb back (+120, +125)
    advance(FEEDBACK[2]);
    advance(12_000);
    expect(screen.getByText("+120")).toBeDefined();
    expect(screen.getByText("+126")).toBeDefined();
    expect(screen.queryByText("+142")).toBeNull(); // old floats cleared
    advance(FEEDBACK[3]);
    advance(10_000);
    expect(screen.getByText("+125")).toBeDefined();

    // ── Word 6: clean fast answer → ×3 milestone + gold-medal flip
    advance(FEEDBACK[4]);
    advance(7_000);
    expect(screen.getByText("+145")).toBeDefined(); // 100 + 32 + 13 streak bonus
    expect(screen.getByText("3 in a row!")).toBeDefined();
    expect(screen.getByText("622")).toBeDefined(); // Alex's final total
    expect(screen.getByText("603")).toBeDefined(); // Bob — overtaken
    expect(screen.getByText("588")).toBeDefined(); // Carol
    expect(screen.getByText("200")).toBeDefined(); // Dave (away)

    // ── Loop: fresh battle with the engine countdown and reset scores
    advance(FEEDBACK[5]);
    expect(screen.getByText("Get ready!")).toBeDefined();
    advance(1_000); // 3
    advance(1_000); // 2
    advance(1_000); // 1 → word 1 listening
    advance(2_500); // → typing
    expect(screen.getByText("Word 1 of 6")).toBeDefined();
    expect(screen.queryByText("+120")).toBeNull();
  });

  it("lets the visitor step ahead: Send submits early with a real speed bonus", () => {
    render(<BattleLiveDemo />);
    advance(1_000);
    advance(1_000);
    advance(1_000); // countdown done
    advance(2_500); // word 1 listening
    expect(screen.getByText("Word 1 of 6")).toBeDefined();

    // Fire the typing ahead via the answer tap, then submit early.
    const input = screen.getByTitle("Type the word you hear...");
    act(() => {
      input.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    advance(300); // let the monotonic typed-count settle
    expect(input.textContent).toContain("guitar");

    // Submit via the Send button at elapsed ≈ 2.8s → +143 (100 + 43 speed)
    const send = screen.getByLabelText("Submit");
    act(() => {
      send.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    advance(100);
    expect(screen.getByText(/Correct! · \+143/)).toBeDefined();
  });
});
