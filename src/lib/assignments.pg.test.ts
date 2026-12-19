// @vitest-environment node
import { describe, it, expect, vi, beforeAll } from "vitest";
import fs from "fs";
import path from "path";

// Real-Postgres tests of the assignment working-copy pipeline. They need the
// in-process engine, which is deliberately NOT a project dependency:
// `npm i --no-save @electric-sql/pglite` to run them; otherwise they are skipped.
//
// Covers the three layers of the roster-progress fix:
//   1. insertStudentAssignmentSession now persists the teacher-prepared
//      content (pre_reading, collocations, vocabulary_quiz,
//      generated_text_meta) so calculateProgress sees the same content steps
//      as the teacher's source session — the roster baseline matches the
//      sidebar / Learning Journey / Avg progress views instead of silently
//      dropping one step (40% -> 33%).
//   2. The per-item teacher answers never ship (grammarQuiz / vocabularyQuiz
//      are stripped by stripSessionForAssignment).
//   3. scripts/backfill-assignment-session-content.sql repairs copies created
//      before (1), and syncAssignmentProgressCache (via getAssignment)
//      re-converges the cached assignment_submissions.progress.
type Db = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: any[] }>;
  exec: (sql: string) => Promise<unknown>;
};
let db: Db = undefined as unknown as Db;
let pgliteMissing = false;
try {
  const moduleName = "@electric-sql/pglite";
  const { PGlite } = await import(/* @vite-ignore */ moduleName);
  db = new PGlite() as Db;
} catch {
  pgliteMissing = true;
}
vi.mock("@/lib/db", () => ({
  getPool: () => ({ query: (sql: string, values?: unknown[]) => db.query(sql, values) }),
  getClient: async () => ({
    query: (sql: string, values?: unknown[]) => db.query(sql, values),
    release: () => {},
  }),
}));

import {
  createAssignment,
  getAssignment,
  getAssignmentsForTeacher,
  getPendingAssignmentCount,
  syncSubmissionMetrics,
  updateAssignmentRoster,
} from "@/lib/assignments";
import { updateReadingSession } from "@/lib/sessions";
import type { ReadingStore } from "@/store/reading";

const TEACHER = "teacher-1";
const STUDENT = "student-1";

/** Source session with 6 completed CONTENT steps: extracted text, summary,
 *  mind map, adapted text, glossary and collocations (pre-reading content
 *  ships too, but the prediction is reset per student). 6/15 = 40%. */
function sourceSession(): ReadingStore {
  return {
    id: "src",
    docTitle: "Fix test",
    extractedText: "Once upon a time…",
    summary: "A summary",
    mindMap: "mind map json",
    adaptedText: "An adapted text",
    glossary: [{ word: "once" } as GlossaryEntry],
    collocations: [{ id: "c1", chunk: "once upon" } as CollocationChunk],
    preReading: { activationPrompts: ["a"], predictionPrompt: "p" } as unknown as PreReadingData,
    studentPrediction: "teacher's own prediction",
    generatedTextMeta: { model: "m" } as unknown as GeneratedTextMeta,
    grammarQuiz: [
      { id: "g1", question: "Q", correctAnswer: "a", userAnswer: "a", points: 1, earnedPoints: 1 },
    ],
    vocabularyQuiz: [
      { id: "v1", question: "Q", options: ["a", "b"], correctAnswer: "a", userAnswer: "a", wordRef: "once" },
    ],
  } as unknown as ReadingStore;
}

/** Column list mirrors insertStudentAssignmentSession / the queries under test.
 *  users is read by getSchoolForUser (v8.48 roster-name resolution in
 *  getAssignment); leaving it empty yields a no-op roster resolver, which is
 *  all these tests need. */
