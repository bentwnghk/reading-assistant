export const ASSIGNMENT_ACTIVITIES = [
  "reading-test",
  "vocab-quiz",
  "spelling",
  "grammar-quiz",
  "grammar-game",
] as const

export type AssignmentActivity = (typeof ASSIGNMENT_ACTIVITIES)[number]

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
