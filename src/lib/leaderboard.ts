import { getClient, getPool } from "./db"
import { getWeekStart, getReadingStreak } from "./activity"
import { COUNTED_VOCABULARY_SQL } from "./vocabulary"

// ─── Public types ─────────────────────────────────────────────────────────────

export type LeaderboardScope = "class" | "school" | "global"
export type LeaderboardPeriod = "weekly" | "all-time"
export type SortColumn =
  | "weekly_score"
  | "reading_streak_days"
  | "avg_test_score"
  | "avg_quiz_score"
  | "avg_spelling_score"
  | "avg_grammar_quiz_score"
  | "avg_grammar_game_score"
  | "total_vocabulary_words"
  | "improvement_score"
  | "total_flashcard_reviews"

// All-time sort columns: drops improvement_score (week-over-week only) and
// weekly_score/reading_streak_days in favour of all_time_score/longest_streak_days,
// adds total_sessions. The sortBy string is interpolated into ORDER BY, so this
// union must stay closed and match the column names exactly.
export type AllTimeSortColumn =
  | "all_time_score"
  | "longest_streak_days"
  | "total_sessions"
  | "avg_test_score"
  | "avg_quiz_score"
  | "avg_spelling_score"
  | "avg_grammar_quiz_score"
  | "avg_grammar_game_score"
  | "total_vocabulary_words"
  | "total_flashcard_reviews"

export interface LeaderboardEntry {
  rank: number
  userId: string
  userName: string
  userImage?: string | null
  /** First class (legacy compat) */
  classId?: string | null
  className?: string | null
  /** All classes of the user (multi-class capable) */
  classIds?: string[]
  classNames?: string[]
  schoolId?: string | null
  schoolName?: string | null
  weeklyScore: number
  streakDays: number
  avgTestScore: number
  avgQuizScore: number
  avgSpellingScore: number
  avgGrammarQuizScore: number
  avgGrammarGameScore: number
  flashcardReviews: number
  totalVocabWords: number
  totalSessions: number
  testsCompleted: number
  quizzesCompleted: number
  improvementScore: number
  priorWeekRank?: number | null
}

export interface LeaderboardResponse {
  rankings: LeaderboardEntry[]
  currentUserRank: LeaderboardEntry | null
  weekStartDate: string
  weekEndDate: string
  scope: LeaderboardScope
  period: "weekly"
}

export interface AllTimeLeaderboardEntry {
  rank: number
  userId: string
  userName: string
  userImage?: string | null
  /** First class (legacy compat) */
  classId?: string | null
  className?: string | null
  /** All classes of the user (multi-class capable) */
  classIds?: string[]
  classNames?: string[]
  schoolId?: string | null
  schoolName?: string | null
  allTimeScore: number
  longestStreak: number
  avgTestScore: number
  avgQuizScore: number
  avgSpellingScore: number
  avgGrammarQuizScore: number
  avgGrammarGameScore: number
  flashcardReviews: number
  totalVocabWords: number
  totalSessions: number
  testsCompleted: number
  quizzesCompleted: number
}

export interface AllTimeLeaderboardResponse {
  rankings: AllTimeLeaderboardEntry[]
  currentUserRank: AllTimeLeaderboardEntry | null
  scope: LeaderboardScope
  period: "all-time"
}

export interface PersonalStats {
  currentWeek: WeeklyStatsRow | null
  priorWeek: WeeklyStatsRow | null
  allTime: {
    totalSessions: number
    longestStreak: number
    totalVocabWords: number
    avgAllTimeQuizScore: number
    avgAllTimeTestScore: number
    avgAllTimeGrammarQuizScore: number
    avgAllTimeGrammarGameScore: number
    avgAllTimeGrammarGameAccuracy: number
    avgAllTimeSpellingScore: number
    avgAllTimeSpellingAccuracy: number
    totalFlashcardReviews: number
  }
  rankInClass: number | null
  rankInSchool: number | null
  rankGlobal: number | null
  /** Per-class weekly ranks (multi-class capable); empty when no membership */
  classRanks: Array<{ classId: string; className: string; rank: number }>
}

interface WeeklyStatsRow {
  userId: string
  weekStartDate: string
  totalSessions: number
  readingStreakDays: number
  avgTestScore: number
  totalFlashcardReviews: number
  avgQuizScore: number
  avgSpellingScore: number
  avgSpellingAccuracy: number
  avgGrammarQuizScore: number
  avgGrammarGameScore: number
  avgGrammarGameAccuracy: number
  totalVocabularyWords: number
  testsCompleted: number
  quizzesCompleted: number
  spellingGamesCompleted: number
  grammarQuizzesCompleted: number
  grammarGamesCompleted: number
  weeklyScore: number
  improvementScore: number
}

// ─── Composite score formula ──────────────────────────────────────────────────
// Weights are deliberately generous to reward vocab growth and sustained reading
// over one-off high scores.
//
// Weekly Score =
//   streakDays × 10 +
//   avgTestScore × 1.0 +
//   avgQuizScore × 1.0 +
//   avgSpellingScore × 0.5 +
//   avgGrammarQuizScore × 1.0 +
//   avgGrammarGameScore × 0.5 +
//   flashcardReviews × 5 +
//   totalVocabWords × 1 +
//   max(0, improvementBonus)    ← up to +20% of base score
//
function calcWeeklyScore(
  streakDays: number,
  avgTestScore: number,
  avgQuizScore: number,
  avgSpellingScore: number,
  avgGrammarQuizScore: number,
  avgGrammarGameScore: number,
  flashcardReviews: number,
  totalVocabWords: number,
  priorWeekScore: number
): number {
  const base =
    streakDays * 10 +
    avgTestScore * 1.0 +
    avgQuizScore * 1.0 +
    avgSpellingScore * 0.5 +
    avgGrammarQuizScore * 1.0 +
    avgGrammarGameScore * 0.5 +
    flashcardReviews * 5 +
    totalVocabWords * 1

  const improvementBonus = priorWeekScore > 0
    ? Math.max(0, (base - priorWeekScore) * 0.2)
    : 0

  return Math.round(base + improvementBonus)
}

