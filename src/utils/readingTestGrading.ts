export const PROOFREADING_TICK = "✓";

const MULTI_PART_TYPES: ReadingTestQuestionType[] = [
  "cloze-summary",
  "cloze-summary-open",
  "sentence-completion",
  "table-completion",
  "matching",
  "proofreading",
];

function isOpenBlankType(type: ReadingTestQuestionType): boolean {
  return type === "cloze-summary-open" || type === "sentence-completion";
}

const SKILLS: ReadingTestSkill[] = ["main-idea", "detail", "inference", "vocabulary", "purpose"];

const DEFAULT_SKILL: Partial<Record<ReadingTestQuestionType, ReadingTestSkill>> = {
  "cloze-summary": "detail",
  "cloze-summary-open": "inference",
  "sentence-completion": "detail",
  "table-completion": "detail",
  "matching": "main-idea",
  "proofreading": "inference",
};

export function isMultiPartType(type: ReadingTestQuestionType): boolean {
  return MULTI_PART_TYPES.includes(type);
}

export function toRoman(n: number): string {
  const map: [number, string][] = [
    [10, "x"], [9, "ix"], [5, "v"], [4, "iv"], [1, "i"],
  ];
  let out = "";
  let rest = n;
  for (const [value, symbol] of map) {
    while (rest >= value) {
      out += symbol;
      rest -= value;
    }
  }
  return out || String(n);
}

/** Parse the JSON `{ [partId]: answer }` stored in `userAnswer` of multi-part questions. */
export function parseAnswerMap(userAnswer: string | undefined): Record<string, string> {
  if (!userAnswer) return {};
  try {
    const parsed: unknown = JSON.parse(userAnswer);
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return {};
    const out: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      if (typeof v === "string") out[k] = v;
    }
    return out;
  } catch {
    return {};
  }
}

export function setPartAnswer(userAnswer: string | undefined, partId: string, value: string): string {
  const map = parseAnswerMap(userAnswer);
  if (value === "") delete map[partId];
  else map[partId] = value;
  return Object.keys(map).length > 0 ? JSON.stringify(map) : "";
}

function normalizeWord(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/[.,;:!?]+$/, "")
    .trim();
}

export function isPartCorrect(part: ReadingTestPart, userValue: string | undefined): boolean {
  if (!userValue || !userValue.trim()) return false;
  const given = normalizeWord(userValue);
  return part.answers.some((a) => normalizeWord(a) === given);
}

/** Key under which a proofreading line's underlined word is stored in the answer map. */
export function markKey(partId: string): string {
  return `${partId}@mark`;
}

/** The underlined word is stored as `<tokenIndex>:<word>`. */
export function encodeMark(index: number, word: string): string {
  return `${index}:${word}`;
}

export function decodeMark(value: string | undefined): { index: number; word: string } | null {
  if (!value) return null;
  const sep = value.indexOf(":");
  if (sep < 1) return null;
  const index = Number(value.slice(0, sep));
  if (!Number.isInteger(index) || index < 0) return null;
  return { index, word: value.slice(sep + 1) };
}

export function normalizeToken(s: string): string {
  return s
    .toLowerCase()
    .replace(/[\u2018\u2019]/g, "'")
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "");
}

/** Split a proofreading line into clickable word tokens (whitespace-delimited). */
export function tokenizeLine(text: string): string[] {
  return text.split(/\s+/).filter(Boolean);
}

function isAiAccepted(
  q: ReadingTestQuestion,
  part: ReadingTestPart,
  value: string | undefined,
): boolean {
  if ((q.type !== "proofreading" && !isOpenBlankType(q.type)) || !value) return false;
  const accepted = q.aiAccepted?.[part.id];
  return !!accepted && normalizeWord(accepted) === normalizeWord(value);
}

export interface ClozeOpenCandidate {
  partId: string;
  /** The summary with the blank under review marked as `____` and the other blanks as `(n)`. */
  sentence: string;
  expected: string[];
  given: string;
}

/**
 * Open-cloze and sentence-completion answers that missed the key and have not
 * yet had an AI second opinion.
 */
