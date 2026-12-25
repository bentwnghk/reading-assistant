/**
 * One-off re-grade of vocabulary quiz scores after the lenient typed-answer
 * grading change (v9.22): `type-blank` quiz answers may omit the first letter
 * of each word — the letters the hint above the input already shows — matching
 * the spelling game's fill-blanks convention ("at" counts for "cat").
 *
 * Attempts graded BEFORE that change stored strict results in several tables.
 * This script repairs all of them, reusing the app's own grading code
 * (isQuizAnswerCorrect from src/utils/vocabulary.ts — nothing duplicated):
 *
 *   Phase 1 — reading_sessions.vocabulary_quiz_score
 *     Re-grades every stored attempt (vocabulary_quiz JSONB, written on quiz
 *     completion) and updates only rows whose score actually changes. The
 *     updated_at trigger is disabled inside the transaction so re-graded
 *     sessions keep their place in the session list.
 *
 *   Phase 2 — vocabulary analytics
 *     The completion POST also wrote strict results into the analytics stores:
 *     vocabulary_review_sessions (correct_count/accuracy), the per-word
 *     vocabulary_review_results.correct flags, and the vocabulary_activity_events
 *     session_completed details. Those rows do NOT store the typed answer, so
 *     each quiz-mode review session is matched back to its attempt by user +
 *     identical word set + completed_at within WINDOW_MS of the attempt's
 *     vocab_quiz_completed_at, then re-graded per word and its counts, accuracy
 *     and event details recomputed. Attempts with no lenient flip, attempts
 *     whose stored quiz was later overwritten by a retry, and attempts without
 *     a completion timestamp are reported as skipped — never guessed.
 *
 * Per-word SRS mastery in user_vocabulary stays as played (point-in-time
 * learning state, not a display) — flipped words simply come up for review
 * sooner.
 *
 * Usage (Node >= 22.18 runs TypeScript directly; older: `npx tsx`):
 *   DATABASE_URL=postgres://... node --experimental-strip-types scripts/regrade-vocabulary-quiz-score.mts           # dry run (default)
 *   DATABASE_URL=postgres://... node --experimental-strip-types scripts/regrade-vocabulary-quiz-score.mts --apply   # write
 *
 * Idempotent: a second run reports zero changes in both phases.
 */
import { pathToFileURL } from "node:url";
import { isQuizAnswerCorrect, normalizeTypedAnswer } from "../src/utils/vocabulary.ts";

