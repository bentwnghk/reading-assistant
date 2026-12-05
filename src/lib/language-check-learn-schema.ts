import { z } from "zod"
import { LANGUAGE_CHECK_LEARN_RANGES } from "@/constants/languageCheck"

import { createBodySchema, unitPatchSchema } from "@/utils/languageCheckLearnStored"

export {
  createBodySchema,
  patchBodySchema,
} from "@/utils/languageCheckLearnStored"

/**
 * Staff pre-generation writes ONE unit's CONTENT (lesson / practice / quiz
 * questions) into a learner's session — progress and answers are not part of
 * the schema, so they can never travel through the staff write path.
 */
export const staffUnitContentSchema = unitPatchSchema.pick({
  category: true,
  lesson: true,
  practice: true,
  quiz: true,
})

/**
 * Staff start a learn session FOR the essay's owner: the essay id comes from
 * the URL path (`/staff/[id]/learn`), so the body carries the selection only.
 */
export const staffLearnStartSchema = createBodySchema.omit({ essayId: true })

const range = z.coerce
  .number()
  .int()
  .refine((n) => (LANGUAGE_CHECK_LEARN_RANGES as readonly number[]).includes(n), "bad range")

/** "1" = narrow to the caller's own classes ("My Classes" in the class picker). */
const mine = z.enum(["0", "1"]).optional()

/** Query of the dashboards / activity feeds. */
export const dashboardQuerySchema = z.object({
  range: range.default(30),
  tz: z.string().max(64).optional(),
})

export const staffDashboardQuerySchema = dashboardQuerySchema.extend({
  userId: z.string().min(1).max(64).optional(),
  classId: z.string().min(1).max(64).optional(),
  mine,
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
})

export const activityQuerySchema = z.object({
  range: range.default(0),
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  userId: z.string().min(1).max(64).optional(),
  classId: z.string().min(1).max(64).optional(),
  mine,
})

export const sessionsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(1),
  pageSize: z.coerce.number().int().min(1).max(100).default(20),
  userId: z.string().min(1).max(64).optional(),
  classId: z.string().min(1).max(64).optional(),
  mine,
})
