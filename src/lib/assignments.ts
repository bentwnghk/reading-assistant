import { getClient } from "./db"
import type { PoolClient } from "pg"
import { logActivity } from "./activity"
import {
  getSchoolForUser,
  getUsersInSchool,
  getAllUsers,
  getClassesForTeacher,
  getClassMembers,
} from "./users"
import type { ReadingStore } from "@/store/reading"
import { calculateProgress } from "@/utils/progress"
import { grammarGameBestScore } from "@/utils/sessionMetrics"
import {
  normalizeRequiredActivities,
  isAssignmentActivityDone,
  type AssignmentActivity,
} from "@/constants/assignmentActivities"

/**
 * SQL fragment: a submission counts as "completed". With required
 * activities, that is the auto-submit stamp (set when every required one is
 * done); otherwise 100% progress. Aliases: a = assignments, s = submissions.
 */
const SUBMISSION_COMPLETED_SQL = `(
  CASE WHEN jsonb_array_length(a.required_activities) > 0
       THEN s.submitted_at IS NOT NULL
       ELSE COALESCE(s.progress, 0) >= 100 END)`

/**
 * Strip a reading session down to its assignable form: keep all AI-generated
 * content (questions, glossary, summary, mind map, grammar, etc.) and reset
 * every per-student attempt field. Forked from shared-sessions.stripUserData
 * with the grammar/spelling/completion state also reset (shared-sessions leaves
 * those untouched, which leaks source-student state into assignments).
 * Per-item answers are stripped from every question array (readingTest,
 * grammarQuiz, vocabularyQuiz) — keep in sync with stripUserData.
 */
export function stripSessionForAssignment(sessionData: ReadingStore): Record<string, unknown> {
  const stripped: Record<string, unknown> = {
    ...sessionData,
    readingTest: Array.isArray(sessionData.readingTest)
      ? sessionData.readingTest.map((q) => {
          const clean: Record<string, unknown> = { ...q }
          delete clean.userAnswer
          delete clean.earnedPoints
          delete clean.aiAccepted
          return clean
        })
      : sessionData.readingTest,
    // Question arrays ship so students can take each quiz fresh — but the
    // source student's/teacher's per-item answers must not (same per-item
    // stripping stripUserData applies; unlike sharing, assignments KEEP the
    // vocabulary-quiz questions and only drop the answers).
    grammarQuiz: Array.isArray(sessionData.grammarQuiz)
      ? sessionData.grammarQuiz.map((q) => {
          const clean: Record<string, unknown> = { ...q }
          delete clean.userAnswer
          delete clean.earnedPoints
          return clean
        })
      : sessionData.grammarQuiz,
    vocabularyQuiz: Array.isArray(sessionData.vocabularyQuiz)
      ? sessionData.vocabularyQuiz.map((q) => {
          const clean: Record<string, unknown> = { ...q }
          delete clean.userAnswer
          return clean
        })
      : sessionData.vocabularyQuiz,
    // Reading test
    testScore: 0,
    testCompleted: false,
    testEarnedPoints: 0,
    // Vocabulary / spelling
    vocabularyQuizScore: 0,
    spellingGameBestScore: 0,
    spellingGameAccuracy: 0,
    spellingGamesCompleted: 0,
    spellingResults: [],
    vocabQuizzesCompleted: 0,
    testsCompleted: 0,
    // SRS / ratings
    flashcardReviewDates: [],
    glossaryRatings: {},
    // Pre-reading: content kept; user prediction zeroed
    studentPrediction: "",
    predictionRating: null,
    // Chat
    chatHistory: [],
    // Grammar quiz
    grammarQuizScore: 0,
    grammarQuizCompleted: false,
    grammarQuizEarnedPoints: 0,
    grammarQuizzesCompleted: 0,
    grammarQuizCompletedAt: 0,
    grammarHighlightEnabled: false,
    grammarHighlightTopicId: null,
    // Grammar games (all 6)
    grammarScrambleHighScore: 0,
    grammarWorkshopHighScore: 0,
    grammarSurgeryHighScore: 0,
    grammarRouletteHighScore: 0,
    grammarDuelHighScore: 0,
    grammarGalaxyHighScore: 0,
    grammarGameAccuracy: 0,
    grammarGamesCompleted: 0,
    grammarResults: [],
    grammarGameCompletedAt: 0,
    grammarScrambleAccuracy: 0,
    grammarWorkshopAccuracy: 0,
    grammarSurgeryAccuracy: 0,
    grammarRouletteAccuracy: 0,
    grammarDuelAccuracy: 0,
    grammarGalaxyAccuracy: 0,
    grammarScrambleCompleted: 0,
    grammarWorkshopCompleted: 0,
    grammarSurgeryCompleted: 0,
    grammarRouletteCompleted: 0,
    grammarDuelCompleted: 0,
    grammarGalaxyCompleted: 0,
    // Workflow status
    status: "idle",
    error: null,
  }

  delete stripped.id
  delete stripped.createdAt
  delete stripped.updatedAt
  return stripped
}

/**
 * Compute the per-student progress percentage from a ReadingStore.
 * Thin wrapper around the single shared `calculateProgress` in
 * @/utils/progress — kept as a named export so existing callers are unaffected.
 */
export function calculateAssignmentProgress(session: ReadingStore): number {
  return calculateProgress(session)
}

/**
 * Create one student's personal working session from the frozen assignment
 * snapshot, plus their submission row, on an existing transaction client.
 * Shared by createAssignment and updateAssignmentRoster so both write
 * identical rows.
 */
