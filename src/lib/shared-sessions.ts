import { getClient } from "./db"
import { createReadingSession } from "./sessions"
import { getSchoolForUser, getClassesForTeacher, getClassMembers, getStudentClassIds, getUsersInSchool, getUsersInSchoolWithRoles, getAllSchools } from "./users"
import type { ReadingStore } from "@/store/reading"
import type { UserRole, ClassMember } from "./users"

export interface SharedSession {
  id: string
  senderId: string
  senderName: string
  recipientId: string
  sessionId: string
  docTitle: string
  status: "pending" | "accepted" | "rejected"
  createdAt: string
}

export interface ShareTarget {
  id: string
  name: string | null
  email: string | null
  classId?: string
  className?: string
  schoolId?: string
  schoolName?: string
}

export interface ShareTargetGroup {
  classId?: string
  className?: string
  /** Class taxonomy context for group headers (best-effort) */
  subjectName?: string
  gradeName?: string
  schoolId?: string
  schoolName?: string
  label: string
  users: ShareTarget[]
}

/**
 * Best-effort decoration of class groups with subject/grade names (used for
 * disambiguating groups in recipient pickers at scale). Returns the groups
 * unchanged when no class ids or on DB failure.
 */
export async function decorateGroupsWithClassMeta(
  groups: ShareTargetGroup[]
): Promise<ShareTargetGroup[]> {
  const classIds = [...new Set(groups.filter(g => g.classId).map(g => g.classId!))]
  if (classIds.length === 0) return groups
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT c.id, sub.name AS subject_name, g.name AS grade_name
       FROM classes c
       LEFT JOIN subjects sub ON sub.id = c.subject_id
       LEFT JOIN grades g ON g.id = c.grade_id
       WHERE c.id = ANY($1)`,
      [classIds]
    )
    const meta = new Map(
      result.rows.map((row: Record<string, unknown>) => [
        row.id as string,
        {
          subjectName: (row.subject_name as string | null) || undefined,
          gradeName: (row.grade_name as string | null) || undefined,
        },
      ])
    )
    return groups.map(gr => {
      const m = gr.classId ? meta.get(gr.classId) : undefined
      return m ? { ...gr, ...m } : gr
    })
  } catch {
    return groups
  } finally {
    client.release()
  }
}

function stripUserData(sessionData: ReadingStore): Record<string, unknown> {
  const stripped = {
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
    grammarQuiz: Array.isArray(sessionData.grammarQuiz)
      ? sessionData.grammarQuiz.map((q) => {
          const clean: Record<string, unknown> = { ...q }
          delete clean.userAnswer
          delete clean.earnedPoints
          return clean
        })
      : sessionData.grammarQuiz,
    testScore: 0,
    testCompleted: false,
    testEarnedPoints: 0,
    testsCompleted: 0,
    vocabularyQuizScore: 0,
    vocabularyQuiz: [],
    vocabQuizzesCompleted: 0,
    spellingGameBestScore: 0,
    spellingGameAccuracy: 0,
    spellingGamesCompleted: 0,
    spellingResults: [],
    grammarQuizScore: 0,
    grammarQuizCompleted: false,
    grammarQuizzesCompleted: 0,
    grammarQuizEarnedPoints: 0,
    grammarQuizTotalPoints: 0,
    grammarScrambleHighScore: 0,
    grammarWorkshopHighScore: 0,
    grammarSurgeryHighScore: 0,
    grammarRouletteHighScore: 0,
    grammarDuelHighScore: 0,
    grammarGalaxyHighScore: 0,
    grammarScrambleAccuracy: 0,
    grammarWorkshopAccuracy: 0,
    grammarSurgeryAccuracy: 0,
    grammarRouletteAccuracy: 0,
    grammarDuelAccuracy: 0,
    grammarGalaxyAccuracy: 0,
    grammarGameAccuracy: 0,
    grammarScrambleCompleted: 0,
    grammarWorkshopCompleted: 0,
    grammarSurgeryCompleted: 0,
    grammarRouletteCompleted: 0,
    grammarDuelCompleted: 0,
    grammarGalaxyCompleted: 0,
    grammarGamesCompleted: 0,
    grammarResults: [],
    flashcardReviewDates: [],
    glossaryRatings: {},
    chatHistory: [],
    // Pre-reading: content (preReading) is kept; user prediction is zeroed
    studentPrediction: "",
    predictionRating: null,
    status: "idle",
    error: null,
  }
  delete (stripped as Record<string, unknown>).id
  delete (stripped as Record<string, unknown>).createdAt
  delete (stripped as Record<string, unknown>).updatedAt
  return stripped
}

export async function createSharedSessions(
  senderId: string,
  recipientIds: string[],
  sessionId: string,
  sessionData: ReadingStore
): Promise<number> {
  const client = await getClient()
  const stripped = stripUserData(sessionData)

  try {
    let inserted = 0
    for (const recipientId of recipientIds) {
      if (recipientId === senderId) continue
      const result = await client.query(
        `INSERT INTO shared_sessions (sender_id, recipient_id, session_id, session_data, doc_title)
         VALUES ($1, $2, $3, $4, $5)`,
        [senderId, recipientId, sessionId, JSON.stringify(stripped), sessionData.docTitle || ""]
      )
      inserted += result.rowCount ?? 0
    }
    return inserted
  } finally {
    client.release()
  }
}

export async function getPendingShares(recipientId: string): Promise<SharedSession[]> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT ss.id, ss.sender_id, u.name as sender_name, ss.recipient_id,
              ss.session_id, ss.doc_title, ss.status, ss.created_at
       FROM shared_sessions ss
       JOIN users u ON ss.sender_id = u.id
       WHERE ss.recipient_id = $1 AND ss.status = 'pending'
       ORDER BY ss.created_at DESC`,
      [recipientId]
    )
    return result.rows.map((row) => ({
      id: row.id,
      senderId: row.sender_id,
      senderName: row.sender_name || row.sender_id,
      recipientId: row.recipient_id,
      sessionId: row.session_id,
      docTitle: row.doc_title,
      status: row.status,
      createdAt: row.created_at,
    }))
  } finally {
    client.release()
  }
}

