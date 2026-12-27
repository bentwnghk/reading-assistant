import { z } from "zod";
import {
  LANGUAGE_CHECK_MAX_TRANSCRIPT_CHARS,
  USEFUL_LANGUAGE_MAX_ITEMS,
} from "@/constants/languageCheck";
import { usefulLanguageItemSchema } from "@/utils/usefulLanguage";

const version = z.string().trim().min(1).max(LANGUAGE_CHECK_MAX_TRANSCRIPT_CHARS * 2);

/** Raw AI output: the two enhanced versions of the essay. */
export const enhancedOutputSchema = z.object({ light: version, heavy: version });

export const usefulLanguageListSchema = z
  .array(usefulLanguageItemSchema)
  .min(1)
  .max(USEFUL_LANGUAGE_MAX_ITEMS);

/** Body of the highlight save routes; `generatedAt` pins the essays they describe. */
export const saveHighlightsSchema = z.object({
  version: z.enum(["light", "heavy"]),
  generatedAt: z.number().int().nonnegative(),
  items: usefulLanguageListSchema,
});

export type SaveHighlights = z.infer<typeof saveHighlightsSchema>;

/** Persisted form: both versions plus when/with what model they were made. */
export const storedEnhancedSchema = enhancedOutputSchema.extend({
  generatedAt: z.number().int().nonnegative(),
  model: z.string().max(100),
  highlights: z
    .object({
      light: usefulLanguageListSchema.optional(),
      heavy: usefulLanguageListSchema.optional(),
    })
    .optional(),
});

export type StoredEnhanced = z.infer<typeof storedEnhancedSchema>;