async function insertStudentAssignmentSession(
  client: PoolClient,
  assignmentId: string,
  studentId: string,
  snapshot: Record<string, unknown>,
): Promise<string> {
  const { nanoid } = await import("nanoid")
  const studentSessionId = nanoid()
  const now = Date.now()

  // Slimmed-down session: heavy originalImages omitted; content present.
  const studentSession = {
    ...(snapshot as unknown as ReadingStore),
    id: studentSessionId,
    source: "assignment" as const,
    originalImages: [] as string[],
    createdAt: now,
    updatedAt: now,
  }

  // Stamp assignment_id by writing it directly after createReadingSession
  // (createReadingSession doesn't know about assignment_id; we patch it
  // in the same transaction).
  // Note: createReadingSession starts its own BEGIN/COMMIT — to keep this
  // atomic we instead inline a minimal INSERT here.
  await client.query(
    `INSERT INTO reading_sessions (
       id,
       user_id,
       doc_title,
       source,
       student_age,
       extracted_text,
       summary,
       adapted_text,
       simplified_text,
       highlighted_words,
       analyzed_sentences,
       mind_map,
       visualization_image,
       visualization_generated_at,
       reading_test,
       glossary,
       glossary_ratings,
       test_score,
       test_completed,
       test_earned_points,
       test_total_points,
       test_show_chinese,
       test_mode,
       vocabulary_quiz_score,
       spelling_game_best_score,
       spelling_game_accuracy,
       chat_history,
       tests_completed,
       vocab_quizzes_completed,
       spelling_games_completed,
       original_difficulty,
       adapted_difficulty,
       simplified_difficulty,
       include_glossary,
       include_sentence_analysis,
       grammar_topics,
       grammar_quiz,
       grammar_quiz_score,
       grammar_quiz_completed,
       grammar_quizzes_completed,
       grammar_quiz_earned_points,
       grammar_quiz_total_points,
       grammar_generated_at,
       grammar_quiz_completed_at,
       grammar_highlight_enabled,
       grammar_highlight_topic_id,
       grammar_quiz_mode,
       grammar_scramble_high_score,
       grammar_workshop_high_score,
       grammar_surgery_high_score,
       grammar_roulette_high_score,
       grammar_duel_high_score,
       grammar_galaxy_high_score,
       grammar_game_accuracy,
       grammar_games_completed,
       grammar_game_completed_at,
       grammar_scramble_accuracy,
       grammar_workshop_accuracy,
       grammar_surgery_accuracy,
       grammar_roulette_accuracy,
       grammar_duel_accuracy,
       grammar_galaxy_accuracy,
       grammar_scramble_completed,
       grammar_workshop_completed,
       grammar_surgery_completed,
       grammar_roulette_completed,
       grammar_duel_completed,
       grammar_galaxy_completed,
       grammar_error_challenges,
       grammar_scramble_challenges,
       grammar_workshop_challenges,
       grammar_game_questions,
       grammar_galaxy_challenges,
       vocabulary_quiz,
       pre_reading,
       pre_reading_generated_at,
       collocations,
       collocations_generated_at,
       generated_text_meta,
       assignment_id,
       created_at,
       visualization_language,
       mind_map_language,
       summary_language
       ) VALUES (
         $1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15,
         $16, $17, $18, $19, $20, $21, $22, $23, $24, $25, $26, $27, $28,
         $29, $30, $31, $32, $33, $34, $35, $36, $37, $38, $39, $40, $41,
         $42, $43, $44, $45, $46, $47, $48, $49, $50, $51, $52, $53, $54,
         $55, $56, $57, $58, $59, $60, $61, $62, $63, $64, $65, $66, $67,
         $68, $69, $70, $71, $72, $73, $74, $75, $76, $77, $78, $79, $80,
         $81, $82, $83, $84
       )`,
    [
      studentSession.id,
      studentId,
      studentSession.docTitle,
      "assignment",
      studentSession.studentAge,
      studentSession.extractedText ?? "",
      studentSession.summary ?? "",
      studentSession.adaptedText ?? "",
      studentSession.simplifiedText ?? "",
      JSON.stringify(studentSession.highlightedWords ?? []),
      JSON.stringify(studentSession.analyzedSentences ?? {}),
      studentSession.mindMap ?? "",
      studentSession.visualizationImage ?? "",
      studentSession.visualizationGeneratedAt ?? 0,
      JSON.stringify(studentSession.readingTest ?? []),
      JSON.stringify(studentSession.glossary ?? []),
      JSON.stringify(studentSession.glossaryRatings ?? {}),
      studentSession.testScore ?? 0,
      studentSession.testCompleted ?? false,
      studentSession.testEarnedPoints ?? 0,
      studentSession.testTotalPoints ?? 0,
      studentSession.testShowChinese ?? false,
      studentSession.testMode ?? "all-at-once",
      studentSession.vocabularyQuizScore ?? 0,
      studentSession.spellingGameBestScore ?? 0,
      studentSession.spellingGameAccuracy ?? 0,
      JSON.stringify(studentSession.chatHistory ?? []),
      studentSession.testsCompleted ?? 0,
      studentSession.vocabQuizzesCompleted ?? 0,
      studentSession.spellingGamesCompleted ?? 0,
      studentSession.originalDifficulty ? JSON.stringify(studentSession.originalDifficulty) : null,
      studentSession.adaptedDifficulty ? JSON.stringify(studentSession.adaptedDifficulty) : null,
      studentSession.simplifiedDifficulty ? JSON.stringify(studentSession.simplifiedDifficulty) : null,
      studentSession.includeGlossary ?? true,
      studentSession.includeSentenceAnalysis ?? true,
      JSON.stringify(studentSession.grammarTopics ?? []),
      JSON.stringify(studentSession.grammarQuiz ?? []),
      studentSession.grammarQuizScore ?? 0,
      studentSession.grammarQuizCompleted ?? false,
      studentSession.grammarQuizzesCompleted ?? 0,
      studentSession.grammarQuizEarnedPoints ?? 0,
      studentSession.grammarQuizTotalPoints ?? 0,
      studentSession.grammarGeneratedAt ?? 0,
      studentSession.grammarQuizCompletedAt ?? 0,
      studentSession.grammarHighlightEnabled ?? false,
      studentSession.grammarHighlightTopicId ?? null,
      studentSession.grammarQuizMode ?? "all-at-once",
      studentSession.grammarScrambleHighScore ?? 0,
      studentSession.grammarWorkshopHighScore ?? 0,
      studentSession.grammarSurgeryHighScore ?? 0,
      studentSession.grammarRouletteHighScore ?? 0,
      studentSession.grammarDuelHighScore ?? 0,
      studentSession.grammarGalaxyHighScore ?? 0,
      studentSession.grammarGameAccuracy ?? 0,
      studentSession.grammarGamesCompleted ?? 0,
      null,
      studentSession.grammarScrambleAccuracy ?? 0,
      studentSession.grammarWorkshopAccuracy ?? 0,
      studentSession.grammarSurgeryAccuracy ?? 0,
      studentSession.grammarRouletteAccuracy ?? 0,
      studentSession.grammarDuelAccuracy ?? 0,
      studentSession.grammarGalaxyAccuracy ?? 0,
      studentSession.grammarScrambleCompleted ?? 0,
      studentSession.grammarWorkshopCompleted ?? 0,
      studentSession.grammarSurgeryCompleted ?? 0,
      studentSession.grammarRouletteCompleted ?? 0,
      studentSession.grammarDuelCompleted ?? 0,
      studentSession.grammarGalaxyCompleted ?? 0,
      JSON.stringify(studentSession.grammarErrorChallenges ?? []),
      JSON.stringify(studentSession.grammarScrambleChallenges ?? []),
      JSON.stringify(studentSession.grammarWorkshopChallenges ?? []),
      JSON.stringify(studentSession.grammarGameQuestions ?? []),
      JSON.stringify(studentSession.grammarGalaxyChallenges ?? []),
      JSON.stringify(studentSession.vocabularyQuiz ?? []),
      studentSession.preReading ? JSON.stringify(studentSession.preReading) : null,
      studentSession.preReadingGeneratedAt ?? 0,
      JSON.stringify(studentSession.collocations ?? []),
      studentSession.collocationsGeneratedAt ?? 0,
      studentSession.generatedTextMeta ? JSON.stringify(studentSession.generatedTextMeta) : null,
      assignmentId,
      new Date(now),
      (studentSession.visualizationLanguage as "en" | "zh" | null) ?? null,
      (studentSession.mindMapLanguage as "en" | "zh" | null) ?? null,
      (studentSession.summaryLanguage as "en" | "zh" | null) ?? null
    ],
  )

  await client.query(
    `INSERT INTO assignment_submissions (assignment_id, student_id, student_session_id)
     VALUES ($1, $2, $3)`,
    [assignmentId, studentId, studentSessionId],
  )

  return studentSessionId
}

export interface CreateAssignmentInput {
  teacherId: string
  title: string
  description?: string
  subject?: string
  dueDate?: string | null
  sourceSessionId?: string
  sourceSessionData: ReadingStore
  studentIds: string[]
  /**
   * The saved roster applied in the create dialog, if any. Recorded as the
   * assignment's origin preset (assignments.applied_preset_id) — the exact
   * link the dashboard/Student Data dropdowns filter on. Never updated
   * after creation, even when the roster is later edited.
   */
  appliedPresetId?: string | null
  /**
   * Class ids explicitly picked in the create dialog (route-validated via
   * resolveAssignableClassIds). Stored on assignments.class_ids so the
   * roster label follows the teacher's pick — set matching is ambiguous
   * when classes share students. Applying a preset clears the picks
   * client-side; empty/undefined stores [].
   */
  classIds?: string[]
  /** Activities students must complete; fixed after creation. */
  requiredActivities?: AssignmentActivity[]
}

