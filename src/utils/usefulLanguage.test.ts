import { describe, expect, it } from "vitest";
import {
  anchorUsefulLanguage,
  parseUsefulLanguage,
  usefulLanguageSegments,
} from "./usefulLanguage";
import { storedEnhancedSchema } from "./languageCheckEnhanced";

const ESSAY = "Not only did we train hard, but we also developed team spirit.";

const item = (category: string, phrase: string) =>
  ({ category, phrase, meaning: "m" }) as UsefulLanguageItem;

describe("useful language highlights", () => {
  it("lets a phrase sit inside a sentence pattern, but not overlap its own layer", () => {
    const anchored = anchorUsefulLanguage(ESSAY, [
      item("pattern", "Not only did we train hard, but we also developed"),
      item("expression", "developed team spirit"),
      item("vocabulary", "spirit"),
    ]);
    expect(anchored.map((a) => [a.number, a.item.category])).toEqual([
      [1, "pattern"],
      [2, "expression"],
    ]);
    const segments = usefulLanguageSegments(ESSAY, anchored);
    expect(segments.map((s) => s.text).join("")).toBe(ESSAY);
    const shared = segments.find((s) => s.text === "developed");
    expect(shared?.lexical?.number).toBe(2);
    expect(shared?.structural?.number).toBe(1);
  });

  it("drops invented, part-word and malformed items", () => {
    const items = parseUsefulLanguage(
      {
        items: [
          item("vocabulary", "velop"),
          item("vocabulary", "magnificent"),
          item("unknown", "team"),
          item("vocabulary", "train"),
        ],
      },
      ESSAY,
    );
    expect(items.map((i) => i.phrase)).toEqual(["train"]);
  });

  it("survives the stored-essay schema (Zod strips unknown keys)", () => {
    const parsed = storedEnhancedSchema.parse({
      light: ESSAY,
      heavy: ESSAY,
      generatedAt: 1,
      model: "m",
      highlights: { heavy: [item("vocabulary", "train")] },
    });
    expect(parsed.highlights?.heavy?.[0].phrase).toBe("train");
    // Missing fields (older highlights) default to "" rather than failing.
    expect(parsed.highlights?.heavy?.[0].syllabification).toBe("");
  });
});
