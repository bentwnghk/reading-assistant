import { z } from "zod";
import {
  LANGUAGE_CHECK_ESSAY_TYPES,
  LANGUAGE_CHECK_LEARN_MAX_AGE,
  LANGUAGE_CHECK_LEARN_MIN_AGE,
  LANGUAGE_CHECK_MAX_TOPIC_CHARS,
  LANGUAGE_CHECK_MAX_TOPIC_TITLE_CHARS,
  LANGUAGE_CHECK_MAX_SUGGESTED_WORDS,
} from "@/constants/languageCheck";
import { resolveSuggestedWords } from "@/utils/languageCheckLength";

/**
 * Pre-writing worksheet of a Topic Library entry: schemas (used both to parse
 * the AI output leniently and to validate what is saved), plus the pure layout
 * logic shared by the on-screen preview and the Word export so both always
 * show the same worksheet.
 */

export const PREWRITING_SECTIONS = ["pat", "structure", "language", "ideas", "plan"] as const;
export type PrewritingSection = (typeof PREWRITING_SECTIONS)[number];

/** Sections whose amount of help the teacher can set. */
export const PREWRITING_SUPPORT_SECTIONS = ["language", "ideas", "plan"] as const;
export type PrewritingSupportSection = (typeof PREWRITING_SUPPORT_SECTIONS)[number];

export const PREWRITING_SUPPORT_LEVELS = ["light", "standard", "extra"] as const;
export type PrewritingSupport = (typeof PREWRITING_SUPPORT_LEVELS)[number];

export const PREWRITING_MODEL_TOPICS = ["parallel", "same"] as const;
export const PREWRITING_ORGANIZERS = ["auto", "mindmap", "flowchart"] as const;

// ─── Schemas ─────────────────────────────────────────────────────────────────

/** Missing / over-long text never fails a whole section: it is defaulted or cut. */
const text = (max: number) =>
  z.preprocess(
    (v) => (typeof v === "string" ? v : typeof v === "number" ? String(v) : ""),
    z.string().transform((s) => s.trim().slice(0, max).trim()),
  );
const required = (max: number) => text(max).refine((s) => s !== "", "required");

/** Array that drops invalid items one by one instead of rejecting everything. */
const list = <T extends z.ZodTypeAny>(item: T, max: number) =>
  z.preprocess(
    (v) => (Array.isArray(v) ? v : []),
    z.array(z.unknown()).transform((items) =>
      items
        .flatMap((raw): z.output<T>[] => {
          const parsed = item.safeParse(raw);
          return parsed.success ? [parsed.data] : [];
        })
        .slice(0, max),
    ),
  );

export const prewritingSettingsSchema = z.object({
  age: z.number().int().min(LANGUAGE_CHECK_LEARN_MIN_AGE).max(LANGUAGE_CHECK_LEARN_MAX_AGE),
  support: z.object({
    language: z.enum(PREWRITING_SUPPORT_LEVELS),
    ideas: z.enum(PREWRITING_SUPPORT_LEVELS),
    plan: z.enum(PREWRITING_SUPPORT_LEVELS),
  }),
  modelTopic: z.enum(PREWRITING_MODEL_TOPICS),
  organizer: z.enum(PREWRITING_ORGANIZERS),
  chinese: z.boolean(),
});
export type PrewritingSettings = z.infer<typeof prewritingSettingsSchema>;

/** The task as it was when the worksheet was made. */
export const prewritingTaskSchema = z.object({
  title: z.string().max(LANGUAGE_CHECK_MAX_TOPIC_TITLE_CHARS),
  topic: z.string().max(LANGUAGE_CHECK_MAX_TOPIC_CHARS),
  essayType: z.enum(LANGUAGE_CHECK_ESSAY_TYPES),
  suggestedWords: z.number().int().min(0).max(LANGUAGE_CHECK_MAX_SUGGESTED_WORDS),
  /** Length of the question image data URL: a cheap "was it replaced?" check. */
  imageSize: z.number().int().min(0),
});
export type PrewritingTask = z.infer<typeof prewritingTaskSchema>;