const SCHEMA = `
  CREATE TABLE users (
    id TEXT PRIMARY KEY,
    school_id TEXT
  );
  CREATE TABLE reading_sessions (
    id TEXT PRIMARY KEY, user_id TEXT, doc_title TEXT, source TEXT, student_age INT,
    extracted_text TEXT, generated_text_meta JSONB, summary TEXT, adapted_text TEXT,
    simplified_text TEXT, highlighted_words JSONB, analyzed_sentences JSONB, mind_map TEXT,
    visualization_image TEXT, visualization_generated_at BIGINT, reading_test JSONB,
    glossary JSONB, glossary_ratings JSONB, test_score INT, test_completed BOOLEAN,
    test_earned_points INT, test_total_points INT, test_show_chinese BOOLEAN, test_mode TEXT,
    vocabulary_quiz_score INT, spelling_game_best_score INT, spelling_game_accuracy INT,
    chat_history JSONB, tests_completed INT, vocab_quizzes_completed INT,
    spelling_games_completed INT, original_difficulty JSONB, adapted_difficulty JSONB,
    simplified_difficulty JSONB, include_glossary BOOLEAN, include_sentence_analysis BOOLEAN,
    grammar_topics JSONB, grammar_quiz JSONB, grammar_quiz_score INT, grammar_quiz_completed BOOLEAN,
    grammar_quizzes_completed INT, grammar_quiz_earned_points INT, grammar_quiz_total_points INT,
    grammar_generated_at BIGINT, grammar_quiz_completed_at BIGINT, grammar_highlight_enabled BOOLEAN,
    grammar_highlight_topic_id TEXT, grammar_quiz_mode TEXT,
    grammar_scramble_high_score INT, grammar_workshop_high_score INT,
    grammar_surgery_high_score INT, grammar_roulette_high_score INT, grammar_duel_high_score INT,
    grammar_galaxy_high_score INT,
    grammar_game_accuracy INT, grammar_games_completed INT, grammar_game_completed_at TIMESTAMPTZ,
    grammar_scramble_accuracy INT, grammar_workshop_accuracy INT, grammar_surgery_accuracy INT,
    grammar_roulette_accuracy INT, grammar_duel_accuracy INT, grammar_galaxy_accuracy INT,
    grammar_scramble_completed INT, grammar_workshop_completed INT, grammar_surgery_completed INT,
    grammar_roulette_completed INT, grammar_duel_completed INT, grammar_galaxy_completed INT,
    grammar_error_challenges JSONB, grammar_scramble_challenges JSONB,
    grammar_workshop_challenges JSONB, grammar_game_questions JSONB, grammar_galaxy_challenges JSONB,
    vocabulary_quiz JSONB, pre_reading JSONB, pre_reading_generated_at BIGINT,
    collocations JSONB, collocations_generated_at BIGINT,
    student_prediction TEXT, prediction_rating INT,
    assignment_id TEXT, created_at TIMESTAMPTZ, updated_at TIMESTAMPTZ,
    visualization_language TEXT,
    mind_map_language TEXT, summary_language TEXT
  );
  CREATE TABLE assignments (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    teacher_id TEXT NOT NULL, title TEXT NOT NULL, description TEXT DEFAULT '',
    subject TEXT DEFAULT '', source_session_id TEXT, source_session_snapshot JSONB,
    source_doc_title TEXT DEFAULT '', due_date TIMESTAMPTZ, applied_preset_id TEXT,
    class_ids JSONB NOT NULL DEFAULT '[]',
    required_activities JSONB NOT NULL DEFAULT '[]',
    status TEXT NOT NULL DEFAULT 'active',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(), updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  CREATE TABLE assignment_submissions (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    assignment_id TEXT NOT NULL, student_id TEXT NOT NULL, student_session_id TEXT,
    progress INT, test_score INT, test_completed BOOLEAN, vocabulary_quiz_score INT,
    spelling_game_best_score INT, grammar_quiz_score INT, grammar_game_best_score INT,
    grammar_game_accuracy INT, spelling_game_accuracy INT,
    last_viewed_at TIMESTAMPTZ, submitted_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
  -- logActivity writes here (fire-and-forget); the auto-submit test asserts on it.
  CREATE TABLE activity_logs (
    id TEXT PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id TEXT NOT NULL,
    activity_type TEXT NOT NULL,
    session_id TEXT,
    score INT,
    accuracy INT,
    details JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
  );
`;

beforeAll(async () => {
  if (pgliteMissing) return;
  await db.exec(SCHEMA);
});

async function submissionRow(assignmentId: string) {
  const { rows } = await db.query(
    `SELECT s.*, r.pre_reading, r.collocations, r.vocabulary_quiz, r.grammar_quiz,
            r.generated_text_meta
     FROM assignment_submissions s
     JOIN reading_sessions r ON r.id = s.student_session_id
     WHERE s.assignment_id = $1`,
    [assignmentId],
  );
  return rows[0];
}

