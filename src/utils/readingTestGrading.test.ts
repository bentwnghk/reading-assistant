import { describe, expect, it } from "vitest";
import {
  normalizeReadingTestQuestions,
  scoreQuestion,
  isQuestionAnswered,
  setPartAnswer,
  PROOFREADING_TICK,
} from "./readingTestGrading";

const base = { skillTested: "detail", difficultyLevel: "advanced", question: "Q" };

function cloze(extra: Record<string, unknown> = {}) {
  return {
    id: "q1",
    type: "cloze-summary",
    ...base,
    structure: {
      passage: "A {{1}} and a {{2}}.",
      parts: [
        { id: "1", answers: ["culture"] },
        { id: "2", answers: ["switch", "shift"] },
      ],
    },
    ...extra,
  };
}

describe("normalizeReadingTestQuestions", () => {
  it("derives points and correctAnswer from parts", () => {
    const [q] = normalizeReadingTestQuestions([cloze({ points: 99 })]);
    expect(q.points).toBe(2);
    expect(JSON.parse(q.correctAnswer)).toEqual({ "1": "culture", "2": "switch" });
  });

  it("drops cloze questions whose markers do not match the parts", () => {
    const bad = cloze();
    (bad.structure as { passage: string }).passage = "A {{1}} only.";
    expect(normalizeReadingTestQuestions([bad])).toHaveLength(0);
  });

  it("keeps single-answer questions untouched", () => {
    const mc = { id: "m", type: "multiple-choice", ...base, correctAnswer: "A", points: 1 };
    expect(normalizeReadingTestQuestions([mc])).toHaveLength(1);
  });

  it("validates matching: answer must be an unused choice letter", () => {
    const m = (a2: string) => ({
      id: "m",
      type: "matching",
      ...base,
      structure: {
        prompts: [{ id: "1", text: "X" }, { id: "2", text: "Y" }],
        choices: [{ id: "A", text: "a" }, { id: "B", text: "b" }, { id: "C", text: "c" }],
        parts: [{ id: "1", answers: ["a"] }, { id: "2", answers: [a2] }],
      },
    });
    expect(normalizeReadingTestQuestions([m("B")])).toHaveLength(1);
    expect(normalizeReadingTestQuestions([m("A")])).toHaveLength(0);
    expect(normalizeReadingTestQuestions([m("Z")])).toHaveLength(0);
  });

  it("proofreading: ticks the lines without a mistake and requires one", () => {
    const p = {
      id: "p",
      type: "proofreading",
      ...base,
      structure: {
        lines: [
          { id: "1", text: "People reject it.", wrong: "reject" },
          { id: "2", text: "Fine line." },
        ],
        parts: [{ id: "1", answers: ["love"] }, { id: "2", answers: ["whatever"] }],
      },
    };
    const [q] = normalizeReadingTestQuestions([p]);
    expect(q.structure?.parts[1].answers).toEqual([PROOFREADING_TICK]);
    const none = JSON.parse(JSON.stringify(p));
    none.structure.lines[0].wrong = undefined;
    expect(normalizeReadingTestQuestions([none])).toHaveLength(0);
  });
});

describe("scoreQuestion for multi-part", () => {
  it("awards one point per correct part, accepting alternatives and ignoring case/punctuation", () => {
    const [q] = normalizeReadingTestQuestions([cloze()]);
    let answer = setPartAnswer(undefined, "1", " Culture. ");
    answer = setPartAnswer(answer, "2", "shift");
    expect(scoreQuestion({ ...q, userAnswer: answer })).toEqual({ earned: 2, total: 2, correct: true });
    expect(scoreQuestion({ ...q, userAnswer: setPartAnswer(undefined, "1", "culture") })).toEqual({
      earned: 1,
      total: 2,
      correct: false,
    });
    expect(scoreQuestion(q)).toEqual({ earned: 0, total: 2, correct: false });
  });

  it("requires every part for isQuestionAnswered", () => {
    const [q] = normalizeReadingTestQuestions([cloze()]);
    expect(isQuestionAnswered({ ...q, userAnswer: setPartAnswer(undefined, "1", "x") })).toBe(false);
    expect(isQuestionAnswered({ ...q, userAnswer: setPartAnswer(setPartAnswer(undefined, "1", "x"), "2", "y") })).toBe(true);
  });
});
