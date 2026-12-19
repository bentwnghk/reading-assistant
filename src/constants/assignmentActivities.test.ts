import { describe, it, expect } from "vitest";
import {
  isAssignmentActivityGenerated,
  getMissingGrammarGames,
  type ActivityContentSnapshot,
} from "./assignmentActivities";
import { MIN_GAME_WORDS } from "@/utils/vocabulary";

// The generated-content gate for the create-assignment "Required activities"
// checkboxes: a required activity whose content was never generated in the
// source session opens a reminder dialog before the teacher can tick it.
// The checks read the JSONB content arrays — every one of which the sessions
// LIST endpoint strips to [], so a lightweight entry must read as
// "not generated" for every activity (the caller resolves loadFull first).

const EMPTY: ActivityContentSnapshot = {
  readingTest: [],
  glossary: [],
  grammarQuiz: [],
  grammarGameQuestions: [],
  grammarErrorChallenges: [],
  grammarWorkshopChallenges: [],
  grammarScrambleChallenges: [],
  grammarGalaxyChallenges: [],
};

function withOverrides(
  overrides: Partial<ActivityContentSnapshot>,
): ActivityContentSnapshot {
  return { ...EMPTY, ...overrides };
}

describe("isAssignmentActivityGenerated", () => {
  it("reads a stripped lightweight session as not generated for every activity", () => {
    for (const activity of [
      "reading-test",
      "vocab-quiz",
      "spelling",
      "grammar-quiz",
      "grammar-game",
    ] as const) {
      expect(isAssignmentActivityGenerated(activity, EMPTY)).toBe(false);
    }
  });

  it("reading-test needs comprehension questions", () => {
    expect(
      isAssignmentActivityGenerated(
        "reading-test",
        withOverrides({ readingTest: [{ id: "q1" }] }),
      ),
    ).toBe(true);
  });

  it("vocab-quiz needs MIN_GAME_WORDS glossary words (the solo quiz refuses fewer)", () => {
    const few = Array.from(
      { length: MIN_GAME_WORDS - 1 },
      (_, i) => ({ word: `w${i}` }),
    );
    const enough = Array.from(
      { length: MIN_GAME_WORDS },
      (_, i) => ({ word: `w${i}` }),
    );
    expect(
      isAssignmentActivityGenerated(
        "vocab-quiz",
        withOverrides({ glossary: few }),
      ),
    ).toBe(false);
    expect(
      isAssignmentActivityGenerated(
        "vocab-quiz",
        withOverrides({ glossary: enough }),
      ),
    ).toBe(true);
  });

  it("spelling needs MIN_GAME_WORDS glossary words (the solo game refuses fewer)", () => {
    const few = Array.from(
      { length: MIN_GAME_WORDS - 1 },
      (_, i) => ({ word: `w${i}` }),
    );
    const enough = Array.from(
      { length: MIN_GAME_WORDS },
      (_, i) => ({ word: `w${i}` }),
    );
    expect(
      isAssignmentActivityGenerated("spelling", withOverrides({ glossary: few })),
    ).toBe(false);
    expect(
      isAssignmentActivityGenerated(
        "spelling",
        withOverrides({ glossary: enough }),
      ),
    ).toBe(true);
  });

  it("grammar-quiz needs quiz questions", () => {
    expect(
      isAssignmentActivityGenerated(
        "grammar-quiz",
        withOverrides({ grammarQuiz: [{ id: "gq1" }] }),
      ),
    ).toBe(true);
  });

  it("grammar-game needs ALL six games: one cache per missing game fails the whole activity", () => {
    const allCaches = withOverrides({
      grammarGameQuestions: [{ topicId: "t1" }], // Roulette + Duel share this
      grammarErrorChallenges: [{ topicId: "t1" }],
      grammarWorkshopChallenges: [{ topicId: "t1" }],
      grammarScrambleChallenges: [{ topicId: "t1" }],
      grammarGalaxyChallenges: [{ topicId: "t1" }],
    });
    expect(isAssignmentActivityGenerated("grammar-game", allCaches)).toBe(true);

    for (const missing of [
      "grammarGameQuestions",
      "grammarErrorChallenges",
      "grammarWorkshopChallenges",
      "grammarScrambleChallenges",
      "grammarGalaxyChallenges",
    ] as const) {
      const caches = { ...allCaches, [missing]: [] };
      expect(isAssignmentActivityGenerated("grammar-game", caches)).toBe(false);
    }
  });
});

describe("getMissingGrammarGames", () => {
  it("lists all six games when nothing was generated", () => {
    expect(getMissingGrammarGames(EMPTY)).toEqual([
      "roulette",
      "duel",
      "surgery",
      "workshop",
      "scramble",
      "galaxy",
    ]);
  });

  it("reports Roulette AND Duel from the one shared MCQ pool", () => {
    const onlyShared = withOverrides({
      grammarGameQuestions: [{ topicId: "t1" }],
    });
    expect(getMissingGrammarGames(onlyShared)).toEqual([
      "surgery",
      "workshop",
      "scramble",
      "galaxy",
    ]);
  });

  it("returns nothing once every cache is filled", () => {
    const all = withOverrides({
      grammarGameQuestions: [{ topicId: "t1" }],
      grammarErrorChallenges: [{ topicId: "t1" }],
      grammarWorkshopChallenges: [{ topicId: "t1" }],
      grammarScrambleChallenges: [{ topicId: "t1" }],
      grammarGalaxyChallenges: [{ topicId: "t1" }],
    });
    expect(getMissingGrammarGames(all)).toEqual([]);
  });
});