export function clozeOpenCandidates(q: ReadingTestQuestion): ClozeOpenCandidate[] {
  if (!isOpenBlankType(q.type) || !q.structure?.passage) return [];
  const map = parseAnswerMap(q.userAnswer);
  const parts = q.structure.parts;
  const passage = q.structure.passage;
  const out: ClozeOpenCandidate[] = [];
  for (const part of parts) {
    const given = (map[part.id] ?? "").trim();
    if (!given || isPartCorrect(part, given) || isAiAccepted(q, part, given)) continue;
    const sentence = passage.replace(MARKER, (_m, id: string) =>
      id === part.id ? "____" : `(${toRoman(parts.findIndex((p) => p.id === id) + 1)})`,
    );
    out.push({ partId: part.id, sentence, expected: part.answers, given });
  }
  return out;
}

export interface ProofreadingCandidate {
  partId: string;
  /** The line text containing the planted wrong word. */
  line: string;
  wrong: string;
  expected: string[];
  given: string;
}

/**
 * Proofreading corrections that missed the answer key but whose underlined
 * word was right — the only ones worth an AI second opinion.
 */
export function proofreadingCandidates(q: ReadingTestQuestion): ProofreadingCandidate[] {
  if (q.type !== "proofreading" || !q.structure) return [];
  const map = parseAnswerMap(q.userAnswer);
  const hasMarks = Object.keys(map).some((k) => k.endsWith("@mark"));
  const out: ProofreadingCandidate[] = [];
  for (const part of q.structure.parts) {
    const given = (map[part.id] ?? "").trim();
    if (!given || given === PROOFREADING_TICK) continue;
    const line = q.structure.lines?.find((l) => l.id === part.id);
    if (!line?.wrong) continue;
    if (isPartCorrect(part, given) || isAiAccepted(q, part, given)) continue;
    if (hasMarks) {
      const mark = decodeMark(map[markKey(part.id)]);
      if (!mark || normalizeToken(mark.word) !== normalizeToken(line.wrong)) continue;
    }
    out.push({ partId: part.id, line: line.text, wrong: line.wrong, expected: part.answers, given });
  }
  return out;
}

/**
 * Part-level correctness that understands the proofreading "underline, then
 * correct" step. Answers saved before the underline step existed carry no marks
 * and are graded on the correction alone.
 */
export function isQuestionPartCorrect(
  q: ReadingTestQuestion,
  part: ReadingTestPart,
  map: Record<string, string>,
): boolean {
  const value = map[part.id];
  if (!isPartCorrect(part, value) && !isAiAccepted(q, part, value)) return false;
  if (q.type !== "proofreading" || value === PROOFREADING_TICK) return true;
  const hasMarks = Object.keys(map).some((k) => k.endsWith("@mark"));
  if (!hasMarks) return true;
  const wrong = q.structure?.lines?.find((l) => l.id === part.id)?.wrong;
  const mark = decodeMark(map[markKey(part.id)]);
  if (!wrong || !mark) return false;
  return normalizeToken(mark.word) === normalizeToken(wrong);
}

export function isQuestionAnswered(q: ReadingTestQuestion): boolean {
  if (q.structure && isMultiPartType(q.type)) {
    const map = parseAnswerMap(q.userAnswer);
    return q.structure.parts.every((p) => {
      const value = (map[p.id] ?? "").trim();
      if (value === "") return false;
      if (q.type === "proofreading" && value !== PROOFREADING_TICK) {
        return decodeMark(map[markKey(p.id)]) !== null;
      }
      return true;
    });
  }
  return !!q.userAnswer && q.userAnswer.trim() !== "";
}

export interface QuestionScore {
  earned: number;
  total: number;
  correct: boolean;
}

/**
 * Single source of truth for per-question scoring across every question type.
 * Single-answer types are all-or-nothing, short-answer uses the AI-awarded
 * `earnedPoints`, multi-part types give one point per correct part.
 */