// ─── Upsert weekly stats for one user ─────────────────────────────────────────
export async function refreshWeeklyStatsForUser(
  userId: string,
  weekStart: Date = getWeekStart()
): Promise<WeeklyStatsRow> {
  const client = await getClient()

  try {
    const weekEnd = new Date(weekStart)
    weekEnd.setDate(weekEnd.getDate() + 7)

    // Count distinct active days this week
    const streakDays = await getReadingStreak(userId, weekEnd)

    // Aggregate scores from activity_logs
    const aggResult = await client.query(
      `SELECT
         COUNT(DISTINCT CASE WHEN activity_type = 'session_create' THEN session_id END) AS total_sessions,
         COUNT(CASE WHEN activity_type = 'test_complete' THEN 1 END)    AS tests_completed,
         AVG(CASE WHEN activity_type = 'test_complete' THEN score END)  AS avg_test_score,
         COUNT(CASE WHEN activity_type = 'quiz_complete' THEN 1 END)    AS quizzes_completed,
         AVG(CASE WHEN activity_type = 'quiz_complete' THEN score END)  AS avg_quiz_score,
         COUNT(CASE WHEN activity_type = 'spelling_complete' THEN 1 END) AS spelling_games,
          AVG(CASE WHEN activity_type = 'spelling_complete' THEN score END) AS avg_spelling_score,
          AVG(CASE WHEN activity_type = 'spelling_complete' THEN accuracy END) AS avg_spelling_accuracy,
          COUNT(CASE WHEN activity_type = 'grammar_quiz_complete' THEN 1 END) AS grammar_quizzes,
          AVG(CASE WHEN activity_type = 'grammar_quiz_complete' THEN score END) AS avg_grammar_quiz_score,
          COUNT(CASE WHEN activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete') THEN 1 END) AS grammar_games,
           AVG(CASE WHEN activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete') THEN score END) AS avg_grammar_game_score,
           AVG(CASE WHEN activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete') THEN accuracy END) AS avg_grammar_game_accuracy,
          COALESCE(SUM(CASE WHEN activity_type = 'flashcard_review'
                           THEN (details->>'cardsReviewed')::int
                           ELSE 0 END), 0) AS total_flashcard_reviews
       FROM activity_logs
       WHERE user_id = $1
         AND created_at >= $2
         AND created_at < $3`,
      [userId, weekStart, weekEnd]
    )

    const agg = aggResult.rows[0]

    // Vocabulary = the learner's whole visible word bank (words + phrases,
    // from reading, self-added, shared). One definition everywhere: the
    // weekly/all-time leaderboards, My Stats and the dashboards all read
    // user_vocabulary, so the figures agree. Phrases live in the bank too
    // (glossary sync + collocations), which is why the old glossary-array sum
    // over this week's sessions could not be used.
    // Predicate: COUNTED_VOCABULARY_SQL (lib/vocabulary.ts).
    const vocabResult = await client.query(
      `SELECT COUNT(*)::int AS total_vocab
       FROM user_vocabulary
       WHERE user_id = $1 AND ${COUNTED_VOCABULARY_SQL}`,
      [userId]
    )

    const totalVocabWords = parseInt(vocabResult.rows[0]?.total_vocab ?? "0") || 0
    const totalSessions   = parseInt(agg.total_sessions ?? "0") || 0
    const testsCompleted  = parseInt(agg.tests_completed ?? "0") || 0
    const avgTestScore    = parseFloat(agg.avg_test_score ?? "0") || 0
    const quizzesCompleted = parseInt(agg.quizzes_completed ?? "0") || 0
    const avgQuizScore    = parseFloat(agg.avg_quiz_score ?? "0") || 0
    const spellingGamesCompleted = parseInt(agg.spelling_games ?? "0") || 0
    const avgSpellingScore = parseFloat(agg.avg_spelling_score ?? "0") || 0
    const avgSpellingAccuracy = parseFloat(agg.avg_spelling_accuracy ?? "0") || 0
    const grammarQuizzesCompleted = parseInt(agg.grammar_quizzes ?? "0") || 0
    const avgGrammarQuizScore = parseFloat(agg.avg_grammar_quiz_score ?? "0") || 0
    const grammarGamesCompleted = parseInt(agg.grammar_games ?? "0") || 0
    const avgGrammarGameScore = parseFloat(agg.avg_grammar_game_score ?? "0") || 0
    const avgGrammarGameAccuracy = parseFloat(agg.avg_grammar_game_accuracy ?? "0") || 0
    const totalFlashcardReviews = parseInt(agg.total_flashcard_reviews ?? "0") || 0

    // Get prior week's score for improvement bonus
    const priorWeekStart = new Date(weekStart)
    priorWeekStart.setDate(priorWeekStart.getDate() - 7)

    const priorResult = await client.query(
      `SELECT weekly_score FROM weekly_stats
       WHERE user_id = $1 AND week_start_date = $2`,
      [userId, priorWeekStart.toISOString().slice(0, 10)]
    )
    const priorWeekScore = parseFloat(priorResult.rows[0]?.weekly_score ?? "0") || 0

    const weeklyScore = calcWeeklyScore(
      streakDays,
      avgTestScore,
      avgQuizScore,
      avgSpellingScore,
      avgGrammarQuizScore,
      avgGrammarGameScore,
      totalFlashcardReviews,
      totalVocabWords,
      priorWeekScore
    )

    const improvementScore = Math.round(weeklyScore - priorWeekScore)

    // Upsert
    await client.query(
      `INSERT INTO weekly_stats (
         user_id, week_start_date,
         total_sessions, reading_streak_days,
         avg_test_score, total_flashcard_reviews,
         avg_quiz_score, avg_spelling_score, avg_spelling_accuracy, avg_grammar_quiz_score, avg_grammar_game_score, avg_grammar_game_accuracy,
         total_vocabulary_words,
         tests_completed, quizzes_completed, spelling_games_completed, grammar_quizzes_completed, grammar_games_completed,
         weekly_score, improvement_score
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20)
       ON CONFLICT (user_id, week_start_date)
       DO UPDATE SET
         total_sessions            = EXCLUDED.total_sessions,
         reading_streak_days       = EXCLUDED.reading_streak_days,
         avg_test_score            = EXCLUDED.avg_test_score,
         total_flashcard_reviews   = EXCLUDED.total_flashcard_reviews,
         avg_quiz_score            = EXCLUDED.avg_quiz_score,
         avg_spelling_score        = EXCLUDED.avg_spelling_score,
         avg_spelling_accuracy     = EXCLUDED.avg_spelling_accuracy,
         avg_grammar_quiz_score    = EXCLUDED.avg_grammar_quiz_score,
         avg_grammar_game_score    = EXCLUDED.avg_grammar_game_score,
         avg_grammar_game_accuracy = EXCLUDED.avg_grammar_game_accuracy,
         total_vocabulary_words    = EXCLUDED.total_vocabulary_words,
         tests_completed           = EXCLUDED.tests_completed,
         quizzes_completed         = EXCLUDED.quizzes_completed,
         spelling_games_completed  = EXCLUDED.spelling_games_completed,
         grammar_quizzes_completed = EXCLUDED.grammar_quizzes_completed,
         grammar_games_completed   = EXCLUDED.grammar_games_completed,
         weekly_score              = EXCLUDED.weekly_score,
         improvement_score         = EXCLUDED.improvement_score,
         updated_at                = NOW()`,
      [
        userId,
        weekStart.toISOString().slice(0, 10),
        totalSessions,
        streakDays,
        avgTestScore,
        totalFlashcardReviews,
        avgQuizScore,
        avgSpellingScore,
        avgSpellingAccuracy,
        avgGrammarQuizScore,
        avgGrammarGameScore,
        avgGrammarGameAccuracy,
        totalVocabWords,
        testsCompleted,
        quizzesCompleted,
        spellingGamesCompleted,
        grammarQuizzesCompleted,
        grammarGamesCompleted,
        weeklyScore,
        improvementScore,
      ]
    )

    return {
      userId,
      weekStartDate: weekStart.toISOString().slice(0, 10),
      totalSessions,
      readingStreakDays: streakDays,
      avgTestScore,
      totalFlashcardReviews,
      avgQuizScore,
      avgSpellingScore,
      avgSpellingAccuracy,
      avgGrammarQuizScore,
      avgGrammarGameScore,
      avgGrammarGameAccuracy,
      totalVocabularyWords: totalVocabWords,
      testsCompleted,
      quizzesCompleted,
      spellingGamesCompleted,
      grammarQuizzesCompleted,
      grammarGamesCompleted,
      weeklyScore,
      improvementScore,
    }
  } finally {
    client.release()
  }
}

