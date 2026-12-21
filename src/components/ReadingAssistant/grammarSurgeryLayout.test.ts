import { describe, it, expect } from "vitest";
import {
  SURGERY_COMPACT,
  SURGERY_WIDE,
  cardWidthsEm,
  fitSentence,
  layoutAtFont,
  moveScanCursor,
  splitSentenceTokens,
  surgerySpecFor,
  wrapCards,
  type SentenceFitSpec,
} from "./grammarSurgeryLayout";

/** Every word 2em wide at the spec's padding → a predictable 2.84em card. */
const uniform = (n: number, em = 2): number[] => Array.from({ length: n }, () => em);

describe("splitSentenceTokens", () => {
  it("splits on any run of whitespace and drops empties", () => {
    expect(splitSentenceTokens("  She   go to\nschool every day. ")).toEqual([
      "She",
      "go",
      "to",
      "school",
      "every",
      "day.",
    ]);
    expect(splitSentenceTokens("")).toEqual([]);
  });
});

describe("surgerySpecFor", () => {
  it("uses the portrait layout below 1.25 and the landscape one above", () => {
    expect(surgerySpecFor(0.75)).toBe(SURGERY_COMPACT);
    expect(surgerySpecFor(1.24)).toBe(SURGERY_COMPACT);
    expect(surgerySpecFor(1.25)).toBe(SURGERY_WIDE);
    expect(surgerySpecFor(2)).toBe(SURGERY_WIDE);
  });
});

describe("cardWidthsEm", () => {
  it("pads every word and lifts short words to the tap minimum", () => {
    const spec = SURGERY_WIDE;
    expect(cardWidthsEm([0.5, 4], spec)[0]).toBe(spec.minWEm);
    expect(cardWidthsEm([0.5, 4], spec)[1]).toBeCloseTo(4 + spec.padXEm * 2, 10);
  });

  it("clamps a word wider than a whole line, but never below the minimum", () => {
    const spec = SURGERY_WIDE;
    expect(cardWidthsEm([9, 1], spec, 6)[0]).toBe(6);
    expect(cardWidthsEm([9, 1], spec, 0.5)[0]).toBe(spec.minWEm);
  });
});

describe("wrapCards", () => {
  it("fills a line before starting the next one", () => {
    expect(wrapCards([3, 3, 3, 3], 0.5, 10)).toEqual([
      { start: 0, end: 2 },
      { start: 3, end: 3 },
    ]);
  });

  it("keeps a card wider than the line on a line of its own", () => {
    expect(wrapCards([1, 12, 1], 0.5, 10)).toEqual([
      { start: 0, end: 0 },
      { start: 1, end: 1 },
      { start: 2, end: 2 },
    ]);
  });

  it("returns nothing for an empty sentence", () => {
    expect(wrapCards([], 0.5, 10)).toEqual([]);
  });
});