/** Shared analysis every section is generated from, so they agree with each other. */
export const prewritingBriefSchema = z.object({
  textType: required(80),
  textTypeZh: text(80),
  contentPoints: list(required(300), 8),
  stages: list(z.object({ name: required(80), nameZh: text(80), purpose: text(300) }), 8).refine(
    (s) => s.length >= 2,
    "too few stages",
  ),
});
export type PrewritingBrief = z.infer<typeof prewritingBriefSchema>;

const optionSchema = z.object({
  text: required(200),
  correct: z.preprocess((v) => v === true || v === "true", z.boolean()),
});
const question = (single: boolean) =>
  z.object({
    question: required(300),
    questionZh: text(300),
    options: list(optionSchema, 6).refine((options) => {
      const correct = options.filter((o) => o.correct).length;
      return options.length >= 3 && (single ? correct === 1 : correct >= 1 && correct < options.length);
    }, "unusable options"),
    explanation: text(400),
  });

export const patSchema = z.object({
  purpose: question(true),
  audience: question(true),
  tone: question(false),
  /** "So in my writing I should …" reminders. */
  reminders: list(z.object({ text: required(250), textZh: text(250) }), 4),
});
export type PrewritingPat = z.infer<typeof patSchema>;

export const structureSchema = z
  .object({
    intro: text(500),
    introZh: text(400),
    /** The model text in order; every block carries its structure label. */
    blocks: list(
      z.object({ label: required(60), labelZh: text(60), note: text(200), text: required(2000) }),
      10,
    ).refine((b) => b.length >= 3, "too few blocks"),
    features: list(
      z.object({
        name: required(80),
        nameZh: text(80),
        use: required(250),
        examples: list(required(200), 4),
      }),
      6,
    ),
  })
  .transform((s) => ({
    ...s,
    // An example that is not in the model text would send students hunting for nothing.
    features: s.features
      .map((f) => ({
        ...f,
        examples: f.examples.filter((e) => s.blocks.some((b) => findWhole(b.text, e) >= 0)),
      }))
      .filter((f) => f.examples.length > 0),
  }))
  .refine((s) => s.features.length >= 2, "too few features");
export type PrewritingStructure = z.infer<typeof structureSchema>;

export const languageSchema = z.object({
  groups: list(
    z.object({
      heading: required(100),
      headingZh: text(100),
      sets: list(
        z.object({
          label: text(60),
          items: list(z.object({ term: required(80), meaning: text(200), zh: text(80) }), 12),
        }),
        3,
      ).refine((s) => s.some((x) => x.items.length > 0), "empty group"),
    }),
    6,
  ).refine((g) => g.length >= 2, "too few groups"),
  patterns: list(
    z.object({
      use: required(200),
      useZh: text(200),
      pattern: required(200),
      example: required(300),
      exampleZh: text(300),
      frame: text(300),
      /** Teacher's version only: a model completion of the frame. */
      frameAnswer: text(300),
    }),
    6,
  ).refine((p) => p.length >= 1, "no patterns"),
  phrases: list(
    z.object({
      heading: required(100),
      headingZh: text(100),
      items: list(required(200), 8),
      /** Traditional Chinese for each item, in the same order. */
      itemsZh: list(text(120), 8),
    }),
    6,
  ).transform((p) => p.filter((x) => x.items.length > 0)),
  /** Warm-up gap-fill; only with extra support. */
  practice: list(
    z.object({
      sentence: required(300).refine((s) => blankCount(s) === 1, "needs one gap"),
      answer: required(80),
    }),
    6,
  ),
});
export type PrewritingLanguage = z.infer<typeof languageSchema>;

export const ideasSchema = z.object({
  organizer: z.enum(["mindmap", "flowchart"]),
  centre: required(120),
  nodes: list(
    z.object({
      title: required(100),
      titleZh: text(100),
      questions: list(required(200), 3),
      examples: list(required(150), 4),
      starter: text(150),
      /** Teacher's version only: sample notes a student could write in the box. */
      sampleNotes: list(required(160), 4),
    }),
    6,
  ).refine((n) => n.length >= 3, "too few nodes"),
});
export type PrewritingIdeas = z.infer<typeof ideasSchema>;

