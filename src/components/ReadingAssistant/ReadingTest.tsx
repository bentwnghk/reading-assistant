"use client";
import { useState, useMemo, useCallback, useEffect } from "react";
import { useTranslation } from "react-i18next";
import {
  ClipboardCheck,
  LoaderCircle,
  CheckCircle,
  XCircle,
  RotateCcw,
  Languages,
  ArrowLeft,
  ChevronRight,
  Trophy,
  Eye,
  BarChart3,
  Target,
  FileDown,
  ChevronDown,
  Crown,
  Star,
  Zap,
  Heart,
  ListChecks,
  SlidersHorizontal,
  TrendingUp,
  Trash2,
  Coins,
} from "lucide-react";
import {
  Document,
  Packer,
  Paragraph,
  TextRun,
  HeadingLevel,
  AlignmentType,
  convertInchesToTwip,
  PageOrientation,
  Table,
  TableRow,
  TableCell,
  WidthType,
  BorderStyle,
} from "docx";
import { saveAs } from "file-saver";
import { Button } from "@/components/ui/button";
import { formatDateTime } from "@/utils/formatDate";
import { RadioGroup, RadioGroupItem } from "@/components/ui/radio-group";
import { Label } from "@/components/ui/label";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { Progress } from "@/components/ui/progress";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import GuideDialog from "@/components/Internal/GuideDialog";
import { useReadingStore } from "@/store/reading";
import useReadingAssistant from "@/hooks/useReadingAssistant";
import { useSession } from "next-auth/react";
import { cn } from "@/utils/style";
import { logActivity } from "@/utils/activityLogger";
import { getReadingTestPreset } from "@/constants/readingPrompts";
import NumberStepper from "@/components/Internal/NumberStepper";
import MultiPartQuestion from "@/components/ReadingAssistant/MultiPartQuestion";
import {
  scoreQuestion,
  isMultiPartType,
  isQuestionAnswered,
  describeStructureLines,
  describeAnswerLines,
  toRoman,
  normalizeToken,
} from "@/utils/readingTestGrading";

const MIN_TOTAL_QUESTIONS = 10;
const MAX_TOTAL_QUESTIONS = 20;
const MAX_PER_TYPE = 10;

const QUESTION_TYPE_ORDER: ReadingTestQuestionType[] = [
  "multiple-choice",
  "true-false-not-given",
  "inference",
  "vocab-context",
  "referencing",
  "short-answer",
  "cloze-summary",
  "cloze-summary-open",
  "sentence-completion",
  "table-completion",
  "matching",
  "proofreading",
];

type QuizState = "idle" | "in-progress" | "completed";

const QUESTION_TYPE_LABELS: Record<ReadingTestQuestionType, string> = {
  "multiple-choice": "multipleChoice",
  "true-false-not-given": "trueFalseNG",
  "short-answer": "shortAnswer",
  "inference": "inference",
  "vocab-context": "vocabContext",
  "referencing": "referencing",
  "cloze-summary": "clozeSummary",
  "cloze-summary-open": "clozeSummaryOpen",
  "sentence-completion": "sentenceCompletion",
  "table-completion": "tableCompletion",
  "matching": "matching",
  "proofreading": "proofreading",
};

const SKILL_LABELS: Record<string, string> = {
  "main-idea": "mainIdea",
  "detail": "detail",
  "inference": "inference",
  "vocabulary": "vocabulary",
  "purpose": "purpose",
  "referencing": "detail",
};

// True/False/Not Given options — single source shared by the on-screen radio
// group and the Word answer-key export so they can never drift apart.
const TF_NG_OPTIONS = [
  { value: "true", labelKey: "reading.readingTest.true" },
  { value: "false", labelKey: "reading.readingTest.false" },
  { value: "not-given", labelKey: "reading.readingTest.notGiven" },
] as const;

function ReadingTestGuide() {
  return (
    <GuideDialog
      titleKey="reading.readingTest.help.title"
      introKey="reading.readingTest.help.intro"
      itemsBaseKey="reading.readingTest.help.items"
      items={[
        { key: "types", icon: ClipboardCheck, bgClass: "bg-primary/10", iconClass: "text-primary" },
        { key: "customise", icon: SlidersHorizontal, bgClass: "bg-blue-500/10", iconClass: "text-blue-500" },
        { key: "report", icon: TrendingUp, bgClass: "bg-green-500/10", iconClass: "text-green-500" },
        { key: "practise", icon: Target, bgClass: "bg-orange-500/10", iconClass: "text-orange-500" },
        { key: "redo", icon: Trash2, bgClass: "bg-rose-500/10", iconClass: "text-rose-500" },
      ]}
      stepsTitleKey="reading.readingTest.help.stepsTitle"
      stepsKeys={[
        "reading.readingTest.help.steps.s1",
        "reading.readingTest.help.steps.s2",
        "reading.readingTest.help.steps.s3",
        "reading.readingTest.help.steps.s4",
      ]}
      tipTitleKey="reading.readingTest.help.tipTitle"
      tipContentKey="reading.readingTest.help.tipContent"
    />
  );
}

function FloatingParticles({ color, count }: { color: string; count: number }) {
  const particles = Array.from({ length: count }, (_, i) => ({
    id: i, x: Math.random() * 100, delay: Math.random() * 2, duration: 2 + Math.random() * 2, size: 4 + Math.random() * 6,
  }));
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none">
      {particles.map((p) => (
        <div key={p.id} className="absolute rounded-full opacity-60 animate-float-up"
          style={{ left: `${p.x}%`, bottom: "-10%", width: p.size, height: p.size, backgroundColor: color, animationDelay: `${p.delay}s`, animationDuration: `${p.duration}s` }} />
      ))}
    </div>
  );
}

function getResultTier(score: number) {
  if (score >= 80) return "master";
  if (score >= 60) return "great";
  if (score >= 40) return "good";
  return "keepGoing";
}

