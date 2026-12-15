import { describe, expect, it } from "vitest";
import { Packer } from "docx";
import { parseExercise, parseFocusWorksheet, shuffledOrder } from "./sentenceWorksheet";
import { buildSentenceWorksheetDocx } from "./sentenceWorksheetExport";

const notes = {
  title: "Afford",
  intro: "Learn it.",
  sections: [
    { heading: "Meaning", paragraphs: ["a"], bullets: ["b"], examples: [{ sentence: "x", note: "y" }], watchOut: "" },
    { heading: "Forms", paragraphs: ["a"], bullets: [], examples: [], watchOut: "careful" },
  ],
  keyPoints: ["k"],
};

const exercises = [
  { type: "mc", level: 1, instruction: "i", question: "q", options: ["a", "b", "c"], answer: "B", explanation: "e" },
  { type: "fill-blank", level: 1, instruction: "i", prompt: "Trees ______ shade.", answers: ["afford"], wordBank: ["afford", "avoid"], explanation: "e" },
  { type: "matching", level: 2, instruction: "i", pairs: [{ left: "a", right: "1" }, { left: "b", right: "2" }, { left: "c", right: "3" }], explanation: "e" },
  { type: "reorder", level: 2, instruction: "i", chunks: ["A path", "climbs", "the hill"], meaningZh: "一條小徑沿山坡向上延伸。", explanation: "e" },
  { type: "error-correction", level: 3, instruction: "i", prompt: "He afford it.", corrections: [{ wrong: "afford", right: "affords" }], explanation: "e" },
  { type: "rewrite", level: 3, instruction: "i", prompt: "p", modelAnswer: "m", explanation: "e" },
];

describe("sentence worksheet parsing", () => {
  it("parses a fenced reply and resolves letter answers", () => {
    const ws = parseFocusWorksheet("Sure!\n```json\n" + JSON.stringify({ notes, exercises }) + "\n```", "vocabulary");
    expect(ws).not.toBeNull();
    expect(ws!.exercises).toHaveLength(6);
    const mc = ws!.exercises[0];
    expect(mc.type === "mc" && mc.answerIndex).toBe(1);
  });

  it("drops invalid exercises", () => {
    expect(parseExercise({ type: "fill-blank", prompt: "no blank", answers: ["x"] })).toBeNull();
    expect(parseExercise({ type: "mc", question: "q", options: ["a", "b", "c"], answer: 9 })).toBeNull();
    expect(
      parseExercise({ type: "error-correction", prompt: "abc", corrections: [{ wrong: "zzz", right: "y" }] }),
    ).toBeNull();
  });

  it("keeps the Chinese meaning hint and tolerates its absence on reorder items", () => {
    const withZh = parseExercise({ type: "reorder", chunks: ["a", "b", "c"], meaningZh: "意思。" });
    expect(withZh?.type === "reorder" && withZh.meaningZh).toBe("意思。");
    const withoutZh = parseExercise({ type: "reorder", chunks: ["a", "b", "c"] });
    expect(withoutZh?.type === "reorder" && withoutZh.meaningZh).toBe("");
  });

  it("blanks fill-blank instructions that leak the expected word form", () => {
    const leakEn = parseExercise({ type: "fill-blank", prompt: "Trees ______ shade.", answers: ["x"], instruction: "Complete the sentence with the correct -ing form." });
    expect(leakEn?.type === "fill-blank" && leakEn.instruction).toBe("");
    const leakZh = parseExercise({ type: "fill-blank", prompt: "Trees ______ shade.", answers: ["x"], instruction: "用正確的-ing 形式完成句子。" });
    expect(leakZh?.type === "fill-blank" && leakZh.instruction).toBe("");
    const leakTense = parseExercise({ type: "fill-blank", prompt: "Trees ______ shade.", answers: ["x"], instruction: "Put each verb in the past tense." });
    expect(leakTense?.type === "fill-blank" && leakTense.instruction).toBe("");
    const benign = parseExercise({ type: "fill-blank", prompt: "Trees ______ shade.", answers: ["x"], instruction: "Complete each sentence with a word from the word bank." });
    expect(benign?.type === "fill-blank" && benign.instruction).toBe("Complete each sentence with a word from the word bank.");
  });

  it("rejects replies with too few usable exercises", () => {
    expect(parseFocusWorksheet(JSON.stringify({ notes, exercises: exercises.slice(0, 2) }), "grammar")).toBeNull();
  });

  it("shuffles deterministically and never returns the identity", () => {
    expect(shuffledOrder(4, "s")).toEqual(shuffledOrder(4, "s"));
    expect(shuffledOrder(3, "s")).not.toEqual([0, 1, 2]);
  });
});

describe("sentence worksheet persistence", () => {
  it("survives a JSON round-trip (store → DB → restore) and still builds both files", async () => {
    const first = parseFocusWorksheet(JSON.stringify({ notes, exercises }), "pragmatics")!;
    // Simulates what the DB stores/restores: JSONB stringify + parse.
    const restored = JSON.parse(JSON.stringify([first]));
    const again = parseFocusWorksheet(JSON.stringify({ notes: restored[0].notes, exercises: restored[0].exercises }), "pragmatics");
    expect(again).toEqual(first);
    const doc = buildSentenceWorksheetDocx({ sentence: "A path climbs.", docTitle: "T", language: "zh", focuses: restored, version: "key" });
    const buf = await Packer.toBuffer(doc);
    expect(buf.byteLength).toBeGreaterThan(2000);
  });
});

describe("sentence worksheet docx", () => {
  it("builds the student worksheet and the answer key in every language", async () => {
    const ws = parseFocusWorksheet(JSON.stringify({ notes, exercises }), "grammar")!;
    for (const language of ["en", "zh", "both"] as const) {
      for (const version of ["student", "key"] as const) {
        const doc = buildSentenceWorksheetDocx({ sentence: "A path climbs.", docTitle: "T", language, focuses: [ws], version });
        const buf = await Packer.toBuffer(doc);
        expect(buf.byteLength).toBeGreaterThan(2000);
      }
    }
  });
});