export function scoreQuestion(q: ReadingTestQuestion): QuestionScore {
  if (q.type === "short-answer") {
    const earned = q.earnedPoints ?? 0;
    return { earned, total: q.points, correct: earned >= q.points };
  }

  if (isMultiPartType(q.type)) {
    const parts = q.structure?.parts ?? [];
    const map = parseAnswerMap(q.userAnswer);
    const earned = parts.filter((p) => isQuestionPartCorrect(q, p, map)).length;
    return { earned, total: parts.length, correct: parts.length > 0 && earned === parts.length };
  }

  const userAnswer = q.userAnswer?.toLowerCase().trim().replace(/[-\s]+/g, "-");
  const correctAnswer = q.correctAnswer.toLowerCase().trim().replace(/[-\s]+/g, "-");
  const lettered =
    q.type === "multiple-choice" ||
    q.type === "inference" ||
    q.type === "vocab-context" ||
    q.type === "referencing";
  const correct = lettered
    ? userAnswer === correctAnswer || userAnswer === correctAnswer.charAt(0)
    : userAnswer === correctAnswer;
  return { earned: correct ? q.points : 0, total: q.points, correct };
}

function str(v: unknown): string {
  return typeof v === "string" ? v.trim() : "";
}

function strArray(v: unknown): string[] {
  return Array.isArray(v) ? v.map(str).filter(Boolean) : [];
}

const MARKER = /\{\{\s*([^}\s]+)\s*\}\}/g;

function markerIds(text: string): string[] {
  return Array.from(text.matchAll(MARKER), (m) => m[1]);
}

function parseParts(v: unknown): ReadingTestPart[] {
  if (!Array.isArray(v)) return [];
  const seen = new Set<string>();
  const parts: ReadingTestPart[] = [];
  for (const raw of v) {
    if (!raw || typeof raw !== "object") continue;
    const r = raw as Record<string, unknown>;
    const id = str(r.id) || (typeof r.id === "number" ? String(r.id) : "");
    const answers = strArray(r.answers);
    if (!id || answers.length === 0 || seen.has(id)) continue;
    seen.add(id);
    parts.push({ id, answers });
  }
  return parts;
}

function buildStructure(type: ReadingTestQuestionType, raw: unknown): ReadingTestStructure | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  const parts = parseParts(r.parts);
  if (parts.length < (type === "sentence-completion" ? 1 : 2)) return null;
  const ids = new Set(parts.map((p) => p.id));
  const sameIds = (found: string[]) =>
    found.length === ids.size && found.every((id) => ids.has(id)) && new Set(found).size === ids.size;

  if (type === "cloze-summary" || type === "cloze-summary-open" || type === "sentence-completion") {
    const passage = str(r.passage);
    if (!sameIds(markerIds(passage))) return null;
    return { parts, passage };
  }

  if (type === "table-completion") {
    if (!Array.isArray(r.rows)) return null;
    const rows: { label?: string; cells: string[] }[] = [];
    for (const row of r.rows) {
      if (!row || typeof row !== "object") continue;
      const cells = strArray((row as Record<string, unknown>).cells);
      if (cells.length === 0) continue;
      const label = str((row as Record<string, unknown>).label);
      rows.push(label ? { label, cells } : { cells });
    }
    if (!sameIds(rows.flatMap((row) => row.cells.flatMap(markerIds)))) return null;
    const columns = strArray(r.columns);
    return {
      parts,
      layout: r.layout === "flow" ? "flow" : "table",
      ...(columns.length > 0 ? { columns } : {}),
      rows,
    };
  }

  if (type === "matching") {
    const prompts = Array.isArray(r.prompts)
      ? r.prompts
          .map((p) => ({ id: str((p as Record<string, unknown>)?.id), text: str((p as Record<string, unknown>)?.text) }))
          .filter((p) => p.id && p.text)
      : [];
    const choices = Array.isArray(r.choices)
      ? r.choices
          .map((c) => ({ id: str((c as Record<string, unknown>)?.id).toUpperCase(), text: str((c as Record<string, unknown>)?.text) }))
          .filter((c) => c.id && c.text)
      : [];
    if (!sameIds(prompts.map((p) => p.id))) return null;
    const choiceIds = new Set(choices.map((c) => c.id));
    if (choiceIds.size !== choices.length || choices.length < parts.length) return null;
    const normalizedParts = parts.map((p) => ({ id: p.id, answers: p.answers.map((a) => a.toUpperCase()) }));
    if (!normalizedParts.every((p) => choiceIds.has(p.answers[0]))) return null;
    if (new Set(normalizedParts.map((p) => p.answers[0])).size !== normalizedParts.length) return null;
    return { parts: normalizedParts, prompts, choices };
  }

  if (type === "proofreading") {
    const lines = Array.isArray(r.lines)
      ? r.lines
          .map((l) => {
            const o = l as Record<string, unknown>;
            const wrong = str(o?.wrong);
            return { id: str(o?.id), text: str(o?.text), ...(wrong ? { wrong } : {}) };
          })
          .filter((l) => l.id && l.text)
      : [];
    if (!sameIds(lines.map((l) => l.id))) return null;
    const normalizedParts: ReadingTestPart[] = [];
    for (const line of lines) {
      const part = parts.find((p) => p.id === line.id);
      if (!part) return null;
      if (line.wrong) {
        if (part.answers[0] === PROOFREADING_TICK) return null;
        normalizedParts.push(part);
      } else {
        normalizedParts.push({ id: line.id, answers: [PROOFREADING_TICK] });
      }
    }
    if (!lines.some((l) => !l.wrong) || !lines.some((l) => l.wrong)) return null;
    return { parts: normalizedParts, lines };
  }

  return null;
}