// ─── Get leaderboard ──────────────────────────────────────────────────────────

// Aggregates the user's class memberships into arrays without row fan-out.
// Class names are decorated for display as "Form/Grade · Subject · Class Name".
// `statsAlias` is the weekly_stats/all_time_stats alias in the outer query.
const CLASS_DISPLAY_LATERAL = (statsAlias: string) => `
  LEFT JOIN LATERAL (
    SELECT
      COALESCE(json_agg(c.id ORDER BY cm2.joined_at, cm2.class_id), '[]'::json) AS class_ids,
      COALESCE(json_agg(
        concat_ws(' · ', g.name, sub.name, c.name) ORDER BY cm2.joined_at, cm2.class_id
      ), '[]'::json) AS class_names
    FROM class_members cm2
    JOIN classes c ON c.id = cm2.class_id
    LEFT JOIN subjects sub ON sub.id = c.subject_id
    LEFT JOIN grades g ON g.id = c.grade_id
    WHERE cm2.student_id = ${statsAlias}.user_id
  ) m ON TRUE`

const CLASS_DISPLAY_SELECT = `
  m.class_ids->>0  AS class_id,
  m.class_names->>0 AS class_name,
  m.class_ids      AS class_ids,
  m.class_names    AS class_names`

export async function getLeaderboard(
  requestingUserId: string,
  options: {
    scope: LeaderboardScope
    classId?: string
    classIds?: string[]
    schoolId?: string
    weekStart?: Date
    sortBy?: SortColumn
    limit?: number
  }
): Promise<LeaderboardResponse> {
  const client = await getClient()

  const weekStart = options.weekStart ?? getWeekStart()
  const weekEnd   = new Date(weekStart)
  weekEnd.setDate(weekEnd.getDate() + 7)
  const sortBy  = options.sortBy ?? "weekly_score"
  const limit   = Math.min(options.limit ?? 50, 200)

  const effectiveClassIds = options.classIds?.length ? options.classIds : (options.classId ? [options.classId] : [])

  try {
    if (options.scope === "class" && effectiveClassIds.length === 0) {
      return {
        rankings: [],
        currentUserRank: null,
        weekStartDate: weekStart.toISOString().slice(0, 10),
        weekEndDate:   new Date(weekEnd.getTime() - 1).toISOString().slice(0, 10),
        scope: "class",
        period: "weekly",
      }
    }

    let scopeWhere  = ""
    const params: unknown[] = [weekStart.toISOString().slice(0, 10), limit]

    if (options.scope === "class" && effectiveClassIds.length > 0) {
      // EXISTS (no join) — immune to multi-class membership fan-out.
      scopeWhere = `AND EXISTS (
        SELECT 1 FROM class_members cm
        WHERE cm.student_id = ws.user_id AND cm.class_id = ANY($3)
      )`
      params.push(effectiveClassIds)
    } else if (options.scope === "school" && options.schoolId) {
      scopeWhere = `AND EXISTS (
        SELECT 1 FROM users su
        JOIN user_roles ur ON ur.user_id = su.id AND ur.role = 'student'
        WHERE su.id = ws.user_id AND su.school_id = $3
      )`
      params.push(options.schoolId)
    } else if (options.scope === "global") {
      // global: restrict to students only
      scopeWhere = `AND EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = ws.user_id AND ur.role = 'student'
      )`
    }

    const sql = `
      SELECT
        ws.*,
        u.name            AS user_name,
        u.image           AS user_image,
        ${CLASS_DISPLAY_SELECT},
        u.school_id       AS school_id,
        s.name            AS school_name,
        RANK() OVER (ORDER BY ws.${sortBy} DESC NULLS LAST) AS rank
      FROM weekly_stats ws
      JOIN users u ON u.id = ws.user_id
      ${CLASS_DISPLAY_LATERAL("ws")}
      LEFT JOIN schools s ON s.id = u.school_id
      WHERE ws.week_start_date = $1
        AND COALESCE(u.banned, FALSE) = FALSE
        ${scopeWhere}
      ORDER BY ws.${sortBy} DESC NULLS LAST
      LIMIT $2`

    const result = await client.query(sql, params)

    // Prior-week ranks for delta display.
    // Build a fresh join/where with $2 (not $3) because this query only needs
    // [weekDate, scopeId] — it has no LIMIT param like the main query.
    const priorWeekStart = new Date(weekStart)
    priorWeekStart.setDate(priorWeekStart.getDate() - 7)

    let priorScopeWhere = ""
    const priorParams: unknown[] = [priorWeekStart.toISOString().slice(0, 10)]

    if (options.scope === "class" && effectiveClassIds.length > 0) {
      priorScopeWhere = `AND EXISTS (
        SELECT 1 FROM class_members cm
        WHERE cm.student_id = ws.user_id AND cm.class_id = ANY($2)
      )`
      priorParams.push(effectiveClassIds)
    } else if (options.scope === "school" && options.schoolId) {
      priorScopeWhere = `AND EXISTS (
        SELECT 1 FROM users su
        JOIN user_roles ur ON ur.user_id = su.id AND ur.role = 'student'
        WHERE su.id = ws.user_id AND su.school_id = $2
      )`
      priorParams.push(options.schoolId)
    } else if (options.scope === "global") {
      priorScopeWhere = `AND EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = ws.user_id AND ur.role = 'student'
      )`
    }

    const priorSql = `
      SELECT ws.user_id,
              RANK() OVER (ORDER BY ws.${sortBy} DESC NULLS LAST) AS prior_rank
      FROM weekly_stats ws
      WHERE ws.week_start_date = $1
        ${priorScopeWhere}`

    const priorResult = await client.query(priorSql, priorParams)
    const priorRankMap = new Map<string, number>(
      priorResult.rows.map(r => [r.user_id, parseInt(r.prior_rank)])
    )

    const mapRow = (row: Record<string, unknown>, rank: number): LeaderboardEntry => ({
      rank,
      userId:             row.user_id as string,
      userName:           (row.user_name as string) ?? "Unknown",
      userImage:          row.user_image as string | null,
      classId:            row.class_id as string | null,
      className:          row.class_name as string | null,
      classIds:           (row.class_ids as string[]) || [],
      classNames:         (row.class_names as string[]) || [],
      schoolId:           row.school_id as string | null,
      schoolName:         row.school_name as string | null,
      weeklyScore:        Math.round(parseFloat(row.weekly_score as string) || 0),
      streakDays:         parseInt(row.reading_streak_days as string) || 0,
      avgTestScore:       Math.round(parseFloat(row.avg_test_score as string) || 0),
      avgQuizScore:       Math.round(parseFloat(row.avg_quiz_score as string) || 0),
      avgSpellingScore:   Math.round(parseFloat(row.avg_spelling_score as string) || 0),
      avgGrammarQuizScore: Math.round(parseFloat(row.avg_grammar_quiz_score as string) || 0),
      avgGrammarGameScore: Math.round(parseFloat(row.avg_grammar_game_score as string) || 0),
      flashcardReviews:   parseInt(row.total_flashcard_reviews as string) || 0,
      totalVocabWords:    parseInt(row.total_vocabulary_words as string) || 0,
      totalSessions:      parseInt(row.total_sessions as string) || 0,
      testsCompleted:     parseInt(row.tests_completed as string) || 0,
      quizzesCompleted:   parseInt(row.quizzes_completed as string) || 0,
      improvementScore:   Math.round(parseFloat(row.improvement_score as string) || 0),
      priorWeekRank:      priorRankMap.get(row.user_id as string) ?? null,
    })

    const rankings: LeaderboardEntry[] = result.rows.map((row, i) =>
      mapRow(row, i + 1)
    )

    // Find current user entry (may not be in top N)
    let currentUserRank: LeaderboardEntry | null =
      rankings.find(r => r.userId === requestingUserId) ?? null

    if (!currentUserRank) {
      let userScopeWhere      = ""
      let userSubScopeWhere   = ""
      const userParams: unknown[] = [weekStart.toISOString().slice(0, 10), requestingUserId]

      if (options.scope === "class" && effectiveClassIds.length > 0) {
        userScopeWhere    = `AND EXISTS (
          SELECT 1 FROM class_members cm
          WHERE cm.student_id = ws.user_id AND cm.class_id = ANY($3)
        )`
        userSubScopeWhere = `AND EXISTS (
          SELECT 1 FROM class_members cm3
          WHERE cm3.student_id = ws2.user_id AND cm3.class_id = ANY($3)
        )`
        userParams.push(effectiveClassIds)
      } else if (options.scope === "school" && options.schoolId) {
        userScopeWhere    = `AND EXISTS (
          SELECT 1 FROM users su
          JOIN user_roles ur ON ur.user_id = su.id AND ur.role = 'student'
          WHERE su.id = ws.user_id AND su.school_id = $3
        )`
        userSubScopeWhere = `AND EXISTS (
          SELECT 1 FROM users su2
          JOIN user_roles ur2 ON ur2.user_id = su2.id AND ur2.role = 'student'
          WHERE su2.id = ws2.user_id AND su2.school_id = $3
        )`
        userParams.push(options.schoolId)
      } else if (options.scope === "global") {
        userScopeWhere    = `AND EXISTS (
          SELECT 1 FROM user_roles ur
          WHERE ur.user_id = ws.user_id AND ur.role = 'student'
        )`
        userSubScopeWhere = `AND EXISTS (
          SELECT 1 FROM user_roles ur2
          WHERE ur2.user_id = ws2.user_id AND ur2.role = 'student'
        )`
      }

      const userSql = `
        SELECT
          ws.*,
          u.name          AS user_name,
          u.image         AS user_image,
          ${CLASS_DISPLAY_SELECT},
          u.school_id     AS school_id,
          s.name          AS school_name,
          (SELECT COUNT(*) + 1 FROM weekly_stats ws2
           WHERE ws2.week_start_date = $1
             AND ws2.${sortBy} > ws.${sortBy}
             ${userSubScopeWhere}
             AND NOT EXISTS (SELECT 1 FROM users bu WHERE bu.id = ws2.user_id AND COALESCE(bu.banned, FALSE))
           ) AS rank
        FROM weekly_stats ws
        JOIN users u ON u.id = ws.user_id
        ${CLASS_DISPLAY_LATERAL("ws")}
        LEFT JOIN schools s ON s.id = u.school_id
        WHERE ws.week_start_date = $1
          AND ws.user_id = $2
          ${userScopeWhere}`

      const userResult = await client.query(userSql, userParams)
      if (userResult.rows.length > 0) {
        currentUserRank = mapRow(
          userResult.rows[0],
          parseInt(userResult.rows[0].rank as string)
        )
      }
    }

    return {
      rankings,
      currentUserRank,
      weekStartDate: weekStart.toISOString().slice(0, 10),
      weekEndDate:   new Date(weekEnd.getTime() - 1).toISOString().slice(0, 10),
      scope: options.scope,
      period: "weekly",
    }
  } finally {
    client.release()
  }
}

