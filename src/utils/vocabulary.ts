type PriorityRating = "hard" | "medium" | "easy" | "unrated";

/**
 * Minimum words/phrases required to start a vocabulary game — the solo
 * spelling game and quiz gates, and the advisory hint in the Glossary
 * section. Keep in sync with the multiplayer battle minimum,
 * MIN_BATTLE_WORDS in realtime/src/game/words.ts.
 */
export const MIN_GAME_WORDS = 10;

function getPriority(rating?: GlossaryRating): PriorityRating {
  if (!rating) return "unrated";
  return rating;
}

function shuffleArray<T>(array: T[]): T[] {
  const shuffled = [...array];
  for (let i = shuffled.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export function sortGlossaryByPriority(
  glossary: GlossaryEntry[],
  ratings: Record<string, GlossaryRating>,
  options: { prioritize: boolean; shuffle: boolean }
): GlossaryEntry[] {
  if (!options.prioritize && !options.shuffle) {
    return glossary;
  }

  if (!options.prioritize && options.shuffle) {
    return shuffleArray(glossary);
  }

  const groups = {
    hard: [] as GlossaryEntry[],
    medium: [] as GlossaryEntry[],
    easy: [] as GlossaryEntry[],
    unrated: [] as GlossaryEntry[],
  };

  for (const entry of glossary) {
    groups[getPriority(ratings[entry.word])].push(entry);
  }

  const processGroup = (group: GlossaryEntry[]) =>
    options.shuffle ? shuffleArray(group) : group;

  return [
    ...processGroup(groups.hard),
    ...processGroup(groups.medium),
    ...processGroup(groups.easy),
    ...processGroup(groups.unrated),
  ];
}

export function getWordStats(
  glossary: GlossaryEntry[],
  ratings: Record<string, GlossaryRating>
): { hard: number; medium: number; easy: number; unrated: number } {
  const stats = { hard: 0, medium: 0, easy: 0, unrated: 0 };

  for (const entry of glossary) {
    const priority = getPriority(ratings[entry.word]);
    stats[priority]++;
  }

  return stats;
}

export function generateWordCountOptions(totalWords: number): number[] {
  if (totalWords <= 20) return [];
  const options: number[] = [];
  for (let n = 10; n < totalWords; n += 10) {
    options.push(n);
  }
  return options;
}

/**
 * The glossary prompt lists highlighted terms one per line, but a model may
 * still split a comma-containing phrase (e.g. "Agriculture, Fisheries and
 * Conservation Department") into separate entries at its commas. Stitch such
 * fragments back into the single highlighted term the student selected.
 *
 * A run of consecutive entries is merged only when its words joined together
 * exactly equal a comma-containing highlighted term (match ignores case,
 * commas and repeated whitespace, so fragments like "agriculture," also
 * match). The merged entry keeps the LAST fragment's definition fields — for
 * "X, Y and Z Department"-style names the trailing fragment carries the head
 * noun the definitions describe — with `word` replaced by the full listed
 * term. Entries that match nothing are passed through untouched.
 */
export function mergeSplitGlossaryEntries(
  entries: GlossaryEntry[],
  highlightedWords: string[]
): GlossaryEntry[] {
  if (entries.length < 2 || highlightedWords.length === 0) return entries;

  const normalize = (value: string) =>
    value.replace(/,/g, " ").replace(/\s+/g, " ").trim().toLowerCase();

  const phrases = new Map<string, string>();
  for (const word of highlightedWords) {
    if (word.includes(",")) phrases.set(normalize(word), word);
  }
  if (phrases.size === 0) return entries;

  const result: GlossaryEntry[] = [];
  let i = 0;
  while (i < entries.length) {
    let mergedSpan = 0;
    // Try the longest run first so a matching prefix cannot strand the rest
    // of the phrase as unmatched leftovers.
    for (let j = entries.length - 1; j > i; j--) {
      const joined = normalize(entries.slice(i, j + 1).map((e) => e.word).join(" "));
      const phrase = phrases.get(joined);
      if (phrase) {
        result.push({ ...entries[j], word: phrase });
        mergedSpan = j - i + 1;
        break;
      }
    }
    if (mergedSpan > 0) {
      i += mergedSpan;
    } else {
      result.push(entries[i]);
      i += 1;
    }
  }
  return result;
}

/** Share of vocabulary-quiz questions answered by typing instead of choosing. */
const TYPED_QUESTION_SHARE = 1 / 3;

/** Typed questions get this many times the multiple-choice time in Time Challenge. */
export const TYPED_TIME_MULTIPLIER = 2;

export function typedQuestionCount(total: number): number {
  if (total < 2) return 0;
  return Math.max(1, Math.round(total * TYPED_QUESTION_SHARE));
}

export function isTypedQuizQuestion(q: Pick<VocabularyQuizQuestion, "type">): boolean {
  return q.type === "type-blank";
}

/** Case-, spacing- and edge-punctuation-insensitive form used to grade typed answers. */
export function normalizeTypedAnswer(value: string): string {
  return value
    .toLowerCase()
    .replace(/\s+/g, " ")
    .trim();
}

/**
 * Grading for typed quiz answers: each word may be typed in full OR without
 * its first letter — the letter the hint above the input already shows
 * ("ice cream" also accepts "ce ream", "ce cream" and "ice ream"). This
 * matches the spelling game's fill-blanks convention where shown letters are
 * not typed.
 */
export function stripHintLetters(value: string): string {
  return value
    .split(" ")
    .map((part) => part.slice(1))
    .join(" ")
    .trim();
}

export function isQuizAnswerCorrect(
  q: Pick<VocabularyQuizQuestion, "type" | "correctAnswer">,
  answer: string | undefined,
): boolean {
  if (answer === undefined) return false;
  if (isTypedQuizQuestion(q)) {
    const expectedWords = normalizeTypedAnswer(q.correctAnswer).split(" ");
    const givenWords = normalizeTypedAnswer(answer).split(" ");
    if (givenWords.length !== expectedWords.length) return false;
    return givenWords.every((word, i) => {
      const full = expectedWords[i];
      return word === full || (word.length > 0 && word === stripHintLetters(full));
    });
  }
  return answer === q.correctAnswer;
}

/**
 * Restores the hint letters the quiz shows above a typed answer's input
 * (`typedAnswerHint` — the first letter of each word) so a stored answer
 * like "ptions" reads "options" in review dialogs. Word-by-word mirror of
 * isQuizAnswerCorrect's lenient grading: a word typed without its hint
 * letter gets the shown letter prepended; words typed in full — and wrong
 * words — are kept exactly as typed.
 */
export function withHintLetters(
  q: Pick<VocabularyQuizQuestion, "type" | "correctAnswer">,
  answer: string | undefined,
): string | undefined {
  if (answer === undefined || !isTypedQuizQuestion(q)) return answer;
  const expectedWords = normalizeTypedAnswer(q.correctAnswer).split(" ");
  const givenWords = answer.trim().split(/\s+/);
  if (givenWords.length !== expectedWords.length) return answer;
  return givenWords
    .map((word, i) => {
      const full = expectedWords[i];
      const normalized = normalizeTypedAnswer(word);
      if (normalized === full) return word;
      if (word.length > 0 && normalized === stripHintLetters(full)) {
        return full.slice(0, 1) + word;
      }
      return word;
    })
    .join(" ");
}

function escapeRegExp(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

/**
 * Replaces the word in its example sentence with a blank. Returns null when
 * the example is missing or does not contain the word, so no blank question
 * can be built from it.
 */
export function blankOutWord(example: string | undefined, word: string): string | null {
  if (!example || !word.trim()) return null;
  const blanked = example.replace(new RegExp(`\\b${escapeRegExp(word)}\\b`, "gi"), "______");
  return blanked !== example ? blanked : null;
}

/** "t _ _ _ _  _ _" style hint: first letter of each word, then one blank per remaining letter. */
export function typedAnswerHint(word: string): string {
  return word
    .trim()
    .split(/\s+/)
    .map((part) => {
      const chars = Array.from(part);
      return [chars[0], ...chars.slice(1).map(() => "_")].join(" ");
    })
    .join("   ");
}