describe.skipIf(pgliteMissing)("assignment working copies", () => {
  it("ships the teacher's pre-reading/collocations content and the correct progress baseline", async () => {
    const assignment = await createAssignment({
      teacherId: TEACHER,
      title: "T",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT],
    });

    // createAssignment seeds progress fire-and-forget; make it deterministic.
    const { rows } = await db.query(
      `SELECT student_session_id FROM assignment_submissions WHERE assignment_id = $1`,
      [assignment.id],
    );
    await syncSubmissionMetrics(rows[0].student_session_id);

    const row = await submissionRow(assignment.id);
    // Content the old INSERT dropped is present in the copy…
    expect(row.pre_reading).toMatchObject({ activationPrompts: ["a"] });
    expect(row.collocations).toEqual([{ id: "c1", chunk: "once upon" }]);
    expect(row.vocabulary_quiz.length).toBe(1);
    expect(row.generated_text_meta).toEqual({ model: "m" });
    // …without the teacher's per-item answers or prediction…
    expect(row.vocabulary_quiz[0].userAnswer).toBeUndefined();
    expect(row.grammar_quiz[0].userAnswer).toBeUndefined();
    expect(row.grammar_quiz[0].earnedPoints).toBeUndefined();
    // …so the baseline counts every content step: 6/15 = 40% (was 4/15 = 27%).
    expect(row.progress).toBe(40);
  });

  it("re-converges stale cached progress and Avg progress on read (getAssignment)", async () => {
    const assignment = await createAssignment({
      teacherId: TEACHER,
      title: "T2",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT],
    });
    await db.query(
      `UPDATE assignment_submissions SET progress = 27 WHERE assignment_id = $1`,
      [assignment.id],
    );

    const healed = await getAssignment(assignment.id, TEACHER, "teacher");
    expect(healed?.avgProgress).toBe(40);

    const row = await submissionRow(assignment.id);
    expect(row.progress).toBe(40);
  });

  it("stores the explicitly picked class ids and replaces them on edit", async () => {
    // Two classes can share the same students, so the label source must be
    // the teacher's explicit pick (deduped + sorted for stable comparison),
    // not a student-id set match — which is ambiguous for them.
    const assignment = await createAssignment({
      teacherId: TEACHER,
      title: "T3",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT],
      classIds: ["class-b", "class-a", "class-a"],
    });
    expect(assignment.classIds).toEqual(["class-a", "class-b"]);
    const { rows } = await db.query(
      `SELECT class_ids FROM assignments WHERE id = $1`,
      [assignment.id],
    );
    expect(rows[0].class_ids).toEqual(["class-a", "class-b"]);

    // A roster edit replaces the picks even when the roster itself is
    // unchanged (label-only re-pick must stick).
    await updateAssignmentRoster(assignment.id, [STUDENT], ["class-c"]);
    const { rows: replaced } = await db.query(
      `SELECT class_ids FROM assignments WHERE id = $1`,
      [assignment.id],
    );
    expect(replaced[0].class_ids).toEqual(["class-c"]);

    // Un-picking every class (teacher unchecked them) clears the column so
    // label resolution falls back to roster-id set matching.
    await updateAssignmentRoster(assignment.id, [STUDENT], []);
    const { rows: cleared } = await db.query(
      `SELECT class_ids FROM assignments WHERE id = $1`,
      [assignment.id],
    );
    expect(cleared[0].class_ids).toEqual([]);
  });

  it("backfills content into copies created before the fix (migration)", async () => {
    // Old-style copy: the columns were never written, grammar_quiz still
    // carries the teacher's per-item answers, snapshot unsanitized.
    const snapshot = {
      preReading: { activationPrompts: ["b"] },
      preReadingGeneratedAt: 123,
      collocations: [{ id: "c2", chunk: "look after" }],
      collocationsGeneratedAt: 456,
      vocabularyQuiz: [
        { id: "v2", question: "Q", options: ["a"], correctAnswer: "a", userAnswer: "a", wordRef: "x" },
      ],
      generatedTextMeta: { model: "m2" },
      grammarQuiz: [
        { id: "g2", question: "Q", correctAnswer: "a", userAnswer: "a", points: 1, earnedPoints: 1 },
      ],
    };
    const { rows: created } = await db.query(
      `INSERT INTO assignments (teacher_id, title, source_session_snapshot)
       VALUES ($1, 'old', $2) RETURNING id`,
      [TEACHER, JSON.stringify(snapshot)],
    );
    const assignmentId = created[0].id;
    await db.query(
      `INSERT INTO reading_sessions (id, user_id, doc_title, source, extracted_text, summary,
         adapted_text, glossary, grammar_quiz, assignment_id)
       VALUES ('old-copy', $1, 'd', 'assignment', 'text', 's', 'a', '[]', $2, $3)`,
      [STUDENT, JSON.stringify(snapshot.grammarQuiz), assignmentId],
    );
    await db.query(
      `INSERT INTO assignment_submissions (assignment_id, student_id, student_session_id, progress)
       VALUES ($1, $2, 'old-copy', 20)`,
      [assignmentId, STUDENT],
    );

    const migration = fs.readFileSync(
      path.join(process.cwd(), "scripts/backfill-assignment-session-content.sql"),
      "utf8",
    );
    await db.exec(migration);

    const row = await submissionRow(assignmentId);
    expect(row.pre_reading).toEqual({ activationPrompts: ["b"] });
    expect(row.collocations).toEqual([{ id: "c2", chunk: "look after" }]);
    expect(row.vocabulary_quiz[0].userAnswer).toBeUndefined();
    expect(row.grammar_quiz[0].userAnswer).toBeUndefined();
    expect(row.grammar_quiz[0].earnedPoints).toBeUndefined();
    expect(row.generated_text_meta).toEqual({ model: "m2" });

    // The frozen snapshot is sanitized too (used when the roster is extended).
    const { rows: aRows } = await db.query(
      `SELECT source_session_snapshot->'vocabularyQuiz' AS vq,
              source_session_snapshot->'grammarQuiz' AS gq
       FROM assignments WHERE id = $1`,
      [assignmentId],
    );
    expect(aRows[0].vq[0].userAnswer).toBeUndefined();
    expect(aRows[0].gq[0].userAnswer).toBeUndefined();

    // Reading the assignment heals the stale progress: text+summary+adapted
    // (3) + pre-reading content… prediction is the student's, so still off…
    // + collocations = 4/15 = 27%.
    const healed = await getAssignment(assignmentId, TEACHER, "teacher");
    expect(healed?.avgProgress).toBe(27);
  });
});