/**
 * Create an assignment and a personal reading-session copy for every roster
 * student. Each student session:
 *   - is owned by the student
 *   - has source = 'assignment'
 *   - has assignment_id set (linking back to this assignment)
 *   - does NOT duplicate originalImages (the heavy payload) — they live only
 *     in the assignment snapshot
 *   - DOES copy the other content fields so the existing reading page renders
 *     without needing a snapshot join
 */
export async function createAssignment(input: CreateAssignmentInput): Promise<Assignment> {
  const client = await getClient()
  try {
    await client.query("BEGIN")

    // 1. Insert the assignment row with the frozen snapshot
    const snapshot = stripSessionForAssignment(input.sourceSessionData)
    const assignmentResult = await client.query(
      `INSERT INTO assignments (
         teacher_id, title, description, subject,
         source_session_id, source_session_snapshot, source_doc_title, due_date,
         applied_preset_id, class_ids, required_activities
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11::jsonb)
       RETURNING id, created_at, updated_at`,
      [
        input.teacherId,
        input.title.trim(),
        input.description?.trim() || "",
        input.subject?.trim() || "",
        input.sourceSessionId || null,
        JSON.stringify(snapshot),
        input.sourceSessionData.docTitle || "",
        input.dueDate ? new Date(input.dueDate) : null,
        input.appliedPresetId || null,
        JSON.stringify(normalizeClassIds(input.classIds)),
        JSON.stringify(normalizeRequiredActivities(input.requiredActivities)),
      ],
    )
    const assignmentId = assignmentResult.rows[0].id
    const createdAt = assignmentResult.rows[0].created_at
    const updatedAt = assignmentResult.rows[0].updated_at

    // 2. For each student, create a personal session + submission row
    const studentSessionIds: string[] = []
    for (const studentId of input.studentIds) {
      if (studentId === input.teacherId) continue
      studentSessionIds.push(
        await insertStudentAssignmentSession(client, assignmentId, studentId, snapshot),
      )
    }

    await client.query("COMMIT")

    // Seed initial progress for every student session now that content is in the DB.
    // Fire-and-forget — failures here don't affect the assignment creation response.
    for (const sessionId of studentSessionIds) {
      syncSubmissionMetrics(sessionId).catch(() => {})
    }

    // Non-blocking activity log
    logActivity(input.teacherId, "assignment_create", {
      details: {
        assignmentId,
        title: input.title,
        studentCount: input.studentIds.length,
      },
    }).catch(() => {})

    return {
      id: assignmentId,
      teacherId: input.teacherId,
      title: input.title.trim(),
      description: input.description?.trim() || "",
      subject: input.subject?.trim() || "",
      sourceSessionId: input.sourceSessionId,
      sourceDocTitle: input.sourceSessionData.docTitle || "",
      dueDate: input.dueDate ? new Date(input.dueDate).toISOString() : null,
      status: "active",
      studentCount: input.studentIds.length,
      avgProgress: 0,
      completedCount: 0,
      classIds: normalizeClassIds(input.classIds),
      requiredActivities: normalizeRequiredActivities(input.requiredActivities),
      createdAt,
      updatedAt,
    }
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

/**
 * Whether any assignment (active or archived — an archived one was still
 * assigned at some point) was created from the given session by the given
 * teacher. `source_session_id` is only ever set to one of the teacher's OWN
 * sessions (resolved via getReadingSession on the create route), so filtering
 * by teacher_id + session id is the owner-scoped check. Deleted assignments
 * drop their rows, which un-freezes the session again.
 */
export async function isSessionAssignedToStudents(
  teacherId: string,
  sessionId: string
): Promise<boolean> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT 1 FROM assignments
       WHERE teacher_id = $1 AND source_session_id = $2
       LIMIT 1`,
      [teacherId, sessionId]
    )
    return (result.rowCount ?? 0) > 0
  } finally {
    client.release()
  }
}

function mapAssignmentRow(row: Record<string, unknown>): Assignment {
  return {
    id: row.id as string,
    teacherId: row.teacher_id as string,
    teacherName: (row.teacher_name as string) || undefined,
    title: row.title as string,
    description: (row.description as string) || "",
    subject: (row.subject as string) || "",
    sourceSessionId: (row.source_session_id as string) || undefined,
    sourceDocTitle: (row.source_doc_title as string) || "",
    dueDate: row.due_date ? new Date(row.due_date as string).toISOString() : null,
    status: row.status as AssignmentStatus,
    studentCount: (row.student_count as number) ?? 0,
    avgProgress: row.avg_progress != null ? Math.round(Number(row.avg_progress)) : undefined,
    completedCount: (row.completed_count as number) ?? 0,
    // Explicit class picks from the create/edit dialogs — the EditDialog
    // re-seeds its picked classes from these.
    classIds: normalizeClassIds(row.class_ids),
    requiredActivities: normalizeRequiredActivities(row.required_activities),
    createdAt: new Date(row.created_at as string).toISOString(),
    updatedAt: new Date(row.updated_at as string).toISOString(),
  }
}

/**
 * Dedupe + sort explicit class ids so stored values and change comparisons
 * are stable regardless of the order the UI toggled them in.
 */
function normalizeClassIds(value: unknown): string[] {
  if (!Array.isArray(value)) return []
  return [...new Set(value.filter((v): v is string => typeof v === "string"))].sort()
}

/**
 * Load the roster-name candidates for one school (saved presets first, then
 * whole classes labeled "Form/Grade · Subject · Class Name") and return a
 * resolver that labels an assignment row: explicitly picked class ids
 * (assignments.class_ids) win — set matching is ambiguous when two classes
 * share the same students — then the preset→class matching the school
 * oversight view uses for legacy rows. Shared by the teacher/student lists
 * and getAssignment so the /assignments cards and the Excel export show the
 * class next to the subject. Returns a no-op resolver when the school is
 * unknown.
 */
async function loadRosterNameResolver(
  client: PoolClient,
  schoolId: string | null,
): Promise<(row: Record<string, unknown>) => string | undefined> {
  if (!schoolId) return () => undefined
  const presets = await getRosterPresets(client, schoolId)
  const classRefs = await getRosterClasses(client, schoolId)
  return (row) => resolveRosterLabel(row, presets, classRefs)
}

export async function getAssignmentsForTeacher(teacherId: string): Promise<Assignment[]> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT a.*,
              COALESCE(COUNT(s.id), 0)::int AS student_count,
              COALESCE(AVG(s.progress), 0)::float AS avg_progress,
              COUNT(s.id) FILTER (WHERE ${SUBMISSION_COMPLETED_SQL})::int AS completed_count,
              ARRAY_REMOVE(ARRAY_AGG(s.student_id), NULL) AS roster_ids
       FROM assignments a
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
       WHERE a.teacher_id = $1
       GROUP BY a.id
       ORDER BY a.created_at DESC`,
      [teacherId],
    )
    const resolveRoster = await loadRosterNameResolver(
      client,
      await getSchoolForUser(teacherId),
    )
    return result.rows.map((row) => ({
      ...mapAssignmentRow(row),
      rosterName: resolveRoster(row),
    }))
  } finally {
    client.release()
  }
}

/**
 * School-wide assignment list for admins: every assignment created by any
 * teacher in the school (including the admin's own, and archived ones).
 * Each row also carries a derived rosterName matched against the school's
 * saved presets (assignment_presets), falling back to whole-class rosters
 * labeled as "Form/Grade · Subject · Class Name".
 */
