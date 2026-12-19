type ActivityType =
  | "session_create"
  | "test_complete"
  | "quiz_complete"
  | "spelling_complete"
  | "spelling_battle_win"
  | "spelling_hot_streak"
  | "flashcard_review"
  | "mindmap_generate"
  | "adapted_text_generate"
  | "simplified_text_generate"
  | "sentence_analyze"
  | "targeted_practice_complete"
  | "glossary_add"
  | "grammar_analyze"
  | "grammar_quiz_complete"
  | "grammar_scramble_complete"
  | "grammar_workshop_complete"
  | "grammar_surgery_complete"
  | "grammar_roulette_complete"
  | "grammar_duel_complete"
  | "grammar_galaxy_complete"
  | "grammar_hot_streak"
  | "ai_tutor_question"
  | "visualization_generate"
  | "reading_text_generate"
  | "pre_reading_generate"
  | "collocations_generate"
  | "daily_word_complete"

interface ActivityDetails {
  cardsReviewed?: number
  wordCount?: number
  mode?: string
  difficulty?: string
  streak?: number
  /** Multiplayer spelling battle enrichment (omitted for solo). */
  multiplayer?: boolean
  opponentCount?: number
  rank?: number
  /** Grammar-game enrichment: which game emitted the event. */
  game?: string
  /** Word-of-the-Day enrichment: the learned word. */
  word?: string
}

interface LogActivityOptions {
  sessionId?: string
  score?: number
  accuracy?: number
  details?: ActivityDetails
}

export interface NewlyUnlockedAchievement {
  type: string
  milestone: number
  icon: string
  color: string
}

type AchievementUnlockCallback = (achievements: NewlyUnlockedAchievement[]) => void

let achievementCallback: AchievementUnlockCallback | null = null

export function setAchievementUnlockCallback(callback: AchievementUnlockCallback | null): void {
  achievementCallback = callback
}

export function logActivity(
  activityType: ActivityType,
  options: LogActivityOptions = {}
): void {
  fetch("/api/activity", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ activityType, ...options }),
  })
    .then(res => res.json())
    .then(data => {
      if (data.newlyUnlocked && data.newlyUnlocked.length > 0 && achievementCallback) {
        achievementCallback(data.newlyUnlocked as NewlyUnlockedAchievement[])
      }
    })
    .catch(() => {
      // Intentionally silent – leaderboard tracking must never break core UX
    })
}
