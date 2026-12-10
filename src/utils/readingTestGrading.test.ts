import { describe, expect, it } from "vitest";
import {
  normalizeReadingTestQuestions,
  scoreQuestion,
  isQuestionAnswered,
  setPartAnswer,
  proofreadingCandidates,
  clozeOpenCandidates,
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

describe("proofreading AI-accepted corrections", () => {
  const q = (aiAccepted?: Record<string, string>): ReadingTestQuestion => ({
    id: "p",
    type: "proofreading",
    ...base,
    structure: {
      lines: [
        { id: "1", text: "People reject it.", wrong: "reject" },
        { id: "2", text: "Fine line." },
      ],
      parts: [{ id: "1", answers: ["love"] }, { id: "2", answers: [PROOFREADING_TICK] }],
    },
    userAnswer: JSON.stringify({
      "1": "adore",
      "1@mark": "1:reject",
      "2": PROOFREADING_TICK,
    }),
    aiAccepted,
    points: 2,
  } as ReadingTestQuestion);

  it("lists only key-missing corrections whose underline was right", () => {
    expect(proofreadingCandidates(q()).map((c) => c.partId)).toEqual(["1"]);
    const wrongMark = q();
    wrongMark.userAnswer = JSON.stringify({ "1": "adore", "1@mark": "0:People", "2": PROOFREADING_TICK });
    expect(proofreadingCandidates(wrongMark)).toHaveLength(0);
  });

  it("scores an AI-accepted word only while the answer is unchanged", () => {
    expect(scoreQuestion(q()).earned).toBe(1);
    expect(scoreQuestion(q({ "1": "Adore" })).earned).toBe(2);
    expect(scoreQuestion(q({ "1": "like" })).earned).toBe(1);
    expect(proofreadingCandidates(q({ "1": "adore" }))).toHaveLength(0);
  });
});

describe("open cloze summary AI-accepted answers", () => {
  const q = (aiAccepted?: Record<string, string>): ReadingTestQuestion => ({
    id: "c",
    type: "cloze-summary-open",
    ...base,
    structure: {
      passage: "Youth find it {{1}} in school and feel {{2}} at work.",
      parts: [{ id: "1", answers: ["useful", "helpful"] }, { id: "2", answers: ["resentful"] }],
    },
    userAnswer: JSON.stringify({ "1": "beneficial", "2": "resentful" }),
    aiAccepted,
    points: 2,
  } as ReadingTestQuestion);

  it("lists only answers that missed the key, with the blank marked", () => {
    const c = clozeOpenCandidates(q());
    expect(c.map((x) => x.partId)).toEqual(["1"]);
    expect(c[0].sentence).toBe("Youth find it ____ in school and feel (ii) at work.");
  });

  it("scores an AI-accepted word only while the answer is unchanged", () => {
    expect(scoreQuestion(q()).earned).toBe(1);
    expect(scoreQuestion(q({ "1": "Beneficial" })).earned).toBe(2);
    expect(scoreQuestion(q({ "1": "valuable" })).earned).toBe(1);
    expect(clozeOpenCandidates(q({ "1": "beneficial" }))).toHaveLength(0);
  });
});

describe("sentence completion", () => {
  const raw = (extra: Record<string, unknown> = {}) => ({
    id: "s",
    type: "sentence-completion",
    ...base,
    structure: {
      passage: "Travel can help people avoid {{1}} towards others.",
      parts: [{ id: "1", answers: ["prejudice", "negative stereotypes"] }],
    },
    ...extra,
  });
  const answered = (value: string, aiAccepted?: Record<string, string>) =>
    ({ ...normalizeReadingTestQuestions([raw()])[0], userAnswer: JSON.stringify({ "1": value }), aiAccepted }) as ReadingTestQuestion;

  it("accepts a single-blank structure worth one point", () => {
    const [q] = normalizeReadingTestQuestions([raw()]);
    expect(q.points).toBe(1);
    expect(q.skillTested).toBe("detail");
  });

  it("drops a structure whose blank marker is missing", () => {
    expect(normalizeReadingTestQuestions([raw({ structure: { passage: "No blank.", parts: [{ id: "1", answers: ["x"] }] } })])).toHaveLength(0);
  });

  it("grades against the key and sends misses to the AI second opinion", () => {
    expect(scoreQuestion(answered("Prejudice.")).earned).toBe(1);
    const miss = answered("bias");
    expect(scoreQuestion(miss).earned).toBe(0);
    expect(clozeOpenCandidates(miss).map((c) => c.partId)).toEqual(["1"]);
    expect(clozeOpenCandidates(miss)[0].sentence).toBe("Travel can help people avoid ____ towards others.");
    expect(scoreQuestion(answered("bias", { "1": "bias" })).earned).toBe(1);
    expect(clozeOpenCandidates(answered("bias", { "1": "bias" }))).toHaveLength(0);
  });
});
