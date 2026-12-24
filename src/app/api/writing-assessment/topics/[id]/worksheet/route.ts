import { NextRequest, NextResponse } from "next/server"
import { z } from "zod"
import { parseError } from "@/utils/error"
import { isStaffRole } from "@/lib/language-check"
import { invalid, requireUser } from "@/lib/language-check-learn-http"
import { getTopic } from "@/lib/language-check-topics"
import { getTopicWorksheet, saveTopicWorksheet } from "@/lib/language-check-topic-worksheet"
import { prewritingWorksheetSchema } from "@/utils/prewriting"

type Ctx = { params: Promise<{ id: string }> }

const MAX_BODY_CHARS = 300_000

const bodySchema = z.object({
  worksheet: prewritingWorksheetSchema,
  /** Revision the caller last saw; null = there was no worksheet. */
  expected: z.number().int().positive().nullable(),
})

/** Staff who can see the topic in their library; the worksheet holds the answer key, so never students. */
async function resolveTopic(context: Ctx) {
  const user = await requireUser()
  if ("response" in user) return user
  if (!isStaffRole(user.role)) {
    return { response: NextResponse.json({ error: "Forbidden" }, { status: 403 }) }
  }
  const { id } = await context.params
  const topic = await getTopic({ id: user.userId, role: user.role ?? "student" }, id)
  if (!topic) {
    return { response: NextResponse.json({ error: "Topic not found" }, { status: 404 }) }
  }
  return { userId: user.userId, topic }
}

export async function GET(_request: NextRequest, context: Ctx) {
  try {
    const access = await resolveTopic(context)
    if ("response" in access) return access.response
    return NextResponse.json({
      topic: access.topic,
      saved: await getTopicWorksheet(access.topic.id),
    })
  } catch (error) {
    console.error("Error fetching pre-writing worksheet:", error)
    return NextResponse.json({ error: parseError(error) }, { status: 500 })
  }
}

export async function PUT(request: NextRequest, context: Ctx) {
  try {
    const access = await resolveTopic(context)
    if ("response" in access) return access.response
    const raw = await request.text()
    if (raw.length > MAX_BODY_CHARS) {
      return NextResponse.json({ error: "Worksheet too large" }, { status: 413 })
    }
    let body: unknown
    try {
      body = JSON.parse(raw)
    } catch {
      return NextResponse.json({ error: "Invalid request" }, { status: 400 })
    }
    const parsed = bodySchema.safeParse(body)
    if (!parsed.success) return invalid(parsed.error)

    const savedAt = await saveTopicWorksheet(
      access.topic.id,
      access.userId,
      parsed.data.worksheet,
      parsed.data.expected,
    )
    if (savedAt === null) {
      // The current revision lets the client offer a deliberate overwrite.
      const current = await getTopicWorksheet(access.topic.id)
      return NextResponse.json(
        { error: "The worksheet was updated by someone else", savedAt: current?.savedAt ?? null },
        { status: 409 },
      )
    }
    return NextResponse.json({ savedAt })
  } catch (error) {
    console.error("Error saving pre-writing worksheet:", error)
    return NextResponse.json({ error: parseError(error) }, { status: 500 })
  }
}
