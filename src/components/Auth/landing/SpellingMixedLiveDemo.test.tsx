import React from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import SpellingMixedLiveDemo from "./SpellingMixedLiveDemo";
import en from "@/locales/en-US.json";

// Regression tests for the scripted Mixed-Mode solo round: they walk the whole
// autoplay with fake timers and assert that every score follows the mirrored
// `computeSoloPoints` rules from VocabularySpelling.tsx (per-mode Medium
// clocks — scramble's 30s vs 20s —, the speed bonus, the −10-per-hint penalty
// WITHOUT the battle's streak skip, the "Perfect!" fast-and-hint-free badge,
// the ×3 streak milestone and the loop reset).
//
// Timing note: each phase transition flushes at an `act` boundary, so every
// `advance()` must be split at phase boundaries (e.g. the 2.5s listening beat
// is its own advance — cramming several phase transitions into one
// advanceTimersByTime leaves the next phase's ticker un-armed, because React
// only re-renders when the act scope closes). The scripted beats land exactly
// on 100ms tick multiples. Only Listen & Type words open with the 2.5s
// listening beat — the visual modes (scramble / fill-blanks) show their clue
// immediately, so their word clock starts typing at 0.
//
// Scores are asserted through the score row's `data-score` attribute: the
// visible AnimatedScore counts up via requestAnimationFrame, which fake-timer
// environments never fire, so its rendered number stays behind.
//
// Score ledger (Medium clocks, submit times on the shared word clock):
//   physics   listen-type  5.0s / 20s → 100 + 37               = 137  Perfect!
//   tomorrow  scramble     miss "tomorow"                       =   0  streak reset
//   gravity   fill-blanks  6.5s / 20s → 100 + 33               = 133  Perfect!
//   biology   listen-type  9.5s / 20s → 100 + 26 − 10 (1 hint) = 116
//   chemistry scramble    10.0s / 30s → 100 + 33 + 13 − 10     = 136
//   total 522.
// Word 5 banks the ×3 streak bonus but NOT a second "Perfect!": solo's
// hintsUsed is GAME-wide, so word 4's definition hint still costs its −10 and
// withholds Perfect from every later answer (faithful computeSoloPoints).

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

function advance(ms: number) {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
}

function scoreOf(container: HTMLElement): string | null {
  // The raw total lives in the attribute — AnimatedScore's rendered number
  // counts up via rAF, which fake-timer environments never fire.
  return container.querySelector<HTMLElement>("[data-score]")?.getAttribute("data-score") ?? null;
}

