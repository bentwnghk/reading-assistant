import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { getTeacherDashboardData, getTeacherDashboardDataForClasses, getTeacherDashboardDataForSchool, getTeacherDashboardDataAllSchools, canAccessClass, getClassesForTeacher, getSchoolForUser } from "@/lib/users"
import { getReviewSessionsForUsers, getVocabularyCountsForUsers } from "@/lib/vocabulary"
import { getDailyWordLearnedDays } from "@/lib/daily-word"
import { getSkillAveragesForUsers } from "@/lib/skill-profile"

export async function GET(
  request: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await auth()

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const role = session.user.role
  if (role !== "super-admin" && role !== "admin" && role !== "teacher") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const { id } = await params
  const { searchParams } = new URL(request.url)
  const schoolId = searchParams.get("schoolId")

  try {
    let sessions: Awaited<ReturnType<typeof getTeacherDashboardData>> = []
    // Review sessions linked to assignments follow the SAME visibility rule
    // as the working-copy sessions themselves: the assigning teacher sees
    // them, other teachers' aggregates do not. Set exactly where session
    // visibility applies below (mine / teacher scopes); admin school-wide
    // and all-schools aggregates apply no session filter, so none here.
    let reviewViewerId: string | undefined = undefined

    if (id === "mine") {
      // The classes the viewer teaches (any staff role) — same aggregation
      // and teacher session-visibility as a teacher's "all" scope. Used by
      // admins/super-admins who also teach, so their default view is their
      // own classes rather than the whole school / all schools.
      const ownClasses = await getClassesForTeacher(session.user.id)
      sessions = await getTeacherDashboardDataForClasses(
        ownClasses.map((c) => c.id),
        session.user.id
      )
      reviewViewerId = session.user.id
    } else if (id === "all") {
      if (role === "super-admin") {
        if (schoolId && schoolId !== "all") {
          sessions = await getTeacherDashboardDataForSchool(schoolId)
        } else {
          sessions = await getTeacherDashboardDataAllSchools()
        }
      } else if (role === "admin") {
        const userSchoolId = await getSchoolForUser(session.user.id)
        if (!userSchoolId) {
          return NextResponse.json({ error: "No school assigned" }, { status: 400 })
        }
        sessions = await getTeacherDashboardDataForSchool(userSchoolId)
      } else {
        // Teachers: only their own classes, with session-visibility applied.
        const teacherClasses = await getClassesForTeacher(session.user.id)
        sessions = await getTeacherDashboardDataForClasses(
          teacherClasses.map((c) => c.id),
          session.user.id
        )
        reviewViewerId = session.user.id
      }
    } else {
      if (!await canAccessClass(session.user.id, role, id)) {
        return NextResponse.json({ error: "Forbidden" }, { status: 403 })
      }
      sessions = await getTeacherDashboardData(id, { id: session.user.id, role })
      // getTeacherDashboardData applies the visibility rule for teachers only
      // (admins browsing a single class see everything) — mirror that here.
      if (role === "teacher") reviewViewerId = session.user.id
    }

    const userIds = [...new Set(sessions.map((s) => s.userId))]
    const [reviewSessions, vocabCounts, skillAverages, dailyWordDays] = await Promise.all([
      getReviewSessionsForUsers(userIds, reviewViewerId),
      getVocabularyCountsForUsers(userIds),
      getSkillAveragesForUsers(userIds),
      getDailyWordLearnedDays(userIds),
    ])

    return NextResponse.json({ sessions, reviewSessions, vocabCounts: Object.fromEntries(vocabCounts), skillAverages, dailyWordDays })
  } catch (error) {
    console.error("Failed to get teacher dashboard data:", error)
    return NextResponse.json({ error: "Failed to get dashboard data" }, { status: 500 })
  }
}