export const planSchema = z.object({
  stages: list(
    z.object({
      heading: required(100),
      headingZh: text(100),
      /** Share of the word target. */
      words: z.preprocess((v) => Math.max(0, Math.round(Number(v)) || 0), z.number().max(3000)),
      questions: list(z.object({ question: required(200), hint: text(200) }), 5),
      /** Note prompts in the plan ("I went there because"). */
      prompts: list(required(150), 5),
      /** Sentence frames in the draft; only with extra support. */
      frames: list(required(250), 5),
      /** Teacher's version only: sample note-form plan answers and a model draft of the stage. */
      sampleNotes: list(required(160), 5),
      sampleDraft: text(1500),
    }),
    8,
  ).refine((s) => s.length >= 2, "too few stages"),
  tips: list(z.object({ text: required(250), textZh: text(250) }), 5),
  checklist: list(z.object({ text: required(200), textZh: text(200) }), 7),
});
export type PrewritingPlan = z.infer<typeof planSchema>;

export const PREWRITING_SECTION_SCHEMAS = {
  pat: patSchema,
  structure: structureSchema,
  language: languageSchema,
  ideas: ideasSchema,
  plan: planSchema,
} as const;

export interface PrewritingSections {
  pat: PrewritingPat;
  structure: PrewritingStructure;
  language: PrewritingLanguage;
  ideas: PrewritingIdeas;
  plan: PrewritingPlan;
}

export const prewritingWorksheetSchema = z.object({
  settings: prewritingSettingsSchema,
  task: prewritingTaskSchema,
  brief: prewritingBriefSchema,
  /** null = this section could not be generated (yet). */
  sections: z.object({
    pat: patSchema.nullable(),
    structure: structureSchema.nullable(),
    language: languageSchema.nullable(),
    ideas: ideasSchema.nullable(),
    plan: planSchema.nullable(),
  }),
  model: z.string().max(100),
  generatedAt: z.number().int().positive(),
});
export type PrewritingWorksheet = z.infer<typeof prewritingWorksheetSchema>;

// ─── Parsing ─────────────────────────────────────────────────────────────────

/** The JSON object inside a model reply (tolerates fences and stray prose). */
export function extractJson(reply: string): unknown {
  const start = reply.indexOf("{");
  const end = reply.lastIndexOf("}");
  if (start < 0 || end <= start) throw new SyntaxError("no JSON object in the reply");
  return JSON.parse(reply.slice(start, end + 1));
}