export async function getSchoolAssignments(schoolId: string): Promise<Assignment[]> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT a.*,
              u.name AS teacher_name,
              COALESCE(COUNT(s.id), 0)::int AS student_count,
              COALESCE(AVG(s.progress), 0)::float AS avg_progress,
              COUNT(s.id) FILTER (WHERE ${SUBMISSION_COMPLETED_SQL})::int AS completed_count,
              ARRAY_REMOVE(ARRAY_AGG(s.student_id), NULL) AS roster_ids
       FROM assignments a
       JOIN users u ON u.id = a.teacher_id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
       WHERE u.school_id = $1
       GROUP BY a.id, u.name
       ORDER BY a.created_at DESC`,
      [schoolId],
    )
    const presets = await getRosterPresets(client, schoolId)
    const classRefs = await getRosterClasses(client, schoolId)
    return result.rows.map((row) => ({
      ...mapAssignmentRow(row),
      rosterName: resolveRosterLabel(row, presets, classRefs),
    }))
  } finally {
    client.release()
  }
}

/** Every assignment across all schools (super-admin oversight view). */
export async function getAllAssignments(): Promise<Assignment[]> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT a.*,
              u.name AS teacher_name,
              sc.name AS school_name,
              COALESCE(COUNT(s.id), 0)::int AS student_count,
              COALESCE(AVG(s.progress), 0)::float AS avg_progress,
              COUNT(s.id) FILTER (WHERE ${SUBMISSION_COMPLETED_SQL})::int AS completed_count,
              ARRAY_REMOVE(ARRAY_AGG(s.student_id), NULL) AS roster_ids
       FROM assignments a
       JOIN users u ON u.id = a.teacher_id
       LEFT JOIN schools sc ON sc.id = u.school_id
       LEFT JOIN assignment_submissions s ON s.assignment_id = a.id
       GROUP BY a.id, u.name, sc.name
       ORDER BY a.created_at DESC`,
    )
    // Student ids belong to exactly one school, so cross-school set
    // matching is safe: only the student's own school presets can match.
    // Class ids are globally unique, so the stored-picks lookup is too.
    const presets = await getRosterPresets(client)
    const classRefs = await getRosterClasses(client)
    return result.rows.map((row) => ({
      ...mapAssignmentRow(row),
      rosterName: resolveRosterLabel(row, presets, classRefs),
      schoolName: (row.school_name as string) || undefined,
    }))
  } finally {
    client.release()
  }
}

interface RosterPresetRef {
  name: string
  studentIds: Set<string>
}

/** Class roster candidate — carries the class id for stored-pick lookups. */
interface RosterClassRef extends RosterPresetRef {
  id: string
}

function rowToPresetRef(row: Record<string, unknown>): RosterPresetRef {
  const ids = Array.isArray(row.student_ids) ? (row.student_ids as string[]) : []
  return { name: row.name as string, studentIds: new Set(ids) }
}

/** Load saved roster presets for roster-name matching (all schools when schoolId is omitted). */
async function getRosterPresets(
  client: PoolClient,
  schoolId?: string,
): Promise<RosterPresetRef[]> {
  const { rows } = await client.query(
    schoolId
      ? `SELECT name, student_ids FROM assignment_presets
         WHERE school_id = $1 ORDER BY name ASC`
      : `SELECT name, student_ids FROM assignment_presets ORDER BY name ASC`,
    schoolId ? [schoolId] : [],
  )
  return rows.map(rowToPresetRef)
}

/**
 * Load classes (with their member ids) as roster-name candidates, labeled in
 * the canonical "Form/Grade · Subject · Class Name" format. Classes with no
 * members are skipped (they can never match an assignment roster).
 */
async function getRosterClasses(
  client: PoolClient,
  schoolId?: string,
): Promise<RosterClassRef[]> {
  const { rows } = await client.query(
    schoolId
      ? `SELECT c.id AS id,
                concat_ws(' · ', g.name, sub.name, c.name) AS name,
                ARRAY_REMOVE(ARRAY_AGG(cm.student_id), NULL) AS student_ids
         FROM classes c
         JOIN class_members cm ON cm.class_id = c.id
         LEFT JOIN subjects sub ON sub.id = c.subject_id
         LEFT JOIN grades g ON g.id = c.grade_id
         WHERE c.school_id = $1
         GROUP BY c.id, sub.name, g.name
         ORDER BY name ASC`
      : `SELECT c.id AS id,
                concat_ws(' · ', g.name, sub.name, c.name) AS name,
                ARRAY_REMOVE(ARRAY_AGG(cm.student_id), NULL) AS student_ids
         FROM classes c
         JOIN class_members cm ON cm.class_id = c.id
         LEFT JOIN subjects sub ON sub.id = c.subject_id
         LEFT JOIN grades g ON g.id = c.grade_id
         GROUP BY c.id, sub.name, g.name
         ORDER BY name ASC`,
    schoolId ? [schoolId] : [],
  )
  return rows.map((row: Record<string, unknown>) => ({
    ...rowToPresetRef(row),
    id: row.id as string,
  }))
}

/**
 * Label an assignment row from its roster. Explicitly picked class ids
 * (assignments.class_ids, written by the create/edit dialogs) win and are
 * resolved live against the classes table so renames propagate — set
 * matching cannot disambiguate them because two classes may share the same
 * students. Multiple picks join with ", ". Falls back to the legacy
 * roster-id set matching (preset first, then class) when no stored pick
 * resolves (legacy rows, preset rosters, or every picked class deleted).
 * Candidates must be pre-sorted by name for deterministic exact-match results.
 */
function resolveRosterLabel(
  row: Record<string, unknown>,
  presets: RosterPresetRef[],
  classRefs: RosterClassRef[],
): string | undefined {
  const pickedIds = normalizeClassIds(row.class_ids)
  if (pickedIds.length > 0) {
    const nameById = new Map(classRefs.map((c) => [c.id, c.name]))
    const names = pickedIds
      .map((id) => nameById.get(id))
      .filter((name): name is string => !!name)
    if (names.length > 0) return names.join(", ")
  }
  const rosterIds = Array.isArray(row.roster_ids) ? (row.roster_ids as string[]) : []
  return resolveRosterName(rosterIds, presets) ?? resolveRosterName(rosterIds, classRefs)
}

/**
 * Resolve an assignment's roster name by matching its student-id set against
 * a list of roster candidates (saved presets or classes):
 *   1. exact set equality → that candidate's name
 *   2. else the smallest candidate whose set contains the roster (tolerates
 *      stale ids from students who have since left the preset/class)
 *   3. else undefined → rendered as "Custom"
 * Candidates must be pre-sorted by name for deterministic exact-match results.
 */
function resolveRosterName(
  rosterIds: string[],
  presets: RosterPresetRef[],
): string | undefined {
  if (rosterIds.length === 0 || presets.length === 0) return undefined
  for (const p of presets) {
    if (
      p.studentIds.size === rosterIds.length &&
      rosterIds.every((id) => p.studentIds.has(id))
    ) {
      return p.name
    }
  }
  let best: RosterPresetRef | undefined
  for (const p of presets) {
    if (p.studentIds.size < rosterIds.length) continue
    if (rosterIds.every((id) => p.studentIds.has(id))) {
      if (!best || p.studentIds.size < best.studentIds.size) best = p
    }
  }
  return best?.name
}

