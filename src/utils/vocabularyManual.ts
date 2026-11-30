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

const spellCheckSchema = z.object({
  word: z.string(),
  valid: z.boolean(),
  suggestion: z.string().optional().default(""),
});

export interface SpellCheckResult {
  /** lower-cased term → suggested spelling ("" when the model had no guess). */
  suspect: Map<string, string>;
}

/**
 * Lenient parse of the spell-check response. A term is only flagged when the
 * model explicitly answered `valid: false` for it; anything unparsed, missing
 * or malformed is treated as "no problem found", so a bad or partial response
 * can never block or nag the learner.
 *
 * Matching: by the reply's `word`, else by its `suggestion` (models often
 * echo the CORRECTED spelling of a misspelled term instead of the typo), and
 * only as a last resort by position — and only when the reply has exactly one
 * object per term, so a truncated reply is never misaligned onto other terms.
 * A suggestion equal to the term itself is ignored.
 */
export function parseSpellCheck(text: string, terms: string[]): SpellCheckResult {
  const suspect = new Map<string, string>();
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { suspect };
  }
  if (!Array.isArray(raw)) return { suspect };
  type Checked = z.infer<typeof spellCheckSchema>;
  const parsed = raw.map((r) => spellCheckSchema.safeParse(r));
  const valid = parsed.filter((p): p is { success: true; data: Checked } => p.success).map((p) => p.data);
  const byWord = new Map<string, Checked>();
  const bySuggestion = new Map<string, Checked>();
  for (const item of valid) {
    const w = item.word.trim().toLowerCase();
    const sg = (item.suggestion ?? "").trim().toLowerCase();
    if (w) byWord.set(w, item);
    if (sg) bySuggestion.set(sg, item);
  }
  const positional = valid.length === terms.length ? valid : null;

  terms.forEach((term, i) => {
    const key = term.toLowerCase();
    const hit = byWord.get(key) ?? bySuggestion.get(key) ?? positional?.[i];
    if (!hit || hit.valid) return;
    const suggestion = (hit.suggestion ?? "").trim().toLowerCase();
    suspect.set(key, suggestion === key ? "" : suggestion);
  });
  return { suspect };
}
