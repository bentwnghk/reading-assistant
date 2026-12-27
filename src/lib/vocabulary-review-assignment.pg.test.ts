// @vitest-environment node
import { describe, it, expect, vi, beforeAll } from "vitest";
import fs from "fs";

// Real-Postgres tests of assignment attribution for vocabulary review
// sessions. A review completed on an assignment working copy stores the
// assignment (resolved server-side from the caller's own reading_sessions
// row), and getReviewSessionsForUsers can exclude assignment-linked rounds
// from viewers other than the assigning teacher — the mirror of
// teacherSessionVisibilitySql. Needs the in-process engine, which is
// deliberately NOT a project dependency:
// `npm i --no-save @electric-sql/pglite` to run them; otherwise they skip.
type Db = {
  query: (sql: string, values?: unknown[]) => Promise<{ rows: unknown[] }>;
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
}));

vi.mock("@/lib/vocabulary-activity", () => ({
  logVocabularyActivity: async () => {},
}));

import * as vocabulary from "@/lib/vocabulary";

const STUDENT = "student-1";
const ASSIGNER = "teacher-b"; // created the assignment
const OTHER_TEACHER = "teacher-a"; // teaches the student elsewhere (English Gp2)

beforeAll(async () => {
  if (pgliteMissing) return;
  await db.exec(`
    CREATE TABLE assignments (id TEXT PRIMARY KEY, teacher_id TEXT);
    CREATE TABLE reading_sessions (id TEXT PRIMARY KEY, user_id TEXT, assignment_id TEXT);
    CREATE TABLE user_vocabulary (user_id TEXT, word TEXT, mastery_level INTEGER DEFAULT 0);
    CREATE TABLE vocabulary_review_sessions (
      id TEXT PRIMARY KEY, user_id TEXT NOT NULL, mode TEXT NOT NULL, total_words INTEGER,
      correct_count INTEGER, accuracy INTEGER, rating_counts JSONB,
      entry_type TEXT NOT NULL DEFAULT 'word', started_at BIGINT, completed_at BIGINT
    );
    CREATE TABLE vocabulary_review_results (
      id TEXT PRIMARY KEY DEFAULT gen_random_uuid(), session_id TEXT, word TEXT, correct BOOLEAN,
      mastery_after INTEGER DEFAULT 0, rating TEXT, attempts INTEGER DEFAULT 1
    );
    INSERT INTO assignments VALUES ('asg-tb', 'teacher-b');
    INSERT INTO reading_sessions VALUES
      ('wc-1', 'student-1', 'asg-tb'),   -- Teacher B's assignment working copy
      ('plain-1', 'student-1', NULL),    -- the student's own reading session
      ('other-1', 'someone-else', 'asg-tb'); -- NOT the caller's session
  `);
  // the real migration (also proves it runs on an existing database)
  await db.exec(fs.readFileSync("scripts/add-review-session-assignment.sql", "utf8"));
});

const results = [{ word: "apple", correct: true, masteryBefore: 0, masteryAfter: 0 }];

describe.skipIf(pgliteMissing)("review-session assignment attribution", () => {
  it("tags a review completed on an owned assignment working copy", async () => {
    const id = await vocabulary.createReviewSession(
      STUDENT, "spelling", results, undefined, "word", "wc-1"
    );
    const { rows } = await db.query(
      `SELECT assignment_id FROM vocabulary_review_sessions WHERE id = $1`, [id]
    );
    expect((rows[0] as { assignment_id: string | null }).assignment_id).toBe("asg-tb");
  });

  it("leaves reviews on plain (non-assignment) sessions untagged", async () => {
    const id = await vocabulary.createReviewSession(
      STUDENT, "quiz", results, undefined, "word", "plain-1"
    );
    const { rows } = await db.query(
      `SELECT assignment_id FROM vocabulary_review_sessions WHERE id = $1`, [id]
    );
    expect((rows[0] as { assignment_id: string | null }).assignment_id).toBeNull();
  });

  it("ignores another user's session id (ownership guard)", async () => {
    const id = await vocabulary.createReviewSession(
      STUDENT, "flashcard", results, undefined, "word", "other-1"
    );
    const { rows } = await db.query(
      `SELECT assignment_id FROM vocabulary_review_sessions WHERE id = $1`, [id]
    );
    expect((rows[0] as { assignment_id: string | null }).assignment_id).toBeNull();
  });

  it("untags reviews without a reading session (vocabulary page / battles)", async () => {
    const id = await vocabulary.createReviewSession(STUDENT, "spelling", results);
    const { rows } = await db.query(
      `SELECT assignment_id FROM vocabulary_review_sessions WHERE id = $1`, [id]
    );
    expect((rows[0] as { assignment_id: string | null }).assignment_id).toBeNull();
  });

  it("unfiltered fetch returns every round with its assignment", async () => {
    const rows = await vocabulary.getReviewSessionsForUsers([STUDENT]);
    expect(rows).toHaveLength(4);
    const tagged = rows.filter((r) => r.assignmentId === "asg-tb");
    expect(tagged).toHaveLength(1);
    expect(tagged[0].mode).toBe("spelling");
  });

  it("the assigning teacher still sees the assignment round", async () => {
    const rows = await vocabulary.getReviewSessionsForUsers([STUDENT], ASSIGNER);
    expect(rows).toHaveLength(4);
    expect(rows.some((r) => r.assignmentId === "asg-tb")).toBe(true);
  });

  it("another teacher's aggregate excludes the assignment round", async () => {
    const rows = await vocabulary.getReviewSessionsForUsers([STUDENT], OTHER_TEACHER);
    expect(rows).toHaveLength(3);
    expect(rows.every((r) => !r.assignmentId)).toBe(true);
  });
});