// ---------------------------------------------------------------------------
// Required activities (assignments.required_activities): the auto-submit
// stamp in syncSubmissionMetrics, the Header pending badge and the roster
// completed counts. Every test uses its own student ids so count assertions
// are absolute (no leakage from the working-copy tests above).
// ---------------------------------------------------------------------------

const REQUIRED_ALL = [
  "reading-test",
  "vocab-quiz",
  "spelling",
  "grammar-quiz",
  "grammar-game",
] as const;

const STUDENT_AUTO = "student-auto";
const STUDENT_ZERO = "student-zero";
const STUDENT_GAME = "student-game";
const STUDENT_PEND = "student-pending";
const STUDENT_C1 = "student-c1";
const STUDENT_C2 = "student-c2";

/** Update the student's working session (simulating a save payload), then run
 *  the post-save metric sync — the same path updateReadingSession uses. */
async function saveSession(sessionId: string, patch: Record<string, unknown>) {
  const keys = Object.keys(patch);
  if (keys.length > 0) {
    const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(", ");
    await db.query(
      `UPDATE reading_sessions SET ${sets} WHERE id = $${keys.length + 1}`,
      [...Object.values(patch), sessionId],
    );
  }
  await syncSubmissionMetrics(sessionId);
}

async function submissionFor(assignmentId: string, studentId: string) {
  const { rows } = await db.query(
    `SELECT * FROM assignment_submissions
     WHERE assignment_id = $1 AND student_id = $2`,
    [assignmentId, studentId],
  );
  expect(rows).toHaveLength(1);
  return rows[0];
}