describe("layoutAtFont", () => {
  const spec = SURGERY_WIDE;

  it("centres every line and steps downward from the block's top", () => {
    // Six 2em words → 2.84em cards; a 6em line holds two (5.9em), so three lines.
    const fit = layoutAtFont(uniform(6), spec, 1, 6 / spec.widthFrac, 100);
    expect(fit.lines).toEqual([
      { start: 0, end: 1 },
      { start: 2, end: 3 },
      { start: 4, end: 5 },
    ]);
    // Line 1: two 2.84em cards with a 0.22em gap → centres at ±1.53.
    expect(fit.cards[0].x).toBeCloseTo(-1.53, 5);
    expect(fit.cards[1].x).toBeCloseTo(1.53, 5);
    expect(fit.cards[0].y).toBe(0);
    expect(fit.cards[2].y).toBeCloseTo(spec.cardHEm + spec.gapYEm, 10);
    expect(fit.cards[4].y).toBeCloseTo(2 * (spec.cardHEm + spec.gapYEm), 10);
    expect(fit.cardH).toBeCloseTo(spec.cardHEm, 10);
    expect(fit.height).toBeCloseTo(2 * (spec.cardHEm + spec.gapYEm) + spec.cardHEm, 10);
    expect(fit.textScale).toEqual([1, 1, 1, 1, 1, 1]);
  });

  it("reports whether the block fits the line and height budgets", () => {
    const wide = layoutAtFont(uniform(6), spec, 1, 40 / spec.widthFrac, 100);
    expect(wide.lines).toHaveLength(1);
    expect(wide.fits).toBe(true);
    const tall = layoutAtFont(uniform(6), spec, 1, 6 / spec.widthFrac, 100);
    expect(tall.lines).toHaveLength(3);
    expect(tall.fits).toBe(true); // WIDE allows three lines
    const tiny = layoutAtFont(uniform(6), spec, 1, 6 / spec.widthFrac, 1);
    expect(tiny.fits).toBe(false); // three lines cannot be one unit tall
  });

  it("scales the type of a word that had to be clamped to the line width", () => {
    const fit = layoutAtFont([12, 2], spec, 1, 6 / spec.widthFrac, 100);
    expect(fit.cards[0].w).toBeCloseTo(6, 10);
    expect(fit.textScale[0]).toBeLessThan(1);
    expect(fit.textScale[0]).toBeGreaterThan(0);
    expect(fit.textScale[1]).toBe(1);
  });
});

describe("fitSentence", () => {
  const spec = SURGERY_WIDE;

  it("keeps the largest type when the sentence already fits", () => {
    const fit = fitSentence(uniform(4), spec, 40 / spec.widthFrac, 100);
    expect(fit.font).toBe(spec.fontSteps[0]);
    expect(fit.lines).toHaveLength(1);
  });

  it("shrinks the type step by step until the lines fit the height", () => {
    // A controlled spec makes the wrap predictable: 30 cards take four lines at
    // 1, three at 0.8 and two at 0.6. Give the block just under three lines'
    // height at the second step, so only the smaller type satisfies the budget.
    const spec: SentenceFitSpec = {
      ...SURGERY_WIDE,
      fontSteps: [1, 0.8, 0.6, 0.4],
      cardHEm: 1,
      gapYEm: 0.1,
    };
    const lineH = spec.cardHEm + spec.gapYEm;
    const threeLinesAt = (font: number) => (2 * lineH + spec.cardHEm) * font;
    const second = spec.fontSteps[1];
    const third = spec.fontSteps[2];
    const fit = fitSentence(uniform(30), spec, 30 / spec.widthFrac, threeLinesAt(second) - 0.05);
    expect(fit.font).toBe(third);
    expect(fit.lines).toHaveLength(2);
    expect(fit.height).toBeLessThanOrEqual(threeLinesAt(second) - 0.05);
  });

  it("falls back to the smallest type when nothing fits, rather than failing", () => {
    const fit = fitSentence(uniform(60), spec, 4 / spec.widthFrac, 0.5);
    expect(fit.font).toBe(spec.fontSteps[spec.fontSteps.length - 1]);
    expect(fit.cards).toHaveLength(60);
  });
});

describe("moveScanCursor", () => {
  it("enters from the side the player pressed, then wraps around the ends", () => {
    expect(moveScanCursor(null, 1, 5)).toBe(0);
    expect(moveScanCursor(null, -1, 5)).toBe(4);
    expect(moveScanCursor(4, 1, 5)).toBe(0);
    expect(moveScanCursor(0, -1, 5)).toBe(4);
    expect(moveScanCursor(2, 1, 5)).toBe(3);
  });

  it("has nowhere to go without words, and recovers from a stale cursor", () => {
    expect(moveScanCursor(3, 1, 0)).toBeNull();
    expect(moveScanCursor(9, 1, 5)).toBe(0);
    expect(moveScanCursor(-1, -1, 5)).toBe(4);
  });
});
