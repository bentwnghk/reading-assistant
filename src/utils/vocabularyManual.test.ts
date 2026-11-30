import { describe, expect, it } from "vitest";
import { checkManualTerm, parseManualVocabulary, splitPastedTerms } from "./vocabularyManual";

describe("checkManualTerm", () => {
  it("classifies words and phrases and trims punctuation", () => {
    expect(checkManualTerm("  Apple. ")).toEqual({ ok: true, term: "Apple", entryType: "word" });
    expect(checkManualTerm("take   off")).toEqual({ ok: true, term: "take off", entryType: "phrase" });
  });
  it("rejects empty, non-letter and sentence-length input", () => {
    expect(checkManualTerm("  ").ok).toBe(false);
    expect(checkManualTerm("123").ok).toBe(false);
    expect(checkManualTerm("a b c d e f g h i").ok).toBe(false);
  });
});

describe("splitPastedTerms", () => {
  it("splits a single line on commas", () => {
    expect(splitPastedTerms("apple, take off; pear")).toEqual(["apple", " take off", " pear"]);
  });
  it("uses one item per line and strips list markers", () => {
    expect(splitPastedTerms("1. apple\n- in spite of, all\n\npear")).toEqual(["apple", "in spite of, all", "pear"]);
  });
});

describe("parseManualVocabulary", () => {
  const entry = (word: string) => ({ word, englishDefinition: "e", chineseDefinition: "中" });
  it("maps entries back by word even when reordered", () => {
    const r = parseManualVocabulary(JSON.stringify([entry("pear"), entry("apple")]), ["apple", "pear"]);
    expect([...r.entries.keys()].sort()).toEqual(["apple", "pear"]);
    expect(r.missing).toEqual([]);
  });
  it("reports missing and tolerates invalid JSON", () => {
    expect(parseManualVocabulary(JSON.stringify([entry("apple")]), ["apple", "pear"]).missing).toEqual(["pear"]);
    expect(parseManualVocabulary("nope", ["a"]).missing).toEqual(["a"]);
  });
});
