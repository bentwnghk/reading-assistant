import { getPool } from "./db";
import type { PoolClient } from "pg";
import { logVocabularyActivity } from "./vocabulary-activity";

/**
 * Derives the source label from the sharer provenance. `shared_by IS NULL`
 * means the learner collected the word themselves: "manual" when they typed
 * it in (manual_added_at > 0), else "own" (reading glossary / collocations).
 * Otherwise the sharer's role decides the label — students (including
 * classmates sharing review lists) map to "student", staff roles map to
 * "teacher".
 * Requires the query to expose a `sharer_role` column (LEFT JOIN user_roles
 * with COALESCE(..., 'student')); missing role info defaults to "student".
 */
function deriveVocabularySource(
  sharedBy: string | null,
  sharerRole: string | null | undefined,
  manualAddedAt: number = 0
): VocabularySource {
  if (!sharedBy) return manualAddedAt > 0 ? "manual" : "own";
  return (sharerRole ?? "student") === "student" ? "student" : "teacher";
}

function rowToVocabularyWord(row: Record<string, unknown>): VocabularyWord {
  const rawCounts = row.srs_counts as { hard?: number; medium?: number } | null;
  return {
    id: row.id as string,
    word: row.word as string,
    syllabification: (row.syllabification as string) || "",
    partOfSpeech: (row.part_of_speech as string) || "",
    englishDefinition: (row.english_definition as string) || "",
    chineseDefinition: (row.chinese_definition as string) || "",
    example: (row.example as string) || "",
    exampleZh: (row.example_zh as string) || "",
    rating: (row.rating as GlossaryRating) || null,
    srsCounts: {
      hard: rawCounts?.hard ?? 0,
      medium: rawCounts?.medium ?? 0,
    },
    masteryLevel: (row.mastery_level as number) as VocabularyMasteryLevel,
    reviewCount: (row.review_count as number) || 0,
    correctCount: (row.correct_count as number) || 0,
    lastReviewedAt: Number(row.last_reviewed_at) || 0,
    nextReviewAt: Number(row.next_review_at) || 0,
    sourceSessionIds: Array.isArray(row.source_session_ids)
      ? (row.source_session_ids as string[])
      : [],
    source: deriveVocabularySource(
      (row.shared_by as string) || null,
      row.sharer_role as string | null | undefined,
      Number(row.manual_added_at) || 0
    ),
    entryType: ((row.entry_type as string) || "word") as "word" | "phrase",
    sharedBy: (row.shared_by as string) || null,
    createdAt: Number(row.created_at) || 0,
    updatedAt: Number(row.updated_at) || 0,
  };
}

function deriveRatingFromCounts(counts: { hard: number; medium: number }): GlossaryRating | null {
  if (counts.hard === 0 && counts.medium === 0) return "easy";
  if (counts.hard >= counts.medium) return "hard";
  return "medium";
}

