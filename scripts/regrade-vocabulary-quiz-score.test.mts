import { describe, expect, it } from "vitest";
import { isQuizAnswerCorrect } from "@/utils/vocabulary";
import {
  planReviewRepair,
  regradeQuiz,
  type ReviewSessionCandidate,
} from "./regrade-vocabulary-quiz-score.mts";

/** A stored `type-blank` question as written by setVocabularyQuiz (vocabulary_quiz JSONB). */
function typed(word: string, userAnswer?: string) {
  return { id: "q1", type: "type-blank", question: "______", options: [], correctAnswer: word, wordRef: word, userAnswer };
}

/** A stored multiple-choice question (grading must stay exact). */
function mcq(correctAnswer: string, userAnswer?: string) {
  return { id: "q2", type: "fill-blank", question: "____ _ ____", options: [correctAnswer], correctAnswer, wordRef: correctAnswer, userAnswer };
}

describe("regradeQuiz", () => {
  it("flips typed answers that omit only the hint-shown first letters", () => {
    const result = regradeQuiz([typed("cat", "at"), mcq("Apple", "Apple")]);
    expect(result.total).toBe(2);
    expect(result.skipped).toBe(0);
    expect(result.strictScore).toBe(50);
    expect(result.lenientScore).toBe(100);
    expect(result.flips).toEqual([{ word: "cat", answer: "at" }]);
  });

  it("handles multi-word phrases with per-word omission", () => {
    const result = regradeQuiz([
      typed("ice cream", "ce ream"),
      typed("ice cream", "ice ream"),
      typed("ice cream", "ice creem"),
    ]);
    expect(result.strictScore).toBe(0);
    expect(result.lenientScore).toBe(67);
    expect(result.flips).toEqual([
      { word: "ice cream", answer: "ce ream" },
      { word: "ice cream", answer: "ice ream" },
    ]);
  });

  it("does not flip full answers, wrong spellings, missed questions or MCQ answers", () => {
    const result = regradeQuiz([
      typed("cat", "cat"),
      typed("cat", "a"),
      typed("cat", "atx"),
      typed("cat"),
      mcq("Apple", "Banana"),
    ]);
    expect(result.flips).toEqual([]);
    expect(result.strictScore).toBe(result.lenientScore);
  });

  it("skips malformed questions and still grades the rest", () => {
    const result = regradeQuiz([null, { type: "type-blank" }, typed("cat", "at")]);
    expect(result.skipped).toBe(2);
    expect(result.total).toBe(1);
    expect(result.lenientScore).toBe(100);
    expect(result.flips).toEqual([{ word: "cat", answer: "at" }]);
  });

  it("never disagrees with the app's own isQuizAnswerCorrect", () => {
    const questions = [
      typed("cat", "at"),
      typed("ice cream", "ce cream"),
      typed("dog", "dog"),
      mcq("Apple", "Apple"),
      mcq("Pear"),
    ];
    const result = regradeQuiz(questions);
    const viaApp = questions.filter((q) => {
      const graded = isQuizAnswerCorrect(
        { type: q.type, correctAnswer: q.correctAnswer } as Parameters<typeof isQuizAnswerCorrect>[0],
        typeof q.userAnswer === "string" ? q.userAnswer : undefined,
      );
      return graded;
    }).length;
    const lenientCorrect = Math.round((result.lenientScore / 100) * result.total);
    expect(lenientCorrect).toBe(viaApp);
  });

  it("keeps the typed answer in the flip report", () => {
    const result = regradeQuiz([typed("cat", "at")]);
    expect(result.flips).toEqual([{ word: "cat", answer: "at" }]);
  });
});

describe("planReviewRepair", () => {
  const attempt = {
    userId: "u1",
    completedAt: 1_000_000,
    questions: [
      { word: "cat", answer: "at", strictCorrect: false, lenientCorrect: true },
      { word: "dog", strictCorrect: true, lenientCorrect: true },
    ],
  };

  function candidate(overrides: Partial<ReviewSessionCandidate> = {}): ReviewSessionCandidate {
    return {
      id: "rs-1",
      completedAt: 1_000_000 + 2_000,
      totalWords: 2,
      correctCount: 1,
      accuracy: 50,
      words: ["cat", "dog"],
      flags: { cat: false, dog: true },
      ...overrides,
    };
  }

  it("matches by identical word set within the window and plans the repair", () => {
    const plan = planReviewRepair(attempt, [candidate()]);
    expect(plan).toEqual({
      reviewSessionId: "rs-1",
      userId: "u1",
      oldCorrectCount: 1,
      newCorrectCount: 2,
      oldAccuracy: 50,
      newAccuracy: 100,
      changedWords: [{ word: "cat", from: false, to: true }],
      totalWords: 2,
    });
  });

  it("picks the candidate closest to the attempt's completion time", () => {
    const near = candidate({ id: "rs-near", completedAt: 1_000_000 + 1_000 });
    const far = candidate({ id: "rs-far", completedAt: 1_000_000 + 9 * 60_000 });
    expect(planReviewRepair(attempt, [far, near])?.reviewSessionId).toBe("rs-near");
  });

  it("rejects candidates outside the window or with a different word set", () => {
    expect(planReviewRepair(attempt, [candidate({ completedAt: 1_000_000 + 11 * 60_000 })])).toBeNull();
    expect(planReviewRepair(attempt, [candidate({ words: ["cat", "fox"] })])).toBeNull();
    expect(planReviewRepair(attempt, [candidate({ completedAt: 1_000_000 - 60_000 })])).toBeNull();
  });

  it("rejects attempts without a completion timestamp or with duplicate words", () => {
    expect(planReviewRepair({ ...attempt, completedAt: 0 }, [candidate()])).toBeNull();
    expect(
      planReviewRepair(
        { ...attempt, questions: [{ ...attempt.questions[0] }, { ...attempt.questions[0] }] },
        [candidate()],
      ),
    ).toBeNull();
  });

  it("plans an empty word change when only counts drift", () => {
    const plan = planReviewRepair(attempt, [candidate({ correctCount: 2, accuracy: 100, flags: { cat: true, dog: true } })]);
    expect(plan?.changedWords).toEqual([]);
    expect(plan?.newCorrectCount).toBe(2);
  });
});