export async function getPendingShareCount(recipientId: string): Promise<number> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT COUNT(*)::int as count FROM shared_sessions WHERE recipient_id = $1 AND status = 'pending'`,
      [recipientId]
    )
    return result.rows[0]?.count ?? 0
  } finally {
    client.release()
  }
}

/**
 * Whether the given session has been shared by its owner with any recipient
 * and that share is still live (pending or accepted) — i.e. the session has
 * been distributed to, or is queued for, a student. Rejected shares no longer
 * hold the session out to anyone and don't count. Shares are always created
 * by the session owner (POST /api/shares resolves the caller's own session),
 * so sender_id is the owner.
 */
export async function isSessionSharedWithStudents(
  senderId: string,
  sessionId: string
): Promise<boolean> {
  const client = await getClient()
  try {
    const result = await client.query(
      `SELECT 1 FROM shared_sessions
       WHERE sender_id = $1 AND session_id = $2 AND status IN ('pending', 'accepted')
       LIMIT 1`,
      [senderId, sessionId]
    )
    return (result.rowCount ?? 0) > 0
  } finally {
    client.release()
  }
}

export async function acceptSharedSession(
  shareId: string,
  recipientId: string
): Promise<ReadingStore | null> {
  const client = await getClient()
  try {
    await client.query("BEGIN")

    const shareResult = await client.query(
      `SELECT session_data, doc_title FROM shared_sessions
       WHERE id = $1 AND recipient_id = $2 AND status = 'pending'
       FOR UPDATE`,
      [shareId, recipientId]
    )

    if (shareResult.rows.length === 0) {
      await client.query("ROLLBACK")
      return null
    }

    const sessionData: Record<string, unknown> = shareResult.rows[0].session_data
    const { nanoid } = await import("nanoid")
    const newId = nanoid()
    const now = Date.now()

    const fullSession: ReadingStore = {
      ...sessionData,
      id: newId,
      source: "shared",
      createdAt: now,
      updatedAt: now,
    } as ReadingStore

    await createReadingSession(recipientId, fullSession)

    await client.query(
      `UPDATE shared_sessions SET status = 'accepted', updated_at = NOW() WHERE id = $1`,
      [shareId]
    )

    await client.query("COMMIT")
    return fullSession
  } catch (error) {
    await client.query("ROLLBACK")
    throw error
  } finally {
    client.release()
  }
}

export async function rejectSharedSession(
  shareId: string,
  recipientId: string
): Promise<boolean> {
  const client = await getClient()
  try {
    const result = await client.query(
      `UPDATE shared_sessions SET status = 'rejected', updated_at = NOW()
       WHERE id = $1 AND recipient_id = $2 AND status = 'pending'`,
      [shareId, recipientId]
    )
    return (result.rowCount ?? 0) > 0
  } finally {
    client.release()
  }
}

// Expands a user's memberships into (classId, className) groups.
// Users may belong to multiple classes — they appear once per class group;
// recipient Sets in the UI dedupe across groups.
function userClassPairs(u: {
  classId?: string
  className?: string
  classIds?: string[]
  classNames?: string[]
}): Array<{ classId: string; className: string }> {
  const ids = u.classIds && u.classIds.length > 0 ? u.classIds : (u.classId ? [u.classId] : [])
  const names = u.classNames && u.classNames.length > 0 ? u.classNames : (u.className ? [u.className] : [])
  const pairs: Array<{ classId: string; className: string }> = []
  for (let i = 0; i < ids.length; i++) {
    pairs.push({ classId: ids[i], className: names[i] ?? ids[i] })
  }
  return pairs
}

function groupTargetsByClass(
  targets: ShareTarget[],
  groupMeta: { schoolId?: string; schoolName?: string }
): ShareTargetGroup[] {
  const groups: Record<string, { className: string; users: ShareTarget[] }> = {}
  const ungrouped: ShareTarget[] = []

  for (const t of targets) {
    if (t.classId && t.className) {
      if (!groups[t.classId]) groups[t.classId] = { className: t.className, users: [] }
      groups[t.classId].users.push(t)
    } else {
      ungrouped.push(t)
    }
  }

  const result: ShareTargetGroup[] = []
  for (const [classId, entry] of Object.entries(groups).sort((a, b) =>
    a[1].className.localeCompare(b[1].className)
  )) {
    result.push({
      classId,
      className: entry.className,
      schoolId: groupMeta.schoolId,
      schoolName: groupMeta.schoolName,
      label: entry.className || classId,
      users: entry.users,
    })
  }
  if (ungrouped.length > 0) {
    result.push({
      schoolId: groupMeta.schoolId,
      schoolName: groupMeta.schoolName,
      label: "Other",
      users: ungrouped,
    })
  }
  return result
}

export async function getShareTargets(
  userId: string,
  role: UserRole
): Promise<ShareTargetGroup[]> {
  if (role === "super-admin") {
    const schools = await getAllSchools()
    const result: ShareTargetGroup[] = []

    for (const school of schools) {
      const users = await getUsersInSchool(school.id)
      const targets: ShareTarget[] = []
      for (const u of users) {
        if (u.id === userId || u.banned) continue
        const pairs = userClassPairs(u)
        if (pairs.length === 0) {
          targets.push({
            id: u.id,
            name: u.name ?? null,
            email: u.email ?? null,
            schoolId: school.id,
            schoolName: school.name,
          })
        } else {
          for (const p of pairs) {
            targets.push({
              id: u.id,
              name: u.name ?? null,
              email: u.email ?? null,
              classId: p.classId,
              className: p.className,
              schoolId: school.id,
              schoolName: school.name,
            })
          }
        }
      }

      if (targets.length === 0) continue
      result.push(...groupTargetsByClass(targets, { schoolId: school.id, schoolName: school.name }))
    }

    return decorateGroupsWithClassMeta(result)
  }

  if (role === "admin") {
    const schoolId = await getSchoolForUser(userId)
    if (!schoolId) return []
    const users = await getUsersInSchool(schoolId)
    const targets: ShareTarget[] = []
    for (const u of users) {
      if (u.id === userId || u.banned) continue
      const pairs = userClassPairs(u)
      if (pairs.length === 0) {
        targets.push({
          id: u.id,
          name: u.name ?? null,
          email: u.email ?? null,
        })
      } else {
        for (const p of pairs) {
          targets.push({
            id: u.id,
            name: u.name ?? null,
            email: u.email ?? null,
            classId: p.classId,
            className: p.className,
          })
        }
      }
    }

    if (targets.length === 0) return []
    return decorateGroupsWithClassMeta(groupTargetsByClass(targets, {}))
  }

  if (role === "teacher") {
    const classes = await getClassesForTeacher(userId)
    const sortedClasses = [...classes].sort((a, b) => a.name.localeCompare(b.name))
    const result: ShareTargetGroup[] = []

    for (const cls of sortedClasses) {
      const members: ClassMember[] = await getClassMembers(cls.id)
      const targets: ShareTarget[] = members.map((m) => ({
        id: m.studentId,
        name: m.studentName ?? null,
        email: m.studentEmail ?? null,
        classId: cls.id,
        className: cls.name,
      }))
      if (targets.length > 0) {
        result.push({
          classId: cls.id,
          className: cls.name,
          subjectName: cls.subjectName,
          gradeName: cls.gradeName,
          label: cls.name,
          users: targets,
        })
      }
    }

    // Fellow teachers and school admins in the same school, as one combined
    // group (excluded self / banned). Label is a stable sentinel —
    // RecipientPicker translates it client-side.
    const schoolId = await getSchoolForUser(userId)
    if (schoolId) {
      const staff = await getUsersInSchoolWithRoles(schoolId, userId, ["teacher", "admin"])
      if (staff.length > 0) {
        result.push({
          label: "Staff",
          users: staff.map((c) => ({
            id: c.id,
            name: c.name ?? null,
            email: c.email ?? null,
          })),
        })
      }
    }

    return result
  }

  if (role === "student") {
    // Union of classmates across ALL the student's classes (deduped, self
    // excluded), plus the teachers of those classes as one combined group.
    const classIds = await getStudentClassIds(userId)
    if (classIds.length === 0) return []

    const client = await getClient()
    try {
      const result: ShareTargetGroup[] = []
      const seen = new Set<string>()

      const classesResult = await client.query(
        `SELECT c.id, c.name, sub.name AS subject_name, g.name AS grade_name,
                tu.id AS teacher_user_id, tu.name AS teacher_name, tu.email AS teacher_email
         FROM classes c
         LEFT JOIN subjects sub ON sub.id = c.subject_id
         LEFT JOIN grades g ON g.id = c.grade_id
         LEFT JOIN users tu ON tu.id = c.teacher_id AND COALESCE(tu.banned, FALSE) = FALSE
         WHERE c.id = ANY($1)`,
        [classIds]
      )
      const classMetaById = new Map<string, { name: string; subjectName?: string; gradeName?: string }>(
        classesResult.rows.map((row: Record<string, unknown>) => [
          row.id as string,
          {
            name: row.name as string,
            subjectName: (row.subject_name as string | null) || undefined,
            gradeName: (row.grade_name as string | null) || undefined,
          },
        ])
      )

      for (const classId of classIds) {
        const members: ClassMember[] = await getClassMembers(classId)
        const targets: ShareTarget[] = []
        for (const m of members) {
          if (m.studentId === userId || seen.has(m.studentId)) continue
          seen.add(m.studentId)
          targets.push({
            id: m.studentId,
            name: m.studentName ?? null,
            email: m.studentEmail ?? null,
            classId,
            className: classMetaById.get(classId)?.name,
          })
        }
        if (targets.length > 0) {
          const meta = classMetaById.get(classId)
          const className = meta?.name
          result.push({
            classId,
            className,
            subjectName: meta?.subjectName,
            gradeName: meta?.gradeName,
            label: className || classId,
            users: targets,
          })
        }
      }

      // The teachers of the student's classes as one combined group (deduped,
      // self/banned excluded). Label is a stable sentinel — RecipientPicker
      // translates it client-side (same pattern as the teacher branch's "Staff").
      const teacherById = new Map<string, ShareTarget>()
      for (const row of classesResult.rows as Record<string, unknown>[]) {
        // Keyed on the joined user id: when the class teacher is banned the
        // LEFT JOIN nulls tu.* while c.teacher_id stays set — skip those.
        const teacherId = row.teacher_user_id as string | null
        if (!teacherId || teacherId === userId || teacherById.has(teacherId)) continue
        teacherById.set(teacherId, {
          id: teacherId,
          name: (row.teacher_name as string | null) ?? null,
          email: (row.teacher_email as string | null) ?? null,
        })
      }
      if (teacherById.size > 0) {
        result.push({
          label: "Teachers",
          users: [...teacherById.values()],
        })
      }
      return result
    } finally {
      client.release()
    }
  }

  return []
}
