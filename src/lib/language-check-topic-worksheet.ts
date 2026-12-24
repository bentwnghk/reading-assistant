import { getPool } from "./db"
import type { PrewritingWorksheet } from "@/utils/prewriting"

export interface SavedTopicWorksheet {
  worksheet: PrewritingWorksheet
  /** Revision of the row (ms); echoed back when saving. */
  savedAt: number
  savedBy: string
}

/** Callers must have resolved the topic through `getTopic` (visibility scope) first. */
export async function getTopicWorksheet(topicId: string): Promise<SavedTopicWorksheet | null> {
  const { rows } = await getPool().query(
    `SELECT w.worksheet, w.saved_at, COALESCE(u.name, '') AS saved_by
     FROM language_check_topic_worksheets w
     LEFT JOIN users u ON u.id = w.user_id
     WHERE w.topic_id = $1`,
    [topicId],
  )
  if (!rows[0]) return null
  return {
    worksheet: rows[0].worksheet as PrewritingWorksheet,
    savedAt: Number(rows[0].saved_at),
    savedBy: rows[0].saved_by as string,
  }
}

/**
 * Create or replace the topic's worksheet. `expected` is the revision the
 * caller last saw (null = none existed): if someone else saved in between
 * nothing is written and null is returned. One atomic statement, so two
 * simultaneous saves cannot both win.
 */
export async function saveTopicWorksheet(
  topicId: string,
  userId: string,
  worksheet: PrewritingWorksheet,
  expected: number | null,
): Promise<number | null> {
  // Strictly increasing, so two saves within one millisecond differ too.
  const savedAt = Math.max(Date.now(), (expected ?? 0) + 1)
  const { rows } = await getPool().query(
    `INSERT INTO language_check_topic_worksheets AS w (topic_id, user_id, worksheet, saved_at)
     VALUES ($1, $2, $3::jsonb, $4::bigint)
     ON CONFLICT (topic_id) DO UPDATE
       SET user_id = EXCLUDED.user_id, worksheet = EXCLUDED.worksheet, saved_at = EXCLUDED.saved_at
       WHERE w.saved_at = $5::bigint
     RETURNING saved_at`,
    [topicId, userId, JSON.stringify(worksheet), savedAt, expected],
  )
  return rows[0] ? Number(rows[0].saved_at) : null
}
