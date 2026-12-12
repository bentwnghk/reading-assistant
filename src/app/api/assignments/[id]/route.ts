import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { z } from "zod"
import {
  getAssignment,
  updateAssignment,
  updateAssignmentRoster,
  getAssignmentStudentIds,
  resolveAssignableStudentIds,
  resolveAssignableClassIds,
  deleteAssignment,
} from "@/lib/assignments"

const updateSchema = z.object({
  title: z.string().min(1).max(200).optional(),
  description: z.string().max(2000).optional(),
  subject: z.string().max(100).optional(),
  dueDate: z.string().datetime().nullable().optional(),
  status: z.enum(["active", "archived"]).optional(),
  /**
   * Full replacement roster. Existing members stay valid even when they
   * are no longer in the requester's classes (e.g. added via a saved
   * preset at create time); newly added members must be assignable.
   */
  studentIds: z.array(z.string().min(1)).min(1).optional(),
  /** Full replacement of the explicitly picked class ids (label source).
   *  Sent alongside studentIds by the Edit dialog; omitted = unchanged. */
  classIds: z.array(z.string().min(1)).max(50).optional(),
})

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    const assignment = await getAssignment(id, session.user.id, session.user.role)
    if (!assignment) {
      return NextResponse.json({ error: "Assignment not found" }, { status: 404 })
    }
    return NextResponse.json(assignment)
  } catch (error) {
    console.error("Error fetching assignment:", error)
    return NextResponse.json({ error: "Failed to fetch assignment" }, { status: 500 })
  }
}

export async function PATCH(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params

    // Owner teacher, school admins, and super-admins may update. getAssignment
    // already scopes admins to their own school (out-of-scope admins get null
    // → 404 above), so a non-null result here proves same-school access.
    const existing = await getAssignment(id, session.user.id, session.user.role)
    if (!existing) {
      return NextResponse.json({ error: "Assignment not found" }, { status: 404 })
    }
    if (
      existing.teacherId !== session.user.id &&
      session.user.role !== "admin" &&
      session.user.role !== "super-admin"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    const body = await request.json()
    const parsed = updateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: parsed.error.flatten() },
        { status: 400 },
      )
    }

    const { studentIds, classIds, ...fieldUpdates } = parsed.data

    // Explicit class picks: drop ids outside this requester's reach.
    const validClassIds = classIds
      ? await resolveAssignableClassIds(session.user.id, session.user.role, classIds)
      : undefined

    // Roster replacement: validate the new list against the ids this
    // requester may assign to, unioned with the current roster (so
    // preset-sourced members outside the requester's own classes are
    // preserved rather than silently dropped on every edit).
    if (studentIds) {
      const [assignable, currentIds] = await Promise.all([
        resolveAssignableStudentIds(session.user.id, session.user.role),
        getAssignmentStudentIds(id),
      ])
      const validIds = new Set([...assignable, ...currentIds])
      const filteredStudentIds = [...new Set(studentIds)].filter(
        (sid) => validIds.has(sid) && sid !== session.user.id,
      )
      if (filteredStudentIds.length === 0) {
        return NextResponse.json({ error: "No valid students selected" }, { status: 400 })
      }
      await updateAssignmentRoster(id, filteredStudentIds, validClassIds)
    } else if (validClassIds !== undefined) {
      // Label-only re-pick: keep the roster, replace the picked classes.
      const currentIds = await getAssignmentStudentIds(id)
      await updateAssignmentRoster(id, currentIds, validClassIds)
    }

    const success = await updateAssignment(id, existing.teacherId, fieldUpdates)
    if (!success) {
      return NextResponse.json({ error: "Failed to update assignment" }, { status: 500 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error updating assignment:", error)
    return NextResponse.json({ error: "Failed to update assignment" }, { status: 500 })
  }
}

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const { id } = await params
    // Same manage policy as PATCH: owner teacher, school admins (getAssignment
    // already proved same-school), and super-admins.
    const existing = await getAssignment(id, session.user.id, session.user.role)
    if (!existing) {
      return NextResponse.json({ error: "Assignment not found" }, { status: 404 })
    }
    if (
      existing.teacherId !== session.user.id &&
      session.user.role !== "admin" &&
      session.user.role !== "super-admin"
    ) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }

    // Un-started student copies are always removed along with the assignment
    // (see deleteAssignment); the response reports how many.
    const { deleted, removedSessions } = await deleteAssignment(id, existing.teacherId)
    if (!deleted) {
      return NextResponse.json({ error: "Failed to delete assignment" }, { status: 500 })
    }
    return NextResponse.json({ success: true, removedSessions })
  } catch (error) {
    console.error("Error deleting assignment:", error)
    return NextResponse.json({ error: "Failed to delete assignment" }, { status: 500 })
  }
}