export async function getAssignmentsForStudent(studentId: string): Promise<Assignment[]> {
  const client = await getClient()
  try {
    // roster_ids aggregates the assignment's FULL roster via a correlated
    // subquery — the outer join only carries this student's submission, but
    // the class label is matched against the whole roster's member set.
    const result = await client.query(
      `SELECT a.*,
              u.name AS teacher_name,
              1::int AS student_count,
              s.progress AS avg_progress,
              s.last_viewed_at,
              s.submitted_at,
              s.student_session_id,
              ARRAY_REMOVE((SELECT ARRAY_AGG(s2.student_id) FROM assignment_submissions s2
                            WHERE s2.assignment_id = a.id), NULL) AS roster_ids
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       LEFT JOIN users u ON u.id = a.teacher_id
       WHERE s.student_id = $1 AND a.status = 'active'
       ORDER BY a.created_at DESC`,
      [studentId],
    )
    const resolveRoster = await loadRosterNameResolver(
      client,
      await getSchoolForUser(studentId),
    )
    const assignments = result.rows.map((row) => ({
      ...mapAssignmentRow(row),
      rosterName: resolveRoster(row),
    }))
    // Attach student_session_id onto each assignment (typed via index signature)
    return assignments.map((a, i) => ({
      ...a,
      studentSessionId: result.rows[i].student_session_id ?? undefined,
    }))
  } finally {
    client.release()
  }
}

/**
 * Count of a student's active assignments that are not yet complete,
 * regardless of due date — drives the Header badge that reminds students
 * they have assignments waiting to be worked on. Completion follows
 * SUBMISSION_COMPLETED_SQL: required-activity assignments stay pending until
 * the auto-submit stamp, legacy ones until 100% progress.
 */
export async function getPendingAssignmentCount(studentId: string): Promise<number> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT COUNT(*)::int AS count
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.student_id = $1
         AND a.status = 'active'
         AND NOT ${SUBMISSION_COMPLETED_SQL}`,
      [studentId],
    )
    return result.rows[0]?.count ?? 0
  } finally {
    client.release()
  }
}

export async function getAssignment(
  assignmentId: string,
  requesterId: string,
  requesterRole: UserRole,
): Promise<Assignment | null> {
  const client = await getClient()
  try {
    // Converge the cached submission progress before the AVG query below
    // reads it — the tagline, the roster and the list cards all read
    // assignment_submissions.progress and must agree.
    await syncAssignmentProgressCache(client, assignmentId)
    const result = await client.query(
      `SELECT a.*,
              COALESCE(COUNT(s_all.id), 0)::int AS student_count,
              COALESCE(AVG(s_all.progress), 0)::float AS avg_progress,
              COUNT(s_all.id) FILTER (WHERE (
                CASE WHEN jsonb_array_length(a.required_activities) > 0
                     THEN s_all.submitted_at IS NOT NULL
                     ELSE COALESCE(s_all.progress, 0) >= 100 END))::int AS completed_count,
              ARRAY_REMOVE((SELECT ARRAY_AGG(s2.student_id) FROM assignment_submissions s2
                            WHERE s2.assignment_id = a.id), NULL) AS roster_ids
       FROM assignments a
       LEFT JOIN assignment_submissions s_all ON s_all.assignment_id = a.id
       WHERE a.id = $1
       GROUP BY a.id`,
      [assignmentId],
    )
    if (result.rows.length === 0) return null

    const assignment = mapAssignmentRow(result.rows[0])
    // Class label for the /assignments card subtitle and the Excel export.
    // Scoped to the assignment teacher's school — a super-admin's own school
    // may differ from the school the roster presets/classes live in.
    const resolveRoster = await loadRosterNameResolver(
      client,
      await getSchoolForUser(assignment.teacherId),
    )
    assignment.rosterName = resolveRoster(result.rows[0])

    // RBAC: teacher owns it; student is on roster; admin/super-admin at school level
    if (requesterRole === "super-admin") return assignment
    if (requesterRole === "admin") {
      // Admin sees assignments in their school
      const [teacherSchool, requesterSchool] = await Promise.all([
        getSchoolForUser(assignment.teacherId),
        getSchoolForUser(requesterId),
      ])
      if (teacherSchool && teacherSchool === requesterSchool) return assignment
      return null
    }
    if (requesterRole === "teacher") {
      return assignment.teacherId === requesterId ? assignment : null
    }
    // Student: only if on roster — also attach their personal session id,
    // their individual progress (not the cross-student AVG from the main
    // query), and their cached scores for the scores summary card.
    const sub = await client.query(
      `SELECT student_session_id, progress, test_completed, submitted_at,
              test_score, vocabulary_quiz_score, spelling_game_best_score,
              spelling_game_accuracy, grammar_quiz_score, grammar_game_best_score,
              grammar_game_accuracy
       FROM assignment_submissions
       WHERE assignment_id = $1 AND student_id = $2`,
      [assignmentId, requesterId],
    )
    if (sub.rows.length === 0) return null
    // Archived assignments are hidden from students (kept for teacher reference)
    if (assignment.status === "archived") return null
    const r = sub.rows[0]
    return {
      ...assignment,
      studentSessionId: r.student_session_id ?? undefined,
      avgProgress: r.progress ?? 0,
      testCompleted: r.test_completed ?? false,
      submittedAt: r.submitted_at ? new Date(r.submitted_at).toISOString() : null,
      testScore: r.test_score,
      vocabularyQuizScore: r.vocabulary_quiz_score,
      spellingGameBestScore: r.spelling_game_best_score,
      spellingGameAccuracy: r.spelling_game_accuracy,
      grammarQuizScore: r.grammar_quiz_score,
      grammarGameBestScore: r.grammar_game_best_score,
      grammarGameAccuracy: r.grammar_game_accuracy,
    }
  } finally {
    client.release()
  }
}

export async function getAssignmentRoster(
  assignmentId: string,
  requesterId: string,
  requesterRole: UserRole,
): Promise<AssignmentSubmission[] | null> {
  const client = await getClient()
  try {
    // Verify access
    const assignment = await getAssignment(assignmentId, requesterId, requesterRole)
    if (!assignment) return null

    const result = await client.query(
      `SELECT s.*,
              u.name AS student_name,
              u.email AS student_email,
              u.image AS student_image
       FROM assignment_submissions s
       JOIN users u ON u.id = s.student_id
       WHERE s.assignment_id = $1
       ORDER BY u.name, u.email`,
      [assignmentId],
    )
    return result.rows.map((row) => ({
      id: row.id,
      assignmentId: row.assignment_id,
      studentId: row.student_id,
      studentName: row.student_name,
      studentEmail: row.student_email,
      studentImage: row.student_image,
      studentSessionId: row.student_session_id,
      progress: row.progress ?? 0,
      testScore: row.test_score,
      testCompleted: row.test_completed ?? false,
      vocabularyQuizScore: row.vocabulary_quiz_score,
      spellingGameBestScore: row.spelling_game_best_score,
      spellingGameAccuracy: row.spelling_game_accuracy,
      grammarQuizScore: row.grammar_quiz_score,
      grammarGameBestScore: row.grammar_game_best_score,
      grammarGameAccuracy: row.grammar_game_accuracy,
      lastViewedAt: row.last_viewed_at ? new Date(row.last_viewed_at).toISOString() : null,
      submittedAt: row.submitted_at ? new Date(row.submitted_at).toISOString() : null,
      createdAt: new Date(row.created_at).toISOString(),
    }))
  } finally {
    client.release()
  }
}

export interface UpdateAssignmentInput {
  title?: string
  description?: string
  subject?: string
  dueDate?: string | null
  status?: AssignmentStatus
}

export async function updateAssignment(
  assignmentId: string,
  teacherId: string,
  updates: UpdateAssignmentInput,
): Promise<boolean> {
  const client = await getClient()
  try {
    const sets: string[] = []
    const values: unknown[] = []
    let i = 1

    if (updates.title !== undefined) {
      sets.push(`title = $${i++}`)
      values.push(updates.title.trim())
    }
    if (updates.description !== undefined) {
      sets.push(`description = $${i++}`)
      values.push(updates.description.trim())
    }
    if (updates.subject !== undefined) {
      sets.push(`subject = $${i++}`)
      values.push(updates.subject.trim())
    }
    if (updates.dueDate !== undefined) {
      sets.push(`due_date = $${i++}`)
      values.push(updates.dueDate ? new Date(updates.dueDate) : null)
    }
    if (updates.status !== undefined) {
      sets.push(`status = $${i++}`)
      values.push(updates.status)
    }

    if (sets.length === 0) return true
    sets.push(`updated_at = NOW()`)
    values.push(assignmentId, teacherId)

    const result = await client.query(
      `UPDATE assignments SET ${sets.join(", ")}
       WHERE id = $${i++} AND teacher_id = $${i++}`,
      values,
    )
    return (result.rowCount ?? 0) > 0
  } finally {
    client.release()
  }
}

/** Student ids currently on an assignment's roster (submission rows). */
export async function getAssignmentStudentIds(assignmentId: string): Promise<string[]> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT student_id FROM assignment_submissions WHERE assignment_id = $1`,
      [assignmentId],
    )
    return result.rows.map((row) => row.student_id as string)
  } finally {
    client.release()
  }
}

