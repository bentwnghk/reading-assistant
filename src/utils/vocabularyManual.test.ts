import { describe, expect, it } from "vitest";
import {
  checkManualTerm,
  parseManualVocabulary,
  parseSpellCheck,
  splitPastedTerms,
} from "./vocabularyManual";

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

describe("parseSpellCheck", () => {
  const ok = (word: string) => ({ word, valid: true, suggestion: "" });
  const bad = (word: string, suggestion: string) => ({ word, valid: false, suggestion });

  it("flags only terms the model marked invalid, with their suggestion", () => {
    const r = parseSpellCheck(
      JSON.stringify([ok("apple"), bad("recieve", "receive"), bad("asdfgh", "")]),
      ["apple", "recieve", "asdfgh"]
    );
    expect([...r.suspect.entries()]).toEqual([
      ["recieve", "receive"],
      ["asdfgh", ""],
    ]);
  });
  it("tolerates reordering, casing and whitespace in the model's words", () => {
    const r = parseSpellCheck(JSON.stringify([bad(" Recieve ", "receive"), ok("Apple")]), ["apple", "recieve"]);
    expect(r.suspect.get("recieve")).toBe("receive");
    expect(r.suspect.has("apple")).toBe(false);
  });
  it("matches a term by the reply's suggestion when the model echoed the corrected spelling", () => {
    const r = parseSpellCheck(JSON.stringify([{ word: "receive", valid: false, suggestion: "receive" }]), ["recieve"]);
    expect(r.suspect.get("recieve")).toBe("receive");
  });
  it("never flags on a broken response, or misaligns a truncated one", () => {
    expect(parseSpellCheck("nope", ["recieve"]).suspect.size).toBe(0);
    expect(parseSpellCheck(JSON.stringify({}), ["recieve"]).suspect.size).toBe(0);
    // Two terms, one reply object for a DIFFERENT term: the positional
    // fallback must not fire, so "apple" stays unflagged.
    expect(parseSpellCheck(JSON.stringify([bad("recieve", "receive")]), ["apple", "banana"]).suspect.size).toBe(0);
  });
  it("ignores a suggestion identical to the term", () => {
    const r = parseSpellCheck(JSON.stringify([bad("recieve", "Recieve")]), ["recieve"]);
    expect(r.suspect.get("recieve")).toBe("");
  });
});
