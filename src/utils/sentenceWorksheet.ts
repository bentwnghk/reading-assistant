import { z } from "zod";

export const SENTENCE_WORKSHEET_FOCUSES = ["vocabulary", "grammar", "pragmatics"] as const;
export const SENTENCE_WORKSHEET_LANGUAGES = ["en", "zh", "both"] as const;

export const WORKSHEET_MIN_EXERCISES = 6;
export const WORKSHEET_MIN_NOTE_SECTIONS = 2;

// ─── Deterministic shuffling (worksheet and answer key must agree) ───────────

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function mulberry32(seed: number): () => number {
  let a = seed;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A seeded permutation of 0..n-1 that is never the identity when n >= 2. */
export function shuffledOrder(n: number, seedText: string): number[] {
  const order = Array.from({ length: n }, (_, i) => i);
  const rand = mulberry32(hashString(seedText));
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  if (n >= 2 && order.every((v, i) => v === i)) order.push(order.shift() as number);
  return order;
}

// ─── Lenient parsing ─────────────────────────────────────────────────────────

const str = z.string().trim().catch("");
const strList = z.preprocess(
  (v) => (typeof v === "string" ? [v] : v),
  z.array(z.unknown()).catch([]),
);

function cleanList(v: unknown): string[] {
  const parsed = strList.parse(v) as unknown[];
  return parsed.filter((x): x is string => typeof x === "string").map((x) => x.trim()).filter(Boolean);
}

const exampleSchema = z.object({ sentence: str, note: str });

const sectionSchema = z.object({
  heading: str,
  paragraphs: z.unknown().transform(cleanList),
  bullets: z.unknown().transform(cleanList),
  examples: z.array(z.unknown()).catch([]),
  watchOut: str,
});

/** Pulls the first JSON object out of a model reply (tolerates code fences and chatter). */
export function extractJsonObject(text: string): unknown {
  const unfenced = text.replace(/```(?:json)?/gi, "").trim();
  const start = unfenced.indexOf("{");
  const end = unfenced.lastIndexOf("}");
  if (start < 0 || end <= start) return undefined;
  try {
    return JSON.parse(unfenced.slice(start, end + 1));
  } catch {
    return undefined;
  }
}

function isRecord(v: unknown): v is Record<string, unknown> {
  return typeof v === "object" && v !== null && !Array.isArray(v);
}

export function parseNotes(raw: unknown): SentenceWorksheetNotes | null {
  if (!isRecord(raw)) return null;
  const sections: SentenceWorksheetNoteSection[] = [];
  for (const s of Array.isArray(raw.sections) ? raw.sections : []) {
    const r = sectionSchema.safeParse(s);
    if (!r.success || !r.data.heading) continue;
    const examples = r.data.examples
      .map((e) => exampleSchema.safeParse(e))
      .flatMap((e) => (e.success && e.data.sentence ? [e.data] : []));
    if (!r.data.paragraphs.length && !r.data.bullets.length && !examples.length) continue;
    sections.push({
      heading: r.data.heading,
      paragraphs: r.data.paragraphs,
      bullets: r.data.bullets,
      examples,
      watchOut: r.data.watchOut,
    });
  }
  if (sections.length < WORKSHEET_MIN_NOTE_SECTIONS) return null;
  return {
    title: str.parse(raw.title),
    intro: str.parse(raw.intro),
    sections,
    keyPoints: cleanList(raw.keyPoints),
  };
}

function resolveIndex(answer: unknown, options: string[]): number {
  if (typeof answer === "number") {
    return Number.isInteger(answer) && answer >= 0 && answer < options.length ? answer : -1;
  }
  if (typeof answer !== "string") return -1;
  const s = answer.trim();
  if (/^\d+$/.test(s)) {
    const n = Number(s);
    return n < options.length ? n : -1;
  }
  const letter = /^([A-Ea-e])[).:]?$/.exec(s);
  if (letter) {
    const i = letter[1].toUpperCase().charCodeAt(0) - 65;
    return i < options.length ? i : -1;
  }
  return options.findIndex((o) => o.toLowerCase() === s.toLowerCase());
}

function normalizeType(raw: unknown): string {
  const t = String(raw ?? "").toLowerCase().replace(/[\s_]+/g, "-");
  if (["mc", "mcq", "multiple-choice"].includes(t)) return "mc";
  if (["fill-blank", "fill-in-the-blank", "fill-in-the-blanks", "fill-blanks", "cloze"].includes(t)) return "fill-blank";
  if (t === "matching" || t === "match") return "matching";
  if (["error-correction", "proofreading", "proofread", "error-spotting"].includes(t)) return "error-correction";
  if (["reorder", "sentence-building", "sentence-construction", "unscramble"].includes(t)) return "reorder";
  if (["rewrite", "transform", "transformation", "sentence-transformation"].includes(t)) return "rewrite";
  return t;
}

const BLANK_RE = /_{2,}/g;

/**
 * A fill-blank instruction that names the expected word form (English or the
 * Traditional-Chinese 形式/時態 variants) gives the answer away — the parser blanks it.
 */
const FORM_HINT_RE =
  /-\s*(?:ing|ed|es|s|ly|er|est)\s*(?:word|verb|adjective|noun|adverb)?\s*(?:form|tense|形式|式|時態)|(?:past|present|future|continuous|progressive|perfect|passive|comparative|superlative)\s+(?:tense|form|voice|形式|時態)/i;

/** True when a fill-blank instruction names the expected word form and would give the answer away. */
export function leaksWordFormHint(instruction: string): boolean {
  return FORM_HINT_RE.test(instruction);
}

export function parseExercise(raw: unknown): SentenceWorksheetExercise | null {
  if (!isRecord(raw)) return null;
  const levelNum = Number(raw.level);
  const level: SentenceWorksheetLevel = levelNum === 1 || levelNum === 2 || levelNum === 3 ? levelNum : 2;
  const base = { level, instruction: str.parse(raw.instruction), explanation: str.parse(raw.explanation) };
  const type = normalizeType(raw.type);

  switch (type) {
    case "mc": {
      const question = str.parse(raw.question ?? raw.prompt);
      const options = cleanList(raw.options);
      if (!question || options.length < 3 || options.length > 5) return null;
      if (new Set(options.map((o) => o.toLowerCase())).size !== options.length) return null;
      // "answer" is the model's raw reply (index / letter / text); stored
      // worksheets keep the resolved "answerIndex" — accept both on re-parse.
      const answerIndex = resolveIndex(raw.answer ?? raw.answerIndex, options);
      if (answerIndex < 0) return null;
      return { ...base, type: "mc", question, options, answerIndex };
    }
    case "fill-blank": {
      const prompt = str.parse(raw.prompt ?? raw.sentence);
      const blanks = (prompt.match(BLANK_RE) ?? []).length;
      const answers = cleanList(raw.answers ?? raw.answer);
      if (!prompt || blanks < 1 || answers.length !== blanks) return null;
      // Never render an instruction that leaks the expected form (e.g. "use the correct -ing form").
      const instruction = FORM_HINT_RE.test(base.instruction) ? "" : base.instruction;
      return { ...base, instruction, type: "fill-blank", prompt, answers, wordBank: cleanList(raw.wordBank) };
    }
    case "matching": {
      const pairs = (Array.isArray(raw.pairs) ? raw.pairs : [])
        .map((p) => (isRecord(p) ? { left: str.parse(p.left), right: str.parse(p.right) } : null))
        .filter((p): p is { left: string; right: string } => !!p && !!p.left && !!p.right)
        .slice(0, 6);
      if (pairs.length < 3) return null;
      return {
        ...base,
        type: "matching",
        pairs,
        order: shuffledOrder(pairs.length, pairs.map((p) => p.left + p.right).join("|")),
      };
    }
    case "error-correction": {
      const prompt = str.parse(raw.prompt ?? raw.text);
      const given = Array.isArray(raw.corrections) ? raw.corrections : [];
      const corrections = given
        .map((c) => (isRecord(c) ? { wrong: str.parse(c.wrong), right: str.parse(c.right) } : null))
        .filter((c): c is { wrong: string; right: string } => !!c && !!c.wrong && !!c.right && c.wrong !== c.right);
      if (!prompt || !corrections.length || corrections.length !== given.length) return null;
      let corrected = prompt;
      for (const c of corrections) {
        if (!corrected.includes(c.wrong)) return null;
        corrected = corrected.replace(c.wrong, c.right);
      }
      return { ...base, type: "error-correction", prompt, corrections, corrected };
    }
    case "reorder": {
      const chunks = cleanList(raw.chunks);
      if (chunks.length < 3 || chunks.length > 14) return null;
      return {
        ...base,
        type: "reorder",
        chunks,
        order: shuffledOrder(chunks.length, chunks.join("|")),
        answer: chunks.join(" "),
        meaningZh: str.parse(raw.meaningZh),
      };
    }
    case "rewrite": {
      const prompt = str.parse(raw.prompt);
      const modelAnswer = str.parse(raw.modelAnswer ?? raw.answer);
      if (!prompt || !modelAnswer) return null;
      return { ...base, type: "rewrite", prompt, modelAnswer };
    }
    default:
      return null;
  }
}

/** Parses one focus' model reply; null when the notes or too many exercises are unusable. */
export function parseFocusWorksheet(text: string, focus: SentenceWorksheetFocus): SentenceWorksheetFocusData | null {
  const json = extractJsonObject(text);
  if (!isRecord(json)) return null;
  const notes = parseNotes(json.notes);
  if (!notes) return null;
  const exercises = (Array.isArray(json.exercises) ? json.exercises : [])
    .map(parseExercise)
    .filter((e): e is SentenceWorksheetExercise => !!e);
  if (exercises.length < WORKSHEET_MIN_EXERCISES) return null;
  // Array.prototype.sort is stable, so the model's order is kept within a level.
  exercises.sort((a, b) => a.level - b.level);
  return { focus, notes, exercises };
}