const TEST_TIER_CONFIG: Record<string, { emoji: string; icon: typeof Crown; color: string; ring: string; glow: string; badgeBg: string; particleColor: string; gradient: string }> = {
  master:    { emoji: "👑", icon: Crown, color: "text-amber-600 dark:text-amber-400", ring: "ring-4 ring-amber-400/60", glow: "shadow-amber-400/50", badgeBg: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300", particleColor: "#fbbf24", gradient: "linear-gradient(135deg, rgba(255,237,160,0.15) 0%, rgba(251,191,36,0.08) 50%, rgba(255,237,160,0.15) 100%)" },
  great:      { emoji: "🌟", icon: Star, color: "text-emerald-600 dark:text-emerald-400", ring: "ring-4 ring-emerald-400/50", glow: "shadow-emerald-400/40", badgeBg: "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300", particleColor: "#34d399", gradient: "linear-gradient(135deg, rgba(167,243,208,0.15) 0%, rgba(52,211,153,0.08) 50%, rgba(167,243,208,0.15) 100%)" },
  good:       { emoji: "💪", icon: Zap, color: "text-blue-600 dark:text-blue-400", ring: "ring-4 ring-blue-400/40", glow: "shadow-blue-400/30", badgeBg: "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300", particleColor: "#60a5fa", gradient: "linear-gradient(135deg, rgba(191,219,254,0.15) 0%, rgba(96,165,250,0.08) 50%, rgba(191,219,254,0.15) 100%)" },
  keepGoing: { emoji: "❤️", icon: Heart, color: "text-rose-600 dark:text-rose-400", ring: "ring-4 ring-rose-400/30", glow: "shadow-rose-400/25", badgeBg: "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300", particleColor: "#fb7185", gradient: "linear-gradient(135deg, rgba(254,205,211,0.15) 0%, rgba(251,113,133,0.08) 50%, rgba(254,205,211,0.15) 100%)" },
};

function TestResultScreen({
  score, scoreMessage, earnedPoints, totalPoints,
}: {
  score: number; scoreMessage: string; earnedPoints: number; totalPoints: number;
}) {
  const { t } = useTranslation();
  const tier = getResultTier(score);
  const config = TEST_TIER_CONFIG[tier];
  const TierIcon = config.icon;
  const [animateIn, setAnimateIn] = useState(false);
  useEffect(() => { const timer = setTimeout(() => setAnimateIn(true), 100); return () => clearTimeout(timer); }, []);

  return (
    <div
      className={cn("relative rounded-2xl border-2 p-6 text-center space-y-3 transition-all duration-700 overflow-hidden", config.ring, animateIn && "shadow-2xl " + config.glow, animateIn ? "opacity-100 scale-100" : "opacity-0 scale-95")}
      style={{ background: config.gradient }}
    >
      {(tier === "master" || tier === "great") && <FloatingParticles color={config.particleColor} count={tier === "master" ? 20 : 12} />}
      <div className={cn("text-5xl transition-all duration-500 delay-200", animateIn ? "opacity-100 scale-100" : "opacity-0 scale-50")}>{config.emoji}</div>
      <div className={cn("transition-all duration-500 delay-300", animateIn ? "opacity-100 translate-y-0" : "opacity-0 translate-y-4")}>
        <div className={cn("text-5xl font-black", config.color)}>{score}%</div>
        <p className="text-sm text-muted-foreground mt-1">{scoreMessage}</p>
        <p className="text-sm text-muted-foreground">{t("reading.readingTest.pointsFormat", { earned: earnedPoints, total: totalPoints })}</p>
      </div>
      <div className={cn("transition-all duration-500 [transition-delay:600ms]", animateIn ? "opacity-100 translate-y-0" : "opacity-0 translate-y-2")}>
        <span className={cn("inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold", config.badgeBg)}><TierIcon className="h-3.5 w-3.5" />{t(`reading.readingTest.resultTier.${tier}`)}</span>
      </div>
      {tier === "master" && <div className="absolute inset-0 pointer-events-none transition-opacity duration-700" style={{ background: "linear-gradient(90deg, transparent 0%, rgba(255,215,0,0.15) 50%, transparent 100%)", backgroundSize: "200% 100%", animation: "shimmer 3s linear infinite" }} />}
    </div>
  );
}

const TABLE_EDGE = { style: BorderStyle.SINGLE, size: 4, color: "9CA3AF" };
const TABLE_HEADER_FILL = "F3F4F6";
const TABLE_LABEL_FILL = "F9FAFB";
const ANSWER_COLOR = "22C55E";
const BLANK_TEXT = "________";
const MARKER_REGEX = /\{\{\s*([^}\s]+)\s*\}\}/g;

/** Split a proofreading line around its planted wrong word (token-level match, ignoring case/punctuation — same semantics as the grader). */
function splitLineAroundWrong(
  text: string,
  wrong: string
): { before: string; hit: string; after: string } | null {
  const tokens = text.split(/(\s+)/);
  let acc = "";
  for (let i = 0; i < tokens.length; i++) {
    const tok = tokens[i];
    if (tok === "" || /^\s+$/.test(tok)) {
      acc += tok;
      continue;
    }
    if (normalizeToken(tok) === normalizeToken(wrong)) {
      return { before: acc, hit: tok, after: tokens.slice(i + 1).join("") };
    }
    acc += tok;
  }
  return null;
}

/**
 * Word export for every multi-part question type, mirroring
 * MultiPartQuestion's on-screen rendering:
 * - cloze-summary / cloze-summary-open / sentence-completion: boxed passage
 *   with inline blanks.
 * - table-completion: bordered table (table layout) or boxes joined by ↓
 *   arrows (flow/"diagram" layout).
 * - matching: choices table, then a prompts table with an answer column.
 * - proofreading: numbered lines table with an answer column (the worksheet
 *   keeps the planted wrong word unmarked — finding it is the exercise; the
 *   answer key underlines it and shows `wrong → correction`, `✓` for clean
 *   lines).
 * Blanks appear as `(i) ________`; in the answer key the correct answer
 * replaces the blank in green bold, so no separate answer list is needed.
 * Returns null when there is no structure to draw (caller falls back to
 * describeStructureLines / describeAnswerLines).
 */