/** Shape of the questions stored in the vocabulary_quiz JSONB column. */
export interface StoredQuizQuestion {
  id?: unknown;
  type?: unknown;
  correctAnswer?: unknown;
  userAnswer?: unknown;
  wordRef?: unknown;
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

/** Per-question re-grade used to repair the analytics tables. */
export interface QuizQuestionRegrade {
  /** wordRef of the stored question (matches vocabulary_review_results.word). */
  word: string;
  /** The student's typed answer, when the stored question had one. */
  answer?: string;
  strictCorrect: boolean;
  lenientCorrect: boolean;
}

/** How the quiz graded BEFORE the lenient change (strict full-word compare). */
function strictIsCorrect(q: StoredQuizQuestion, answer: unknown): boolean {
  if (typeof answer !== "string" || typeof q.correctAnswer !== "string") return false;
  if (q.type === "type-blank") {
    return normalizeTypedAnswer(answer) === normalizeTypedAnswer(q.correctAnswer);
  }
  return answer === q.correctAnswer;
}

/** Re-grades every gradable stored question individually. */
export function regradeQuizQuestions(questions: unknown): QuizQuestionRegrade[] {
  const list = Array.isArray(questions) ? questions : [];
  const graded: QuizQuestionRegrade[] = [];
  for (const raw of list) {
    if (typeof raw !== "object" || raw === null) continue;
    const q = raw as StoredQuizQuestion;
    if (typeof q.correctAnswer !== "string") continue;
    const answer = typeof q.userAnswer === "string" ? q.userAnswer : undefined;
    graded.push({
      word: typeof q.wordRef === "string" ? q.wordRef : q.correctAnswer,
      answer,
      strictCorrect: strictIsCorrect(q, answer),
      strictCorrect: strictIsCorrect(q, answer),
      lenientCorrect: isQuizAnswerCorrect(
        { type: q.type, correctAnswer: q.correctAnswer } as Parameters<typeof isQuizAnswerCorrect>[0],
        answer,
      ),
    });
  }
  return graded;
}

function scorePercent(correct: number, total: number): number {
  if (total === 0) return 0;
  return Math.round((correct / total) * 100);
}

/**
 * Re-grades one stored quiz attempt. `isQuizAnswerCorrect` is the app's own
 * grading function, so the lenient result can never drift from the app.
 */
export function regradeQuiz(questions: unknown): QuizRegradeResult {
  const graded = regradeQuizQuestions(questions);
  const total = graded.length;
  const skipped = (Array.isArray(questions) ? questions.length : 0) - total;
  const strictCorrect = graded.filter((q) => q.strictCorrect).length;
  const lenientCorrect = graded.filter((q) => q.lenientCorrect).length;
  return {
    total,
    skipped,
    strictScore: scorePercent(strictCorrect, total),
    lenientScore: scorePercent(lenientCorrect, total),
    flips: graded
      .filter((q) => !q.strictCorrect && q.lenientCorrect)
      .map((q) => ({ word: q.word, answer: q.answer ?? q.word })),
  };
}

// ─── Phase 2: matching quiz attempts to their analytics rows ─────────────────

/** One vocabulary_review_sessions row (mode='quiz') with its per-word flags. */
export interface ReviewSessionCandidate {
  id: string;
  completedAt: number;
  totalWords: number;
  correctCount: number;
  accuracy: number;
  words: string[];
  /** word → stored correct flag (vocabulary_review_results). */
  flags: Record<string, boolean>;
}

/** The stored quiz attempt the review session must be matched against. */
export interface QuizAttemptForMatch {
  userId: string;
  /** reading_sessions.vocab_quiz_completed_at (ms epoch); 0/undefined = unknown. */
  completedAt: number;
  /** Per-question re-grade of the stored vocabulary_quiz JSONB. */
  questions: QuizQuestionRegrade[];
}

/** The planned writes for one matched review session (idempotent-safe). */
export interface ReviewRepairPlan {
  reviewSessionId: string;
  userId: string;
  oldCorrectCount: number;
  newCorrectCount: number;
  oldAccuracy: number;
  newAccuracy: number;
  /** Words whose stored flag flips (lenient differs from what was stored). */
  changedWords: Array<{ word: string; from: boolean; to: boolean }>;
  totalWords: number;
}

/** Review sessions created later than WINDOW_MS after the attempt are not matches. */
export const REVIEW_MATCH_WINDOW_MS = 10 * 60 * 1000;
/** Small negative slack for clock ordering between backup() and the POST. */
const REVIEW_MATCH_BACK_MS = 5000;

function sortedWords(words: string[]): string {
  return [...words].sort().join("\n");
}

/**
 * Picks the matching quiz-mode review session for an attempt (identical word
 * set, created within the window) and computes the repaired counts. Returns
 * null when there is no match — the caller reports it instead of guessing.
 */
export function planReviewRepair(
  attempt: QuizAttemptForMatch,
  candidates: ReviewSessionCandidate[],
): ReviewRepairPlan | null {
  if (!attempt.completedAt || attempt.questions.length === 0) return null;
  const attemptWords = attempt.questions.map((q) => q.word);
  if (new Set(attemptWords).size !== attemptWords.length) return null; // duplicate words → ambiguous
  const expected = sortedWords(attemptWords);

  const matches = candidates
    .filter((c) => sortedWords(c.words) === expected)
    .sort(
      (a, b) =>
        Math.abs(a.completedAt - attempt.completedAt) -
        Math.abs(b.completedAt - attempt.completedAt),
    );
  const match = matches[0];
  if (!match) return null;
  if (
    match.completedAt < attempt.completedAt - REVIEW_MATCH_BACK_MS ||
    match.completedAt > attempt.completedAt + REVIEW_MATCH_WINDOW_MS
  ) {
    return null;
  }

  const lenientByWord = new Map(attempt.questions.map((q) => [q.word, q.lenientCorrect]));
  const changedWords = attempt.questions
    .filter((q) => (match.flags[q.word] ?? false) !== q.lenientCorrect)
    .map((q) => ({ word: q.word, from: match.flags[q.word] ?? false, to: q.lenientCorrect }));
  const newCorrectCount = attempt.questions.filter((q) => q.lenientCorrect).length;
  const newAccuracy = scorePercent(newCorrectCount, match.totalWords);

  return {
    reviewSessionId: match.id,
    userId: attempt.userId,
    oldCorrectCount: match.correctCount,
    newCorrectCount,
    oldAccuracy: match.accuracy,
    newAccuracy,
    changedWords,
    totalWords: match.totalWords,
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
      `SELECT id, user_id, doc_title, vocabulary_quiz_score, vocab_quiz_completed_at, vocabulary_quiz
         FROM reading_sessions
        WHERE jsonb_array_length(vocabulary_quiz) > 0`,
    );

    // ── Phase 1: reading_sessions.vocabulary_quiz_score ──────────────────────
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
        ? "Phase 1 (session scores): no scores change — nothing to do."
        : `Phase 1 (session scores): ${changes.length} attempt(s) by ${users.size} user(s) would gain ${restoredPoints} percentage point(s) in total.`,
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

    // ── Phase 2: vocabulary analytics (review sessions, results, events) ─────
    const plans: ReviewRepairPlan[] = [];
    const unmatched: string[] = [];
    let alreadyFixed = 0;

    for (const row of rows) {
      const graded = regradeQuizQuestions(row.vocabulary_quiz);
      const hasFlip = graded.some((q) => !q.strictCorrect && q.lenientCorrect);
      if (!hasFlip) continue; // graded identically under both rules → analytics already right
      const raw = row.vocab_quiz_completed_at;
      const completedAt = typeof raw === "number" ? raw : Number.isFinite(Number(raw)) ? Number(raw) : 0;
      const { rows: candidates } = await pool.query(
        `SELECT r.id, r.completed_at, r.total_words, r.correct_count, r.accuracy,
                COALESCE(jsonb_object_agg(rr.word, rr.correct) FILTER (WHERE rr.word IS NOT NULL), '{}'::jsonb) AS flags
           FROM vocabulary_review_sessions r
           LEFT JOIN vocabulary_review_results rr ON rr.session_id = r.id
          WHERE r.user_id = $1 AND r.mode = 'quiz'
            AND r.completed_at BETWEEN $2 AND $3
          GROUP BY r.id`,
        [row.user_id, completedAt ? completedAt - 5000 : 0, completedAt ? completedAt + 10 * 60 * 1000 : 0],
      );
      const candidateList: ReviewSessionCandidate[] = candidates.map((c) => ({
        id: c.id as string,
        completedAt: Number(c.completed_at),
        totalWords: Number(c.total_words),
        correctCount: Number(c.correct_count),
        accuracy: Number(c.accuracy),
        words: Object.keys(c.flags ?? {}),
        flags: (c.flags ?? {}) as Record<string, boolean>,
      }));
      const plan = planReviewRepair(
        { userId: String(row.user_id), completedAt, questions: graded },
        candidateList,
      );
      if (!plan) {
        unmatched.push(
          `session ${row.id} (user ${row.user_id}, completed ${completedAt || "unknown"}): no matching quiz-mode review session`,
        );
        continue;
      }
      const nothingToWrite =
        plan.changedWords.length === 0 &&
        plan.oldCorrectCount === plan.newCorrectCount &&
        plan.oldAccuracy === plan.newAccuracy;
      if (nothingToWrite) {
        alreadyFixed += 1;
        continue;
      }
      plans.push(plan);
    }

    console.log(
      plans.length === 0 && alreadyFixed === 0
        ? "Phase 2 (analytics): no affected review sessions found."
        : `Phase 2 (analytics): ${plans.length} review session(s) need repair, ${alreadyFixed} already fixed.`,
    );
    for (const p of plans) {
      console.log(
        `  review ${p.reviewSessionId}: correct ${p.oldCorrectCount}/${p.totalWords} → ${p.newCorrectCount}/${p.totalWords}, accuracy ${p.oldAccuracy} → ${p.newAccuracy}` +
          (p.changedWords.length ? `  [${p.changedWords.map((w) => `"${w.word}" ${w.from}→${w.to}`).join(", ")}]` : ""),
      );
    }
    if (unmatched.length > 0) {
      console.log(`\nNOTE: ${unmatched.length} attempt(s) with flips could NOT be matched to a review session (skipped, not guessed):`);
      for (const line of unmatched.slice(0, 20)) console.log(`  ${line}`);
      if (unmatched.length > 20) console.log(`  …and ${unmatched.length - 20} more`);
    }

    if (!apply) {
      console.log(
        `\nDry run — rerun with --apply to write ${changes.length} session score(s) and ${plans.length} review session repair(s).`,
      );
      return;
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      // Phase 1: the updated_at trigger is disabled inside the same transaction,
      // so re-graded sessions keep their original place in the session list.
      if (changes.length > 0) {
        await client.query("ALTER TABLE reading_sessions DISABLE TRIGGER update_reading_sessions_updated_at");
        for (const c of changes) {
          await client.query(
            "UPDATE reading_sessions SET vocabulary_quiz_score = $1 WHERE id = $2",
            [c.to, c.id],
          );
        }
        await client.query("ALTER TABLE reading_sessions ENABLE TRIGGER update_reading_sessions_updated_at");
      }

      // Phase 2: per matched review session — per-word flags, counts/accuracy, event details.
      for (const p of plans) {
        for (const w of p.changedWords) {
          await client.query(
            "UPDATE vocabulary_review_results SET correct = $3 WHERE session_id = $1 AND word = $2",
            [p.reviewSessionId, w.word, w.to],
          );
        }
        await client.query(
          `UPDATE vocabulary_review_sessions
              SET correct_count = $2, accuracy = $3
            WHERE id = $1
              AND (correct_count, accuracy) IS DISTINCT FROM ($2, $3)`,
          [p.reviewSessionId, p.newCorrectCount, p.newAccuracy],
        );
        await client.query(
          `UPDATE vocabulary_activity_events
              SET details = details || $2::jsonb
            WHERE user_id = $3
              AND event_key = 'rs:' || $1
              AND ((details->>'correct')::int IS DISTINCT FROM $4::int OR (details->>'accuracy')::int IS DISTINCT FROM $5::int)`,
          [p.reviewSessionId, JSON.stringify({ correct: p.newCorrectCount, accuracy: p.newAccuracy }), p.userId, p.newCorrectCount, p.newAccuracy],
        );
      }

      await client.query("COMMIT");
      console.log(
        `\nApplied: ${changes.length} session score(s) and ${plans.length} review session repair(s). updated_at preserved.`,
      );
    } catch (error) {
      await client.query("ROLLBACK");
      console.error(
        "\nFailed — transaction rolled back (all writes AND the trigger toggle, so the tables are unchanged):",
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
