import { z } from "zod";
import {
  USEFUL_LANGUAGE_CATEGORIES,
  USEFUL_LANGUAGE_MAX_ITEMS,
  USEFUL_LANGUAGE_STYLES,
} from "@/constants/languageCheck";

const text = (max: number) =>
  z
    .string()
    .nullish()
    .transform((v) => (v ?? "").trim().slice(0, max));

export const usefulLanguageItemSchema = z.object({
  category: z.enum(USEFUL_LANGUAGE_CATEGORIES),
  /** Exact substring of the enhanced essay. */
  phrase: z.string().trim().min(1).max(400),
  /** Dictionary form of a word / phrase, used when saving it to vocabulary. */
  headword: text(80),
  syllabification: text(160),
  partOfSpeech: text(60),
  meaning: text(600),
  meaningZh: text(600),
  tip: text(600),
  tipZh: text(600),
  pattern: text(300),
  example: text(600),
  exampleZh: text(600),
});

export interface AnchoredUsefulLanguage {
  item: UsefulLanguageItem;
  number: number;
  start: number;
  end: number;
}

export interface UsefulLanguageSegment {
  text: string;
  lexical?: AnchoredUsefulLanguage;
  structural?: AnchoredUsefulLanguage;
  /** Highlights ending with this piece (where their numbers are printed). */
  ending: AnchoredUsefulLanguage[];
}

const WORD_CHAR = /[\p{L}\p{N}]/u;

/** First whole-word occurrence of `phrase` that does not overlap `taken`. */
function locate(
  essay: string,
  phrase: string,
  taken: AnchoredUsefulLanguage[],
): number {
  for (const ignoreCase of [false, true]) {
    const haystack = ignoreCase ? essay.toLowerCase() : essay;
    const needle = ignoreCase ? phrase.toLowerCase() : phrase;
    for (let i = haystack.indexOf(needle); i !== -1; i = haystack.indexOf(needle, i + 1)) {
      const end = i + needle.length;
      const midWord =
        (WORD_CHAR.test(needle[0]) && WORD_CHAR.test(essay[i - 1] ?? "")) ||
        (WORD_CHAR.test(needle[needle.length - 1]) && WORD_CHAR.test(essay[end] ?? ""));
      if (!midWord && !taken.some((t) => i < t.end && end > t.start)) return i;
    }
  }
  return -1;
}

/**
 * Places each item in the essay. Items that cannot be found, cross a paragraph
 * break or overlap another item of the same layer are dropped. Numbered in
 * reading order.
 */
export function anchorUsefulLanguage(
  essay: string,
  items: UsefulLanguageItem[],
): AnchoredUsefulLanguage[] {
  const placed: AnchoredUsefulLanguage[] = [];
  for (const item of items) {
    if (item.phrase.includes("\n")) continue;
    const layer = USEFUL_LANGUAGE_STYLES[item.category].layer;
    const start = locate(
      essay,
      item.phrase,
      placed.filter((p) => USEFUL_LANGUAGE_STYLES[p.item.category].layer === layer),
    );
    if (start === -1) continue;
    placed.push({ item, number: 0, start, end: start + item.phrase.length });
  }
  return placed
    .sort((a, b) => a.start - b.start || b.end - a.end)
    .map((p, i) => ({ ...p, number: i + 1 }));
}

/** Splits the essay at every highlight boundary. */
export function usefulLanguageSegments(
  essay: string,
  anchored: AnchoredUsefulLanguage[],
): UsefulLanguageSegment[] {
  const cuts = Array.from(
    new Set([0, essay.length, ...anchored.flatMap((a) => [a.start, a.end])]),
  ).sort((a, b) => a - b);
  return cuts.slice(1).map((end, i) => {
    const start = cuts[i];
    const covering = anchored.filter((a) => a.start <= start && a.end >= end);
    const inLayer = (layer: "lexical" | "structural") =>
      covering.find((a) => USEFUL_LANGUAGE_STYLES[a.item.category].layer === layer);
    return {
      text: essay.slice(start, end),
      lexical: inLayer("lexical"),
      structural: inLayer("structural"),
      ending: anchored.filter((a) => a.end === end),
    };
  });
}

/** Reads the AI reply item by item, keeping only what can be shown in `essay`. */
export function parseUsefulLanguage(json: unknown, essay: string): UsefulLanguageItem[] {
  const list: unknown = Array.isArray(json)
    ? json
    : (json as { items?: unknown } | null)?.items;
  if (!Array.isArray(list)) return [];
  const items = list.flatMap((raw) => {
    const parsed = usefulLanguageItemSchema.safeParse(raw);
    return parsed.success && parsed.data.meaning ? [parsed.data] : [];
  });
  return anchorUsefulLanguage(essay, items)
    .slice(0, USEFUL_LANGUAGE_MAX_ITEMS)
    .map((a) => a.item);
}
