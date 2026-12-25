/**
 * One-off re-grade of vocabulary quiz scores after the lenient typed-answer
 * grading change (v9.22): `type-blank` quiz answers may omit the first letter
 * of each word — the letters the hint above the input already shows — matching
 * the spelling game's fill-blanks convention ("at" counts for "cat").
 *
 * Quiz attempts scored BEFORE that change stored the strict score in
 * reading_sessions.vocabulary_quiz_score. This script re-grades every stored
 * attempt with the SAME grading code the app uses (imported from
 * src/utils/vocabulary.ts — no logic is duplicated here), recomputes
 * score = round(correct / total * 100), and updates only rows whose score
 * actually changes. Idempotent: a second run reports zero changes.
 *
 * The reading_sessions updated_at trigger is disabled for the duration of the
 * write transaction so re-graded sessions do NOT jump to the top of the
 * students' session lists (the list query orders by updated_at DESC). ALTER
 * TABLE is transactional in PostgreSQL, so an error rolls the trigger state
 * back together with the score writes. Requires table ownership (the docker
 * compose POSTGRES_USER owns the table).
 *
 * Untouched by design (point-in-time data, not "the mark"):
 *   - per-word SRS mastery/review counts (PATCHed at play time)
 *   - vocabulary_review_sessions rows (correct_count/results) behind the
 *     vocabulary analytics
 *   - activity_logs / weekly_stats / leaderboard / achievements
 *   - the vocabulary_quiz JSONB itself (only the scalar score changes)
 *
 * Usage:
 *   # Dry run — prints exactly which sessions/answers would change:
 *   DATABASE_URL=postgres://... node --experimental-strip-types scripts/regrade-vocabulary-quiz-score.mts
 *
 *   # Apply:
 *   DATABASE_URL=postgres://... node --experimental-strip-types scripts/regrade-vocabulary-quiz-score.mts --apply
 *
 * (Node >= 22.18 runs TypeScript directly; on older Node use `npx tsx` with
 * the same arguments.)
 */
import { pathToFileURL } from "node:url";
import { isQuizAnswerCorrect, normalizeTypedAnswer } from "../src/utils/vocabulary.ts";

/** Shape of the questions stored in the vocabulary_quiz JSONB column. */
export interface StoredQuizQuestion {
  id?: unknown;
  type?: unknown;
  correctAnswer?: unknown;
  userAnswer?: unknown;
  [key: string]: unknown;
}

export interface QuizRegradeResult {
  /** Stored questions that could be graded (objects with a string answer). */
  total: number;
  /** Questions dropped because they were malformed (not objects / no answer key). */
  skipped: number;
  /** Score the OLD strict grading produces — should match the stored score. */
  strictScore: number;
  /** Score under the current (lenient) grading. */
  lenientScore: number;
  /** Typed answers that flip from wrong to right under lenient grading. */
  flips: Array<{ word: string; answer: string }>;
}

function scorePercent(correct: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((correct / total) * 100);
}

/** How the quiz graded BEFORE the lenient change (strict full-word compare). */
function strictIsCorrect(q: StoredQuizQuestion, answer: unknown): boolean {
  if (typeof answer !== "string" || typeof q.correctAnswer !== "string") return false;
  if (q.type === "type-blank") {
    return normalizeTypedAnswer(answer) === normalizeTypedAnswer(q.correctAnswer);
  }
  return answer === q.correctAnswer;
}

/**
 * Re-grades one stored quiz attempt. `isQuizAnswerCorrect` is the app's own
 * grading function, so the lenient result can never drift from the app.
 */
export function regradeQuiz(questions: unknown): QuizRegradeResult {
  const list = Array.isArray(questions) ? questions : [];
  let skipped = 0;
  let strictCorrect = 0;
  let lenientCorrect = 0;
  const flips: Array<{ word: string; answer: string }> = [];

  for (const raw of list) {
    if (typeof raw !== "object" || raw === null) {
      skipped += 1;
      continue;
    }
    const q = raw as StoredQuizQuestion;
    if (typeof q.correctAnswer !== "string") {
      skipped += 1;
      continue;
    }
    const answer = typeof q.userAnswer === "string" ? q.userAnswer : undefined;
    const strict = strictIsCorrect(q, answer);
    const lenient = isQuizAnswerCorrect(
      { type: q.type, correctAnswer: q.correctAnswer } as Parameters<typeof isQuizAnswerCorrect>[0],
      answer,
    );
    if (strict) strictCorrect += 1;
    if (lenient) lenientCorrect += 1;
    // Only typed questions can flip: multiple-choice grading is unchanged.
    if (!strict && lenient && q.type === "type-blank") {
      flips.push({ word: q.correctAnswer, answer: answer ?? "(no answer)" });
    }
  }

  return {
    total: list.length - skipped,
    skipped,
    strictScore: scorePercent(strictCorrect, list.length - skipped),
    lenientScore: scorePercent(lenientCorrect, list.length - skipped),
    flips,
  };
}