/**
 * SQL fragment: true when a submission/session pair is "un-started" — the
 * submission was never viewed or submitted AND the session row shows no
 * student-authored work. The stripped snapshot ships with AI content
 * present, so progress alone can't discriminate — only student-authored
 * fields can. Aliases: s = assignment_submissions, r = reading_sessions.
 */
const UNSTARTED_SESSION_SQL = `
  s.last_viewed_at IS NULL
  AND s.submitted_at IS NULL
  AND COALESCE(r.student_prediction, '') = ''
  AND r.test_completed = FALSE
  AND COALESCE(r.tests_completed, 0) = 0
  AND COALESCE(r.vocab_quizzes_completed, 0) = 0
  AND COALESCE(r.spelling_games_completed, 0) = 0
  AND COALESCE(r.grammar_quizzes_completed, 0) = 0
  AND COALESCE(r.grammar_games_completed, 0) = 0
  AND COALESCE(r.chat_history, '[]'::jsonb) = '[]'::jsonb
  AND COALESCE(r.glossary_ratings, '{}'::jsonb) = '{}'::jsonb`

/**
 * Collect the ids of an assignment's un-started student sessions (optionally
 * restricted to specific students). MUST run before the submission rows are
 * deleted — they carry the student_session_id links this query joins on.
 */
async function collectUnstartedSessionIds(
  client: PoolClient,
  assignmentId: string,
  studentIds?: string[],
): Promise<string[]> {
  const res = await client.query(
    `SELECT s.student_session_id
     FROM assignment_submissions s
     JOIN reading_sessions r ON r.id = s.student_session_id
     WHERE s.assignment_id = $1
       AND ${UNSTARTED_SESSION_SQL}
       ${studentIds ? "AND s.student_id = ANY($2)" : ""}`,
    studentIds ? [assignmentId, studentIds] : [assignmentId],
  )
  return res.rows
    .map((row: { student_session_id: string | null }) => row.student_session_id)
    .filter((id: string | null): id is string => !!id)
}

/**
 * Delete student working-copy sessions by id. Guarded by assignment_id +
 * source so a stale/foreign id can never delete a row this operation
 * didn't own. Returns the number of rows removed.
 */
async function deleteAssignmentSessionCopies(
  client: PoolClient,
  sessionIds: string[],
  assignmentId: string,
): Promise<number> {
  if (sessionIds.length === 0) return 0
  const removed = await client.query(
    `DELETE FROM reading_sessions
     WHERE id = ANY($1::text[]) AND assignment_id = $2 AND source = 'assignment'`,
    [sessionIds, assignmentId],
  )
  return removed.rowCount ?? 0
}

export interface UpdateAssignmentRosterResult {
  added: string[]
  removed: string[]
}

/**
 * Replace an assignment's roster with the given student ids. Newly added
 * students receive a fresh working session + submission row created from
 * the frozen assignment snapshot (same rows createAssignment writes).
 * Removed students' submission rows are deleted and their un-started
 * session copies are removed — the same semantics as deleting a whole
 * assignment. A removed student's started session copy stays in their
 * history (reading_sessions.assignment_id is a soft link, no FK).
 *
 * `classIds` (when provided) replaces assignments.class_ids even when the
 * roster itself is unchanged — the Edit dialog always sends both, and a
 * label-only re-pick must stick (the updated_at trigger bumps the row).
 */
export async function updateAssignmentRoster(
  assignmentId: string,
  newStudentIds: string[],
  classIds?: string[],
): Promise<UpdateAssignmentRosterResult> {
  const client = await getClient()
  try {
    const snapshotRes = await client.query(
      `SELECT source_session_snapshot, class_ids FROM assignments WHERE id = $1`,
      [assignmentId],
    )
    if (snapshotRes.rows.length === 0) return { added: [], removed: [] }
    const snapshot = snapshotRes.rows[0].source_session_snapshot as Record<string, unknown>
    const nextClassIds = classIds !== undefined ? normalizeClassIds(classIds) : undefined
    const picksChanged =
      nextClassIds !== undefined &&
      JSON.stringify(nextClassIds) !==
        JSON.stringify(normalizeClassIds(snapshotRes.rows[0].class_ids))

    const currentRes = await client.query(
      `SELECT student_id FROM assignment_submissions WHERE assignment_id = $1`,
      [assignmentId],
    )
    const currentIds = new Set(currentRes.rows.map((row) => row.student_id as string))
    const nextIds = new Set(newStudentIds)
    const added = [...nextIds].filter((id) => !currentIds.has(id))
    const removed = [...currentIds].filter((id) => !nextIds.has(id))
    const rosterChanged = added.length > 0 || removed.length > 0
    if (!rosterChanged && !picksChanged) return { added: [], removed: [] }

    await client.query("BEGIN")
    try {
      if (removed.length > 0) {
        // Collect un-started copies while the submission rows (and their
        // student_session_id links) still exist, then drop submissions and
        // the collected sessions together.
        const removedUnstartedIds = await collectUnstartedSessionIds(
          client,
          assignmentId,
          removed,
        )
        await client.query(
          `DELETE FROM assignment_submissions
           WHERE assignment_id = $1 AND student_id = ANY($2)`,
          [assignmentId, removed],
        )
        await deleteAssignmentSessionCopies(client, removedUnstartedIds, assignmentId)
      }
      const newSessionIds: string[] = []
      for (const studentId of added) {
        newSessionIds.push(
          await insertStudentAssignmentSession(client, assignmentId, studentId, snapshot),
        )
      }
      if (picksChanged) {
        await client.query(
          `UPDATE assignments SET class_ids = $2::jsonb, updated_at = NOW() WHERE id = $1`,
          [assignmentId, JSON.stringify(nextClassIds)],
        )
      } else if (rosterChanged) {
        await client.query(`UPDATE assignments SET updated_at = NOW() WHERE id = $1`, [
          assignmentId,
        ])
      }
      await client.query("COMMIT")

      // Seed initial progress for new student sessions (fire-and-forget,
      // same as createAssignment).
      for (const sessionId of newSessionIds) {
        syncSubmissionMetrics(sessionId).catch(() => {})
      }
      return { added, removed }
    } catch (error) {
      await client.query("ROLLBACK")
      throw error
    }
  } finally {
    client.release()
  }
}