export async function getUserVocabulary(
  userId: string
): Promise<VocabularyWord[]> {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT uv.*, COALESCE(ur.role, 'student') AS sharer_role
     FROM user_vocabulary uv
     LEFT JOIN user_roles ur ON ur.user_id = uv.shared_by
     WHERE uv.user_id = $1 AND uv.hidden_at = 0
     ORDER BY uv.word ASC`,
    [userId]
  );
  return rows.map(rowToVocabularyWord);
}

export async function getVocabularyDueForReview(
  userId: string,
  limit: number = 50
): Promise<VocabularyWord[]> {
  const pool = getPool();
  const now = Date.now();
  const { rows } = await pool.query(
    `SELECT uv.*, COALESCE(ur.role, 'student') AS sharer_role
     FROM user_vocabulary uv
     LEFT JOIN user_roles ur ON ur.user_id = uv.shared_by
     WHERE uv.user_id = $1 AND uv.entry_type = 'word' AND uv.hidden_at = 0
       AND uv.next_review_at > 0 AND uv.next_review_at <= $2
     ORDER BY uv.next_review_at ASC, uv.mastery_level ASC
     LIMIT $3`,
    [userId, now, limit]
  );
  return rows.map(rowToVocabularyWord);
}

/**
 * What the dashboards and leaderboard call "total vocabulary": EVERY visible
 * item in the learner's bank — words and phrases, from reading, self-added or
 * shared. leaderboard.ts imports this constant for its weekly/all-time
 * figures, so the number cannot drift between pages.
 */
export const COUNTED_VOCABULARY_SQL = `hidden_at = 0`;

export async function getVocabularyStats(
  userId: string
): Promise<VocabularyStats> {
  const pool = getPool();
  const now = Date.now();
  const { rows } = await pool.query(
    `SELECT
        COUNT(*) AS total_words,
        COUNT(*) FILTER (WHERE uv.shared_by IS NULL AND uv.manual_added_at = 0) AS own_words,
        COUNT(*) FILTER (WHERE uv.shared_by IS NULL AND uv.manual_added_at > 0) AS manual_words,
        COUNT(*) FILTER (WHERE uv.shared_by IS NOT NULL AND COALESCE(ur.role, 'student') <> 'student') AS teacher_words,
        COUNT(*) FILTER (WHERE uv.shared_by IS NOT NULL AND COALESCE(ur.role, 'student') = 'student') AS student_words,
        COUNT(*) FILTER (WHERE uv.next_review_at = 0 OR uv.next_review_at <= $2) AS due_for_review,
        COUNT(*) FILTER (WHERE uv.mastery_level = 5) AS mastered,
        COUNT(*) FILTER (WHERE uv.mastery_level = 0 AND uv.review_count = 0) AS new_words,
        COUNT(*) FILTER (WHERE uv.rating = 'hard') AS hard,
        COUNT(*) FILTER (WHERE uv.rating = 'medium') AS medium,
        COUNT(*) FILTER (WHERE uv.rating = 'easy') AS easy,
        COUNT(*) FILTER (WHERE uv.rating IS NULL) AS unrated
      FROM user_vocabulary uv
      LEFT JOIN user_roles ur ON ur.user_id = uv.shared_by
      WHERE uv.user_id = $1 AND uv.entry_type = 'word' AND uv.hidden_at = 0`,
    [userId, now]
  );
  const r = rows[0];
  const { rows: totalRows } = await pool.query(
    `SELECT COUNT(*)::int AS total FROM user_vocabulary
     WHERE user_id = $1 AND ${COUNTED_VOCABULARY_SQL}`,
    [userId]
  );
  return {
    totalVocabulary: Number(totalRows[0]?.total ?? 0),
    totalWords: Number(r.total_words),
    ownWords: Number(r.own_words),
    manualWords: Number(r.manual_words),
    teacherWords: Number(r.teacher_words),
    studentWords: Number(r.student_words),
    dueForReview: Number(r.due_for_review),
    mastered: Number(r.mastered),
    newWords: Number(r.new_words),
    hard: Number(r.hard),
    medium: Number(r.medium),
    easy: Number(r.easy),
    unrated: Number(r.unrated),
  };
}

/**
 * Battle-eligible vocabulary count for the spelling-battle lobby's word-count
 * buttons: words AND phrases (the battle resolver is not type-scoped), hidden
 * rows excluded, with the same strategy filters the realtime resolver applies
 * when resolving a room's word source (fetchVocabulary in
 * realtime/src/game/words.ts). Keep the WHERE clauses in sync with it.
 */
export async function countVocabularyForBattle(
  userId: string,
  filter: VocabularyFilter = "random"
): Promise<number> {
  const pool = getPool();
  let query = `SELECT COUNT(*)::int AS count
     FROM user_vocabulary uv
     WHERE uv.user_id = $1 AND uv.hidden_at = 0`;
  const params: unknown[] = [userId];
  if (filter === "due") {
    query += ` AND (uv.next_review_at = 0 OR uv.next_review_at <= $2)`;
    params.push(Date.now());
  } else if (filter === "hardest") {
    query += ` AND uv.rating = 'hard'`;
  } else if (filter === "newest") {
    query += ` AND uv.mastery_level = 0 AND uv.review_count = 0`;
  } else if (filter === "weakest") {
    query += ` AND uv.review_count > 0`;
  }
  // "all" and "random" → no extra filter (mirrors fetchVocabulary).
  const { rows } = await pool.query<{ count: number }>(query, params);
  return Number(rows[0]?.count ?? 0);
}

function isMultiWordEntry(word: string): boolean {
  return word.trim().split(/\s+/).length > 1;
}

export async function upsertVocabularyFromGlossary(
  userId: string,
  glossary: GlossaryEntry[],
  ratings: Record<string, GlossaryRating>,
  sessionId: string
): Promise<void> {
  const pool = getPool();
  const now = Date.now();
  let addedWords = 0;
  let addedPhrases = 0;

  for (const entry of glossary) {
    const word = entry.word.toLowerCase();
    const rating = ratings[entry.word] || null;
    const entryType = isMultiWordEntry(word) ? "phrase" : "word";

    const upserted = await pool.query(
      `INSERT INTO user_vocabulary (
        user_id, word, syllabification, part_of_speech,
        english_definition, chinese_definition, example, example_zh,
        rating, source_session_ids, entry_type, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10::jsonb, $11, $12, $12)
      ON CONFLICT (user_id, word) DO UPDATE SET
        syllabification = COALESCE(NULLIF(EXCLUDED.syllabification, ''), user_vocabulary.syllabification),
        part_of_speech = COALESCE(NULLIF(EXCLUDED.part_of_speech, ''), user_vocabulary.part_of_speech),
        english_definition = COALESCE(NULLIF(EXCLUDED.english_definition, ''), user_vocabulary.english_definition),
        chinese_definition = COALESCE(NULLIF(EXCLUDED.chinese_definition, ''), user_vocabulary.chinese_definition),
        example = COALESCE(NULLIF(EXCLUDED.example, ''), user_vocabulary.example),
        example_zh = COALESCE(NULLIF(EXCLUDED.example_zh, ''), user_vocabulary.example_zh),
        rating = CASE
          WHEN user_vocabulary.rating IS NULL THEN EXCLUDED.rating
          WHEN EXCLUDED.rating IS NULL THEN user_vocabulary.rating
          WHEN EXCLUDED.rating = 'hard' THEN 'hard'
          WHEN EXCLUDED.rating = 'medium' AND user_vocabulary.rating != 'hard' THEN 'medium'
          WHEN user_vocabulary.rating IS NULL THEN EXCLUDED.rating
          ELSE user_vocabulary.rating
        END,
        entry_type = CASE
          WHEN user_vocabulary.entry_type = 'phrase' OR EXCLUDED.entry_type = 'phrase' THEN 'phrase'
          ELSE user_vocabulary.entry_type
        END,
        hidden_at = CASE
          WHEN jsonb_array_length(EXCLUDED.source_session_ids) = 0 THEN 0
          WHEN user_vocabulary.source_session_ids @> EXCLUDED.source_session_ids THEN user_vocabulary.hidden_at
          ELSE 0
        END,
        source_session_ids = (
          SELECT jsonb_agg(DISTINCT elem) FROM jsonb_array_elements(
            user_vocabulary.source_session_ids || EXCLUDED.source_session_ids
          ) elem
        ),
        updated_at = $12
      RETURNING (xmax = 0) AS inserted`,
      [
        userId,
        word,
        entry.syllabification || "",
        entry.partOfSpeech || "",
        entry.englishDefinition || "",
        entry.chineseDefinition || "",
        entry.example || "",
        entry.exampleZh || "",
        rating,
        JSON.stringify([sessionId]),
        entryType,
        now,
      ]
    );
    if (upserted.rows[0]?.inserted) {
      if (entryType === "phrase") addedPhrases++;
      else addedWords++;
    }
  }

  if (addedWords > 0) {
    await logVocabularyActivity({
      userId,
      type: "words_added",
      entryType: "word",
      details: { count: addedWords, source: "reading", sessionId },
    });
  }
  if (addedPhrases > 0) {
    await logVocabularyActivity({
      userId,
      type: "words_added",
      entryType: "phrase",
      details: { count: addedPhrases, source: "reading", sessionId },
    });
  }
}

export interface ManualVocabularyInput {
  word: string;
  syllabification?: string;
  partOfSpeech?: string;
  englishDefinition?: string;
  chineseDefinition?: string;
  example?: string;
}

export interface ManualVocabularyResult {
  /** Rows that are new to the visible word bank (inserted, or revived from a soft delete). */
  added: { words: number; phrases: number };
  /** Items already visible in the bank — left untouched (SRS state and source preserved). */
  skipped: number;
}

/**
 * Adds words/phrases the learner typed in themselves to user_vocabulary,
 * tagged with manual_added_at (source "manual"). A visible duplicate is left
 * untouched; a soft-deleted row is revived keeping its SRS history, and its
 * (now empty-filled) definitions are refreshed. Items are lower-cased and
 * classified word/phrase like every other write path.
 */
export async function addManualVocabulary(
  userId: string,
  items: ManualVocabularyInput[]
): Promise<ManualVocabularyResult> {
  const pool = getPool();
  const now = Date.now();
  const result: ManualVocabularyResult = {
    added: { words: 0, phrases: 0 },
    skipped: 0,
  };
  const seen = new Set<string>();

  for (const item of items) {
    const word = item.word.trim().replace(/\s+/g, " ").toLowerCase();
    if (!word || seen.has(word)) continue;
    seen.add(word);
    const entryType = isMultiWordEntry(word) ? "phrase" : "word";

    const { rows } = await pool.query(
      `INSERT INTO user_vocabulary (
        user_id, word, syllabification, part_of_speech,
        english_definition, chinese_definition, example,
        entry_type, manual_added_at, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $9, $9)
      ON CONFLICT (user_id, word) DO UPDATE SET
        syllabification = COALESCE(NULLIF(EXCLUDED.syllabification, ''), user_vocabulary.syllabification),
        part_of_speech = COALESCE(NULLIF(EXCLUDED.part_of_speech, ''), user_vocabulary.part_of_speech),
        english_definition = COALESCE(NULLIF(EXCLUDED.english_definition, ''), user_vocabulary.english_definition),
        chinese_definition = COALESCE(NULLIF(EXCLUDED.chinese_definition, ''), user_vocabulary.chinese_definition),
        example = COALESCE(NULLIF(EXCLUDED.example, ''), user_vocabulary.example),
        entry_type = CASE
          WHEN user_vocabulary.entry_type = 'phrase' OR EXCLUDED.entry_type = 'phrase' THEN 'phrase'
          ELSE user_vocabulary.entry_type
        END,
        hidden_at = 0,
        manual_added_at = EXCLUDED.manual_added_at,
        updated_at = EXCLUDED.updated_at
      WHERE user_vocabulary.hidden_at > 0
      RETURNING entry_type`,
      [
        userId,
        word,
        item.syllabification || "",
        item.partOfSpeech || "",
        item.englishDefinition || "",
        item.chineseDefinition || "",
        item.example || "",
        entryType,
        now,
      ]
    );

    if (rows.length === 0) {
      result.skipped++;
    } else if (rows[0].entry_type === "phrase") {
      result.added.phrases++;
    } else {
      result.added.words++;
    }
  }

  if (result.added.words > 0) {
    await logVocabularyActivity({
      userId,
      type: "words_added",
      entryType: "word",
      details: { count: result.added.words, source: "manual" },
    });
  }
  if (result.added.phrases > 0) {
    await logVocabularyActivity({
      userId,
      type: "words_added",
      entryType: "phrase",
      details: { count: result.added.phrases, source: "manual" },
    });
  }

  return result;
}

type WordData = {
  syllabification: string;
  partOfSpeech: string;
  englishDefinition: string;
  chineseDefinition: string;
  example: string;
  exampleZh?: string;
  source: VocabularySource;
  sharedBy: string | null;
};

/**
 * Adds (or updates) a collocation chunk in the user's vocabulary as a PHRASE
 * (entry_type='phrase'). Phrases get their own review queue via the Phrases
 * tab. The chunk text is lower-cased to match the user_vocabulary uniqueness
 * constraint (user_id, word).
 */
export async function upsertPhrase(
  userId: string,
  chunk: {
    chunk: string;
    pattern?: string;
    meaning: string;
    meaningZh: string;
    example?: string;
    syllabification?: string;
  },
  sessionId?: string,
): Promise<void> {
  const pool = getPool();
  const now = Date.now();
  const word = chunk.chunk.toLowerCase().trim();
  if (!word) return;

  const upserted = await pool.query(
    `INSERT INTO user_vocabulary (
        user_id, word, syllabification, part_of_speech,
        english_definition, chinese_definition, example,
        entry_type, source_session_ids, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, 'phrase', $8::jsonb, $9, $9)
      ON CONFLICT (user_id, word) DO UPDATE SET
        syllabification = COALESCE(NULLIF(EXCLUDED.syllabification, ''), user_vocabulary.syllabification),
        part_of_speech = COALESCE(NULLIF(EXCLUDED.part_of_speech, ''), user_vocabulary.part_of_speech),
        english_definition = COALESCE(NULLIF(EXCLUDED.english_definition, ''), user_vocabulary.english_definition),
        chinese_definition = COALESCE(NULLIF(EXCLUDED.chinese_definition, ''), user_vocabulary.chinese_definition),
        example = COALESCE(NULLIF(EXCLUDED.example, ''), user_vocabulary.example),
        entry_type = 'phrase',
        hidden_at = CASE
          WHEN jsonb_array_length(EXCLUDED.source_session_ids) = 0 THEN 0
          WHEN user_vocabulary.source_session_ids @> EXCLUDED.source_session_ids THEN user_vocabulary.hidden_at
          ELSE 0
        END,
        source_session_ids = (
          SELECT jsonb_agg(DISTINCT elem) FROM jsonb_array_elements(
            user_vocabulary.source_session_ids || EXCLUDED.source_session_ids
          ) elem
        ),
        updated_at = $9
      RETURNING (xmax = 0) AS inserted`,
    [
      userId,
      word,
      chunk.syllabification || "",
      chunk.pattern || "phrase",
      chunk.meaning,
      chunk.meaningZh,
      chunk.example || "",
      JSON.stringify(sessionId ? [sessionId] : []),
      now,
    ],
  );
  if (upserted.rows[0]?.inserted) {
    await logVocabularyActivity({
      userId,
      type: "words_added",
      entryType: "phrase",
      details: { count: 1, source: "collocations", sessionId: sessionId ?? null },
    });
  }
}

export async function recordSRSAction(
  userId: string,
  word: string,
  action: SRSAction,
  wordData?: WordData
): Promise<{ id: string; rating: GlossaryRating | null; srsCounts: { hard: number; medium: number }; source: VocabularySource }> {
  const pool = getPool();
  const ratingKey: "hard" | "medium" = (action === "again" || action === "hard") ? "hard" : "medium";
  const normalizedWord = word.toLowerCase();
  const now = Date.now();

  const { rows } = await pool.query(
    `UPDATE user_vocabulary SET
       srs_counts = jsonb_set(srs_counts, ARRAY[$3], ((COALESCE((srs_counts->>$3)::int, 0) + 1)::text)::jsonb),
       updated_at = $4
     WHERE user_id = $1 AND word = $2
     RETURNING id, srs_counts, shared_by,
       (SELECT COALESCE(ur.role, 'student') FROM user_roles ur WHERE ur.user_id = user_vocabulary.shared_by) AS sharer_role`,
    [userId, normalizedWord, ratingKey, now]
  );

  if (rows.length === 0 && wordData) {
    const id = crypto.randomUUID();
    await pool.query(
      `INSERT INTO user_vocabulary (
        id, user_id, word, syllabification, part_of_speech,
        english_definition, chinese_definition, example, example_zh,
        srs_counts, entry_type, created_at, updated_at
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $12)`,
      [
        id, userId, normalizedWord,
        wordData.syllabification || "",
        wordData.partOfSpeech || "",
        wordData.englishDefinition || "",
        wordData.chineseDefinition || "",
        wordData.example || "",
        wordData.exampleZh || "",
        JSON.stringify({ hard: ratingKey === "hard" ? 1 : 0, medium: ratingKey === "medium" ? 1 : 0 }),
        isMultiWordEntry(normalizedWord) ? "phrase" : "word",
        now,
      ]
    );
    const srsCounts = { hard: ratingKey === "hard" ? 1 : 0, medium: ratingKey === "medium" ? 1 : 0 };
    const rating = deriveRatingFromCounts(srsCounts);
    await pool.query(
      `UPDATE user_vocabulary SET rating = $3 WHERE user_id = $1 AND word = $2`,
      [userId, normalizedWord, rating]
    );
    return { id, rating, srsCounts, source: "own" };
  }

  const counts = rows[0]?.srs_counts as { hard: number; medium: number } | undefined;
  const srsCounts = counts ? { hard: counts.hard ?? 0, medium: counts.medium ?? 0 } : { hard: 0, medium: 0 };
  const rating = deriveRatingFromCounts(srsCounts);
  const rowId = rows[0]?.id as string;
  const source: VocabularySource = deriveVocabularySource(
    (rows[0]?.shared_by as string) || null,
    rows[0]?.sharer_role as string | null | undefined,
    Number(rows[0]?.manual_added_at) || 0
  );

  await pool.query(
    `UPDATE user_vocabulary SET rating = $3 WHERE user_id = $1 AND word = $2`,
    [userId, normalizedWord, rating]
  );

  return { id: rowId, rating, srsCounts, source };
}

export async function updateVocabularyReview(
  userId: string,
  word: string,
  correct: boolean,
  masteryLevel: VocabularyMasteryLevel,
  nextReviewAt: number
): Promise<boolean> {
  const pool = getPool();
  const now = Date.now();
  const { rowCount } = await pool.query(
    `UPDATE user_vocabulary SET
      review_count = review_count + 1,
      correct_count = correct_count + CASE WHEN $3 THEN 1 ELSE 0 END,
      last_reviewed_at = $6,
      mastery_level = $4,
      next_review_at = $5,
      updated_at = $6
     WHERE user_id = $1 AND word = $2`,
    [userId, word.toLowerCase(), correct, masteryLevel, nextReviewAt, now]
  );
  return (rowCount ?? 0) > 0;
}

/**
 * Persists the on-demand Traditional Chinese translation of a word's example
 * sentence (Languages icon / "Translate Examples" on /vocabulary, and the
 * main-page glossary mirroring into the bank). The word always exists on the
 * /vocabulary path; a missing row simply reports false.
 */
export async function setVocabularyWordExampleZh(
  userId: string,
  word: string,
  exampleZh: string
): Promise<boolean> {
  const pool = getPool();
  const { rowCount } = await pool.query(
    `UPDATE user_vocabulary SET example_zh = $3, updated_at = $4
     WHERE user_id = $1 AND word = $2`,
    [userId, word.toLowerCase(), exampleZh, Date.now()]
  );
  return (rowCount ?? 0) > 0;
}

/**
 * Inserts a word row carrying the review outcome when a review PATCH arrives
 * for a word that was never synced into user_vocabulary (failed glossary
 * sync, or review racing the first sync). ON CONFLICT DO NOTHING guards the
 * concurrent-insert case (the rating branch auto-inserts too) — the caller
 * re-runs the UPDATE then. Returns true when this call created the row.
 */
export async function insertVocabularyWordOnReview(
  userId: string,
  word: string,
  correct: boolean,
  masteryLevel: VocabularyMasteryLevel,
  nextReviewAt: number,
  wordData?: WordData
): Promise<boolean> {
  const pool = getPool();
  const now = Date.now();
  const normalizedWord = word.toLowerCase();
  const { rowCount } = await pool.query(
    `INSERT INTO user_vocabulary (
      id, user_id, word, syllabification, part_of_speech,
      english_definition, chinese_definition, example, example_zh,
      entry_type, mastery_level, review_count, correct_count,
      last_reviewed_at, next_review_at, created_at, updated_at
    ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, 1, $12, $13, $14, $13, $13)
    ON CONFLICT (user_id, word) DO NOTHING`,
    [
      crypto.randomUUID(),
      userId,
      normalizedWord,
      wordData?.syllabification || "",
      wordData?.partOfSpeech || "",
      wordData?.englishDefinition || "",
      wordData?.chineseDefinition || "",
      wordData?.example || "",
      wordData?.exampleZh || "",
      isMultiWordEntry(normalizedWord) ? "phrase" : "word",
      masteryLevel,
      correct ? 1 : 0,
      now,
      nextReviewAt,
    ]
  );
  return (rowCount ?? 0) > 0;
}

export async function deleteVocabularyBySession(
  userId: string,
  sessionId: string,
  client?: PoolClient
): Promise<void> {
  const exec = client ?? getPool();
  await exec.query(
    `DELETE FROM user_vocabulary
     WHERE user_id = $1
       AND source_session_ids @> $2::jsonb
       AND jsonb_array_length(source_session_ids) = 1
       AND shared_by IS NULL`,
    [userId, JSON.stringify([sessionId])]
  );

  await exec.query(
    `UPDATE user_vocabulary
     SET source_session_ids = (
       SELECT jsonb_agg(elem) FROM jsonb_array_elements(source_session_ids) elem WHERE elem != $2::jsonb
     ),
     updated_at = $3
     WHERE user_id = $1
       AND source_session_ids @> $4::jsonb`,
    [
      userId,
      JSON.stringify(sessionId),
      Date.now(),
      JSON.stringify([sessionId]),
    ]
  );
}

/**
 * Soft-deletes words/phrases from the user's vocabulary (sets hidden_at).
 * Rows are never hard-removed: their SRS history and shared_by provenance
 * survive, and a hidden row is re-collected (un-hidden, keeping its SRS
 * state) when a NEW reading session containing the word syncs its glossary
 * (see the hidden_at CASE in upsertVocabularyFromGlossary/upsertPhrase) or
 * the user accepts a shared review list containing it. Review PATCHes
 * (recordSRSAction/updateVocabularyReview/insertVocabularyWordOnReview)
 * keep hidden rows hidden — they update them in place instead of inserting.
 *
 * Teacher-shared words are deletable like any other: it is the recipient's
 * own word bank. Teacher re-share of an individually shared word stays
 * skipped (shareVocabularyWords skips existing rows, hidden or not).
 *
 * Returns the number of rows newly hidden.
 */
export async function deleteVocabularyWords(
  userId: string,
  ids: string[]
): Promise<number> {
  const pool = getPool();
  const { rowCount } = await pool.query(
    `UPDATE user_vocabulary
     SET hidden_at = $3, updated_at = $3
     WHERE user_id = $1 AND id = ANY($2::text[]) AND hidden_at = 0`,
    [userId, ids, Date.now()]
  );
  return rowCount ?? 0;
}

export async function createReviewSession(
  userId: string,
  mode: VocabularyReviewMode,
  results: VocabularyReviewResult[],
  ratingCounts?: VocabularyRatingCounts,
  entryType: "word" | "phrase" = "word",
  /**
   * The reading session the round was completed on (main-page glossary
   * games). When that session is an assignment working copy the review is
   * attributed to its assignment, so teacher dashboards can apply the same
   * session-visibility rule to vocab-quiz / spelling / flashcard activity as
   * to the working copy itself. The link is resolved SERVER-side from the
   * caller's own session row — the client never names the assignment.
   */
  readingSessionId?: string
): Promise<string> {
  const pool = getPool();
  const now = Date.now();
  const sessionId = crypto.randomUUID();

  // Resolve the assignment attribution from the owned session row. A session
  // the caller does not own (or one without an assignment) attributes to
  // nothing — same soft-link semantics as reading_sessions.assignment_id.
  let assignmentId: string | null = null;
  if (readingSessionId) {
    const { rows: linkRows } = await pool.query(
      `SELECT assignment_id FROM reading_sessions WHERE id = $1 AND user_id = $2`,
      [readingSessionId, userId]
    );
    assignmentId = (linkRows[0]?.assignment_id as string | undefined) ?? null;
  }

  // Clients can't reliably know each word's mastery level — the main-page
  // glossary games and spelling battles review words that live in
  // user_vocabulary, not in any client store, so they send masteryAfter as a
  // placeholder 0. The per-word SRS PATCHes of the same review round have
  // already committed by the time this POST lands, so the authoritative
  // post-review level is simply the row's current mastery_level. Enrich from
  // the DB; keep the client value only for words that were never synced into
  // user_vocabulary.
  let enrichedResults = results;
  if (results.length > 0) {
    const { rows: masteryRows } = await pool.query(
      `SELECT word, mastery_level FROM user_vocabulary
       WHERE user_id = $1 AND word = ANY($2::text[])`,
      [userId, results.map((r) => r.word.toLowerCase())]
    );
    const masteryByWord = new Map<string, number>(
      masteryRows.map((row) => [row.word as string, row.mastery_level as number])
    );
    if (masteryByWord.size > 0) {
      enrichedResults = results.map((r) => ({
        ...r,
        masteryAfter:
          masteryByWord.get(r.word.toLowerCase()) ?? r.masteryAfter,
      }));
    }
  }

  const totalWords = enrichedResults.length;
  const correctCount = enrichedResults.filter((r) => r.correct).length;
  const accuracy = totalWords > 0 ? Math.round((correctCount / totalWords) * 100) : 0;

  const counts: VocabularyRatingCounts | null =
    mode === "flashcard"
      ? ratingCounts ?? {
          again: enrichedResults.filter((r) => r.rating === "again").length,
          hard: enrichedResults.filter((r) => r.rating === "hard").length,
          good: enrichedResults.filter((r) => r.rating === "good").length,
          easy: enrichedResults.filter((r) => r.rating === "easy").length,
        }
      : null;

  await pool.query(
    `INSERT INTO vocabulary_review_sessions (id, user_id, mode, total_words, correct_count, accuracy, rating_counts, entry_type, started_at, completed_at, assignment_id)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)`,
    [sessionId, userId, mode, totalWords, correctCount, accuracy, counts ? JSON.stringify(counts) : null, entryType, now - 60000, now, assignmentId]
  );

  if (enrichedResults.length > 0) {
    const values = enrichedResults
      .map(
        (_, i) =>
          `($${i * 7 + 1}, $${i * 7 + 2}, $${i * 7 + 3}, $${i * 7 + 4}, $${i * 7 + 5}, $${i * 7 + 6}, $${i * 7 + 7})`
      )
      .join(", ");
    const params = enrichedResults.flatMap((r) => [
      crypto.randomUUID(),
      sessionId,
      r.word,
      r.correct,
      r.masteryAfter,
      r.rating || null,
      r.attempts || 1,
    ]);
    await pool.query(
      `INSERT INTO vocabulary_review_results (id, session_id, word, correct, mastery_after, rating, attempts)
       VALUES ${values}`,
      params
    );
  }

  await logVocabularyActivity({
    userId,
    type: "session_completed",
    entryType,
    details: {
      sessionId,
      mode,
      total: totalWords,
      correct: correctCount,
      accuracy,
    },
    eventKey: `rs:${sessionId}`,
  });

  return sessionId;
}

export interface ReviewSessionRecord {
  userId: string;
  mode: VocabularyReviewMode;
  accuracy: number;
  totalWords: number;
  completedAt: number;
  /** Assignment the round was completed on, if any (see createReviewSession). */
  assignmentId?: string | null;
}

export async function getSpellingReviewSessionCount(userId: string): Promise<number> {
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT COUNT(*)::int AS count
     FROM vocabulary_review_sessions
     WHERE user_id = $1 AND mode = 'spelling'`,
    [userId]
  );
  return rows[0]?.count ?? 0;
}

