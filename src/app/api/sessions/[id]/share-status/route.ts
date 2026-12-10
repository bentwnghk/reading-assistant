import { auth } from "@/auth"
import { isSessionSharedWithStudents } from "@/lib/shared-sessions"
import { isSessionAssignedToStudents } from "@/lib/assignments"
import { NextRequest, NextResponse } from "next/server"

// GET /api/sessions/[id]/share-status
// Reports whether the caller's OWN reading session has been distributed to
// students: `shared` = the caller created a live (pending or accepted) share
// of it, `assigned` = the caller created an assignment from it. Both checks
// are owner-scoped (sender_id / teacher_id = caller), so another user's
// session always answers { shared: false, assigned: false }. Consumed by the
// main-page Reading Test section to gate its staff-only "delete test & start
// anew" action.
export async function GET(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  const params = await context.params
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const [shared, assigned] = await Promise.all([
      isSessionSharedWithStudents(session.user.id, params.id),
      isSessionAssignedToStudents(session.user.id, params.id),
    ])

    return NextResponse.json({ shared, assigned })
  } catch (error) {
    console.error("Error fetching session share status:", error)
    return NextResponse.json(
      { error: "Failed to fetch session share status" },
      { status: 500 }
    )
  }
}
