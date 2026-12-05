import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { parseError } from "@/utils/error"
import {
  canUploadForStudent,
  getEssayOwnerId,
  isStaffRole,
  resolveStaffScope,
} from "@/lib/language-check"
import { startSession, START_ERRORS } from "@/lib/language-check-learn"
import { staffLearnStartSchema } from "@/lib/language-check-learn-schema"

type Ctx = { params: Promise<{ id: string }> }

/**
 * Staff start a "Learn from your mistakes" session FOR the student who owns
 * essay [id], from the staff view dialog. Learning sessions are personal to
 * the essay owner (AGENTS.md), so the session is created against the student
 * and appears in their "My learning" — the staff member never plays it
 * themselves; they track progress through the staff learning dashboards.
 * Scope rules mirror the upload/re-check actions: teacher → students in their
 * classes, admin → school, super-admin → everyone.
 */
export async function POST(request: NextRequest, context: Ctx) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    if (!isStaffRole(session.user.role)) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const scope = await resolveStaffScope(session.user.role, session.user.id)
    if (!scope) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    const parsed = staffLearnStartSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json(
        { error: "Invalid request body", details: parsed.error.flatten() },
        { status: 400 },
      )
    }
    const { id } = await context.params
    const ownerId = await getEssayOwnerId(id)
    if (!ownerId) {
      return NextResponse.json({ error: "Essay not found" }, { status: 404 })
    }
    // The target must be a current, non-banned student within the caller's
    // scope (same predicate as uploading an essay for them).
    if (!(await canUploadForStudent(scope, ownerId))) {
      return NextResponse.json({ error: "Forbidden" }, { status: 403 })
    }
    // startSession re-verifies `user_id = ownerId`, so an ownership move
    // between the two reads fails closed with essay-not-found.
    const result = await startSession(ownerId, {
      essayId: id,
      categories: parsed.data.categories,
      age: parsed.data.age,
      startedBy: session.user.id,
    })
    if (!result.ok) {
      const { status, error } = START_ERRORS[result.reason]
      return NextResponse.json({ error }, { status })
    }
    return NextResponse.json(
      { session: result.session, resumed: result.resumed },
      { status: result.resumed ? 200 : 201 },
    )
  } catch (error) {
    console.error("Error starting staff learn session:", error)
    return NextResponse.json({ error: parseError(error) }, { status: 500 })
  }
}