function shuffled<T>(items: T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/**
 * The model text and the plan must show the same parts as the analysis, under
 * the same names; a different number of parts is rejected like any bad reply.
 */
function alignToStages<T>(items: T[], brief: PrewritingBrief, rename: (item: T, stage: PrewritingBrief["stages"][number]) => T): T[] {
  if (items.length !== brief.stages.length) throw new SyntaxError("parts do not match the analysis");
  return items.map((item, i) => rename(item, brief.stages[i]));
}

export function parseSection<K extends PrewritingSection>(
  section: K,
  json: unknown,
  brief?: PrewritingBrief,
): PrewritingSections[K] {
  const parsed = PREWRITING_SECTION_SCHEMAS[section].parse(json);
  if (brief && section === "structure") {
    const structure = parsed as PrewritingStructure;
    structure.blocks = alignToStages(structure.blocks, brief, (block, stage) => ({
      ...block,
      label: stage.name.slice(0, 60).trim(),
      labelZh: stage.nameZh.slice(0, 60) || block.labelZh,
    }));
  }
  if (brief && section === "plan") {
    const plan = parsed as PrewritingPlan;
    plan.stages = alignToStages(plan.stages, brief, (part, stage) => ({
      ...part,
      heading: stage.name,
      headingZh: stage.nameZh || part.headingZh,
    }));
  }
  if (section === "pat") {
    // Models tend to put the right answer first.
    const pat = parsed as PrewritingPat;
    for (const key of ["purpose", "audience", "tone"] as const) {
      pat[key].options = shuffled(pat[key].options);
    }
  }
  return parsed as PrewritingSections[K];
}

// ─── Settings ────────────────────────────────────────────────────────────────

/** Level suggested by the topic's class ("S5 · English · Gp1"), else by its essay type. */
export function defaultAgeFor(topic: { className: string | null; essayType: string }): number {
  const grade = topic.className?.match(/^\s*(secondary|form|primary|s|f|p)\.?\s*([1-6])\b/i);
  if (grade) {
    const age = Number(grade[2]) + (/^p/i.test(grade[1]) ? 5 : 11);
    return Math.max(LANGUAGE_CHECK_LEARN_MIN_AGE, age);
  }
  return topic.essayType === "js-writing" ? 13 : topic.essayType === "tsa-writing" ? 14 : 16;
}

export function defaultSettingsFor(topic: {
  className: string | null;
  essayType: string;
}): PrewritingSettings {
  return {
    age: defaultAgeFor(topic),
    support: { language: "standard", ideas: "standard", plan: "standard" },
    modelTopic: "parallel",
    organizer: "auto",
    chinese: false,
  };
}

export function taskSnapshot(topic: LanguageCheckTopic): PrewritingTask {
  return {
    title: topic.title,
    topic: topic.topic,
    essayType: topic.essayType,
    suggestedWords: topic.suggestedWords,
    imageSize: topic.questionImage.length,
  };
}

/** Has the library entry been edited since the worksheet was made? */
export function taskChanged(task: PrewritingTask, topic: LanguageCheckTopic): boolean {
  const now = taskSnapshot(topic);
  return (Object.keys(now) as (keyof PrewritingTask)[]).some((k) => now[k] !== task[k]);
}

/** Primary learners get larger print and more room to write. */
export function isYoung(settings: PrewritingSettings): boolean {
  return settings.age <= 11;
}

// ─── Model text annotation ───────────────────────────────────────────────────

const isWordChar = (c: string | undefined) => !!c && /[\p{L}\p{N}]/u.test(c);

/** Index of `needle` as whole words in `haystack` from `from`, or -1. */
function findWhole(haystack: string, needle: string, from = 0): number {
  let at = haystack.indexOf(needle, from);
  while (at >= 0) {
    const cutsStart = isWordChar(needle[0]) && isWordChar(haystack[at - 1]);
    const cutsEnd = isWordChar(needle[needle.length - 1]) && isWordChar(haystack[at + needle.length]);
    if (!cutsStart && !cutsEnd) return at;
    at = haystack.indexOf(needle, at + 1);
  }
  return -1;
}

export interface AnnotatedSegment {
  text: string;
  /** Index into `features`, when this stretch illustrates one. */
  feature?: number;
}

/**
 * The model text split into plain and highlighted stretches, per block. Each
 * example is marked once, where it first fits; overlapping examples are
 * skipped, and every feature gets its first example placed before any gets a
 * second one.
 */
export function annotateBlocks(
  structure: PrewritingStructure,
  visible: (feature: number) => boolean,
): AnnotatedSegment[][] {
  const marks: { start: number; end: number; feature: number }[][] = structure.blocks.map(() => []);
  const depth = Math.max(0, ...structure.features.map((f) => f.examples.length));
  for (let i = 0; i < depth; i++) {
    structure.features.forEach((feature, index) => {
      const example = feature.examples[i];
      if (!example || !visible(index)) return;
      structure.blocks.some((block, b) => {
        let at = findWhole(block.text, example);
        while (at >= 0) {
          const start = at;
          const end = at + example.length;
          if (!marks[b].some((m) => start < m.end && end > m.start)) {
            marks[b].push({ start, end, feature: index });
            return true;
          }
          at = findWhole(block.text, example, at + 1);
        }
        return false;
      });
    });
  }
  return structure.blocks.map((block, b) => {
    const out: AnnotatedSegment[] = [];
    let cursor = 0;
    for (const m of marks[b].sort((x, y) => x.start - y.start)) {
      if (m.start > cursor) out.push({ text: block.text.slice(cursor, m.start) });
      out.push({ text: block.text.slice(m.start, m.end), feature: m.feature });
      cursor = m.end;
    }
    if (cursor < block.text.length) out.push({ text: block.text.slice(cursor) });
    return out;
  });
}

const BODY_NUMBER = /^\s*body(?:\s+paragraph)?(?:\s*\d+\s*[:：.)\-–—]?|\s*[:：])\s*/i;
const BODY_NUMBER_ZH = /^\s*(?:正文|主體)(?:段落?)?(?:\s*[一二三四五六\d]+\s*[:：、.\-–—]?|\s*[:：])\s*/;