function typedBox(container: HTMLElement): HTMLElement | null {
  return container.querySelector<HTMLElement>("[data-typed]");
}

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SpellingMixedLiveDemo — scripted autoplay", () => {
  it("runs five mixed-mode solo words → milestone → loop reset", () => {
    const { container } = render(<SpellingMixedLiveDemo />);

    // ── Word 1: physics (Listen & Type) — clean fast answer at 5s → +137
    expect(screen.getByText("1 / 5")).toBeDefined();
    expect(screen.getByText("Mixed Mode · Medium")).toBeDefined();
    expect(screen.getByText("Listen & Type")).toBeDefined(); // per-word badge
    advance(2_500); // the listening beat — dots must NOT start during it
    expect(typedBox(container)?.getAttribute("data-typed")).toBe("");
    advance(7 * 300); // seven letters at the 300ms cadence
    expect(typedBox(container)?.getAttribute("data-typed")).toBe("physics");
    advance(5_000 - 2_500 - 7 * 300);
    expect(screen.getByText("Correct")).toBeDefined(); // the real quiz.correct copy
    expect(screen.getByText("+37")).toBeDefined(); // speed bonus chip
    expect(screen.getByText("Perfect!")).toBeDefined(); // fast + hint-free
    expect(scoreOf(container)).toBe("137");

    // ── Word 2: tomorrow (Letter Scramble) — the deliberate miss: the
    // autoplay drops one r-tile, so 7 of 8 tiles spell "tomorow". No
    // listening beat; the definition clue is visible from the start.
    advance(2_000); // correct answers confirm for 2s
    expect(screen.getByText("2 / 5")).toBeDefined();
    expect(screen.getByText("Letter Scramble")).toBeDefined();
    expect(screen.getByText(/the day after today/)).toBeDefined();
    advance(7 * 300); // seven tiles at the 300ms cadence
    expect(screen.getByText("TOMOROW")).toBeDefined();
    advance(13_000 - 7 * 300);
    expect(screen.getByText("TOMORROW")).toBeDefined(); // the reveal teaches
    expect(screen.getByText("(明天)")).toBeDefined();
    expect(container.querySelector(".animate-shake-x")).not.toBeNull();
    expect(scoreOf(container)).toBe("137"); // wrong = 0, total unchanged

    // ── Word 3: gravity (Fill Blanks) — type just the two missing letters
    // of g r _ v _ t y; clean and fast → Perfect! again.
    advance(4_000); // wrong answers teach for 4s
    expect(screen.getByText("3 / 5")).toBeDefined();
    expect(screen.getByText("Fill Blanks")).toBeDefined();
    expect(screen.getByText(/the force that makes things fall to the ground/)).toBeDefined();
    advance(2 * 300); // "a" then "i" land in the blanks
    expect(typedBox(container)?.getAttribute("data-typed")).toBe("ai");
    advance(6_500 - 2 * 300);
    expect(screen.getByText("+33")).toBeDefined();
    expect(screen.getByText("Perfect!")).toBeDefined();
    expect(scoreOf(container)).toBe("270"); // 137 + 133

    // ── Word 4: biology (Listen & Type) — the scripted definition hint at 6s
    // (−10, and no "Perfect!"); solo hints cost points but the streak keeps
    // climbing.
    advance(2_000);
    expect(screen.getByText("4 / 5")).toBeDefined();
    advance(2_500); // listening
    advance(7 * 300); // typing completes at 4.6s
    expect(screen.queryByText("the science of living things")).toBeNull();
    advance(6_000 - 4_600); // scripted hint
    expect(screen.getByText("the science of living things")).toBeDefined();
    expect(screen.getByText("生物學")).toBeDefined();
    advance(9_500 - 6_000);
    expect(screen.getByText("+26")).toBeDefined();
    expect(screen.getByText("−10")).toBeDefined(); // the grey Lightbulb chip
    expect(screen.queryByText("Perfect!")).toBeNull(); // hint-aided: never
    expect(scoreOf(container)).toBe("386"); // 270 + 116

    // ── Word 5: chemistry (Letter Scramble, 30s clock) — the clean fast
    // finale crosses the ×3 streak milestone (+13 streak bonus).
    advance(2_000);
    expect(screen.getByText("5 / 5")).toBeDefined();
    advance(9 * 300);
    expect(screen.getByText("CHEMISTRY")).toBeDefined();
    advance(10_000 - 9 * 300);
    expect(screen.getByText("+13")).toBeDefined(); // streak bonus chip
    expect(screen.getByText("−10")).toBeDefined(); // the game-wide hint cost lingers
    expect(screen.queryByText("Perfect!")).toBeNull(); // solo hintsUsed is game-wide
    expect(screen.getByText("3 in a row!")).toBeDefined(); // MilestoneBanner
    expect(scoreOf(container)).toBe("522"); // 386 + 136

    // ── Loop: a fresh round — counter, score and hint budget reset.
    advance(2_000);
    expect(screen.getByText("1 / 5")).toBeDefined();
    expect(scoreOf(container)).toBe("0");
    expect(screen.queryByText("+13")).toBeNull();
    expect(container.querySelector("[data-score='522']")).toBeNull();
  });

  it("lets the visitor step ahead: speaker skips the beat, Send submits early with a real speed bonus", () => {
    const { container } = render(<SpellingMixedLiveDemo />);
    expect(screen.getByText("1 / 5")).toBeDefined();

    // Tap the speaker: the listening beat fires early.
    const speaker = screen.getByTitle("Click to hear the word");
    act(() => {
      speaker.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    // Tap the answer: the typing finishes (monotonic — the ticker never
    // pulls it back).
    const box = screen.getByTitle("Type the word you hear...");
    act(() => {
      box.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    advance(300); // let the ticker settle
    expect(typedBox(container)?.getAttribute("data-typed")).toBe("physics");

    // Send at elapsed ≈ 300ms → speed bonus floor((20_000 − 300) / 20_000 × 50) = 49.
    const send = screen.getByLabelText("Submit");
    act(() => {
      send.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    advance(100);
    expect(screen.getByText("+49")).toBeDefined();
    expect(screen.getByText("Perfect!")).toBeDefined();
    expect(scoreOf(container)).toBe("149");
  });

  it("charges real hint costs from the game-wide budget: an early tap + the scripted hint = −20", () => {
    const { container } = render(<SpellingMixedLiveDemo />);
    // Walk to word 4 (biology), every advance split at a phase boundary:
    // 137 banked on word 1, word 2 misses, word 3 banks 133 → 270.
    advance(2_500); // word 1 listening
    advance(7 * 300); // typing
    advance(5_000 - 2_500 - 7 * 300); // submit → feedback
    advance(2_000); // → word 2 (scramble)
    advance(7 * 300);
    advance(13_000 - 7 * 300); // the miss → feedback
    advance(4_000); // → word 3 (fill-blanks)
    advance(2 * 300);
    advance(6_500 - 2 * 300); // submit → feedback
    advance(2_000); // → word 4 listening
    expect(screen.getByText("4 / 5")).toBeDefined();
    expect(scoreOf(container)).toBe("270");
    advance(2_500 + 7 * 300); // listening + typing completes at 4.6s

    // The visitor taps the header hint early: the definition reveal (−10).
    const hint = screen.getByTitle("Use Hint (Ctrl+Space)");
    expect(hint.textContent).toContain("3"); // full Medium budget
    act(() => {
      hint.dispatchEvent(new MouseEvent("click", { bubbles: true }));
    });
    expect(screen.getByText("the science of living things")).toBeDefined();
    expect(hint.textContent).toContain("2"); // one hint spent

    // The scripted hint at 6s still fires — the NEXT listen-type hint
    // (a letter reveal), so the word now costs two hints total.
    advance(6_000 - 4_600);
    advance(9_500 - 6_000);
    expect(screen.getByText("−20")).toBeDefined(); // 2 × −10
    expect(scoreOf(container)).toBe("376"); // 270 + (100 + 26 − 20)
    // Budget is game-wide: two hints spent of three.
    expect(screen.getByTitle("Use Hint (Ctrl+Space)").textContent).toContain("1");
  });
});
