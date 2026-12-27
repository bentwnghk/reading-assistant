import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { parseError } from "@/utils/error"
import { isStaffRole, setEssayHighlights } from "@/lib/language-check"
import { saveHighlightsSchema } from "@/utils/languageCheckEnhanced"

type Ctx = { params: Promise<{ id: string }> }

/** Saves "useful language" highlights. Students cannot replace saved ones. */
export async function PUT(request: NextRequest, context: Ctx) {
  try {
    const session = await auth()
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }
    const parsed = saveHighlightsSchema.safeParse(await request.json())
    if (!parsed.success) {
      return NextResponse.json({ error: "Invalid highlights" }, { status: 400 })
    }
    const { id } = await context.params
    const ok = await setEssayHighlights(
      session.user.id,
      id,
      parsed.data,
      isStaffRole(session.user.role),
    )
    if (!ok) {
      return NextResponse.json({ error: "Highlights not saved" }, { status: 409 })
    }
    return NextResponse.json({ success: true })
  } catch (error) {
    console.error("Error saving essay highlights:", error)
    return NextResponse.json({ error: parseError(error) }, { status: 500 })
  }
}
