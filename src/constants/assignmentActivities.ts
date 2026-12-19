import { MIN_GAME_WORDS } from "@/utils/vocabulary"

export const ASSIGNMENT_ACTIVITIES = [
  "reading-test",
  "vocab-quiz",
  "spelling",
  "grammar-quiz",
  "grammar-game",
] as const

export type AssignmentActivity = (typeof ASSIGNMENT_ACTIVITIES)[number]

/** The six grammar games, in hub order (mirrors GrammarGames.tsx GAMES). */
export const GRAMMAR_GAME_IDS = [
  "roulette",
  "surgery",
  "workshop",
  "duel",
  "scramble",
  "galaxy",
] as const

export type GrammarGameId = (typeof GRAMMAR_GAME_IDS)[number]

/**
 * Common school subjects offered as suggestions in the assignment Subject
 * field (create + edit dialogs). Rendered through a <datalist> so the
 * teacher can still type a subject that isn't listed. `zh` is the
 * Chinese label shown next to the English one in the browser dropdown.
 */
export const COMMON_SUBJECTS: Array<{ en: string; zh: string }> = [
  { en: "English", zh: "英文" },
  { en: "Math", zh: "數學" },
  { en: "CES", zh: "公經社" },
  { en: "Geography", zh: "地理" },
  { en: "History", zh: "歷史" },
  { en: "Science", zh: "科學" },
  { en: "Biology", zh: "生物" },
  { en: "Chemistry", zh: "化學" },
  { en: "Physics", zh: "物理" },
  { en: "ICT", zh: "電腦" },
  { en: "Music", zh: "音樂" },
  { en: "RS", zh: "宗教" },
  { en: "Others", zh: "其他" },
]

/**
 * The session fields each activity's content lives in. All of them are
 * restore-only JSONB arrays that the sessions LIST endpoint strips to `[]`,
 * so callers must resolve the FULL session (history store `loadFull`)
 * before trusting a negative answer.
 */
export interface ActivityContentSnapshot {
  readingTest: unknown[]
  glossary: unknown[]
  grammarQuiz: unknown[]
  grammarGameQuestions: unknown[]
  grammarErrorChallenges: unknown[]
  grammarWorkshopChallenges: unknown[]
  grammarScrambleChallenges: unknown[]
  grammarGalaxyChallenges: unknown[]
}

/** Submission-shaped input: cached scores are NULL until the activity is completed. */
export interface AssignmentActivityState {
  testCompleted?: boolean | null
  vocabularyQuizScore?: number | null
  spellingGameBestScore?: number | null
  grammarQuizScore?: number | null
  grammarGameBestScore?: number | null
}

export function isAssignmentActivityDone(
  activity: AssignmentActivity,
  s: AssignmentActivityState,
): boolean {
  switch (activity) {
    case "reading-test":
      return !!s.testCompleted
    case "vocab-quiz":
      return s.vocabularyQuizScore != null
    case "spelling":
      return s.spellingGameBestScore != null
    case "grammar-quiz":
      return s.grammarQuizScore != null
    case "grammar-game":
      return s.grammarGameBestScore != null
  }
}

/** Keep only known activities, in canonical order, without duplicates. */
export function normalizeRequiredActivities(value: unknown): AssignmentActivity[] {
  if (!Array.isArray(value)) return []
  return ASSIGNMENT_ACTIVITIES.filter((a) => value.includes(a))
}

export function countRequiredDone(
  required: readonly AssignmentActivity[],
  s: AssignmentActivityState,
): number {
  return required.filter((a) => isAssignmentActivityDone(a, s)).length
}

/**
 * Client mirror of the server's SUBMISSION_COMPLETED_SQL rule
 * (lib/assignments.ts): a submission is complete when every required
 * activity is done — which the auto-submit stamp (submittedAt) records —
 * or, for legacy assignments with no required activities, at 100% progress.
 */
export function isSubmissionComplete(
  required: readonly AssignmentActivity[],
  s: { progress?: number | null; submittedAt?: string | null },
): boolean {
  if (required.length > 0) return s.submittedAt != null
  return (s.progress ?? 0) >= 100
}

/**
 * Whether an activity's content already exists in the given session
 * snapshot — i.e. the teacher generated it there before assigning:
 *
 * - reading-test → comprehension questions generated
 * - vocab-quiz   → glossary generated with at least MIN_GAME_WORDS words
 *                  (the solo quiz refuses to start below that)
 * - spelling     → glossary generated with at least MIN_GAME_WORDS words
 *                  (the solo game refuses to start below that)
 * - grammar-quiz → quiz questions generated (implies topics were analysed)
 * - grammar-game → ALL six games have their AI content cached. Roulette and
 *                  Duel share the MCQ pool (`grammarGameQuestions`), so five
 *                  caches cover six games.
 *
 * Pass a FULL session (history store `loadFull`): the lightweight list entry
 * carries empty arrays for every checked field, which would read as
 * "not generated" for every activity.
 */
export function isAssignmentActivityGenerated(
  activity: AssignmentActivity,
  s: ActivityContentSnapshot,
): boolean {
  switch (activity) {
    case "reading-test":
      return s.readingTest.length > 0
    case "vocab-quiz":
    case "spelling":
      // Both solo games gate on MIN_GAME_WORDS (VocabularyQuiz.tsx /
      // VocabularySpelling.tsx refuse to start below it).
      return s.glossary.length >= MIN_GAME_WORDS
    case "grammar-quiz":
      return s.grammarQuiz.length > 0
    case "grammar-game":
      return (
        s.grammarGameQuestions.length > 0 &&
        s.grammarErrorChallenges.length > 0 &&
        s.grammarWorkshopChallenges.length > 0 &&
        s.grammarScrambleChallenges.length > 0 &&
        s.grammarGalaxyChallenges.length > 0
      )
  }
}

/**
 * Which of the six grammar games are still missing their AI content in the
 * session snapshot (grammar-game only — the reminder dialog lists them).
 */
export function getMissingGrammarGames(
  s: ActivityContentSnapshot,
): GrammarGameId[] {
  const missing: GrammarGameId[] = []
  // One MCQ pool feeds both Roulette and Duel.
  if (s.grammarGameQuestions.length === 0) {
    missing.push("roulette", "duel")
  }
  if (s.grammarErrorChallenges.length === 0) missing.push("surgery")
  if (s.grammarWorkshopChallenges.length === 0) missing.push("workshop")
  if (s.grammarScrambleChallenges.length === 0) missing.push("scramble")
  if (s.grammarGalaxyChallenges.length === 0) missing.push("galaxy")
  return missing
}