async function submitLogCount(studentId: string) {
  const { rows } = await db.query(
    `SELECT COUNT(*)::int AS count FROM activity_logs
     WHERE user_id = $1 AND activity_type = 'assignment_submit'`,
    [studentId],
  );
  return rows[0].count as number;
}

/** The submit log is written fire-and-forget after the stamp — poll briefly
 *  until it lands instead of racing it. */
async function waitForSubmitLog(studentId: string) {
  for (let i = 0; i < 50; i++) {
    if ((await submitLogCount(studentId)) > 0) return;
    await new Promise((r) => setTimeout(r, 10));
  }
}

/** Seed an assignment + one submission directly. Bypasses createAssignment so
 *  no fire-and-forget seed syncs run — the cached progress is exactly what the
 *  test set, which the count-rule tests rely on. */
async function seedAssignment(opts: {
  title: string;
  requiredActivities?: string[];
  progress: number;
  submitted?: boolean;
  studentId: string;
}): Promise<string> {
  const { rows } = await db.query(
    `INSERT INTO assignments (teacher_id, title, source_session_snapshot, required_activities)
     VALUES ($1, $2, '{}', $3) RETURNING id`,
    [TEACHER, opts.title, JSON.stringify(opts.requiredActivities ?? [])],
  );
  const assignmentId = rows[0].id as string;
  await seedSubmission(assignmentId, opts.studentId, opts.progress, opts.submitted);
  return assignmentId;
}

async function seedSubmission(
  assignmentId: string,
  studentId: string,
  progress: number,
  submitted = false,
) {
  const sessionId = `sess-${assignmentId}-${studentId}`;
  await db.query(
    `INSERT INTO reading_sessions (id, user_id, doc_title, source, extracted_text)
     VALUES ($1, $2, 'd', 'assignment', 'text')`,
    [sessionId, studentId],
  );
  await db.query(
    `INSERT INTO assignment_submissions
       (assignment_id, student_id, student_session_id, progress, submitted_at)
     VALUES ($1, $2, $3, $4, $5)`,
    [assignmentId, studentId, sessionId, progress, submitted ? new Date() : null],
  );
}