async function main(): Promise<void> {
  const apply = process.argv.includes("--apply");
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    console.error("DATABASE_URL is required (e.g. DATABASE_URL=postgres://... node scripts/regrade-vocabulary-quiz-score.mts)");
    process.exit(1);
  }

  // Imported lazily so unit tests of the pure core never load the pg driver.
  const { Pool } = await import("pg");
  const pool = new Pool({
    connectionString,
    max: 4,
    connectionTimeoutMillis: 10000,
  });

  try {
    const { rows } = await pool.query(
      `SELECT id, user_id, doc_title, vocabulary_quiz_score, vocabulary_quiz
         FROM reading_sessions
        WHERE jsonb_array_length(vocabulary_quiz) > 0`,
    );

    const changes: Array<{
      id: unknown;
      userId: unknown;
      title: string;
      from: number;
      to: number;
      flips: Array<{ word: string; answer: string }>;
    }> = [];
    const anomalies: string[] = [];
    const users = new Set<unknown>();
    let restoredPoints = 0;

    for (const row of rows) {
      const result = regradeQuiz(row.vocabulary_quiz);
      if (result.total === 0) continue;
      const stored = typeof row.vocabulary_quiz_score === "number" ? row.vocabulary_quiz_score : null;
      if (stored !== null && stored !== result.strictScore) {
        anomalies.push(
          `session ${row.id} (user ${row.user_id}): stored score ${stored} != strict re-grade ${result.strictScore}`,
        );
      }
      if (result.lenientScore === stored) continue;
      changes.push({
        id: row.id,
        userId: row.user_id,
        title: typeof row.doc_title === "string" && row.doc_title ? row.doc_title : "(untitled)",
        from: stored ?? result.strictScore,
        to: result.lenientScore,
        flips: result.flips,
      });
      users.add(row.user_id);
      restoredPoints += result.lenientScore - (stored ?? result.strictScore);
    }

    console.log(`Scanned ${rows.length} completed quiz attempt(s).`);
    console.log(
      changes.length === 0
        ? "No scores change — nothing to do."
        : `${changes.length} attempt(s) by ${users.size} user(s) would gain ${restoredPoints} percentage point(s) in total.`,
    );
    if (anomalies.length > 0) {
      console.log(`\nNOTE: ${anomalies.length} row(s) where the stored score does not match a strict re-grade (older quiz versions or manual edits):`);
      for (const line of anomalies.slice(0, 20)) console.log(`  ${line}`);
      if (anomalies.length > 20) console.log(`  …and ${anomalies.length - 20} more`);
    }
    if (changes.length > 0) {
      const MAX_DETAIL = 50;
      console.log(`\nChanged attempts (old → new):`);
      for (const c of changes.slice(0, MAX_DETAIL)) {
        const flip = c.flips.map((f) => `"${f.answer}" → "${f.word}"`).join("; ");
        console.log(`  session ${c.id} user ${c.userId} "${c.title}": ${c.from} → ${c.to}${flip ? `  [${flip}]` : ""}`);
      }
      if (changes.length > MAX_DETAIL) console.log(`  …and ${changes.length - MAX_DETAIL} more`);
    }

    if (!apply) {
      console.log(`\nDry run — rerun with --apply to write ${changes.length} update(s).`);
      return;
    }
    if (changes.length === 0) return;

    // The updated_at trigger is disabled inside the same transaction, so the
    // re-graded sessions keep their original place in the session list.
    const client = await pool.connect();
    try {
      await client.query("BEGIN");
      await client.query("ALTER TABLE reading_sessions DISABLE TRIGGER update_reading_sessions_updated_at");
      for (const c of changes) {
        await client.query(
          "UPDATE reading_sessions SET vocabulary_quiz_score = $1 WHERE id = $2",
          [c.to, c.id],
        );
      }
      await client.query("ALTER TABLE reading_sessions ENABLE TRIGGER update_reading_sessions_updated_at");
      await client.query("COMMIT");
      console.log(`\nApplied: ${changes.length} session score(s) updated. updated_at preserved.`);
    } catch (error) {
      await client.query("ROLLBACK");
      console.error(
        "\nFailed — transaction rolled back (score writes AND the trigger toggle, so the table is unchanged):",
        error instanceof Error ? error.message : error,
      );
      process.exitCode = 1;
    } finally {
      client.release();
    }
  } finally {
    await pool.end();
  }
}

// Run main only when executed directly (`node scripts/…mts`), not on import.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  void main();
}