// ─── All-time composite score formula ─────────────────────────────────────────
// Reuses the weekly weighting shape but substitutes longestStreak for the
// current-week streak and drops the week-over-week improvement bonus (which has
// no all-time meaning). Keeps scores comparable in spirit to the weekly score.
//
// All-Time Score =
//   longestStreak × 10 +
//   avgTestScore × 1.0 +
//   avgQuizScore × 1.0 +
//   avgSpellingScore × 0.5 +
//   avgGrammarQuizScore × 1.0 +
//   avgGrammarGameScore × 0.5 +
//   flashcardReviews × 5 +
//   totalVocabWords × 1
//
function calcAllTimeScore(
  longestStreak: number,
  avgTestScore: number,
  avgQuizScore: number,
  avgSpellingScore: number,
  avgGrammarQuizScore: number,
  avgGrammarGameScore: number,
  flashcardReviews: number,
  totalVocabWords: number
): number {
  const base =
    longestStreak * 10 +
    avgTestScore * 1.0 +
    avgQuizScore * 1.0 +
    avgSpellingScore * 0.5 +
    avgGrammarQuizScore * 1.0 +
    avgGrammarGameScore * 0.5 +
    flashcardReviews * 5 +
    totalVocabWords * 1

  return Math.round(base)
}

// ─── Upsert all-time stats for one user ───────────────────────────────────────
// Mirrors refreshWeeklyStatsForUser but aggregates across ALL time (no week
// filter). The aggregation queries are the ones already proven correct in
// getPersonalStats() below. Vocabulary is sourced from user_vocabulary (deduped
// per-user count) to match the all-time personal stat, NOT the weekly
// glossary-array-length sum.
export async function refreshAllTimeStatsForUser(
  userId: string
): Promise<void> {
  const client = await getClient()

  try {
    // Sessions / test / grammar-quiz averages from reading_sessions.
    const sessionStatsResult = await client.query(
      `SELECT
         COUNT(id)::int                                              AS total_sessions,
         COALESCE(AVG(NULLIF(test_score, 0)), 0)                    AS avg_test_score,
         COUNT(CASE WHEN test_completed = true THEN 1 END)::int     AS tests_completed,
         COALESCE(AVG(NULLIF(grammar_quiz_score, 0))
           FILTER (WHERE grammar_quiz_completed = true), 0)         AS avg_grammar_quiz_score,
         COUNT(CASE WHEN grammar_quiz_completed = true THEN 1 END)::int AS grammar_quizzes_completed
       FROM reading_sessions
       WHERE user_id = $1`,
      [userId]
    )

    // Deduped vocabulary count from user_vocabulary (matches /vocabulary page).
    // Whole visible bank: words + phrases, every source.
    // Predicate: COUNTED_VOCABULARY_SQL (lib/vocabulary.ts).
    const vocabResult = await client.query(
      `SELECT COUNT(*)::int AS total_vocab
       FROM user_vocabulary
       WHERE user_id = $1 AND ${COUNTED_VOCABULARY_SQL}`,
      [userId]
    )

    // Quiz / spelling / grammar-game / flashcard aggregates from activity_logs.
    const activityResult = await client.query(
      `SELECT
         COUNT(CASE WHEN activity_type = 'quiz_complete' THEN 1 END)::int    AS quizzes_completed,
         COALESCE(AVG(CASE WHEN activity_type = 'quiz_complete' THEN score END), 0) AS avg_quiz_score,
         COUNT(CASE WHEN activity_type = 'spelling_complete' THEN 1 END)::int AS spelling_games,
         COALESCE(AVG(CASE WHEN activity_type = 'spelling_complete' THEN score END), 0) AS avg_spelling_score,
         COALESCE(AVG(CASE WHEN activity_type = 'spelling_complete' THEN accuracy END), 0) AS avg_spelling_accuracy,
         COALESCE(AVG(CASE WHEN activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete') THEN score END), 0) AS avg_grammar_game_score,
         COALESCE(AVG(CASE WHEN activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete') THEN accuracy END), 0) AS avg_grammar_game_accuracy,
         COUNT(CASE WHEN activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete') THEN 1 END)::int AS grammar_games,
         COALESCE(SUM(CASE WHEN activity_type = 'flashcard_review'
                          THEN (details->>'cardsReviewed')::int
                          ELSE 0 END), 0)::int AS total_flashcard_reviews
       FROM activity_logs
       WHERE user_id = $1`,
      [userId]
    )

    // Longest streak via gap-and-islands on distinct activity days.
    const streakResult = await client.query(
      `SELECT COALESCE(MAX(cnt), 0) AS longest_streak
       FROM (
         SELECT COUNT(*) AS cnt
         FROM (
           SELECT
             activity_date,
             activity_date - (RANK() OVER (ORDER BY activity_date))::int * INTERVAL '1 day' AS grp
           FROM (
             SELECT DISTINCT
               date_trunc('day', created_at AT TIME ZONE 'UTC')::date AS activity_date
             FROM activity_logs
             WHERE user_id = $1
           ) distinct_days
         ) grouped
         GROUP BY grp
       ) streaks`,
      [userId]
    )

    const sessionStats = sessionStatsResult.rows[0]
    const activity     = activityResult.rows[0]

    const totalSessions    = parseInt(sessionStats.total_sessions ?? "0") || 0
    const avgTestScore     = parseFloat(sessionStats.avg_test_score ?? "0") || 0
    const testsCompleted   = parseInt(sessionStats.tests_completed ?? "0") || 0
    const avgGrammarQuizScore    = parseFloat(sessionStats.avg_grammar_quiz_score ?? "0") || 0
    const grammarQuizzesCompleted = parseInt(sessionStats.grammar_quizzes_completed ?? "0") || 0

    const totalVocabWords  = parseInt(vocabResult.rows[0]?.total_vocab ?? "0") || 0

    const quizzesCompleted = parseInt(activity.quizzes_completed ?? "0") || 0
    const avgQuizScore     = parseFloat(activity.avg_quiz_score ?? "0") || 0
    const spellingGamesCompleted = parseInt(activity.spelling_games ?? "0") || 0
    const avgSpellingScore = parseFloat(activity.avg_spelling_score ?? "0") || 0
    const avgSpellingAccuracy = parseFloat(activity.avg_spelling_accuracy ?? "0") || 0
    const grammarGamesCompleted = parseInt(activity.grammar_games ?? "0") || 0
    const avgGrammarGameScore = parseFloat(activity.avg_grammar_game_score ?? "0") || 0
    const avgGrammarGameAccuracy = parseFloat(activity.avg_grammar_game_accuracy ?? "0") || 0
    const totalFlashcardReviews = parseInt(activity.total_flashcard_reviews ?? "0") || 0

    const longestStreak = parseInt(streakResult.rows[0]?.longest_streak ?? "0") || 0

    const allTimeScore = calcAllTimeScore(
      longestStreak,
      avgTestScore,
      avgQuizScore,
      avgSpellingScore,
      avgGrammarQuizScore,
      avgGrammarGameScore,
      totalFlashcardReviews,
      totalVocabWords
    )

    await client.query(
      `INSERT INTO all_time_stats (
         user_id,
         total_sessions, longest_streak_days,
         avg_test_score, total_flashcard_reviews,
         avg_quiz_score, avg_spelling_score, avg_spelling_accuracy, avg_grammar_quiz_score, avg_grammar_game_score, avg_grammar_game_accuracy,
         total_vocabulary_words,
         tests_completed, quizzes_completed, spelling_games_completed, grammar_quizzes_completed, grammar_games_completed,
         all_time_score
       ) VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
       ON CONFLICT (user_id)
       DO UPDATE SET
         total_sessions            = EXCLUDED.total_sessions,
         longest_streak_days       = EXCLUDED.longest_streak_days,
         avg_test_score            = EXCLUDED.avg_test_score,
         total_flashcard_reviews   = EXCLUDED.total_flashcard_reviews,
         avg_quiz_score            = EXCLUDED.avg_quiz_score,
         avg_spelling_score        = EXCLUDED.avg_spelling_score,
         avg_spelling_accuracy     = EXCLUDED.avg_spelling_accuracy,
         avg_grammar_quiz_score    = EXCLUDED.avg_grammar_quiz_score,
         avg_grammar_game_score    = EXCLUDED.avg_grammar_game_score,
         avg_grammar_game_accuracy = EXCLUDED.avg_grammar_game_accuracy,
         total_vocabulary_words    = EXCLUDED.total_vocabulary_words,
         tests_completed           = EXCLUDED.tests_completed,
         quizzes_completed         = EXCLUDED.quizzes_completed,
         spelling_games_completed  = EXCLUDED.spelling_games_completed,
         grammar_quizzes_completed = EXCLUDED.grammar_quizzes_completed,
         grammar_games_completed   = EXCLUDED.grammar_games_completed,
         all_time_score            = EXCLUDED.all_time_score,
         updated_at                = NOW()`,
      [
        userId,
        totalSessions,
        longestStreak,
        avgTestScore,
        totalFlashcardReviews,
        avgQuizScore,
        avgSpellingScore,
        avgSpellingAccuracy,
        avgGrammarQuizScore,
        avgGrammarGameScore,
        avgGrammarGameAccuracy,
        totalVocabWords,
        testsCompleted,
        quizzesCompleted,
        spellingGamesCompleted,
        grammarQuizzesCompleted,
        grammarGamesCompleted,
        allTimeScore,
      ]
    )
  } finally {
    client.release()
  }
}