/**
 * The model text without "Body 1:" and the like in its labels, which would tell
 * students the order. The plan keeps them. Applied when drawing, so saved
 * worksheets are covered too.
 */
export function unnumberedStructure(structure: PrewritingStructure): PrewritingStructure {
  return {
    ...structure,
    blocks: structure.blocks.map((block) => {
      const label = block.label.replace(BODY_NUMBER, "");
      return {
        ...block,
        label: label ? label[0].toUpperCase() + label.slice(1) : "Body",
        labelZh: block.labelZh.replace(BODY_NUMBER_ZH, "") || (block.labelZh && "正文"),
      };
    }),
  };
}

/** Labels for the word box, in alphabetical order so the order gives nothing away. */
export function wordBox(structure: PrewritingStructure): { label: string; count: number }[] {
  const counts = new Map<string, number>();
  for (const b of structure.blocks) counts.set(b.label, (counts.get(b.label) ?? 0) + 1);
  return [...counts]
    .map(([label, count]) => ({ label, count }))
    .sort((a, b) => a.label.localeCompare(b.label));
}

// ─── Writing space ───────────────────────────────────────────────────────────

const BLANK_RE = /_{2,}/;

function blankCount(s: string): number {
  return s.split(BLANK_RE).length - 1;
}

/** Text around the gaps of a frame: "I went with ___ on ___." → ["I went with ", " on ", "."] */
export function splitFrame(frame: string): string[] {
  return frame.replace(/(\.{3}|…)/g, "___").split(BLANK_RE);
}

/** Free lines under a plan stage's note prompts. */
export function planLines(stage: PrewritingPlan["stages"][number]): number {
  if (stage.prompts.length > 2) return 0;
  return stage.prompts.length > 0 ? 1 : Math.max(4, stage.questions.length + 1);
}

/**
 * Ruled lines per stage in the draft: enough room for the word target by hand
 * (with a margin), shared out by each stage's weight.
 */
export function draftLines(worksheet: Pick<PrewritingWorksheet, "settings" | "task">, plan: PrewritingPlan): number[] {
  const target = wordTarget(worksheet.task);
  const perLine = isYoung(worksheet.settings) ? 7 : 9;
  const total = Math.min(60, Math.max(12, Math.ceil((target / perLine) * 1.15)));
  const weights = plan.stages.map((s) => s.words || target / plan.stages.length);
  const sum = weights.reduce((a, b) => a + b, 0);
  return weights.map((w) => Math.max(2, Math.round((w / sum) * total)));
}

export function wordTarget(task: PrewritingTask): number {
  return resolveSuggestedWords(task.essayType, task.suggestedWords);
}

/**
 * Flowchart boxes per page. One page when the boxes keep room for notes;
 * otherwise two balanced pages rather than one box left over on a second.
 */
export function flowchartPages(
  ideas: PrewritingIdeas,
  settings: PrewritingSettings,
): PrewritingIdeas["nodes"][] {
  const { nodes } = ideas;
  const roomy = isYoung(settings) || nodes.some((n) => n.starter);
  if (nodes.length <= (roomy ? 4 : 5)) return [nodes];
  const half = Math.ceil(nodes.length / 2);
  return [nodes.slice(0, half), nodes.slice(half)];
}

/** Mind-map rows above and below the centre (never more than three across). */
export function mindMapRows<T>(nodes: T[]): { above: T[]; below: T[] } {
  const above = Math.floor(nodes.length / 2);
  return { above: nodes.slice(0, above), below: nodes.slice(above) };
}
