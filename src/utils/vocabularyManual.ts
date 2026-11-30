import { z } from "zod";
import {
  MANUAL_VOCABULARY_MAX_LENGTH,
  MANUAL_VOCABULARY_MAX_PHRASE_WORDS,
} from "@/constants/vocabularyManual";

export function normalizeManualTerm(raw: string): string {
  return raw.replace(/\s+/g, " ").trim().replace(/^[\s"'“”‘’.,;:!?()\[\]]+|[\s"'“”‘’.,;:!?()\[\]]+$/g, "");
}

export type ManualTermCheck =
  | { ok: true; term: string; entryType: "word" | "phrase" }
  | { ok: false; reason: "empty" | "tooLong" | "tooManyWords" | "invalid" };

export function checkManualTerm(raw: string): ManualTermCheck {
  const term = normalizeManualTerm(raw);
  if (!term) return { ok: false, reason: "empty" };
  if (term.length > MANUAL_VOCABULARY_MAX_LENGTH) return { ok: false, reason: "tooLong" };
  if (!/\p{L}/u.test(term)) return { ok: false, reason: "invalid" };
  const words = term.split(" ").length;
  if (words > MANUAL_VOCABULARY_MAX_PHRASE_WORDS) return { ok: false, reason: "tooManyWords" };
  return { ok: true, term, entryType: words > 1 ? "phrase" : "word" };
}

/** Splits pasted text (one item per line, or comma / semicolon separated) into raw items. */
export function splitPastedTerms(text: string): string[] {
  const lines = text.split(/\r?\n/);
  // A single line with commas/semicolons is a list; a multi-line paste is
  // one item per line (so a phrase may keep its internal commas).
  const nonEmpty = lines.filter((l) => l.trim());
  if (nonEmpty.length <= 1) return (nonEmpty[0] ?? "").split(/[,;，；、]/);
  return nonEmpty.map((l) => l.replace(/^\s*(?:\d+[.)]|[-*•])\s*/, ""));
}

const entrySchema = z.object({
  word: z.string(),
  syllabification: z.string().optional().default(""),
  partOfSpeech: z.string().optional().default(""),
  englishDefinition: z.string().optional().default(""),
  chineseDefinition: z.string().optional().default(""),
  example: z.string().optional().default(""),
});

export type ManualVocabularyEntry = z.infer<typeof entrySchema>;

/**
 * Lenient, item-by-item parse of the model's JSON. Entries are matched back to
 * the requested terms by lower-cased `word` (falling back to position when the
 * counts agree), so a reordered or partially bad response still maps correctly.
 * Terms with no usable entry come back in `missing`.
 */
export function parseManualVocabulary(
  text: string,
  terms: string[]
): { entries: Map<string, ManualVocabularyEntry>; missing: string[] } {
  const entries = new Map<string, ManualVocabularyEntry>();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { entries, missing: [...terms] };
  }
  const arr = Array.isArray(raw) ? raw : [];
  const parsed = arr.map((r) => entrySchema.safeParse(r));
  const byWord = new Map<string, ManualVocabularyEntry>();
  parsed.forEach((p) => {
    if (p.success) byWord.set(p.data.word.trim().toLowerCase(), p.data);
  });
  terms.forEach((term, i) => {
    let hit = byWord.get(term.toLowerCase());
    if (!hit && arr.length === terms.length) {
      const p = parsed[i];
      if (p?.success) hit = p.data;
    }
    if (hit && (hit.englishDefinition || hit.chineseDefinition)) {
      entries.set(term, { ...hit, word: term });
    }
  });
  return { entries, missing: terms.filter((t) => !entries.has(t)) };
}