/**
 * Resolve the set of student ids the requester is allowed to assign to.
 *   - super-admin: any student across all schools
 *   - admin: any student in their school
 *   - teacher: students in the classes the teacher owns, plus the members
 *     of the single preset applied with the request (admin-curated rosters
 *     may extend beyond the teacher's classes; hand-picking students from
 *     presets that were not applied is not allowed)
 */
export async function resolveAssignableStudentIds(
  requesterId: string,
  role: string,
  presetStudentIds?: string[],
): Promise<string[]> {
  if (role === "super-admin") {
    const all = await getAllUsers()
    return all.filter((u) => u.role === "student" && !u.banned).map((u) => u.id)
  }
  const schoolId = await getSchoolForUser(requesterId)
  if (role === "teacher") {
    // Class members and preset members alike must be current, non-banned
    // students in the school. class_members rows are not role-checked at
    // the membership API, so re-verify every id here.
    const schoolStudentIds = new Set(
      schoolId
        ? (await getUsersInSchool(schoolId))
            .filter((u) => u.role === "student" && !u.banned)
            .map((u) => u.id)
        : [],
    )
    const ids = new Set<string>()
    for (const cls of await getClassesForTeacher(requesterId)) {
      for (const m of await getClassMembers(cls.id)) {
        if (schoolStudentIds.has(m.studentId)) ids.add(m.studentId)
      }
    }
    for (const id of presetStudentIds ?? []) {
      if (schoolStudentIds.has(id)) ids.add(id)
    }
    return [...ids]
  }
  if (!schoolId) return []
  const users = await getUsersInSchool(schoolId)
  return users.filter((u) => u.role === "student" && !u.banned).map((u) => u.id)
}

/**
 * Filter the explicit class ids sent by the create/edit dialogs down to
 * classes the requester may base an assignment roster on:
 *   - super-admin: any existing class
 *   - admin: classes in their school
 *   - teacher: the classes they own
 * Out-of-scope/unknown ids are dropped — class_ids only drive the derived
 * roster label, but they must never name a class outside the requester's
 * reach.
 */
export async function resolveAssignableClassIds(
  requesterId: string,
  role: string,
  classIds: string[],
): Promise<string[]> {
  const wanted = normalizeClassIds(classIds)
  if (wanted.length === 0) return []
  const client = await getClient()
  try {
    if (role === "teacher") {
      const own = new Set((await getClassesForTeacher(requesterId)).map((c) => c.id))
      return wanted.filter((id) => own.has(id))
    }
    if (role === "admin") {
      const schoolId = await getSchoolForUser(requesterId)
      if (!schoolId) return []
      const { rows } = await client.query(`SELECT id FROM classes WHERE school_id = $1`, [
        schoolId,
      ])
      const inSchool = new Set(rows.map((row) => row.id as string))
      return wanted.filter((id) => inSchool.has(id))
    }
    // super-admin: any existing class
    const { rows } = await client.query(`SELECT id FROM classes WHERE id = ANY($1::text[])`, [
      wanted,
    ])
    const found = new Set(rows.map((row) => row.id as string))
    return wanted.filter((id) => found.has(id))
  } finally {
    client.release()
  }
}

export interface DeleteAssignmentResult {
  deleted: boolean
  removedSessions: number
}

/**
 * Delete an assignment (submissions cascade) and — always — the students'
 * un-started working copies from reading_sessions, so they vanish from every
 * view (student dashboard, teacher dashboard, Student Data) for every role.
 * Started sessions are kept: they survive in the student's history
 * (reading_sessions.assignment_id is a soft link, no FK).
 */