describe.skipIf(pgliteMissing)("required activities (auto-submit / pending / completed)", () => {
  it("auto-submits only once every required activity is done, and logs exactly one event", async () => {
    const assignment = await createAssignment({
      teacherId: TEACHER,
      title: "auto-submit",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT_AUTO],
      requiredActivities: [...REQUIRED_ALL],
    });
    expect(assignment.requiredActivities).toEqual([...REQUIRED_ALL]);
    const { student_session_id: sessionId } = await submissionFor(assignment.id, STUDENT_AUTO);

    // One required activity done: no stamp, no log.
    await saveSession(sessionId, { test_completed: true, test_score: 7 });
    expect((await submissionFor(assignment.id, STUDENT_AUTO)).submitted_at).toBeNull();
    expect(await submitLogCount(STUDENT_AUTO)).toBe(0);

    // The remaining four: this save completes the last requirement.
    await saveSession(sessionId, {
      vocab_quizzes_completed: 1,
      vocabulary_quiz_score: 8,
      spelling_games_completed: 1,
      spelling_game_best_score: 90,
      spelling_game_accuracy: 80,
      grammar_quiz_completed: true,
      grammar_quiz_score: 5,
      grammar_games_completed: 1,
      grammar_scramble_high_score: 12,
    });
    const row = await submissionFor(assignment.id, STUDENT_AUTO);
    expect(row.submitted_at).not.toBeNull();
    await waitForSubmitLog(STUDENT_AUTO);

    // A re-save (e.g. another sync after later edits) must not double-log.
    await saveSession(sessionId, {});
    await new Promise((r) => setTimeout(r, 50));
    expect(await submitLogCount(STUDENT_AUTO)).toBe(1);

    // The student-facing assignment carries the checklist inputs.
    const studentView = await getAssignment(assignment.id, STUDENT_AUTO, "student");
    expect(studentView?.submittedAt).not.toBeNull();
    expect(studentView?.testCompleted).toBe(true);
    expect(studentView?.requiredActivities).toEqual([...REQUIRED_ALL]);
  });

  it("counts a finished activity with a zero score, and any one grammar game, as done", async () => {
    // Vocab quiz finished with a genuine 0 — "finished once" includes 0.
    // The cached-score NULL/0 discrimination must not treat 0 as unplayed.
    const zero = await createAssignment({
      teacherId: TEACHER,
      title: "zero-score",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT_ZERO],
      requiredActivities: ["vocab-quiz"],
    });
    const zeroSession = (await submissionFor(zero.id, STUDENT_ZERO)).student_session_id;
    await saveSession(zeroSession, { vocab_quizzes_completed: 1, vocabulary_quiz_score: 0 });
    const zeroRow = await submissionFor(zero.id, STUDENT_ZERO);
    expect(zeroRow.vocabulary_quiz_score).toBe(0);
    expect(zeroRow.submitted_at).not.toBeNull();

    // Grammar game: any one of the five (scramble here) satisfies it.
    const game = await createAssignment({
      teacherId: TEACHER,
      title: "one-game",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT_GAME],
      requiredActivities: ["grammar-game"],
    });
    const gameSession = (await submissionFor(game.id, STUDENT_GAME)).student_session_id;
    await saveSession(gameSession, { grammar_games_completed: 1, grammar_scramble_high_score: 12 });
    expect((await submissionFor(game.id, STUDENT_GAME)).submitted_at).not.toBeNull();
  });

  it("pending badge: required assignments stay pending until submitted, legacy ones until 100%", async () => {
    expect(await getPendingAssignmentCount(STUDENT_PEND)).toBe(0);

    // Required activities + cached progress 100% but never submitted → pending.
    const required = await seedAssignment({
      title: "pend-required",
      requiredActivities: ["reading-test"],
      progress: 100,
      studentId: STUDENT_PEND,
    });
    expect(await getPendingAssignmentCount(STUDENT_PEND)).toBe(1);

    // …until submitted (the auto-submit stamp) → not pending.
    await db.query(
      `UPDATE assignment_submissions SET submitted_at = NOW() WHERE assignment_id = $1`,
      [required],
    );
    expect(await getPendingAssignmentCount(STUDENT_PEND)).toBe(0);

    // Legacy (no required activities): 100% progress completes it, stamp or not.
    await seedAssignment({ title: "pend-legacy-100", progress: 100, studentId: STUDENT_PEND });
    expect(await getPendingAssignmentCount(STUDENT_PEND)).toBe(0);

    // Legacy below 100% → pending; archived ones never count.
    await seedAssignment({ title: "pend-legacy-40", progress: 40, studentId: STUDENT_PEND });
    await seedAssignment({ title: "pend-archived", progress: 40, studentId: STUDENT_PEND });
    await db.query(`UPDATE assignments SET status = 'archived' WHERE title = 'pend-archived'`);
    expect(await getPendingAssignmentCount(STUDENT_PEND)).toBe(1);
  });

  it("completed counts: required assignments count submissions, legacy ones count 100%", async () => {
    // Two students on one required assignment: one submitted (progress 40),
    // one at 100% progress but never submitted — only the former counts.
    const required = await seedAssignment({
      title: "done-required",
      requiredActivities: ["reading-test"],
      progress: 40,
      submitted: true,
      studentId: STUDENT_C1,
    });
    await seedSubmission(required, STUDENT_C2, 100);

    const listed = (await getAssignmentsForTeacher(TEACHER)).find((a) => a.id === required);
    expect(listed?.completedCount).toBe(1);
    expect(listed?.requiredActivities).toEqual(["reading-test"]);

    const single = await getAssignment(required, TEACHER, "teacher");
    expect(single?.completedCount).toBe(1);

    // Legacy rule unchanged: 100% progress counts without a submit stamp.
    const legacy = await seedAssignment({
      title: "done-legacy",
      progress: 100,
      studentId: STUDENT_C1,
    });
    const legacyListed = (await getAssignmentsForTeacher(TEACHER)).find((a) => a.id === legacy);
    expect(legacyListed?.completedCount).toBe(1);
  });
});