function buildMultiPartBlock(
  question: ReadingTestQuestion,
  includeAnswers: boolean
): (Paragraph | Table)[] | null {
  const s = question.structure;
  if (!s) return null;

  const partIndex = (id: string) => s.parts.findIndex((p) => p.id === id);

  // The correct answer, inline in green bold.
  const answerRun = (part: ReadingTestPart): TextRun =>
    new TextRun({ text: part.answers[0], bold: true, color: ANSWER_COLOR });

  // A {{marker}} blank (or its inline answer) with its roman label.
  const blankRuns = (id: string): TextRun[] => {
    const idx = partIndex(id);
    if (idx < 0) return [new TextRun({ text: BLANK_TEXT })];
    return [
      new TextRun({ text: `(${toRoman(idx + 1)}) ` }),
      includeAnswers ? answerRun(s.parts[idx]) : new TextRun({ text: BLANK_TEXT }),
    ];
  };

  // Marker-bearing text (passage / cell) as runs.
  const textWithBlanks = (text: string): TextRun[] => {
    const runs: TextRun[] = [];
    let last = 0;
    for (const m of text.matchAll(MARKER_REGEX)) {
      if (m.index > last) runs.push(new TextRun({ text: text.slice(last, m.index) }));
      runs.push(...blankRuns(m[1]));
      last = m.index + m[0].length;
    }
    if (last < text.length) runs.push(new TextRun({ text: text.slice(last) }));
    return runs.length > 0 ? runs : [new TextRun({ text })];
  };

  const cellMargins = { top: 80, bottom: 80, left: 120, right: 120 };
  const borders = { top: TABLE_EDGE, bottom: TABLE_EDGE, left: TABLE_EDGE, right: TABLE_EDGE };

  const cell = (
    content: string | TextRun[],
    opts?: { fill?: string; bold?: boolean; width?: number }
  ): TableCell =>
    new TableCell({
      borders,
      margins: cellMargins,
      shading: opts?.fill ? { fill: opts.fill } : undefined,
      width: opts?.width ? { size: opts.width, type: WidthType.PERCENTAGE } : undefined,
      children: [
        new Paragraph({
          children:
            typeof content === "string"
              ? [new TextRun({ text: content, bold: opts?.bold })]
              : content,
          spacing: { after: 0 },
        }),
      ],
    });

  // Full-width single-cell box (cloze passages, flow diagram steps).
  const box = (paragraphs: Paragraph[], fill?: string): Table =>
    new Table({
      width: { size: 100, type: WidthType.PERCENTAGE },
      rows: [
        new TableRow({
          cantSplit: true,
          children: [
            new TableCell({
              borders,
              margins: cellMargins,
              shading: fill ? { fill } : undefined,
              children: paragraphs,
            }),
          ],
        }),
      ],
    });

  const spacer = () => new Paragraph({ text: "", spacing: { after: 80 } });

  if (
    question.type === "cloze-summary" ||
    question.type === "cloze-summary-open" ||
    question.type === "sentence-completion"
  ) {
    if (!s.passage) return null;
    return [
      box(
        [new Paragraph({ children: textWithBlanks(s.passage), spacing: { after: 0 } })],
        TABLE_LABEL_FILL
      ),
      spacer(),
    ];
  }

  if (question.type === "table-completion") {
    const rows = s.rows ?? [];
    if (rows.length === 0) return null;

    if (s.layout === "flow") {
      // Diagram layout: each row is a full-width box; boxes are joined by ↓ arrows.
      const block: (Paragraph | Table)[] = [];
      rows.forEach((row, i) => {
        const runs: TextRun[] = [];
        row.cells.forEach((c, j) => {
          if (j > 0) runs.push(new TextRun({ text: " " }));
          runs.push(...textWithBlanks(c));
        });
        block.push(
          box([new Paragraph({ children: runs, spacing: { after: 0 } })], TABLE_LABEL_FILL)
        );
        if (i < rows.length - 1) {
          block.push(
            new Paragraph({
              text: "↓",
              alignment: AlignmentType.CENTER,
              spacing: { before: 60, after: 60 },
            })
          );
        }
      });
      block.push(spacer());
      return block;
    }

    // Table layout: optional header row + optional bold label column.
    const hasLabels = rows.some((r) => r.label !== undefined);
    const cellCount = Math.max(0, ...rows.map((r) => r.cells.length));
    // Headers describing only the data columns need a blank corner cell above the label column.
    const rawColumns = s.columns ?? [];
    const columns =
      hasLabels && rawColumns.length === cellCount ? ["", ...rawColumns] : rawColumns;
    const gridMatches = columns.length === cellCount + (hasLabels ? 1 : 0);
    const labelWidth = 18;
    const dataWidth = Math.floor((100 - labelWidth) / Math.max(1, cellCount));

    const tableRows: TableRow[] = [];
    if (columns.length > 0) {
      tableRows.push(
        new TableRow({
          tableHeader: true,
          cantSplit: true,
          children: columns.map((col, i) =>
            cell(col, {
              fill: TABLE_HEADER_FILL,
              bold: true,
              width: gridMatches ? (hasLabels && i === 0 ? labelWidth : dataWidth) : undefined,
            })
          ),
        })
      );
    }
    rows.forEach((row) => {
      const cells: TableCell[] = [];
      if (row.label !== undefined) {
        cells.push(
          cell(row.label, {
            fill: TABLE_LABEL_FILL,
            bold: true,
            width: gridMatches ? labelWidth : undefined,
          })
        );
      }
      row.cells.forEach((c) =>
        cells.push(cell(textWithBlanks(c), { width: gridMatches ? dataWidth : undefined }))
      );
      tableRows.push(new TableRow({ cantSplit: true, children: cells }));
    });

    return [
      new Table({
        width: { size: 100, type: WidthType.PERCENTAGE },
        rows: tableRows,
      }),
      spacer(),
    ];
  }

  if (question.type === "matching") {
    const choices = s.choices ?? [];
    const prompts = s.prompts ?? [];
    if (choices.length === 0 || prompts.length === 0) return null;

    const choiceRows = choices.map((c) =>
      new TableRow({
        cantSplit: true,
        children: [
          cell(c.id, { fill: TABLE_LABEL_FILL, bold: true, width: 10 }),
          cell(c.text),
        ],
      })
    );
    const promptRows = prompts.map((p) => {
      const idx = partIndex(p.id);
      const part = idx >= 0 ? s.parts[idx] : undefined;
      return new TableRow({
        cantSplit: true,
        children: [
          cell(idx >= 0 ? `(${toRoman(idx + 1)})` : "", {
            fill: TABLE_LABEL_FILL,
            bold: true,
            width: 10,
          }),
          cell(p.text),
          cell(includeAnswers && part ? [answerRun(part)] : BLANK_TEXT, { width: 18 }),
        ],
      });
    });
    return [
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: choiceRows }),
      spacer(),
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows: promptRows }),
      spacer(),
    ];
  }

  if (question.type === "proofreading") {
    const lines = s.lines ?? [];
    if (lines.length === 0) return null;
    const rows = lines.map((line) => {
      const idx = partIndex(line.id);
      const part = idx >= 0 ? s.parts[idx] : undefined;
      // The worksheet keeps the planted wrong word unmarked (finding it is the
      // exercise); the answer key underlines it in the line.
      const split =
        includeAnswers && line.wrong ? splitLineAroundWrong(line.text, line.wrong) : null;
      const textRuns: TextRun[] = split
        ? [
            ...(split.before ? [new TextRun({ text: split.before })] : []),
            new TextRun({ text: split.hit, underline: {} }),
            ...(split.after ? [new TextRun({ text: split.after })] : []),
          ]
        : [new TextRun({ text: line.text })];
      const answerContent: string | TextRun[] =
        includeAnswers && part
          ? line.wrong
            ? [
                new TextRun({
                  text: `${line.wrong} → ${part.answers[0]}`,
                  bold: true,
                  color: ANSWER_COLOR,
                }),
              ]
            : [answerRun(part)]
          : BLANK_TEXT;
      return new TableRow({
        cantSplit: true,
        children: [
          cell(idx >= 0 ? `(${toRoman(idx + 1)})` : "", {
            fill: TABLE_LABEL_FILL,
            bold: true,
            width: 8,
          }),
          cell(textRuns),
          cell(answerContent, { width: 26 }),
        ],
      });
    });
    return [
      new Table({ width: { size: 100, type: WidthType.PERCENTAGE }, rows }),
      spacer(),
    ];
  }

  return null;
}

