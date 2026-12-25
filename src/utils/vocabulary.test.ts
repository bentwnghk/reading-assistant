import { describe, expect, it } from "vitest";
import { mergeSplitGlossaryEntries } from "@/utils/vocabulary";

const entry = (word: string, englishDefinition = `definition of ${word}`): GlossaryEntry => ({
  word,
  partOfSpeech: "noun",
  englishDefinition,
  chineseDefinition: "釋義",
});

const PHRASE = "agriculture, fisheries and conservation department";

describe("mergeSplitGlossaryEntries", () => {
  it("stitches a comma-containing highlighted phrase that the model split into fragments", () => {
    const highlighted = [PHRASE];
    const entries = [
      entry("agriculture"),
      entry("fisheries and conservation department", "The HK government department."),
    ];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result).toHaveLength(1);
    expect(result[0].word).toBe(PHRASE);
    // The last fragment carries the head noun — its definition fields win.
    expect(result[0].englishDefinition).toBe("The HK government department.");
    expect(result[0].partOfSpeech).toBe("noun");
  });

  it("matches fragments that kept a trailing comma", () => {
    const highlighted = [PHRASE];
    const entries = [entry("agriculture,"), entry("fisheries and conservation department")];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result).toHaveLength(1);
    expect(result[0].word).toBe(PHRASE);
  });

  it("merges runs longer than two fragments", () => {
    const highlighted = [PHRASE];
    const entries = [
      entry("agriculture"),
      entry("fisheries"),
      entry("and conservation department"),
    ];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result).toHaveLength(1);
    expect(result[0].word).toBe(PHRASE);
  });

  it("merges in place, preserving surrounding entries and order", () => {
    const highlighted = ["sustainability", PHRASE];
    const entries = [
      entry("sustainability"),
      entry("agriculture"),
      entry("fisheries and conservation department"),
    ];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result.map((e) => e.word)).toEqual(["sustainability", PHRASE]);
  });

  it("uses the canonical highlighted term as the merged word", () => {
    const highlighted = ["Agriculture, Fisheries and Conservation Department"];
    const entries = [entry("agriculture"), entry("fisheries and conservation department")];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result[0].word).toBe("Agriculture, Fisheries and Conservation Department");
  });

  it("leaves a correct single-entry response untouched", () => {
    const highlighted = [PHRASE, "sustainability"];
    const entries = [entry(PHRASE), entry("sustainability")];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result).toEqual(entries);
  });

  it("leaves entries alone when the fragments match no highlighted phrase", () => {
    const highlighted = [PHRASE];
    const entries = [entry("agriculture"), entry("sustainability")];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result).toEqual(entries);
  });

  it("passes entries through when no highlighted term contains a comma", () => {
    const highlighted = ["fisheries", "conservation"];
    const entries = [entry("fisheries"), entry("conservation")];

    const result = mergeSplitGlossaryEntries(entries, highlighted);

    expect(result).toEqual(entries);
  });

  it("handles empty inputs", () => {
    expect(mergeSplitGlossaryEntries([], [PHRASE])).toEqual([]);
    expect(mergeSplitGlossaryEntries([entry("agriculture")], [])).toHaveLength(1);
    expect(mergeSplitGlossaryEntries([entry("agriculture")], ["sustainability"])).toHaveLength(1);
  });
});

import {
  blankOutWord,
  isQuizAnswerCorrect,
  typedAnswerHint,
  typedQuestionCount,
} from "@/utils/vocabulary";

describe("typed vocabulary quiz helpers", () => {
  it("types exactly one third, rounded, and none for a single question", () => {
    expect(typedQuestionCount(1)).toBe(0);
    expect(typedQuestionCount(2)).toBe(1);
    expect(typedQuestionCount(10)).toBe(3);
    expect(typedQuestionCount(12)).toBe(4);
  });

  it("grades typed answers ignoring case and spacing but not spelling", () => {
    const q = { type: "type-blank" as const, correctAnswer: "ice cream" };
    expect(isQuizAnswerCorrect(q, "  Ice   Cream ")).toBe(true);
    expect(isQuizAnswerCorrect(q, "ice creem")).toBe(false);
    expect(isQuizAnswerCorrect(q, undefined)).toBe(false);
  });

  it("accepts typed answers missing only the hint-shown first letters", () => {
    const single = { type: "type-blank" as const, correctAnswer: "cat" };
    expect(isQuizAnswerCorrect(single, "at")).toBe(true);
    expect(isQuizAnswerCorrect(single, "At")).toBe(true);
    const phrase = { type: "type-blank" as const, correctAnswer: "ice cream" };
    // The hint shows the first letter of EACH word, so omission is per word.
    expect(isQuizAnswerCorrect(phrase, "ce ream")).toBe(true);
    expect(isQuizAnswerCorrect(phrase, "ce   Cream")).toBe(true);
    expect(isQuizAnswerCorrect(phrase, "ice ream")).toBe(true);
    // Only the first letter of each word may be omitted — nothing more.
    expect(isQuizAnswerCorrect(single, "a")).toBe(false);
    expect(isQuizAnswerCorrect(phrase, "e cream")).toBe(false);
    expect(isQuizAnswerCorrect(phrase, "ce ceam")).toBe(false);
    expect(isQuizAnswerCorrect(single, "")).toBe(false);
  });

  it("keeps multiple-choice grading exact", () => {
    const q = { type: "fill-blank" as const, correctAnswer: "Apple" };
    expect(isQuizAnswerCorrect(q, "Apple")).toBe(true);
    expect(isQuizAnswerCorrect(q, "apple")).toBe(false);
  });

  it("blanks the word and rejects examples without it", () => {
    expect(blankOutWord("The cat sat.", "cat")).toBe("The ______ sat.");
    expect(blankOutWord("The dog sat.", "cat")).toBeNull();
    expect(blankOutWord(undefined, "cat")).toBeNull();
    expect(blankOutWord("A (very) odd day", "(very)")).toBeNull();
  });

  it("builds a first-letter hint with word lengths", () => {
    expect(typedAnswerHint("cat")).toBe("c _ _");
    expect(typedAnswerHint("ice cream")).toBe("i _ _   c _ _ _ _");
  });
});