export async function deleteAssignment(
  assignmentId: string,
  teacherId: string,
): Promise<DeleteAssignmentResult> {
  const client = await getClient()
  try {
    await client.query("BEGIN")

    // Collect un-started session ids BEFORE deleting the assignment —
    // assignment_submissions cascade away with the parent row, taking the
    // student_session_id links with them.
    const unstartedSessionIds = await collectUnstartedSessionIds(client, assignmentId)

    const result = await client.query(
      `DELETE FROM assignments WHERE id = $1 AND teacher_id = $2`,
      [assignmentId, teacherId],
    )
    if ((result.rowCount ?? 0) === 0) {
      await client.query("ROLLBACK")
      return { deleted: false, removedSessions: 0 }
    }

    const removedSessions = await deleteAssignmentSessionCopies(
      client,
      unstartedSessionIds,
      assignmentId,
    )

    await client.query("COMMIT")
    return { deleted: true, removedSessions }
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

/**
 * Mark a student's submission as viewed. Called when the student opens the
 * assignment session in the reading page.
 */
export async function markSubmissionViewed(
  assignmentId: string,
  studentId: string,
): Promise<void> {
  const client = await getClient()
  try {
    await client.query(
      `UPDATE assignment_submissions
       SET last_viewed_at = NOW()
       WHERE assignment_id = $1 AND student_id = $2`,
      [assignmentId, studentId],
    )
  } finally {
    client.release()
  }
}

/**
 * Map a reading_sessions DB row (progress-relevant columns) to the input
 * shape of calculateAssignmentProgress. Shared by syncSubmissionMetrics
 * (single session, after a student save) and syncAssignmentProgressCache
 * (whole roster, on read) so both always compute identical progress.
 */
function progressInputFromRow(row: Record<string, unknown>): Partial<ReadingStore> {
  // pg values are typed (number/string/boolean) or NULL — coerce defensively.
  // BIGINT (e.g. visualization_generated_at) and NUMERIC columns arrive as
  // strings, so numbers must be parsed rather than type-checked, otherwise
  // those steps silently count as 0 (the roster was stuck at 14/15 = 93%).
  const str = (v: unknown): string => (typeof v === "string" ? v : "")
  const num = (v: unknown): number => {
    const n = typeof v === "number" ? v : typeof v === "string" ? Number(v) : 0
    return Number.isFinite(n) ? n : 0
  }
  const bool = (v: unknown): boolean => v === true
  return {
    extractedText: str(row.extracted_text),
    preReading: (row.pre_reading ?? null) as Partial<ReadingStore>["preReading"],
    studentPrediction: str(row.student_prediction),
    collocations: (row.collocations ?? []) as Partial<ReadingStore>["collocations"],
    summary: str(row.summary),
    mindMap: str(row.mind_map),
    visualizationGeneratedAt: num(row.visualization_generated_at),
    adaptedText: str(row.adapted_text),
    testCompleted: bool(row.test_completed),
    analyzedSentences: (row.analyzed_sentences ?? {}) as Partial<ReadingStore>["analyzedSentences"],
    highlightedWords: (row.highlighted_words ?? []) as Partial<ReadingStore>["highlightedWords"],
    glossary: (row.glossary ?? []) as Partial<ReadingStore>["glossary"],
    spellingGameBestScore: num(row.spelling_game_best_score),
    vocabularyQuizScore: num(row.vocabulary_quiz_score),
    grammarQuizCompleted: bool(row.grammar_quiz_completed),
    grammarQuizScore: num(row.grammar_quiz_score),
    grammarScrambleHighScore: num(row.grammar_scramble_high_score),
    grammarWorkshopHighScore: num(row.grammar_workshop_high_score),
    grammarSurgeryHighScore: num(row.grammar_surgery_high_score),
    grammarRouletteHighScore: num(row.grammar_roulette_high_score),
    grammarDuelHighScore: num(row.grammar_duel_high_score),
    grammarGalaxyHighScore: num(row.grammar_galaxy_high_score),
  }
}

/**
 * Sync cached metrics on an assignment_submissions row from the student's
 * latest session data. Reads the FULL session row from the DB so that partial
 * updates (which only carry the changed fields) don't zero-out fields that
 * weren't included in the current save payload.
 * Called from updateReadingSession after COMMIT. No-op if the session isn't
 * linked to any assignment.
 */
export async function syncSubmissionMetrics(
  studentSessionId: string,
): Promise<void> {
  const client = await getClient()
  try {
    // Fetch the full session row so calculateAssignmentProgress sees all fields.
    // The per-activity completion counters are also fetched so the cached
    // scores below can distinguish "not started" (→ NULL, renders as "-" in the
    // roster) from a genuine 0 score (→ 0, renders as "0").
    const sessionRes = await client.query(
      `SELECT extracted_text, pre_reading, student_prediction, collocations,
              summary, mind_map, visualization_image, visualization_generated_at,
              adapted_text, test_completed, analyzed_sentences, highlighted_words,
              glossary, spelling_game_best_score, spelling_game_accuracy, vocabulary_quiz_score,
              grammar_quiz_completed, grammar_quiz_score,
              grammar_scramble_high_score, grammar_workshop_high_score,
              grammar_surgery_high_score, grammar_roulette_high_score,
              grammar_duel_high_score, grammar_galaxy_high_score, grammar_game_accuracy,
              test_score, vocab_quizzes_completed, spelling_games_completed,
              grammar_games_completed
       FROM reading_sessions WHERE id = $1`,
      [studentSessionId],
    )
    if (sessionRes.rows.length === 0) return

    const row = sessionRes.rows[0]
    // Map DB row to the shape expected by calculateAssignmentProgress
    // (progress fields via the shared mapper; score/accuracy extras on top)
    const session: Partial<ReadingStore> = {
      ...progressInputFromRow(row),
      visualizationImage: row.visualization_image ?? "",
      spellingGameAccuracy: row.spelling_game_accuracy ?? 0,
      grammarGameAccuracy: row.grammar_game_accuracy ?? 0,
      testScore: row.test_score ?? 0,
    }

    const progress = calculateAssignmentProgress(session as ReadingStore)
    const grammarGameBest = grammarGameBestScore(session as ReadingStore)

    // Derive cached scores using each activity's completion flag as the
    // discriminator: not-yet-played → NULL (renders "-"), completed → the real
    // score (including a legitimate 0).
    const grammarGamesPlayed = (row.grammar_games_completed || 0) > 0
    const cachedTestScore = row.test_completed ? row.test_score ?? 0 : null
    const cachedVocabScore =
      (row.vocab_quizzes_completed || 0) > 0 ? row.vocabulary_quiz_score ?? 0 : null
    const cachedSpellingScore =
      (row.spelling_games_completed || 0) > 0 ? row.spelling_game_best_score ?? 0 : null
    const cachedSpellingAccuracy =
      (row.spelling_games_completed || 0) > 0 ? row.spelling_game_accuracy ?? 0 : null
    const cachedGrammarQuizScore = row.grammar_quiz_completed
      ? row.grammar_quiz_score ?? 0
      : null
    const cachedGrammarGameBest = grammarGamesPlayed ? grammarGameBest : null
    const cachedGrammarGameAccuracy = grammarGamesPlayed ? row.grammar_game_accuracy ?? 0 : null

    await client.query(
      `UPDATE assignment_submissions SET
         progress = $1,
         test_score = $2,
         test_completed = $3,
         vocabulary_quiz_score = $4,
         spelling_game_best_score = $5,
         grammar_quiz_score = $6,
         grammar_game_best_score = $7,
         grammar_game_accuracy = $8,
         spelling_game_accuracy = $9
       WHERE student_session_id = $10`,
      [
        progress,
        cachedTestScore,
        session.testCompleted ?? false,
        cachedVocabScore,
        cachedSpellingScore,
        cachedGrammarQuizScore,
        cachedGrammarGameBest,
        cachedGrammarGameAccuracy,
        cachedSpellingAccuracy,
        studentSessionId,
      ],
    )

    // Auto-submit: once every activity the teacher required is done, stamp
    // submitted_at (first time only) and log the submission.
    const reqRes = await client.query(
      `SELECT a.required_activities, s.assignment_id, s.student_id, a.title
       FROM assignment_submissions s
       JOIN assignments a ON a.id = s.assignment_id
       WHERE s.student_session_id = $1`,
      [studentSessionId],
    )
    const reqRow = reqRes.rows[0]
    const required = normalizeRequiredActivities(reqRow?.required_activities)
    if (
      required.length > 0 &&
      required.every((activity) =>
        isAssignmentActivityDone(activity, {
          testCompleted: session.testCompleted,
          vocabularyQuizScore: cachedVocabScore,
          spellingGameBestScore: cachedSpellingScore,
          grammarQuizScore: cachedGrammarQuizScore,
          grammarGameBestScore: cachedGrammarGameBest,
        }),
      )
    ) {
      const stamped = await client.query(
        `UPDATE assignment_submissions SET submitted_at = NOW()
         WHERE student_session_id = $1 AND submitted_at IS NULL`,
        [studentSessionId],
      )
      if ((stamped.rowCount ?? 0) > 0) {
        logActivity(reqRow.student_id as string, "assignment_submit", {
          details: { assignmentId: reqRow.assignment_id, title: reqRow.title },
        }).catch(() => {})
      }
    }
  } finally {
    client.release()
  }
}

/**
 * Recompute the cached `progress` of every submission on an assignment from
 * the students' live session rows and write back drifted rows (best-effort —
 * a failure here must never fail the read).
 *
 * Why: syncSubmissionMetrics only runs when a student SAVES. Copies whose
 * content was repaired after the fact (missing pre-reading/collocations
 * columns on copies created before that INSERT was fixed, or the backfill
 * migration restoring them) would otherwise keep their under-counted seed
 * progress forever, so the roster rows, the "Avg progress" tagline and the
 * assignment-list cards disagree. getAssignment runs this before its AVG
 * query so every view of the assignment converges on the same values.
 */
async function syncAssignmentProgressCache(
  client: PoolClient,
  assignmentId: string,
): Promise<void> {
  try {
    const { rows } = await client.query(
      `SELECT s.id AS submission_id, s.progress AS cached_progress, r.id AS session_row_id,
              r.extracted_text, r.pre_reading, r.student_prediction, r.collocations,
              r.summary, r.mind_map, r.visualization_generated_at, r.adapted_text,
              r.test_completed, r.analyzed_sentences, r.highlighted_words, r.glossary,
              r.spelling_game_best_score, r.vocabulary_quiz_score,
              r.grammar_quiz_completed, r.grammar_quiz_score,
              r.grammar_scramble_high_score, r.grammar_workshop_high_score,
              r.grammar_surgery_high_score, r.grammar_roulette_high_score,
              r.grammar_duel_high_score, r.grammar_galaxy_high_score
       FROM assignment_submissions s
       LEFT JOIN reading_sessions r ON r.id = s.student_session_id
       WHERE s.assignment_id = $1`,
      [assignmentId],
    )
    for (const row of rows) {
      // Deleted working copy (assignment_id is a soft link) — keep the cache.
      if (!row.session_row_id) continue
      const progress = calculateAssignmentProgress(
        progressInputFromRow(row) as ReadingStore,
      )
      if (progress !== (row.cached_progress ?? 0)) {
        await client.query(
          `UPDATE assignment_submissions SET progress = $1 WHERE id = $2`,
          [progress, row.submission_id],
        )
      }
    }
  } catch (error) {
    console.error("[assignments] Failed to re-sync submission progress:", error)
  }
}