describe.skipIf(pgliteMissing)("assignment title rename propagation", () => {
  /** The teacher's source reading_sessions row (the Sessions-tab rename target). */
  function insertSourceSession(id: string) {
    return db.query(
      `INSERT INTO reading_sessions (id, user_id, doc_title, extracted_text)
       VALUES ($1, $2, 'Fix test', 'Source text')`,
      [id, TEACHER],
    );
  }

  function assignmentTitleState(assignmentId: string) {
    return db.query(
      `SELECT a.source_doc_title, a.source_session_snapshot->>'docTitle' AS snapshot_title,
              s.student_id, r.doc_title AS copy_title
       FROM assignments a
       JOIN assignment_submissions s ON s.assignment_id = a.id
       JOIN reading_sessions r ON r.id = s.student_session_id
       WHERE a.id = $1`,
      [assignmentId],
    );
  }

  it("a teacher rename of the source flows into copies, the assignment and its snapshot", async () => {
    await insertSourceSession("src-t1");
    const assignment = await createAssignment({
      teacherId: TEACHER,
      title: "T",
      sourceSessionId: "src-t1",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT],
    });

    // Baseline: every title surface carries the assignment-time title.
    let state = await assignmentTitleState(assignment.id);
    expect(state.rows[0].copy_title).toBe("Fix test");
    expect(state.rows[0].snapshot_title).toBe("Fix test");

    // The Sessions-tab rename PUTs { docTitle } for the teacher's source row.
    await updateReadingSession(TEACHER, "src-t1", { docTitle: "Renamed source" });

    state = await assignmentTitleState(assignment.id);
    // Student's Learning Journey / teacher's Student Data (the copy row)…
    expect(state.rows[0].copy_title).toBe("Renamed source");
    // …and the snapshot used by later roster additions.
    expect(state.rows[0].snapshot_title).toBe("Renamed source");
    const { rows: srcRows } = await db.query(
      `SELECT doc_title FROM reading_sessions WHERE id = 'src-t1'`,
    );
    expect(srcRows[0].doc_title).toBe("Renamed source");
    const { rows: aRows } = await db.query(
      `SELECT source_doc_title FROM assignments WHERE id = $1`,
      [assignment.id],
    );
    expect(aRows[0].source_doc_title).toBe("Renamed source");

    // Copies created later via "add students" build from the updated
    // snapshot, so the new student's copy also carries the renamed title.
    const { added } = await updateAssignmentRoster(assignment.id, [STUDENT, "student-2"]);
    expect(added).toEqual(["student-2"]);
    const { rows: copyTitles } = await db.query(
      `SELECT doc_title FROM reading_sessions WHERE assignment_id = $1`,
      [assignment.id],
    );
    expect(copyTitles.map((r: { doc_title: string }) => r.doc_title)).toEqual([
      "Renamed source",
      "Renamed source",
    ]);
  });

  it("a student renaming their own copy leaves the source and other copies alone", async () => {
    await insertSourceSession("src-t2");
    const assignment = await createAssignment({
      teacherId: TEACHER,
      title: "T",
      sourceSessionId: "src-t2",
      sourceSessionData: sourceSession(),
      studentIds: [STUDENT, "student-2"],
    });

    const { rows: mine } = await db.query(
      `SELECT student_session_id FROM assignment_submissions
       WHERE assignment_id = $1 AND student_id = $2`,
      [assignment.id, STUDENT],
    );
    const copyId = mine[0].student_session_id as string;

    // The student renames their own copy from their own Sessions tab — its
    // row has no assignment listing it as a source, so propagation no-ops.
    await updateReadingSession(STUDENT, copyId, { docTitle: "My own name" });

    const state = await assignmentTitleState(assignment.id);
    const byStudent = Object.fromEntries(
      state.rows.map((r: { student_id: string; copy_title: string }) => [
        r.student_id,
        r.copy_title,
      ]),
    );
    expect(byStudent[STUDENT]).toBe("My own name");
    expect(byStudent["student-2"]).toBe("Fix test");
    const { rows: aRows } = await db.query(
      `SELECT source_doc_title, source_session_snapshot->>'docTitle' AS snapshot_title
       FROM assignments WHERE id = $1`,
      [assignment.id],
    );
    expect(aRows[0].source_doc_title).toBe("Fix test");
    expect(aRows[0].snapshot_title).toBe("Fix test");
    const { rows: srcRows } = await db.query(
      `SELECT doc_title FROM reading_sessions WHERE id = 'src-t2'`,
    );
    expect(srcRows[0].doc_title).toBe("Fix test");
  });
});