/** Batch variant of getSpellingReviewSessionCount, keyed by user id. */
export async function getSpellingReviewSessionCountsForUsers(
  userIds: string[]
): Promise<Record<string, number>> {
  if (userIds.length === 0) return {};
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT user_id, COUNT(*)::int AS count
     FROM vocabulary_review_sessions
     WHERE user_id = ANY($1) AND mode = 'spelling'
     GROUP BY user_id`,
    [userIds]
  );
  return Object.fromEntries(
    rows.map((r) => [r.user_id as string, Number(r.count) || 0])
  );
}

export async function getReviewSessionsForUsers(
  userIds: string[],
  /**
   * When set (teacher session-visibility scopes), review sessions linked to
   * assignments this viewer did not create are excluded — the mirror of
   * `teacherSessionVisibilitySql` for reading sessions, so a student's
   * vocab-quiz / spelling / flashcard activity from another teacher's
   * assignment stays with the assigning teacher instead of leaking into
   * every aggregate the student belongs to. Omitted for school-wide /
   * all-scope admin aggregates, where sessions are unfiltered too.
   */
  viewerId?: string
): Promise<ReviewSessionRecord[]> {
  if (userIds.length === 0) return [];
  const pool = getPool();
  const assignmentVisibility = viewerId
    ? `AND (vrs.assignment_id IS NULL OR EXISTS (
         SELECT 1 FROM assignments avis
         WHERE avis.id = vrs.assignment_id AND avis.teacher_id = $2))`
    : "";
  const { rows } = await pool.query(
    `SELECT user_id, mode, accuracy, total_words, completed_at, assignment_id
     FROM vocabulary_review_sessions vrs
     WHERE user_id = ANY($1::text[])
     ${assignmentVisibility}
     ORDER BY completed_at ASC`,
    viewerId ? [userIds, viewerId] : [userIds]
  );
  return rows.map((r) => ({
    userId: r.user_id as string,
    mode: r.mode as VocabularyReviewMode,
    accuracy: Number(r.accuracy),
    totalWords: Number(r.total_words),
    completedAt: Number(r.completed_at),
    assignmentId: (r.assignment_id as string | undefined) ?? null,
  }));
}

export async function getVocabularyCountsForUsers(
  userIds: string[]
): Promise<Map<string, number>> {
  if (userIds.length === 0) return new Map();
  const pool = getPool();
  const { rows } = await pool.query(
    `SELECT user_id, COUNT(*)::int AS word_count
     FROM user_vocabulary
     WHERE user_id = ANY($1::text[]) AND ${COUNTED_VOCABULARY_SQL}
     GROUP BY user_id`,
    [userIds]
  );
  const map = new Map<string, number>();
  for (const r of rows) {
    map.set(r.user_id as string, parseInt(r.word_count) || 0);
  }
  return map;
}

export async function getReviewSessions(
  userId: string,
  limit: number = 20,
  entryType?: "word" | "phrase"
): Promise<VocabularyReviewSession[]> {
  const pool = getPool();
  let query = `SELECT id, mode, total_words, correct_count, accuracy, rating_counts, entry_type, started_at, completed_at
     FROM vocabulary_review_sessions
     WHERE user_id = $1`;
  const params: unknown[] = [userId];
  if (entryType) {
    query += ` AND entry_type = $${params.length + 1}`;
    params.push(entryType);
  }
  query += ` ORDER BY completed_at DESC LIMIT $${params.length + 1}`;
  params.push(limit);

  const { rows } = await pool.query(query, params);
  return rows.map((r) => ({
    id: r.id,
    mode: r.mode,
    totalWords: Number(r.total_words),
    correctCount: Number(r.correct_count),
    accuracy: Number(r.accuracy),
    ratingCounts: r.rating_counts || undefined,
    entryType: ((r.entry_type as string) || "word") as "word" | "phrase",
    startedAt: Number(r.started_at),
    completedAt: Number(r.completed_at),
  }));
}

export async function getReviewSessionDetail(
  userId: string,
  sessionId: string
): Promise<VocabularyReviewSession | null> {
  const pool = getPool();

  const { rows: sessionRows } = await pool.query(
    `SELECT id, mode, total_words, correct_count, accuracy, rating_counts, entry_type, started_at, completed_at
     FROM vocabulary_review_sessions
     WHERE id = $1 AND user_id = $2`,
    [sessionId, userId]
  );

  if (sessionRows.length === 0) return null;

  const s = sessionRows[0];

  const { rows: resultRows } = await pool.query(
    `SELECT word, correct, mastery_after, rating, attempts
     FROM vocabulary_review_results
     WHERE session_id = $1
     ORDER BY word`,
    [sessionId]
  );

  return {
    id: s.id,
    mode: s.mode,
    totalWords: Number(s.total_words),
    correctCount: Number(s.correct_count),
    accuracy: Number(s.accuracy),
    ratingCounts: s.rating_counts || undefined,
    entryType: ((s.entry_type as string) || "word") as "word" | "phrase",
    startedAt: Number(s.started_at),
    completedAt: Number(s.completed_at),
    results: resultRows.map((r) => ({
      word: r.word,
      correct: r.correct,
      masteryBefore: 0,
      masteryAfter: Number(r.mastery_after),
      rating: r.rating || undefined,
      attempts: Number(r.attempts) || undefined,
    })),
  };
}

export async function deleteReviewSession(
  userId: string,
  sessionId: string
): Promise<boolean> {
  const pool = getPool();
  const { rowCount } = await pool.query(
    `DELETE FROM vocabulary_review_sessions WHERE id = $1 AND user_id = $2`,
    [sessionId, userId]
  );
  return (rowCount ?? 0) > 0;
}

export async function shareVocabularyWords(
  senderId: string,
  recipientIds: string[],
  wordIds: string[]
): Promise<{ inserted: number; skipped: number }> {
  const pool = getPool();
  const now = Date.now();

  const { rows: senderRows } = await pool.query(
    `SELECT id, word, syllabification, part_of_speech, english_definition,
            chinese_definition, example, example_zh, rating
     FROM user_vocabulary
     WHERE user_id = $1 AND id = ANY($2::text[])`,
    [senderId, wordIds]
  );

  if (senderRows.length === 0) {
    return { inserted: 0, skipped: 0 };
  }

  let inserted = 0;
  let skipped = 0;

  for (const recipientId of recipientIds) {
    if (recipientId === senderId) continue;

    const { rows: existing } = await pool.query(
      `SELECT word FROM user_vocabulary WHERE user_id = $1 AND word = ANY($2::text[])`,
      [recipientId, senderRows.map((r) => r.word)]
    );
    const existingWords = new Set(existing.map((r) => r.word));

    for (const row of senderRows) {
      if (existingWords.has(row.word)) {
        skipped++;
        continue;
      }

      await pool.query(
        `INSERT INTO user_vocabulary (
          user_id, word, syllabification, part_of_speech,
          english_definition, chinese_definition, example, example_zh,
          rating, shared_by, created_at, updated_at
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $11)`,
        [
          recipientId,
          row.word,
          row.syllabification || "",
          row.part_of_speech || "",
          row.english_definition || "",
          row.chinese_definition || "",
          row.example || "",
          row.example_zh || "",
          row.rating || null,
          senderId,
          now,
        ]
      );
      inserted++;
    }
  }

  return { inserted, skipped };
}

export async function getVocabularyWordMastery(
  userId: string,
  word: string
): Promise<{ masteryLevel: VocabularyMasteryLevel } | null> {
  const pool = getPool();
  // Deliberately NOT filtered by hidden_at: review PATCHes may land on
  // soft-deleted rows (they exist, just hidden), and their mastery updates
  // should compute from the row's true level rather than resetting to 0.
  const { rows } = await pool.query(
    `SELECT mastery_level FROM user_vocabulary WHERE user_id = $1 AND word = $2`,
    [userId, word.toLowerCase()]
  );
  if (rows.length === 0) return null;
  return { masteryLevel: (rows[0].mastery_level as number) as VocabularyMasteryLevel };
}
