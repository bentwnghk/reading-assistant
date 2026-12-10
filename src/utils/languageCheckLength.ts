import {
  LANGUAGE_CHECK_DEFAULT_SUGGESTED_WORDS,
  LANGUAGE_CHECK_ESSAY_TYPES,
  LANGUAGE_CHECK_LENGTH_TIERS,
} from "@/constants/languageCheck";
import { countWords } from "@/utils/languageCheck";

export interface LengthPenalty {
  words: number;
  suggested: number;
  /** words / suggested (0-1+). */
  ratio: number;
  /** Multiplier applied to the Content and Language marks. */
  factor: number;
}

/** The topic's own suggested length, else the essay-type default; 0 = unknown type. */
export function resolveSuggestedWords(
  essayType: string | null | undefined,
  suggestedWords: number | null | undefined,
): number {
  if (suggestedWords && suggestedWords > 0) return Math.round(suggestedWords);
  return (LANGUAGE_CHECK_ESSAY_TYPES as readonly string[]).includes(essayType ?? "")
    ? LANGUAGE_CHECK_DEFAULT_SUGGESTED_WORDS[essayType as keyof typeof LANGUAGE_CHECK_DEFAULT_SUGGESTED_WORDS]
    : 0;
}

/** Null when the script is long enough (or the task has no known length). */
export function computeLengthPenalty(
  text: string,
  essayType: string | null | undefined,
  suggestedWords: number | null | undefined,
): LengthPenalty | null {
  const suggested = resolveSuggestedWords(essayType, suggestedWords);
  if (suggested <= 0) return null;
  const words = countWords(text);
  const ratio = words / suggested;
  const tier = LANGUAGE_CHECK_LENGTH_TIERS.find((t) => ratio < t.below);
  if (!tier) return null;
  return { words, suggested, ratio, factor: tier.factor };
}

/** Scales a mark; a mark of 1 or more never drops to 0. */
export function scaleMark(mark: number, factor: number): number {
  return mark >= 1 ? Math.max(1, Math.round(mark * factor)) : 0;
}

interface Criterion {
  score: number;
  scores?: Record<string, number>;
  strengths: { en: string; zh: string }[];
  weaknesses: { en: string; zh: string }[];
}

/** Normalised assessment shape: the Language block lives at the top level. */
interface Capped {
  overall: number;
  languageScore?: number;
  scores?: Record<string, number>;
  weaknesses: { en: string; zh: string }[];
  content?: Criterion;
  organization?: Criterion;
  features?: Criterion;
}

function scaleScores(scores: Record<string, number> | undefined, factor: number): void {
  if (!scores) return;
  for (const k of Object.keys(scores)) scores[k] = scaleMark(scores[k], factor);
}

/**
 * Applies the length penalty to a freshly parsed assessment (mutates and
 * returns it): Content and Language marks (and their sub-scores) are scaled
 * by the tier factor, a weakness explaining the deduction is put first in
 * each, and the overall is recomputed. Organisation and Features are left as
 * marked.
 */
export function applyLengthPenalty<T extends Capped>(
  assessment: T,
  penalty: LengthPenalty | null,
): T {
  if (!penalty) return assessment;
  const { factor } = penalty;
  const pct = Math.round(penalty.ratio * 100);
  const note = (en: string, zh: string) => ({
    en: `Length: about ${penalty.words} words against a suggested ${penalty.suggested} (${pct}%). Writing significantly less than the suggested length means the task requirements are unlikely to be fully met and ${en}, so this mark has been reduced.`,
    zh: `字數：約 ${penalty.words} 字，建議字數為 ${penalty.suggested} 字（${pct}%）。字數遠低於建議字數，很難完全達到題目要求，亦難以${zh}，因此此項分數已被扣減。`,
  });

  const content = assessment.content;
  if (content) {
    content.score = scaleMark(content.score, factor);
    scaleScores(content.scores, factor);
    content.weaknesses = [
      note("a range of ideas is unlikely to be developed", "充分發展各項內容"),
      ...content.weaknesses,
    ];
  }

  assessment.languageScore = scaleMark(assessment.languageScore ?? 0, factor);
  scaleScores(assessment.scores, factor);
  assessment.weaknesses = [
    note("a range of language is unlikely to be displayed", "展示多元的語言運用"),
    ...assessment.weaknesses,
  ];

  assessment.overall =
    (content?.score ?? 0) +
    assessment.languageScore +
    (assessment.organization?.score ?? 0) +
    (assessment.features?.score ?? 0);
  return assessment;
}

/** Prompt paragraph telling the marker about the length (empty when fine). */
export function lengthNotice(
  text: string,
  essayType: string | null | undefined,
  suggestedWords: number | null | undefined,
): string {
  const suggested = resolveSuggestedWords(essayType, suggestedWords);
  if (suggested <= 0) return "";
  const words = countWords(text);
  const p = computeLengthPenalty(text, essayType, suggestedWords);
  return `## Length\nThe essay is ${words} words; the suggested length is ${suggested} words.${
    p
      ? ` This is significantly short, so the Content and Language marks will be reduced automatically after your marking (multiplied by ${p.factor}) and a note will be added to the feedback. Mark each criterion on its merits as usual and do NOT mention length or the cap in your feedback.`
      : " The length is acceptable; do not penalise it."
  }`;
}
