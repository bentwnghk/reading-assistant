import { describe, expect, it } from "vitest";
import { applyLengthPenalty, computeLengthPenalty, scaleMark } from "./languageCheckLength";

const words = (n: number) => Array.from({ length: n }, () => "word").join(" ");

describe("computeLengthPenalty", () => {
  it("does not penalise scripts at 90% or more", () => {
    expect(computeLengthPenalty(words(180), "dse-part-a", 0)).toBeNull();
    expect(computeLengthPenalty(words(420), "dse-part-b", 0)).toBeNull();
  });

  it("uses the tier factors", () => {
    expect(computeLengthPenalty(words(170), "dse-part-a", 0)?.factor).toBe(0.9);
    expect(computeLengthPenalty(words(280), "dse-part-b", 0)?.factor).toBe(0.8);
    expect(computeLengthPenalty(words(150), "dse-part-b", 0)?.factor).toBe(0.6);
  });

  it("prefers the topic's own suggested length", () => {
    expect(computeLengthPenalty(words(100), "dse-part-a", 100)).toBeNull();
    expect(computeLengthPenalty(words(100), "js-writing", 300)).not.toBeNull();
  });

  it("does nothing for essays without a known type", () => {
    expect(computeLengthPenalty(words(5), "", 0)).toBeNull();
  });
});

describe("scaleMark", () => {
  it("matches the agreed ×0.8 table and never drops 1+ to 0", () => {
    expect([6, 5, 4, 3, 2].map((m) => scaleMark(m, 0.8))).toEqual([5, 4, 3, 2, 2]);
    expect(scaleMark(1, 0.6)).toBe(1);
    expect(scaleMark(0, 0.6)).toBe(0);
    expect([4, 2].map((m) => scaleMark(m, 0.6))).toEqual([2, 1]);
  });
});

describe("applyLengthPenalty", () => {
  const base = () => ({
    overall: 4 + 5 + 6,
    languageScore: 5,
    scores: { grammar: 5 },
    strengths: [{ en: "a", zh: "a" }],
    weaknesses: [{ en: "w", zh: "w" }],
    content: { score: 4, scores: { relevancy: 4 }, strengths: [], weaknesses: [] },
    organization: { score: 6, strengths: [], weaknesses: [] },
  });

  it("scales Content and Language, keeps Organisation, recomputes overall", () => {
    const p = computeLengthPenalty(words(280), "dse-part-b", 0);
    const out = applyLengthPenalty(base(), p);
    expect(out.content.score).toBe(3);
    expect(out.content.scores.relevancy).toBe(3);
    expect(out.languageScore).toBe(4);
    expect(out.scores.grammar).toBe(4);
    expect(out.organization.score).toBe(6);
    expect(out.overall).toBe(13);
    expect(out.weaknesses[0].en).toContain("Length");
  });

  it("leaves marks alone when there is no penalty", () => {
    expect(applyLengthPenalty(base(), null).overall).toBe(15);
  });
});