function ReadingTest() {
  const { t } = useTranslation();
  const {
    extractedText,
    docTitle,
    id,
    readingTest,
    testScore,
    testCompleted,
    testEarnedPoints,
    testTotalPoints,
    testShowChinese,
    testMode,
    setTestShowChinese,
    setTestMode,
    studentAge,
  } = useReadingStore();
  const { activeGenerations, generateReadingTest, generateTargetedPractice, calculateTestScore, evaluateShortAnswer, evaluateProofreadingAnswers, evaluateClozeOpenAnswers } = useReadingAssistant();
  const { data: session } = useSession();
  const isTeacherOrAbove = session?.user?.role === "teacher" || session?.user?.role === "admin" || session?.user?.role === "super-admin";
  
  const [quizState, setQuizState] = useState<QuizState>("idle");
  const [currentQuestionIndex, setCurrentQuestionIndex] = useState(0);
  const [showReview, setShowReview] = useState(false);
  const [evaluatingShortAnswer, setEvaluatingShortAnswer] = useState(false);
  const [retryMissedIds, setRetryMissedIds] = useState<Set<string>>(new Set());
  const [showDeleteConfirm, setShowDeleteConfirm] = useState(false);
  const [questionCounts, setQuestionCounts] = useState<ReadingTestQuestionCounts>(() => getReadingTestPreset(studentAge));
  const [historicalWeakestSkill, setHistoricalWeakestSkill] = useState<ReadingTestSkill | null>(null);

  const testCount = readingTest.length;

  // Fetch the learner's cross-session weakest skill so targeted practice can
  // include the chronic weak area, not just the current test's misses.
  useEffect(() => {
    fetch("/api/skill-profile")
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (data?.weakestSkill) {
          setHistoricalWeakestSkill(data.weakestSkill as ReadingTestSkill);
        }
      })
      .catch(() => {});
  }, []);

  // Whether the session has been distributed to students — a live (pending or
  // accepted) share or an assignment created from it — cached per session id.
  // The staff-only "delete & start anew" action is offered only while this is
  // false: distribution, not attempt state, is the freeze point (students
  // always work on stripped copies created at share/assignment time, so the
  // owner's own preview attempts don't matter). An unknown entry (fetch still
  // in flight or failed) keeps the button hidden — fail closed. Shares and
  // assignments are created from other pages, so returning here always
  // remounts and refetches; regenerating a deleted test also refires via
  // testCount.
  const [distributionBySession, setDistributionBySession] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (!isTeacherOrAbove || !id || testCount === 0) return;
    let cancelled = false;
    fetch(`/api/sessions/${id}/share-status`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (cancelled || !data) return;
        setDistributionBySession((prev) => ({
          ...prev,
          [id]: !!data.shared || !!data.assigned,
        }));
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, [id, isTeacherOrAbove, testCount]);

  const isGenerating = !!activeGenerations["reading-test"] || !!activeGenerations["targeted-practice"];

  // Delete & start anew: staff only, and only while the session has never
  // been shared with or assigned to students (unknown = hidden, fail closed).
  const canDeleteTest = isTeacherOrAbove && distributionBySession[id] === false;

  const totalQuestionCount = (Object.values(questionCounts) as number[]).reduce((sum, n) => sum + n, 0);
  const isTotalValid = totalQuestionCount >= MIN_TOTAL_QUESTIONS && totalQuestionCount <= MAX_TOTAL_QUESTIONS;

  const updateQuestionCount = (type: ReadingTestQuestionType, value: number) => {
    setQuestionCounts((prev) => {
      const next = { ...prev, [type]: value };
      const nextTotal = (Object.values(next) as number[]).reduce((sum, n) => sum + n, 0);
      if (nextTotal > MAX_TOTAL_QUESTIONS) {
        return prev;
      }
      return next;
    });
  };

  const resetQuestionCounts = () => setQuestionCounts(getReadingTestPreset(studentAge));

  const handleAnswerChange = (questionId: string, answer: string) => {
    useReadingStore.getState().setUserAnswer(questionId, answer);
  };

  const startTest = useCallback(() => {
    if (testMode === "question-by-question") {
      setQuizState("in-progress");
      setCurrentQuestionIndex(0);
      setShowReview(false);
    } else {
      setQuizState("in-progress");
      setShowReview(false);
    }
  }, [testMode]);

  const handleSubmit = async () => {
    setEvaluatingShortAnswer(true);
    
    for (const question of readingTest) {
      if (question.type === "short-answer" && question.userAnswer) {
        await evaluateShortAnswer(
          question.id,
          question.question,
          question.correctAnswer,
          question.userAnswer,
          question.points
        );
      } else if (question.type === "proofreading") {
        await evaluateProofreadingAnswers(question);
      } else if (question.type === "cloze-summary-open" || question.type === "sentence-completion") {
        await evaluateClozeOpenAnswers(question);
      }
    }
    
    setEvaluatingShortAnswer(false);
    calculateTestScore();
    setQuizState("completed");
    setShowReview(true);
    // Log test completion for leaderboard
    const { id: sessionId, testScore } = useReadingStore.getState();
    logActivity("test_complete", { sessionId: sessionId || undefined, score: testScore });
  };

  const handleReset = () => {
    useReadingStore.getState().setTestCompleted(false);
    useReadingStore.getState().setTestScore(0);
    useReadingStore.getState().setTestPoints(0, 0);
    useReadingStore.getState().readingTest.forEach((q) => {
      useReadingStore.getState().setUserAnswer(q.id, "");
      if (q.type === "short-answer") {
        useReadingStore.getState().setQuestionEarnedPoints(q.id, 0);
      }
    });
    setQuizState("idle");
    setShowReview(false);
    setCurrentQuestionIndex(0);
    setRetryMissedIds(new Set());
  };

  // Staff-only: delete the generated test and return to the question-type
  // setup screen. setReadingTest([]) also resets testCompleted/testScore/
  // testEarnedPoints/testTotalPoints and syncs the cleared fields to the
  // history store and the API (PUT /api/sessions/[id]), so the deletion
  // survives a session switch and reload. The custom question counts are
  // kept so the steppers reflect the mix the teacher wants to adjust.
  const handleDeleteTest = () => {
    useReadingStore.getState().setReadingTest([]);
    setQuizState("idle");
    setShowReview(false);
    setCurrentQuestionIndex(0);
    setRetryMissedIds(new Set());
    setShowDeleteConfirm(false);
  };

  const handleRetryMissed = () => {
    const missedIds = new Set(missedQuestions.map(q => q.id));
    missedQuestions.forEach((q) => {
      useReadingStore.getState().setUserAnswer(q.id, "");
      if (q.type === "short-answer") {
        useReadingStore.getState().setQuestionEarnedPoints(q.id, 0);
      }
    });
    useReadingStore.getState().setTestCompleted(false);
    useReadingStore.getState().setTestScore(0);
    useReadingStore.getState().setTestPoints(0, 0);
    setRetryMissedIds(missedIds);
    setQuizState("in-progress");
    setShowReview(false);
    setCurrentQuestionIndex(0);
  };

  const questionsToDisplay = useMemo(() => {
    if (retryMissedIds.size > 0) {
      return readingTest.filter(q => retryMissedIds.has(q.id));
    }
    return readingTest;
  }, [readingTest, retryMissedIds]);

  const goToNext = () => {
    if (currentQuestionIndex < questionsToDisplay.length - 1) {
      setCurrentQuestionIndex((prev) => prev + 1);
    }
  };

  const goToPrevious = () => {
    if (currentQuestionIndex > 0) {
      setCurrentQuestionIndex((prev) => prev - 1);
    }
  };

  const missedQuestions = useMemo(() => {
    return readingTest.filter((q) => !scoreQuestion(q).correct);
  }, [readingTest]);

  const skillStats = useMemo(() => {
    const stats: Record<string, { earned: number; total: number; correct: number; count: number }> = {};
    readingTest.forEach((q) => {
      const skill = q.skillTested;
      if (!stats[skill]) {
        stats[skill] = { earned: 0, total: 0, correct: 0, count: 0 };
      }
      const score = scoreQuestion(q);
      stats[skill].total += score.total;
      stats[skill].count += 1;
      stats[skill].earned += score.earned;
      if (score.correct) stats[skill].correct += 1;
    });
    return stats;
  }, [readingTest]);

  const missedSkills = useMemo(() => {
    const skills: ReadingTestSkill[] = [];
    Object.entries(skillStats).forEach(([skill, stats]) => {
      const percentage = stats.total > 0 ? (stats.earned / stats.total) * 100 : 0;
      if (percentage < 100) {
        skills.push(skill as ReadingTestSkill);
      }
    });
    return skills;
  }, [skillStats]);

  // The actual skill set targeted practice will drill: today's misses plus
  // the learner's chronic weak area from the cross-session profile (appended
  // if not already present). This is what the AI prompt receives.
  const mergedSkills = useMemo(() => {
    const skills: ReadingTestSkill[] = [...missedSkills];
    if (historicalWeakestSkill && !skills.includes(historicalWeakestSkill)) {
      skills.push(historicalWeakestSkill);
    }
    return skills;
  }, [missedSkills, historicalWeakestSkill]);

  // The subset that came from the profile (not from today's test) — used to
  // highlight them distinctly in the UI so learners know why a skill they
  // aced today is still being practiced.
  const historicalOnlySkills = useMemo(() => {
    if (!historicalWeakestSkill) return [];
    return missedSkills.includes(historicalWeakestSkill) ? [] : [historicalWeakestSkill];
  }, [missedSkills, historicalWeakestSkill]);

  const handleTargetedPractice = async () => {
    if (mergedSkills.length === 0) return;
    
    setRetryMissedIds(new Set());
    setCurrentQuestionIndex(0);
    setShowReview(false);
    
    const questions = await generateTargetedPractice(mergedSkills);
    
    if (questions && questions.length > 0) {
      setQuizState("in-progress");
    }
  };

  const getScoreColor = (score: number) => {
    if (score >= 80) return "text-green-600 dark:text-green-400";
    if (score >= 60) return "text-yellow-600 dark:text-yellow-400";
    return "text-red-600 dark:text-red-400";
  };

  const downloadWord = useCallback(async (includeAnswers: boolean = false) => {
    if (!readingTest.length) return;

    const title = docTitle || extractedText.split(/\n/).find((l) => l.trim()) || "Reading Test";
    const generatedAt = formatDateTime(new Date());

    const children: (Paragraph | Table)[] = [];

    children.push(
      new Paragraph({
        text: title,
        heading: HeadingLevel.TITLE,
        alignment: AlignmentType.CENTER,
      })
    );

    children.push(
      new Paragraph({
        children: [
          new TextRun({
            text: includeAnswers
              ? `${t("reading.readingTest.answerKey")} - Generated by Mr.\uD83C\uDD96 ProReader on ${generatedAt}`
              : `${t("reading.readingTest.title")} - Generated by Mr.\uD83C\uDD96 ProReader on ${generatedAt}`,
            italics: true,
            color: "595959",
          }),
        ],
        alignment: AlignmentType.CENTER,
        spacing: { after: 400 },
      })
    );

    readingTest.forEach((question, index) => {
      const typeLabelKey = QUESTION_TYPE_LABELS[question.type] || question.type;
      const skillLabelKey = SKILL_LABELS[question.skillTested] || question.skillTested;
      const typeLabel = t(`reading.readingTest.${typeLabelKey}`);
      const skillLabel = t(`reading.readingTest.skills.${skillLabelKey}`);
      const paragraphLabel = question.paragraphRef ? t("reading.readingTest.paragraph", { num: question.paragraphRef }) : null;
      const pointsLabel = question.points > 1 ? t("reading.readingTest.pointsWorth", { count: question.points }) : null;

      children.push(
        new Paragraph({
          text: `${index + 1}. ${question.question}`,
          heading: HeadingLevel.HEADING_2,
          spacing: { before: 300, after: 100 },
        })
      );

      const metaText = [
        `[${typeLabel}]`,
        `[${skillLabel}]`,
        paragraphLabel ? `[${paragraphLabel}]` : null,
        pointsLabel ? `[${pointsLabel}]` : null,
      ].filter(Boolean).join(" ");

      children.push(
        new Paragraph({
          children: [
            new TextRun({ text: metaText, color: "666666", size: 20 }),
          ],
          spacing: { after: 100 },
        })
      );

      if ((question.type === "multiple-choice" || question.type === "inference" || question.type === "vocab-context" || question.type === "referencing") && question.options) {
        const normalizedCorrectAnswer = question.correctAnswer.toUpperCase().trim();
        question.options.forEach((option, _optIndex) => {
          const isCorrect = option.charAt(0).toUpperCase() === normalizedCorrectAnswer.charAt(0);
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `   ◯ ${option}`,
                  bold: isCorrect && includeAnswers,
                  color: isCorrect && includeAnswers ? "22C55E" : "000000",
                }),
              ],
              spacing: { after: 50 },
            })
          );
        });
      }

      if (question.type === "true-false-not-given") {
        // Same normalization as scoreQuestion: the AI returns "Not Given" with
        // a space, the option value is hyphenated — collapse whitespace and
        // hyphens so every T/F/NG answer highlights green, not just True/False.
        const normalizedCorrectAnswer = question.correctAnswer.toLowerCase().trim().replace(/[-\s]+/g, "-");
        TF_NG_OPTIONS.forEach((opt) => {
          const isCorrect = opt.value === normalizedCorrectAnswer;
          children.push(
            new Paragraph({
              children: [
                new TextRun({
                  text: `   ◯ ${t(opt.labelKey)}`,
                  bold: isCorrect && includeAnswers,
                  color: isCorrect && includeAnswers ? "22C55E" : "000000",
                }),
              ],
              spacing: { after: 50 },
            })
          );
        });
      }

      const multipartBlock = isMultiPartType(question.type)
        ? buildMultiPartBlock(question, includeAnswers)
        : null;

      if (isMultiPartType(question.type)) {
        if (multipartBlock) {
          children.push(...multipartBlock);
        } else {
          describeStructureLines(question).forEach((line) => {
            children.push(
              new Paragraph({
                children: [new TextRun({ text: `   ${line}` })],
                spacing: { after: 80 },
              })
            );
          });
        }
      }

      if (question.type === "short-answer") {
        children.push(
          new Paragraph({
            children: [
              new TextRun({ text: `   ${t("reading.readingTest.shortAnswerPlaceholder")}`, italics: true, color: "888888" }),
            ],
            spacing: { after: 100 },
          })
        );
      }

      if (includeAnswers) {
        if (question.type === "short-answer") {
          children.push(
            new Paragraph({
              children: [
                new TextRun({ text: `${t("reading.readingTest.suggestedAnswer")}: `, bold: true }),
                new TextRun({ text: question.correctAnswer }),
              ],
              spacing: { before: 100, after: 100 },
            })
          );
        } else if (multipartBlock) {
          // Multi-part with structure: every answer is already shown inline
          // in the block above (green bold) — nothing more to add.
        } else if (isMultiPartType(question.type)) {
          // Legacy structure-less questions: their answers are not rendered
          // inline anywhere, so keep the flat answer list for them.
          describeAnswerLines(question).forEach((line, i) => {
            children.push(
              new Paragraph({
                children: [
                  ...(i === 0 ? [new TextRun({ text: `${t("reading.readingTest.suggestedAnswer")}: `, bold: true })] : []),
                  new TextRun({ text: line, color: "22C55E" }),
                ],
                spacing: { before: i === 0 ? 100 : 0, after: 40 },
              })
            );
          });
        } else {
          children.push(
            new Paragraph({
              children: [
                new TextRun({ text: `${t("reading.readingTest.suggestedAnswer")}: `, bold: true }),
                new TextRun({ text: question.correctAnswer, color: "22C55E" }),
              ],
              spacing: { before: 100, after: 100 },
            })
          );
        }

        if (question.explanation) {
          children.push(
            new Paragraph({
              children: [
                new TextRun({ text: `${t("reading.readingTest.explanation")}: `, bold: true }),
                new TextRun({ text: question.explanation }),
              ],
              spacing: { after: 200 },
            })
          );
        }
      }
    });

    try {
      const doc = new Document({
        sections: [
          {
            properties: {
              page: {
                margin: {
                  top: convertInchesToTwip(1),
                  bottom: convertInchesToTwip(1),
                  left: convertInchesToTwip(1.1),
                  right: convertInchesToTwip(1.1),
                },
                size: { orientation: PageOrientation.PORTRAIT },
              },
            },
            children,
          },
        ],
      });

      const blob = await Packer.toBlob(doc);
      const safeFileName = title
        .replace(/[\\/:*?"<>|]/g, "")
        .replace(/\s+/g, " ")
        .trim()
        .slice(0, 80);
      const fileSuffix = includeAnswers ? " - Reading Test Answer Key.docx" : " - Reading Test.docx";
      saveAs(blob, `${safeFileName}${fileSuffix}`);
    } catch (error) {
      console.error("Failed to generate Word document:", error);
    }
  }, [readingTest, extractedText, docTitle, t]);

  const renderQuestion = (question: ReadingTestQuestion, index: number, showResult: boolean = false) => {
    const questionScore = scoreQuestion(question);
    const isCorrect = questionScore.correct;
    const isPartial = !isCorrect && (question.type === "short-answer" || isMultiPartType(question.type));

    const typeLabelKey = QUESTION_TYPE_LABELS[question.type] || question.type;
    const skillLabelKey = SKILL_LABELS[question.skillTested] || question.skillTested;

    return (
      <div
        key={question.id}
        className={cn(
          "p-4 border rounded-lg",
          showResult && !isPartial && (isCorrect ? "border-green-500 bg-green-50 dark:bg-green-950" : "border-red-500 bg-red-50 dark:bg-red-950"),
          showResult && isPartial && (isCorrect ? "border-green-500 bg-green-50 dark:bg-green-950" : "border-yellow-500 bg-yellow-50 dark:bg-yellow-950")
        )}
      >
        <div className="flex items-start gap-3 mb-3">
          <span className="font-bold text-primary">{index + 1}.</span>
          <div className="flex-1">
            <div className="flex flex-wrap gap-2 mb-1">
              <span className="text-xs text-muted-foreground px-2 py-0.5 bg-muted rounded">
                {t(`reading.readingTest.${typeLabelKey}`)}
              </span>
              <span className="text-xs text-muted-foreground px-2 py-0.5 bg-muted rounded">
                {t(`reading.readingTest.skills.${skillLabelKey}`)}
              </span>
              {question.paragraphRef && (
                <span className="text-xs text-muted-foreground px-2 py-0.5 bg-muted rounded">
                  {t("reading.readingTest.paragraph", { num: question.paragraphRef })}
                </span>
              )}
              {question.points > 1 && (
                <span className="inline-flex items-center gap-1 text-xs font-medium px-2 py-0.5 bg-amber-100 text-amber-700 rounded dark:bg-amber-900/40 dark:text-amber-300">
                  <Coins className="h-3 w-3" />
                  {t("reading.readingTest.pointsWorth", { count: question.points })}
                </span>
              )}
            </div>
            <p className="font-medium">{question.question}</p>
            {testShowChinese && question.questionZh && (
              <p className="text-sm text-muted-foreground mt-1">{question.questionZh}</p>
            )}
          </div>
          {showResult && (
            question.type === "short-answer" || isMultiPartType(question.type) ? (
              <div className="text-right">
                {isCorrect ? (
                  <CheckCircle className="h-5 w-5 text-green-600" />
                ) : (
                  <span className={cn("text-sm font-medium", getScoreColor(questionScore.total > 0 ? Math.round((questionScore.earned / questionScore.total) * 100) : 0))}>
                    {questionScore.earned}/{questionScore.total}
                  </span>
                )}
              </div>
            ) : (
              isCorrect ? (
                <CheckCircle className="h-5 w-5 text-green-600" />
              ) : (
                <XCircle className="h-5 w-5 text-red-600" />
              )
            )
          )}
        </div>

        {(question.type === "multiple-choice" || question.type === "inference" || question.type === "vocab-context" || question.type === "referencing") && question.options && (
          <RadioGroup
            value={question.userAnswer || ""}
            onValueChange={(value) => handleAnswerChange(question.id, value)}
            disabled={showResult}
            className="space-y-2 ml-6"
          >
            {question.options.map((option, optIndex) => (
              <div
                key={optIndex}
                className={cn(
                  "flex items-start space-x-2",
                  showResult && option.charAt(0) === question.correctAnswer && "text-green-600 font-medium"
                )}
              >
                <RadioGroupItem value={option.charAt(0)} id={`${question.id}-${optIndex}`} />
                <div className="flex-1">
                  <Label htmlFor={`${question.id}-${optIndex}`}>{option}</Label>
                  {testShowChinese && question.optionsZh?.[optIndex] && (
                    <p className="text-xs text-muted-foreground">{question.optionsZh[optIndex]}</p>
                  )}
                </div>
              </div>
            ))}
          </RadioGroup>
        )}

        {question.type === "true-false-not-given" && (
          <RadioGroup
            value={question.userAnswer || ""}
            onValueChange={(value) => handleAnswerChange(question.id, value)}
            disabled={showResult}
            className="space-y-2 ml-6"
          >
            {TF_NG_OPTIONS.map((opt) => {
              // Same normalization as scoreQuestion: the AI answers "Not Given"
              // with a space, the stored value is hyphenated.
              const isCorrect = showResult && opt.value === question.correctAnswer.toLowerCase().trim().replace(/[-\s]+/g, "-");
              return (
                <div
                  key={opt.value}
                  className={cn("flex items-center space-x-2", isCorrect && "text-green-600 font-medium")}
                >
                  <RadioGroupItem value={opt.value} id={`${question.id}-${opt.value}`} />
                  <Label htmlFor={`${question.id}-${opt.value}`}>{t(opt.labelKey)}</Label>
                </div>
              );
            })}
          </RadioGroup>
        )}

        {isMultiPartType(question.type) && (
          <MultiPartQuestion
            question={question}
            showResult={showResult}
            onChange={(answer) => handleAnswerChange(question.id, answer)}
          />
        )}

        {question.type === "short-answer" && (
          <div className="ml-6">
            <Input
              value={question.userAnswer || ""}
              onChange={(e) => handleAnswerChange(question.id, e.target.value)}
              placeholder={t("reading.readingTest.shortAnswerPlaceholder")}
              disabled={showResult}
              className="mt-2"
            />
            {showResult && question.correctAnswer && (
              <p className="text-sm text-muted-foreground mt-2">
                <strong>{t("reading.readingTest.suggestedAnswer")}:</strong> {question.correctAnswer}
              </p>
            )}
          </div>
        )}

        {showResult && question.explanation && (
          <div className="mt-3 p-3 bg-muted rounded text-sm">
            <strong>{t("reading.readingTest.explanation")}:</strong> {question.explanation}
            {testShowChinese && question.explanationZh && (
              <p className="mt-1 text-muted-foreground">{question.explanationZh}</p>
            )}
          </div>
        )}
      </div>
    );
  };

  if (!extractedText) {
    return null;
  }

  if (!readingTest.length) {
    return (
      <section className="p-4 border rounded-md mt-4">
        <div className="flex items-center justify-between border-b pb-4 mb-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            {t("reading.readingTest.title")}
            <ReadingTestGuide />
          </h3>
          <Button
            onClick={() => generateReadingTest(questionCounts)}
            disabled={isGenerating || !isTotalValid}
            size="sm"
          >
            {isGenerating ? (
              <>
                <LoaderCircle className="h-4 w-4 animate-spin" />
                <span>{t("reading.readingTest.generating")}</span>
              </>
            ) : (
              <>
                <ClipboardCheck className="h-4 w-4" />
                <span>{t("reading.readingTest.generate")}</span>
              </>
            )}
          </Button>
        </div>
        <div className="space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <p className="text-sm font-medium">{t("reading.readingTest.setupTitle")}</p>
                <p className="text-xs text-muted-foreground">{t("reading.readingTest.setupDesc")}</p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 text-xs"
                onClick={resetQuestionCounts}
              >
                <RotateCcw className="h-3 w-3 mr-1" />
                {t("reading.readingTest.resetPreset")}
              </Button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {QUESTION_TYPE_ORDER.map((type) => (
                <div
                  key={type}
                  className="flex items-center justify-between gap-2 rounded-md border px-3 py-2"
                >
                  <Label className="text-sm font-medium cursor-default">
                    {t(`reading.readingTest.${QUESTION_TYPE_LABELS[type]}`)}
                  </Label>
                  <NumberStepper
                    value={questionCounts[type]}
                    onChange={(v) => updateQuestionCount(type, v)}
                    min={0}
                    max={Math.min(MAX_PER_TYPE, questionCounts[type] + (MAX_TOTAL_QUESTIONS - totalQuestionCount))}
                    disabled={isGenerating}
                    aria-label={t(`reading.readingTest.${QUESTION_TYPE_LABELS[type]}`)}
                  />
                </div>
              ))}
            </div>
          </div>
          <div
            className={cn(
              "flex items-center justify-between rounded-md border px-3 py-2 text-sm",
              isTotalValid
                ? "border-muted bg-muted/30"
                : "border-destructive/40 bg-destructive/5",
            )}
          >
            <span className="font-medium">{t("reading.readingTest.totalQuestions")}</span>
            <span className={cn("font-semibold tabular-nums", isTotalValid ? "text-foreground" : "text-destructive")}>
              {totalQuestionCount} / {MIN_TOTAL_QUESTIONS}–{MAX_TOTAL_QUESTIONS}
            </span>
          </div>
          {!isTotalValid && (
            <p className="text-xs text-destructive">
              {t("reading.readingTest.totalRangeError", { min: MIN_TOTAL_QUESTIONS, max: MAX_TOTAL_QUESTIONS })}
            </p>
          )}
          <div className="text-center py-2 text-muted-foreground">
            <ClipboardCheck className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>{t("reading.readingTest.emptyTip")}</p>
          </div>
        </div>
      </section>
    );
  }

  if (quizState === "idle") {
    return (
      <section className="p-4 border rounded-md mt-4">
        <div className="flex items-center justify-between border-b pb-4 mb-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            {t("reading.readingTest.title")}
            <ReadingTestGuide />
          </h3>
          <div className="flex items-center gap-2">
            {canDeleteTest && (
              <Button
                variant="outline"
                size="sm"
                className="border-destructive/40 text-destructive hover:bg-destructive/10 hover:text-destructive"
                onClick={() => setShowDeleteConfirm(true)}
                disabled={isGenerating}
              >
                <Trash2 className="h-4 w-4" />
                <span className="hidden sm:inline">{t("reading.readingTest.deleteTest")}</span>
              </Button>
            )}
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <FileDown className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("reading.readingTest.downloadWord")}</span>
                  <ChevronDown className="h-3 w-3 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => downloadWord(false)}>
                  {t("reading.readingTest.downloadBlank")}
                </DropdownMenuItem>
                {(testCompleted || isTeacherOrAbove) && (
                  <DropdownMenuItem onClick={() => downloadWord(true)}>
                    {t("reading.readingTest.downloadWithAnswers")}
                  </DropdownMenuItem>
                )}
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <div className="space-y-6 py-4">
          <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <ListChecks className="h-4 w-4" />
                <p className="font-medium">{t("reading.readingTest.questionByQuestion")}</p>
              </div>
              <p className="text-sm text-muted-foreground">{t("reading.readingTest.modeDesc")}</p>
            </div>
            <Switch
              checked={testMode === "question-by-question"}
              onCheckedChange={(checked: boolean) => setTestMode(checked ? "question-by-question" : "all-at-once")}
            />
          </div>

          <div className="flex items-center justify-between p-4 bg-muted rounded-lg">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <Languages className="h-4 w-4" />
                <p className="font-medium">{t("reading.readingTest.showChinese")}</p>
              </div>
              <p className="text-sm text-muted-foreground">{t("reading.readingTest.chineseDesc")}</p>
            </div>
            <Switch
              checked={testShowChinese}
              onCheckedChange={setTestShowChinese}
            />
          </div>

          <div className="text-center">
            {testCompleted ? (
              <>
                <div className="flex flex-col gap-3 items-center">
                  <div className="flex flex-col items-center gap-2">
                    <p className="text-muted-foreground">
                      {t("reading.readingTest.completedTip")}
                    </p>
                    <Button onClick={() => generateReadingTest(questionCounts)} disabled={isGenerating} size="lg">
                      {isGenerating ? (
                        <>
                          <LoaderCircle className="h-5 w-5 mr-2 animate-spin" />
                          {t("reading.readingTest.generating")}
                        </>
                      ) : (
                        <>
                          <ClipboardCheck className="h-5 w-5 mr-2" />
                          {t("reading.readingTest.generateNew")}
                        </>
                      )}
                    </Button>
                  </div>
                  {mergedSkills.length > 0 && (
                    <div className="flex flex-col items-center gap-2">
                      <p className="text-muted-foreground text-center">
                        {historicalOnlySkills.length > 0
                          ? t("reading.readingTest.practiceSkillsDescWithHistory", {
                              skill: t(`reading.readingTest.skills.${SKILL_LABELS[historicalOnlySkills[0]]}`),
                            })
                          : t("reading.readingTest.practiceSkillsDesc")}
                      </p>
                      <div className="flex flex-wrap gap-1.5 justify-center max-w-md">
                        {mergedSkills.map((skill) => {
                          const isHistorical = historicalOnlySkills.includes(skill);
                          return (
                            <span
                              key={skill}
                              className={cn(
                                "inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-xs",
                                isHistorical
                                  ? "bg-teal-100 text-teal-700 dark:bg-teal-900/40 dark:text-teal-300"
                                  : "bg-muted text-muted-foreground"
                              )}
                            >
                              {t(`reading.readingTest.skills.${SKILL_LABELS[skill]}`)}
                              {isHistorical && (
                                <span className="text-[10px] uppercase tracking-wide opacity-75">
                                  {t("reading.readingTest.fromHistory")}
                                </span>
                              )}
                            </span>
                          );
                        })}
                      </div>
                      <Button 
                        variant="secondary" 
                        onClick={handleTargetedPractice}
                        disabled={isGenerating}
                        size="lg"
                      >
                        {isGenerating ? (
                          <>
                            <LoaderCircle className="h-5 w-5 mr-2 animate-spin" />
                            {t("reading.readingTest.generating")}
                          </>
                        ) : (
                          <>
                            <Target className="h-5 w-5 mr-2" />
                            {t("reading.readingTest.practiceSkills", { count: mergedSkills.length })}
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                <p className="text-muted-foreground mb-4">
                  {t("reading.readingTest.questionsAvailable", { count: readingTest.length })}
                </p>
                <Button onClick={startTest} size="lg">
                  <ClipboardCheck className="h-5 w-5 mr-2" />
                  {t("reading.readingTest.startTest")}
                </Button>
              </>
            )}
            {testCompleted && testScore > 0 && (
              <div className="flex justify-center mt-6">
                <div className="inline-flex items-center gap-2 px-4 py-2 bg-primary/10 rounded-full">
                  <Trophy className="h-4 w-4 text-yellow-500" />
                  <span className="text-sm font-medium">{t("reading.readingTest.lastScore")}</span>
                  <span className={cn("text-lg font-bold", getScoreColor(testScore))}>
                    {testScore}%
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>
        <Dialog open={showDeleteConfirm} onOpenChange={setShowDeleteConfirm}>
          <DialogContent className="max-w-sm">
            <DialogHeader>
              <DialogTitle>{t("reading.readingTest.confirmDeleteTitle")}</DialogTitle>
              <DialogDescription>
                {t("reading.readingTest.confirmDeleteDesc")}
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <Button variant="outline" onClick={() => setShowDeleteConfirm(false)}>
                {t("reading.adaptedText.cancel")}
              </Button>
              <Button variant="destructive" onClick={handleDeleteTest}>
                {t("reading.readingTest.confirmDeleteAction")}
              </Button>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </section>
    );
  }

  if (quizState === "completed") {
    return (
      <section className="p-4 border rounded-md mt-4">
        <div className="flex items-center justify-between border-b pb-4 mb-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            {t("reading.readingTest.title")}
            <ReadingTestGuide />
          </h3>
          <div className="flex gap-2">
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="outline" size="sm">
                  <FileDown className="h-4 w-4" />
                  <span className="hidden sm:inline">{t("reading.readingTest.downloadWord")}</span>
                  <ChevronDown className="h-3 w-3 ml-1" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onClick={() => downloadWord(false)}>
                  {t("reading.readingTest.downloadBlank")}
                </DropdownMenuItem>
                <DropdownMenuItem onClick={() => downloadWord(true)}>
                  {t("reading.readingTest.downloadWithAnswers")}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
            <Button
              onClick={handleReset}
              variant="secondary"
              size="sm"
            >
              <RotateCcw className="h-4 w-4" />
              <span>{t("reading.readingTest.retry")}</span>
            </Button>
          </div>
        </div>

        <div className="space-y-6">
          <TestResultScreen
            score={testScore}
            scoreMessage={
              testScore >= 80
                ? t("reading.readingTest.excellent")
                : testScore >= 60 ? t("reading.readingTest.good") : t("reading.readingTest.keepPracticing")
            }
            earnedPoints={testEarnedPoints}
            totalPoints={testTotalPoints}
          />

          <div className="p-4 bg-muted rounded-lg">
            <div className="flex items-center gap-2 mb-3">
              <BarChart3 className="h-4 w-4" />
              <h4 className="font-medium">{t("reading.readingTest.skillBreakdown")}</h4>
            </div>
            <div className="space-y-3">
              {Object.entries(skillStats).map(([skill, stats]) => (
                <div key={skill}>
                  <div className="flex justify-between text-sm mb-1">
                    <span>{t(`reading.readingTest.skills.${SKILL_LABELS[skill as ReadingTestSkill]}`)}</span>
                    <span className={cn(
                      "font-medium",
                      getScoreColor(Math.round((stats.earned / stats.total) * 100))
                    )}>
                      {t("reading.readingTest.skillPointsFormat", { earned: stats.earned, total: stats.total, count: stats.count })}
                      {" "}({Math.round((stats.earned / stats.total) * 100)}%)
                    </span>
                  </div>
                  <Progress value={(stats.earned / stats.total) * 100} className="h-2" />
                </div>
              ))}
            </div>
          </div>

          <div className="flex gap-2 justify-center flex-wrap">
            <Button variant="outline" onClick={() => setShowReview(!showReview)}>
              <Eye className="h-4 w-4 mr-2" />
              {showReview ? t("reading.readingTest.hideReview") : t("reading.readingTest.reviewAnswers")}
            </Button>
            {mergedSkills.length > 0 && (
              <Button 
                variant="secondary" 
                onClick={handleTargetedPractice}
                disabled={isGenerating}
                title={
                  historicalOnlySkills.length > 0
                    ? t("reading.readingTest.practiceSkillsDescWithHistory", {
                        skill: t(`reading.readingTest.skills.${SKILL_LABELS[historicalOnlySkills[0]]}`),
                      })
                    : t("reading.readingTest.practiceSkillsDesc")
                }
              >
                {isGenerating ? (
                  <>
                    <LoaderCircle className="h-4 w-4 mr-2 animate-spin" />
                    {t("reading.readingTest.generating")}
                  </>
                ) : (
                  <>
                    <Target className="h-4 w-4 mr-2" />
                    {t("reading.readingTest.practiceSkills", { count: mergedSkills.length })}
                  </>
                )}
              </Button>
            )}
            {missedQuestions.length > 0 && (
              <Button variant="secondary" onClick={handleRetryMissed}>
                <RotateCcw className="h-4 w-4 mr-2" />
                {t("reading.readingTest.retryMissed", { count: missedQuestions.length })}
              </Button>
            )}
          </div>

          {showReview && (
            <div className="space-y-4 mt-6">
              {readingTest.map((question, index) => renderQuestion(question, index, true))}
            </div>
          )}
        </div>
      </section>
    );
  }

  if (testMode === "question-by-question" && quizState === "in-progress") {
    const currentQuestion = questionsToDisplay[currentQuestionIndex];
    const allAnswered = questionsToDisplay.every(isQuestionAnswered);

    return (
      <section className="p-4 border rounded-md mt-4">
        <div className="flex items-center justify-between border-b pb-4 mb-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            {t("reading.readingTest.title")}
            <ReadingTestGuide />
          </h3>
          <div className="flex items-center gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTestShowChinese(!testShowChinese)}
            >
              <Languages className="h-4 w-4" />
            </Button>
          </div>
        </div>

        <div className="space-y-4 py-4">
          <div className="space-y-2">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>
                {t("reading.readingTest.question")} {currentQuestionIndex + 1}{" "}
                {t("reading.readingTest.of")} {questionsToDisplay.length}
              </span>
              <span>
                {t("reading.readingTest.pressKey")} →/←
              </span>
            </div>
            <Progress value={((currentQuestionIndex + 1) / questionsToDisplay.length) * 100} className="h-2" />
          </div>

          {currentQuestion && renderQuestion(currentQuestion, currentQuestionIndex, false)}

          <div className="flex items-center justify-between">
            <Button
              variant="outline"
              onClick={goToPrevious}
              disabled={currentQuestionIndex === 0}
            >
              <ArrowLeft className="h-4 w-4 mr-2" />
              {t("reading.readingTest.previous")}
            </Button>

            {currentQuestionIndex === questionsToDisplay.length - 1 ? (
              <Button 
                onClick={handleSubmit} 
                disabled={!allAnswered || evaluatingShortAnswer}
              >
                {evaluatingShortAnswer ? (
                  <>
                    <LoaderCircle className="h-4 w-4 animate-spin mr-2" />
                    {t("reading.readingTest.evaluating")}
                  </>
                ) : (
                  <>
                    <CheckCircle className="h-4 w-4 mr-2" />
                    {t("reading.readingTest.submit")}
                  </>
                )}
              </Button>
            ) : (
              <Button onClick={goToNext} disabled={!currentQuestion || !isQuestionAnswered(currentQuestion)}>
                {t("reading.readingTest.next")}
                <ChevronRight className="h-4 w-4 ml-2" />
              </Button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="p-4 border rounded-md mt-4">
      <div className="flex items-center justify-between border-b pb-4 mb-4">
          <h3 className="font-semibold text-lg flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            {t("reading.readingTest.title")}
            <ReadingTestGuide />
          </h3>
          <div className="flex gap-2">
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setTestShowChinese(!testShowChinese)}
            >
              <Languages className="h-4 w-4" />
            </Button>
          </div>
        </div>

      <div className="space-y-6">
        {questionsToDisplay.map((question, index) => renderQuestion(question, index, false))}

        <div className="flex justify-center pt-2">
          <Button
            onClick={handleSubmit}
            size="lg"
            disabled={evaluatingShortAnswer}
          >
            {evaluatingShortAnswer ? (
              <>
                <LoaderCircle className="h-5 w-5 mr-2 animate-spin" />
                {t("reading.readingTest.evaluating")}
              </>
            ) : (
              <>
                <CheckCircle className="h-5 w-5 mr-2" />
                {t("reading.readingTest.submit")}
              </>
            )}
          </Button>
        </div>
      </div>
    </section>
  );
}

export default ReadingTest;