// ─── Cold-start backfill ──────────────────────────────────────────────────────
// all_time_stats is a brand-new table, so unlike weekly_stats it starts empty.
// The lazy per-activity refresh only ever populates the *acting* user, so without
// a backfill the board would only show users who happened to log activity after
// deployment. This finds every user still MISSING a row and refreshes them.
//
// It converges: once every user has a row, the LEFT JOIN finds nobody and this
// becomes a cheap no-op, so it is safe (and cheap) to call on every all-time
// leaderboard request. New users who sign up later are picked up automatically.
export async function backfillMissingAllTimeStats(): Promise<void> {
  const pool = getPool()
  const client = await pool.connect()
  try {
    const { rows } = await client.query(
      `SELECT u.id
       FROM users u
       LEFT JOIN all_time_stats ats ON ats.user_id = u.id
       WHERE ats.user_id IS NULL`
    )
    if (rows.length === 0) return
    const batchSize = 10
    for (let i = 0; i < rows.length; i += batchSize) {
      await Promise.all(
        rows.slice(i, i + batchSize).map(r => refreshAllTimeStatsForUser(r.id))
      )
    }
  } finally {
    client.release()
  }
}

// ─── Get all-time leaderboard ─────────────────────────────────────────────────
// Mirrors getLeaderboard() but queries all_time_stats (no week filter) and
// omits the prior-week rank query (no week-over-week delta in all-time mode).
export async function getAllTimeLeaderboard(
  requestingUserId: string,
  options: {
    scope: LeaderboardScope
    classId?: string
    classIds?: string[]
    schoolId?: string
    sortBy?: AllTimeSortColumn
    limit?: number
  }
): Promise<AllTimeLeaderboardResponse> {
  const client = await getClient()

  const sortBy = options.sortBy ?? "all_time_score"
  const limit  = Math.min(options.limit ?? 50, 200)

  const effectiveClassIds = options.classIds?.length ? options.classIds : (options.classId ? [options.classId] : [])

  try {
    if (options.scope === "class" && effectiveClassIds.length === 0) {
      return {
        rankings: [],
        currentUserRank: null,
        scope: "class",
        period: "all-time",
      }
    }

    let scopeWhere  = ""
    const params: unknown[] = [limit]

    if (options.scope === "class" && effectiveClassIds.length > 0) {
      scopeWhere = `AND EXISTS (
        SELECT 1 FROM class_members cm
        WHERE cm.student_id = ats.user_id AND cm.class_id = ANY($2)
      )`
      params.push(effectiveClassIds)
    } else if (options.scope === "school" && options.schoolId) {
      scopeWhere = `AND EXISTS (
        SELECT 1 FROM users su
        JOIN user_roles ur ON ur.user_id = su.id AND ur.role = 'student'
        WHERE su.id = ats.user_id AND su.school_id = $2
      )`
      params.push(options.schoolId)
    } else if (options.scope === "global") {
      scopeWhere = `AND EXISTS (
        SELECT 1 FROM user_roles ur
        WHERE ur.user_id = ats.user_id AND ur.role = 'student'
      )`
    }

    const sql = `
      SELECT
        ats.*,
        u.name            AS user_name,
        u.image           AS user_image,
        ${CLASS_DISPLAY_SELECT},
        u.school_id       AS school_id,
        s.name            AS school_name,
        RANK() OVER (ORDER BY ats.${sortBy} DESC NULLS LAST) AS rank
      FROM all_time_stats ats
      JOIN users u ON u.id = ats.user_id
      ${CLASS_DISPLAY_LATERAL("ats")}
      LEFT JOIN schools s ON s.id = u.school_id
      WHERE 1=1
        AND COALESCE(u.banned, FALSE) = FALSE
        ${scopeWhere}
      ORDER BY ats.${sortBy} DESC NULLS LAST
      LIMIT $1`

    const result = await client.query(sql, params)

    const mapRow = (row: Record<string, unknown>, rank: number): AllTimeLeaderboardEntry => ({
      rank,
      userId:             row.user_id as string,
      userName:           (row.user_name as string) ?? "Unknown",
      userImage:          row.user_image as string | null,
      classId:            row.class_id as string | null,
      className:          row.class_name as string | null,
      classIds:           (row.class_ids as string[]) || [],
      classNames:         (row.class_names as string[]) || [],
      schoolId:           row.school_id as string | null,
      schoolName:         row.school_name as string | null,
      allTimeScore:       Math.round(parseFloat(row.all_time_score as string) || 0),
      longestStreak:      parseInt(row.longest_streak_days as string) || 0,
      avgTestScore:       Math.round(parseFloat(row.avg_test_score as string) || 0),
      avgQuizScore:       Math.round(parseFloat(row.avg_quiz_score as string) || 0),
      avgSpellingScore:   Math.round(parseFloat(row.avg_spelling_score as string) || 0),
      avgGrammarQuizScore: Math.round(parseFloat(row.avg_grammar_quiz_score as string) || 0),
      avgGrammarGameScore: Math.round(parseFloat(row.avg_grammar_game_score as string) || 0),
      flashcardReviews:   parseInt(row.total_flashcard_reviews as string) || 0,
      totalVocabWords:    parseInt(row.total_vocabulary_words as string) || 0,
      totalSessions:      parseInt(row.total_sessions as string) || 0,
      testsCompleted:     parseInt(row.tests_completed as string) || 0,
      quizzesCompleted:   parseInt(row.quizzes_completed as string) || 0,
    })

    const rankings: AllTimeLeaderboardEntry[] = result.rows.map((row, i) =>
      mapRow(row, i + 1)
    )

    // Find current user entry (may not be in top N)
    let currentUserRank: AllTimeLeaderboardEntry | null =
      rankings.find(r => r.userId === requestingUserId) ?? null

    if (!currentUserRank) {
      let userScopeWhere      = ""
      let userSubScopeWhere   = ""
      const userParams: unknown[] = [requestingUserId]

      if (options.scope === "class" && effectiveClassIds.length > 0) {
        userScopeWhere    = `AND EXISTS (
          SELECT 1 FROM class_members cm
          WHERE cm.student_id = ats.user_id AND cm.class_id = ANY($2)
        )`
        userSubScopeWhere = `AND EXISTS (
          SELECT 1 FROM class_members cm3
          WHERE cm3.student_id = ats2.user_id AND cm3.class_id = ANY($2)
        )`
        userParams.push(effectiveClassIds)
      } else if (options.scope === "school" && options.schoolId) {
        userScopeWhere    = `AND EXISTS (
          SELECT 1 FROM users su
          JOIN user_roles ur ON ur.user_id = su.id AND ur.role = 'student'
          WHERE su.id = ats.user_id AND su.school_id = $2
        )`
        userSubScopeWhere = `AND EXISTS (
          SELECT 1 FROM users su2
          JOIN user_roles ur2 ON ur2.user_id = su2.id AND ur2.role = 'student'
          WHERE su2.id = ats2.user_id AND su2.school_id = $2
        )`
        userParams.push(options.schoolId)
      } else if (options.scope === "global") {
        userScopeWhere    = `AND EXISTS (
          SELECT 1 FROM user_roles ur
          WHERE ur.user_id = ats.user_id AND ur.role = 'student'
        )`
        userSubScopeWhere = `AND EXISTS (
          SELECT 1 FROM user_roles ur2
          WHERE ur2.user_id = ats2.user_id AND ur2.role = 'student'
        )`
      }

      const userSql = `
        SELECT
          ats.*,
          u.name          AS user_name,
          u.image         AS user_image,
          ${CLASS_DISPLAY_SELECT},
          u.school_id     AS school_id,
          s.name          AS school_name,
          (SELECT COUNT(*) + 1 FROM all_time_stats ats2
           WHERE ats2.${sortBy} > ats.${sortBy}
             ${userSubScopeWhere}
             AND NOT EXISTS (SELECT 1 FROM users bu WHERE bu.id = ats2.user_id AND COALESCE(bu.banned, FALSE))
           ) AS rank
        FROM all_time_stats ats
        JOIN users u ON u.id = ats.user_id
        ${CLASS_DISPLAY_LATERAL("ats")}
        LEFT JOIN schools s ON s.id = u.school_id
        WHERE ats.user_id = $1
          AND COALESCE(u.banned, FALSE) = FALSE
          ${userScopeWhere}`

      const userResult = await client.query(userSql, userParams)
      if (userResult.rows.length > 0) {
        currentUserRank = mapRow(
          userResult.rows[0],
          parseInt(userResult.rows[0].rank as string)
        )
      }
    }

    return {
      rankings,
      currentUserRank,
      scope: options.scope,
      period: "all-time",
    }
  } finally {
    client.release()
  }
}