/**
 * Validate raw AI output. Multi-part questions whose structure is malformed
 * (missing/duplicate markers, matching answer not among choices, …) are
 * dropped individually so one bad item never breaks the whole test; points are
 * always derived from the validated part count.
 */
export function normalizeReadingTestQuestions(raw: unknown): ReadingTestQuestion[] {
  if (!Array.isArray(raw)) return [];
  const out: ReadingTestQuestion[] = [];
  for (const item of raw) {
    if (!item || typeof item !== "object") continue;
    const q = item as ReadingTestQuestion;
    if (isMultiPartType(q.type)) {
      const structure = buildStructure(q.type, (item as { structure?: unknown }).structure);
      if (!structure || !str(q.question)) continue;
      out.push({
        ...q,
        structure,
        correctAnswer: JSON.stringify(
          Object.fromEntries(structure.parts.map((p) => [p.id, p.answers[0]])),
        ),
        skillTested: SKILLS.includes(q.skillTested) ? q.skillTested : (DEFAULT_SKILL[q.type] ?? "detail"),
        points: structure.parts.length,
        options: undefined,
        optionsZh: undefined,
      });
    } else {
      out.push(q);
    }
  }
  return out;
}

/** Plain-text lines describing a multi-part question's layout, for Word export. */
export function describeStructureLines(q: ReadingTestQuestion): string[] {
  const s = q.structure;
  if (!s) return [];
  const blank = (text: string) =>
    text.replace(MARKER, (_m, id: string) => {
      const idx = s.parts.findIndex((p) => p.id === id);
      return `(${toRoman(idx + 1)}) ________`;
    });

  if (q.type === "cloze-summary" || q.type === "cloze-summary-open") return [blank(s.passage ?? "")];

  if (q.type === "sentence-completion") {
    return [(s.passage ?? "").replace(MARKER, "________________")];
  }

  if (q.type === "table-completion") {
    const lines: string[] = [];
    if (s.columns?.length) lines.push(s.columns.join("  |  "));
    (s.rows ?? []).forEach((row, i) => {
      const cells = row.cells.map(blank).join("  |  ");
      const prefix = row.label ? `${row.label}: ` : "";
      lines.push(`${prefix}${cells}`);
      if (s.layout === "flow" && i < (s.rows?.length ?? 0) - 1) lines.push("   ↓");
    });
    return lines;
  }

  if (q.type === "matching") {
    return [
      ...(s.choices ?? []).map((c) => `${c.id}. ${c.text}`),
      "",
      ...(s.prompts ?? []).map((p) => `(${toRoman(s.parts.findIndex((x) => x.id === p.id) + 1)}) ${p.text}  ______`),
    ];
  }

  return (s.lines ?? []).map(
    (l) => `(${toRoman(s.lines!.indexOf(l) + 1)}) ${l.text}  ______`,
  );
}

export function describeAnswerLines(q: ReadingTestQuestion): string[] {
  const s = q.structure;
  if (!s) return [];
  return s.parts.map((p, i) => {
    const wrong = q.type === "proofreading" ? s.lines?.find((l) => l.id === p.id)?.wrong : undefined;
    const answer = p.answers.join(" / ");
    return `(${toRoman(i + 1)}) ${wrong ? `${wrong} → ${answer}` : answer}`;
  });
}