// ─── Personal stats ───────────────────────────────────────────────────────────
export async function getPersonalStats(
  userId: string,
  weekStart: Date = getWeekStart()
): Promise<PersonalStats> {
  const client = await getClient()
  const weekDateStr = weekStart.toISOString().slice(0, 10)

  try {
    const priorWeekStart = new Date(weekStart)
    priorWeekStart.setDate(priorWeekStart.getDate() - 7)
    const priorWeekDateStr = priorWeekStart.toISOString().slice(0, 10)

    // ── Current & prior week stats from weekly_stats ──
    const currResult = await client.query(
      `SELECT * FROM weekly_stats WHERE user_id = $1 AND week_start_date = $2`,
      [userId, weekDateStr]
    )
    const priorResult = await client.query(
      `SELECT * FROM weekly_stats WHERE user_id = $1 AND week_start_date = $2`,
      [userId, priorWeekDateStr]
    )

    // ── All-time: sessions from reading_sessions ──
    const sessionStatsResult = await client.query(
      `SELECT
         COUNT(id)::int                                              AS total_sessions,
         COALESCE(AVG(NULLIF(test_score, 0)), 0)                    AS avg_test_score,
         COALESCE(AVG(NULLIF(grammar_quiz_score, 0))
           FILTER (WHERE grammar_quiz_completed = true), 0)         AS avg_grammar_quiz_score
       FROM reading_sessions
       WHERE user_id = $1`,
      [userId]
    )

    // ── All-time: total vocabulary from user_vocabulary (matches /vocabulary page).
    // Whole visible bank: words + phrases (COUNTED_VOCABULARY_SQL). ──
    const vocabResult = await client.query(
      `SELECT COUNT(*)::int AS total_vocab
       FROM user_vocabulary
       WHERE user_id = $1 AND ${COUNTED_VOCABULARY_SQL}`,
      [userId]
    )

    // ── All-time: avg quiz score from activity_logs (includes My Vocabulary page attempts) ──
    const quizResult = await client.query(
      `SELECT COALESCE(AVG(score), 0) AS avg_quiz_score
       FROM activity_logs
       WHERE user_id = $1
         AND activity_type = 'quiz_complete'
         AND score IS NOT NULL`,
      [userId]
    )

    // ── All-time: avg grammar game score from activity_logs ──
    const grammarGameResult = await client.query(
      `SELECT COALESCE(AVG(score), 0) AS avg_grammar_game_score,
              COALESCE(AVG(accuracy), 0) AS avg_grammar_game_accuracy
       FROM activity_logs
       WHERE user_id = $1
         AND activity_type IN ('grammar_scramble_complete','grammar_workshop_complete','grammar_surgery_complete','grammar_roulette_complete','grammar_duel_complete','grammar_galaxy_complete')`,
      [userId]
    )
    const avgAllTimeGrammarGameScore = Math.round(parseFloat(grammarGameResult.rows[0]?.avg_grammar_game_score ?? "0") || 0)
    const avgAllTimeGrammarGameAccuracy = Math.round(parseFloat(grammarGameResult.rows[0]?.avg_grammar_game_accuracy ?? "0") || 0)

    const spellingResult = await client.query(
      `SELECT COALESCE(AVG(score), 0) AS avg_spelling_score,
              COALESCE(AVG(accuracy), 0) AS avg_spelling_accuracy
       FROM activity_logs
       WHERE user_id = $1
         AND activity_type = 'spelling_complete'`,
      [userId]
    )
    const avgAllTimeSpellingScore = Math.round(parseFloat(spellingResult.rows[0]?.avg_spelling_score ?? "0") || 0)
    const avgAllTimeSpellingAccuracy = Math.round(parseFloat(spellingResult.rows[0]?.avg_spelling_accuracy ?? "0") || 0)

    // ── All-time: flashcard reviews from activity_logs separately ──
    const flashcardResult = await client.query(
      `SELECT COALESCE(
         SUM((details->>'cardsReviewed')::int), 0
       )::int AS total_flashcard_reviews
       FROM activity_logs
       WHERE user_id = $1 AND activity_type = 'flashcard_review'
         AND details->>'cardsReviewed' IS NOT NULL`,
      [userId]
    )

    // ── Longest streak via gap-and-islands on activity_logs ──
    // Standard approach: date - rank::int produces an identical "group" constant
    // for consecutive dates, so MAX(count per group) = longest streak.
    const streakResult = await client.query(
      `SELECT COALESCE(MAX(cnt), 0) AS longest_streak
       FROM (
         SELECT COUNT(*) AS cnt
         FROM (
           SELECT
             activity_date,
             activity_date - (RANK() OVER (ORDER BY activity_date))::int * INTERVAL '1 day' AS grp
           FROM (
             SELECT DISTINCT
               date_trunc('day', created_at AT TIME ZONE 'UTC')::date AS activity_date
             FROM activity_logs
             WHERE user_id = $1
           ) distinct_days
         ) grouped
         GROUP BY grp
       ) streaks`,
      [userId]
    )
    const longestStreak = parseInt(streakResult.rows[0]?.longest_streak ?? "0") || 0

    // ── Ranks per class ──
    // One row per class the student belongs to (multi-class capable).
    // rankInClass (legacy) = best rank across classes.
    const rankClassesResult = await client.query(
      `SELECT c.id AS class_id,
              concat_ws(' · ', g.name, sub.name, c.name) AS class_name,
              (SELECT (COUNT(*) + 1)::int
               FROM weekly_stats ws2
               WHERE EXISTS (
                 SELECT 1 FROM class_members cm2
                 WHERE cm2.student_id = ws2.user_id AND cm2.class_id = c.id
               )
                 AND ws2.week_start_date = $2
                 AND ws2.weekly_score > COALESCE(
                   (SELECT weekly_score FROM weekly_stats
                    WHERE user_id = $1 AND week_start_date = $2), 0
                 )
                 AND NOT EXISTS (SELECT 1 FROM users bu WHERE bu.id = ws2.user_id AND COALESCE(bu.banned, FALSE))
              ) AS rank
       FROM classes c
       JOIN class_members cm ON cm.class_id = c.id
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN grades g ON g.id = c.grade_id
       WHERE cm.student_id = $1`,
      [userId, weekDateStr]
    )
    const classRanks = rankClassesResult.rows.map((row: Record<string, unknown>) => ({
      classId: row.class_id as string,
      className: (row.class_name as string) ?? "",
      rank: parseInt(row.rank as string) || 0,
    }))
    const rankClass = classRanks.length > 0 ? Math.min(...classRanks.map(r => r.rank)) : null

    // ── Rank in school ──
    const rankSchoolResult = await client.query(
      `SELECT (COUNT(*) + 1)::int AS rank
       FROM weekly_stats ws2
       JOIN users u2 ON u2.id = ws2.user_id
       WHERE u2.school_id = (SELECT school_id FROM users WHERE id = $1)
         AND COALESCE(u2.banned, FALSE) = FALSE
         AND ws2.week_start_date = $2
         AND ws2.weekly_score > COALESCE(
           (SELECT weekly_score FROM weekly_stats
            WHERE user_id = $1 AND week_start_date = $2), 0
         )`,
      [userId, weekDateStr]
    )

    // ── Global rank ──
    const rankGlobalResult = await client.query(
      `SELECT (COUNT(*) + 1)::int AS rank
       FROM weekly_stats ws3
       JOIN users u3 ON u3.id = ws3.user_id
       WHERE ws3.week_start_date = $1
         AND COALESCE(u3.banned, FALSE) = FALSE
         AND ws3.weekly_score > COALESCE(
           (SELECT weekly_score FROM weekly_stats
            WHERE user_id = $2 AND week_start_date = $1), 0
         )`,
      [weekDateStr, userId]
    )

    const mapWeekRow = (row: Record<string, unknown>): WeeklyStatsRow => ({
      userId:                  row.user_id as string,
      weekStartDate:           row.week_start_date as string,
      totalSessions:           parseInt(row.total_sessions as string) || 0,
      readingStreakDays:        parseInt(row.reading_streak_days as string) || 0,
      avgTestScore:            parseFloat(row.avg_test_score as string) || 0,
      totalFlashcardReviews:   parseInt(row.total_flashcard_reviews as string) || 0,
      avgQuizScore:            parseFloat(row.avg_quiz_score as string) || 0,
      avgSpellingScore:        parseFloat(row.avg_spelling_score as string) || 0,
      avgSpellingAccuracy:     parseFloat(row.avg_spelling_accuracy as string) || 0,
      avgGrammarQuizScore:     parseFloat(row.avg_grammar_quiz_score as string) || 0,
      avgGrammarGameScore:     parseFloat(row.avg_grammar_game_score as string) || 0,
      avgGrammarGameAccuracy:  parseFloat(row.avg_grammar_game_accuracy as string) || 0,
      totalVocabularyWords:    parseInt(row.total_vocabulary_words as string) || 0,
      testsCompleted:          parseInt(row.tests_completed as string) || 0,
      quizzesCompleted:        parseInt(row.quizzes_completed as string) || 0,
      spellingGamesCompleted:  parseInt(row.spelling_games_completed as string) || 0,
      grammarQuizzesCompleted: parseInt(row.grammar_quizzes_completed as string) || 0,
      grammarGamesCompleted:   parseInt(row.grammar_games_completed as string) || 0,
      weeklyScore:             parseFloat(row.weekly_score as string) || 0,
      improvementScore:        parseFloat(row.improvement_score as string) || 0,
    })

    const sessionStats = sessionStatsResult.rows[0]
    const rankSchool = parseInt(rankSchoolResult.rows[0]?.rank ?? "0") || null
    const rankGlobal = parseInt(rankGlobalResult.rows[0]?.rank ?? "0") || null

    return {
      currentWeek: currResult.rows.length  > 0 ? mapWeekRow(currResult.rows[0])  : null,
      priorWeek:   priorResult.rows.length > 0 ? mapWeekRow(priorResult.rows[0]) : null,
      allTime: {
        totalSessions:              parseInt(sessionStats.total_sessions) || 0,
        longestStreak,
        totalVocabWords:            parseInt(vocabResult.rows[0]?.total_vocab ?? "0") || 0,
        avgAllTimeQuizScore:        Math.round(parseFloat(quizResult.rows[0]?.avg_quiz_score ?? "0") || 0),
        avgAllTimeTestScore:        Math.round(parseFloat(sessionStats.avg_test_score) || 0),
        avgAllTimeGrammarQuizScore: Math.round(parseFloat(sessionStats.avg_grammar_quiz_score) || 0),
        avgAllTimeGrammarGameScore,
        avgAllTimeGrammarGameAccuracy,
        avgAllTimeSpellingScore,
        avgAllTimeSpellingAccuracy,
        totalFlashcardReviews:      parseInt(flashcardResult.rows[0]?.total_flashcard_reviews ?? "0") || 0,
      },
      rankInClass:  rankClass,
      rankInSchool: rankSchool,
      rankGlobal,
      classRanks,
    }
  } finally {
    client.release()
  }
}
