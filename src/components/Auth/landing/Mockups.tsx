"use client";

import { Suspense, useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { motion, AnimatePresence, useInView, useReducedMotion } from "motion/react";
import { Kalam } from "next/font/google";
import {
  Upload,
  Brain,
  Image as ImageIcon,
  Volume2,
  BarChart3,
  FileDown,
  Sparkles,
  Target,
  Timer,
  ThumbsUp,
  BookOpen,
  BookText,
  Gamepad2,
  Bot,
  User,
  Send,
  ImagePlus,
  Lightbulb,
  MessageSquareQuote,
  ArrowLeft,
  ArrowDown,
  ArrowUp,
  ChevronRight,
  ChevronLeft,
  ChevronUp,
  ChevronDown,
  Trophy,
  CalendarRange,
  Infinity as InfinityIcon,
  School,
  Lock,
  Camera,
  Check,
  CheckCircle2,
  BadgeCheck,
  Calendar,
  CalendarDays,
  Users,
  TrendingUp,
  Download,
  Award,
  TriangleAlert,
  BookOpenCheck,
  ClipboardList,
  ClipboardCheck,
  Combine,
  Shuffle,
  SpellCheck,
  Swords,
  GraduationCap,
  BookMarked,
  Clock,
  HelpCircle,
  Keyboard,
  Table as TableIcon,
  ListPlus,
  History,
  Layers,
  Printer,
  Library,
  Search,
  Globe,
  Building2,
  RotateCcw,
  Crown,
  Eye,
  Languages,
  Medal,
  Network,
  FileCheck,
  ChevronsUpDown,
  Flame,
  Coins,
  Stethoscope,
  XCircle,
  Highlighter,
  Pencil,
  Plus,
  X,
  Gauge,
  FileText,
  FileEdit,
  FileMinus,
  EyeOff,
  ArrowRight,
  RefreshCw,
  ZoomIn,
  ZoomOut,
  PenLine,
  MoreHorizontal,
  MousePointer2,
  CircleAlert,
  Activity,
  Archive,
  ArchiveRestore,
  Trash2,
  Bookmark,
  AlarmClock,
  Wand2,
} from "lucide-react";
import {
  USEFUL_LANGUAGE_CATEGORIES,
  USEFUL_LANGUAGE_STYLES,
  type UsefulLanguageCategory,
} from "@/constants/languageCheck";
import RouletteLiveDemo from "./RouletteLiveDemo";
import BattleLiveDemo from "./BattleLiveDemo";
import SpellingMixedLiveDemo from "./SpellingMixedLiveDemo";

/* Handwriting face for the essay beats (capture + marking). Declared here
   rather than in layout.tsx so only the landing route downloads it. */
const handwriting = Kalam({
  subsets: ["latin"],
  weight: ["400", "700"],
  variable: "--font-handwriting",
  display: "swap",
});

/* Hero mockup states: photograph a reading passage or handwritten essay,
   then inspect the live lesson or examiner-style marking. Controlled by the
   visitor — no passive slideshow. */
type HeroMode = "reading" | "writing";
type HeroView = "capture" | "result";

/* ───────────────────────────────────────────────────────────────
   Shared tactile frame — a crisp labelled card rather than generic
   browser chrome, styled with the Tactile Ink & Play tokens.
───────────────────────────────────────────────────────────────── */
function MockupFrame({
  label,
  children,
  className = "",
  frameRef,
}: {
  label: string;
  children: React.ReactNode;
  className?: string;
  frameRef?: React.Ref<HTMLDivElement>;
}) {
  return (
    <div
      ref={frameRef}
      className={`relative overflow-hidden rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] shadow-[5px_5px_0_0_var(--lp-shadow)] ${className}`}
    >
      <div className="flex items-center gap-2.5 border-b-2 border-[var(--lp-stroke)] bg-[var(--lp-paper-2)] px-4 py-2.5">
        <span className="h-2.5 w-2.5 shrink-0 rounded-[3px] bg-[var(--lp-cta)]" aria-hidden="true" />
        <span className="truncate text-xs font-bold text-[var(--lp-ink)]">
          {label}
        </span>
      </div>
      <div className="p-4 sm:p-6">{children}</div>
    </div>
  );
}

/* Visibility badge — mirrors the real TextRepository VisibilityBadge (public/school/class) */
function RepoVisBadge({
  visibility,
  label,
}: {
  visibility: "public" | "school" | "class";
  label: string;
}) {
  if (visibility === "public") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-accent)]/40 bg-[var(--lp-accent)]/5 px-2 py-0.5 text-[9px] font-medium text-[var(--lp-accent)]">
        <Globe className="h-2.5 w-2.5" />
        {label}
      </span>
    );
  }
  if (visibility === "school") {
    return (
      <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] px-2 py-0.5 text-[9px] font-medium text-[var(--lp-ink-soft)]">
        <Building2 className="h-2.5 w-2.5" />
        {label}
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2 py-0.5 text-[9px] font-medium text-[var(--lp-ink-soft)]">
      <Users className="h-2.5 w-2.5" />
      {label}
    </span>
  );
}

/* ── 1b. HERO — capture any text: photograph a printed page or a handwritten
   essay → live passage with glossary, or examiner marking + HKDSE scores ── */
export function CaptureComprehendMockup({
  mode = "reading",
  view = "result",
  label = "Mr.🆖 ProReader",
}: {
  mode?: HeroMode;
  view?: HeroView;
  label?: string;
}) {
  const reduceMotion = useReducedMotion();
  const phase = `${mode}-${view}` as const;
  const transition = { duration: reduceMotion ? 0 : 0.22, ease: "easeOut" as const };

  return (
    <MockupFrame label={label}>
      <div className={`${handwriting.variable}`} aria-live="polite">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={phase}
            className="flex min-h-[24rem] flex-col justify-center"
            initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.14 } }}
            transition={transition}
          >
            {phase === "reading-capture" && <CaptureBeat variant="reading" />}
            {phase === "reading-result" && <ResultBeat />}
            {phase === "writing-capture" && <CaptureBeat variant="writing" />}
            {phase === "writing-result" && <MarkingBeat />}
          </motion.div>
        </AnimatePresence>
      </div>
    </MockupFrame>
  );
}

/* Camera viewfinder beat — an exam paper framed by focus brackets while an
   OCR scan line sweeps across it. Two variants: the printed Paper 1 reading
   passage, and a handwritten Paper 2 essay (handwriting font + ruled lines). */
function CaptureBeat({ variant }: { variant: "reading" | "writing" }) {
  return (
    <div className="w-full">
      <div className="mb-2.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] uppercase tracking-wider text-[var(--lp-ink-soft)]">
          <Camera className="h-3.5 w-3.5" /> Scanner
        </span>
        <span className="inline-flex items-center gap-1.5 font-mono text-[10px] text-[var(--lp-accent)]">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-[var(--lp-accent)] opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-[var(--lp-accent)]" />
          </span>
          Scanning…
        </span>
      </div>

      {/* camera viewport */}
      <div className="relative overflow-hidden rounded-xl border border-[var(--lp-rule)] bg-gradient-to-br from-[var(--lp-paper-2)] to-[var(--lp-paper)] p-4">
        {/* focus corner brackets */}
        <span className="pointer-events-none absolute left-3 top-3 h-5 w-5 rounded-tl border-l-2 border-t-2 border-[var(--lp-accent)]" />
        <span className="pointer-events-none absolute right-3 top-3 h-5 w-5 rounded-tr border-r-2 border-t-2 border-[var(--lp-accent)]" />
        <span className="pointer-events-none absolute bottom-3 left-3 h-5 w-5 rounded-bl border-b-2 border-l-2 border-[var(--lp-accent)]" />
        <span className="pointer-events-none absolute bottom-3 right-3 h-5 w-5 rounded-br border-b-2 border-r-2 border-[var(--lp-accent)]" />

        {/* the exam paper — printed (reading) or handwritten (writing) */}
        {variant === "reading" ? (
          <div
            className="relative mx-auto max-w-[260px] rounded-[3px] bg-[var(--lp-surface)] px-4 py-3 shadow-[0_8px_24px_-12px_rgba(23,22,26,0.25)]"
            style={{ transform: "rotate(-1.5deg)" }}
          >
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-[var(--lp-ink-soft)]">
              HKDSE · English Language · Paper 1
            </p>
            <div className="my-1.5 h-px bg-[var(--lp-rule)]" />
            <p className="font-display text-[12px] leading-snug text-[var(--lp-ink-soft)]">
              Deep beneath the surface, currents stir the cold darkness. Here, luminous creatures drift past one another — their soft glow the only light for miles around.
            </p>
          </div>
        ) : (
          <div
            className="relative mx-auto max-w-[260px] rounded-[3px] bg-[var(--lp-surface)] px-4 py-3 shadow-[0_8px_24px_-12px_rgba(23,22,26,0.25)]"
            style={{ transform: "rotate(1deg)" }}
          >
            <p className="font-mono text-[8px] uppercase tracking-[0.18em] text-[var(--lp-ink-soft)]">
              HKDSE · English Language · Paper 2
            </p>
            <div className="my-1.5 h-px bg-[var(--lp-rule)]" />
            {/* handwritten answer on ruled lines — the same words the marking beat scores */}
            <div
              className="rounded-sm"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(to bottom, transparent 0px, transparent 18px, var(--lp-rule) 18px, var(--lp-rule) 19px)",
              }}
            >
              <p
                className="text-[12px] leading-[19px] text-[var(--lp-ink)]"
                style={{ fontFamily: "var(--font-handwriting)" }}
              >
                Last Saturday I have joined a beach clean-up. The weather was very bad, but we still pick up three bag of rubbish.
              </p>
            </div>
          </div>
        )}

        {/* OCR scan line — one sweep per capture beat. CSS (not motion) so it
            runs on the very first mount despite AnimatePresence initial={false}. */}
        <div
          className="lp-scan-line pointer-events-none absolute left-4 right-4 h-[2px] rounded-full bg-[var(--lp-accent)] shadow-[0_0_10px_2px_var(--lp-accent)]"
          aria-hidden
        />
      </div>

      {/* shutter */}
      <div className="mt-4 flex items-center justify-center" aria-hidden>
        <div className="flex h-11 w-11 items-center justify-center rounded-full border-2 border-[var(--lp-accent)]">
          <span className="h-7 w-7 rounded-full bg-[var(--lp-accent)]" />
        </div>
      </div>
    </div>
  );
}

/* Result beat — the captured passage now live in-app, with one word
   highlighted and a glossary popover. */
function ResultBeat() {
  const [showPopover, setShowPopover] = useState(false);

  // Reveal the popover once the `lp-marker--draw` highlighter finishes drawing
  // on "luminous" (0.5s delay + 0.9s duration, defined in globals.css). Under
  // reduced motion the draw is instant, so show the popover right away.
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShowPopover(true);
      return;
    }
    const id = setTimeout(() => setShowPopover(true), 1400);
    return () => clearTimeout(id);
  }, []);

  return (
    <div className="w-full">
      {/* provenance row — ties the result back to the captured photo */}
      <div className="mb-3 flex items-center gap-1.5 text-[10px] text-[var(--lp-ink-soft)]">
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2 py-0.5 font-medium text-[var(--lp-ink)]">
          <Check className="h-3 w-3 text-[var(--lp-accent)]" /> Extracted from photo
        </span>
        <span className="ml-auto inline-flex items-center gap-1 font-mono">
          <Highlighter className="h-3 w-3" /> tap any word
        </span>
      </div>

      <p className="font-display text-lg leading-relaxed text-[var(--lp-ink)] sm:text-xl">
        Deep beneath the surface, currents stir the cold darkness. Here,{" "}
        <span className="lp-marker lp-marker--draw relative whitespace-nowrap font-semibold">
          luminous
          <span className="absolute -top-1 -right-3 h-2 w-2 rounded-full bg-[var(--lp-highlight)] ring-2 ring-[var(--lp-surface)]" />
        </span>{" "}
        creatures drift past one another — their soft glow the only light for
        miles around.
      </p>

      {/* glossary popover — mirrors the Chapter 02 Text Analysis (Original) popover.
          Always rendered to reserve its space; revealed once the highlight finishes. */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: showPopover ? 1 : 0, y: showPopover ? 0 : 8 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative mx-auto mt-5 w-[calc(100%-1rem)] max-w-[300px] rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3 shadow-lg"
      >
        {/* popover arrow pointing up */}
        <div className="absolute -top-1.5 left-10 h-3 w-3 rotate-45 border-l border-t border-[var(--lp-rule)] bg-[var(--lp-surface)]" />
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <span className="text-sm font-bold text-[var(--lp-ink)]">luminous</span>
            <span className="ml-1.5 text-[10px] text-[var(--lp-ink-soft)]">lu·mi·nous</span>
            <Volume2 className="ml-1 inline h-3 w-3 text-[var(--lp-ink-soft)]" />
          </div>
          <span className="shrink-0 rounded bg-[var(--lp-paper-2)] px-1.5 py-0.5 text-[9px] text-[var(--lp-ink-soft)]">
            adjective
          </span>
        </div>
        <div className="mt-1 text-sm font-semibold text-[var(--lp-accent)]">發光的；明亮的</div>
        <div className="text-[11px] text-[var(--lp-ink-soft)]">
          full of light; brightly glowing
        </div>
        <div className="mt-2 border-t border-[var(--lp-rule)] pt-2 text-[10px] italic text-[var(--lp-ink-soft)]">
          “The luminous jellyfish pulsed gently in the dark water.”
        </div>
      </motion.div>
    </div>
  );
}

/* Marking beat — the handwritten essay from the capture beat, now transcribed
   verbatim and marked like an examiner. Mirrors slide 06·2
   (LanguageCheckResultsMockup): ErrorSpan chips with superscript numbers, an
   open popover (category · correction · explanation), then the AI Writing
   Assessment panel (Content / Language / Organization 0–7, overall 0–21) with
   AssessmentPanel.tsx's tone palette. */
function MarkingBeat() {
  const [showScore, setShowScore] = useState(false);

  // Reveal the score panel once the marking has been read. Under reduced
  // motion the reveal is instant (same convention as ResultBeat's popover).
  useEffect(() => {
    if (typeof window !== "undefined" && window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) {
      setShowScore(true);
      return;
    }
    const id = setTimeout(() => setShowScore(true), 1800);
    return () => clearTimeout(id);
  }, []);

  /* Same tone() as LanguageCheckAssessmentMockup (≥6 emerald · ≥4 sky · ≥3 amber · else rose). */
  const tone = (score: number) =>
    score >= 6 ? "bg-emerald-500" : score >= 4 ? "bg-sky-500" : score >= 3 ? "bg-amber-500" : "bg-rose-500";
  const criteria = [
    { label: "Content", score: 6 },
    { label: "Language", score: 4 },
    { label: "Organization", score: 3 },
  ];

  return (
    <div className="w-full">
      {/* provenance row — ties the marking back to the captured essay */}
      <div className="mb-3 flex items-center gap-1.5 text-[10px] text-[var(--lp-ink-soft)]">
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2 py-0.5 font-medium text-[var(--lp-ink)]">
          <Check className="h-3 w-3 text-[var(--lp-accent)]" /> Transcribed word for word
        </span>
        <span className="ml-auto inline-flex items-center gap-1 font-mono">
          <PenLine className="h-3 w-3" /> examiner marking
        </span>
      </div>

      {/* the marked essay — same words as the capture beat, chips mirror ErrorSpan.
          The open popover is anchored above mistake ① with ~7.25rem of headroom
          (like slide 06·2) so it never covers the first line, at any width. */}
      <div className="relative pt-[7.25rem]">
        {/* open ErrorSpan popover — side="top", arrow pointing at mistake ① */}
        <div className="absolute inset-x-2 top-0 z-20 rounded-xl border bg-popover p-2.5 text-popover-foreground shadow-xl">
          <p className="text-[9px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
            Tense / time frame <span className="font-semibold text-indigo-400">(1)</span>
          </p>
          <div className="mt-1.5 rounded-lg bg-muted px-2 py-1 text-[10px]">
            <span className="font-medium text-muted-foreground">Correction:</span>{" "}
            <span className="font-semibold text-green-700 dark:text-green-400">joined</span>
          </div>
          <p className="mt-1.5 text-[10px] leading-snug">
            &ldquo;Last Saturday&rdquo; is a finished past time, so the verb takes the simple past:
            I joined. Chinese never changes the verb form.
          </p>
          {/* arrow — "Last Saturday I " is ~96px wide in the 13px handwriting
              face, so 5.75rem (minus the popover's 8px inset) lands the tip on
              the "have" chip ① */}
          <span className="absolute bottom-[-4px] left-[5.75rem] h-2 w-2 rotate-45 border-b border-r border-border bg-popover" />
        </div>

        <p
          className="text-[13px] leading-[1.9] text-[var(--lp-ink)]"
          style={{ fontFamily: "var(--font-handwriting)" }}
        >
          Last Saturday I <LcSpan cat="tense" n={1}>have</LcSpan> joined a beach clean-up. The
          weather was{" "}
          <span className="underline decoration-dotted decoration-2 decoration-amber-500 underline-offset-4">
            very bad
            <sup className="ml-0.5 text-[0.6em] font-semibold opacity-80">(2)</sup>
          </span>
          , but we still <LcSpan cat="tense" n={3}>pick</LcSpan> up three{" "}
          <LcSpan cat="plural" n={4}>bag</LcSpan> of rubbish.
        </p>
      </div>

      {/* colour legend — category chips with counts, mirroring the ResultsView
          legend (slide 06·2); "very bad" (2) is a Stronger-word-choice
          suggestion, drawn dotted */}
      <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[9px]">
        <LcLegendChip cat="tense" count={2} />
        <LcLegendChip cat="plural" count={1} />
        <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[9px] text-[var(--lp-ink)]">
          <span className="inline-block w-3 border-t-2 border-dotted border-amber-500" />
          <span>Stronger word choice</span>
          <span className="font-semibold tabular-nums text-muted-foreground">1</span>
        </span>
      </div>

      {/* AI Writing Assessment panel — mirrors AssessmentPanel.tsx: the overall
          0–21 band plus the three HKDSE criterion scores. Always rendered to
          reserve its space; revealed once the marking has been read. */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: showScore ? 1 : 0, y: showScore ? 0 : 8 }}
        transition={{ duration: 0.35, ease: "easeOut" }}
        className="relative mx-auto mt-4 w-[calc(100%-1rem)] max-w-[300px] rounded-lg border border-[var(--lp-rule)] bg-gradient-to-br from-violet-50 to-sky-50 p-3 shadow-lg dark:from-violet-950/40 dark:to-sky-950/40"
      >
        {/* panel arrow pointing up */}
        <div className="absolute -top-1.5 left-10 h-3 w-3 rotate-45 border-l border-t border-[var(--lp-rule)] bg-[var(--lp-surface)]" />
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <Award className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
            <span className="text-[11px] font-semibold text-[var(--lp-ink)]">AI Writing Assessment</span>
          </div>
          <span className="shrink-0 rounded bg-[var(--lp-paper-2)] px-1.5 py-0.5 text-[9px] text-[var(--lp-ink-soft)]">
            HKDSE · Paper 2
          </span>
        </div>
        <div className="mt-2 flex items-stretch gap-1.5">
          <div className="flex w-[3.4rem] shrink-0 flex-col items-center justify-center rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] py-1">
            <span className="text-[8px] font-medium uppercase tracking-wider text-[var(--lp-ink-soft)]">Overall</span>
            <span className="text-base font-bold tabular-nums text-[var(--lp-ink)]">
              13<span className="text-[9px] font-normal text-[var(--lp-ink-soft)]"> / 21</span>
            </span>
          </div>
          <div className="grid min-w-0 flex-1 grid-cols-3 gap-1.5">
            {criteria.map((c) => (
              <div
                key={c.label}
                className="flex flex-col items-center justify-center rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] py-1"
              >
                <span className="text-[8px] font-medium text-[var(--lp-ink-soft)]">{c.label}</span>
                <span className="text-sm font-bold tabular-nums text-[var(--lp-ink)]">
                  {c.score}
                  <span className="text-[8px] font-normal text-[var(--lp-ink-soft)]"> / 7</span>
                </span>
                <span className={`mt-0.5 h-1 w-7 rounded-full ${tone(c.score)}`} />
              </div>
            ))}
          </div>
        </div>
      </motion.div>
    </div>
  );
}

/* ── 2. ENCOUNTER — Select Text: three tabs + a "From Writing" beat ── */
type SourceTab = "upload" | "repository" | "ai" | "fromWriting";

export function UploadMockup() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const [tab, setTab] = useState<SourceTab>("upload");
  const newVocab = ["shimmering", "reluctantly", "horizon", "tide pool"];
  const repoRows = [
    {
      name: "DSE 2023 Paper 1 Part A Text 1",
      sub: "Flash Fiction Writing Tips for Short Stories",
      creator: "Ms. Chan",
      date: "Sep 12",
      visibility: "public" as const,
      visLabel: "Public",
    },
    {
      name: "DSE 2024 Paper 1 Part B2 Text 5",
      sub: "Exposing Flaws in Science and Media",
      creator: "Ms. Wong",
      date: "Sep 8",
      visibility: "public" as const,
      visLabel: "Public",
    },
    {
      name: "DSE 2026 Paper 1 Part B1 Text 2",
      sub: "Grow your YouTube channel with key tips",
      creator: "Mr. Lee",
      date: "Sep 5",
      visibility: "public" as const,
      visLabel: "Public",
    },
  ];
  const tabs: { key: SourceTab; label: string; icon: React.ReactNode }[] = [
    { key: "upload", label: "Upload Image/PDF", icon: <ImageIcon className="h-3 w-3" /> },
    { key: "repository", label: "Text Repository", icon: <Library className="h-3 w-3" /> },
    { key: "ai", label: "AI Generate", icon: <Sparkles className="h-3 w-3" /> },
  ];

  // Auto-cycle the tabs every 5s (the 4th beat shows the loaded "From
  // Writing" card). Re-runs on every `tab` change (including manual clicks),
  // so each tab gets a full 5s before advancing. Paused when the mockup is
  // scrolled out of view.
  useEffect(() => {
    if (!inView) return;
    const order: SourceTab[] = ["upload", "repository", "ai", "fromWriting"];
    const id = setTimeout(() => {
      setTab((cur) => order[(order.indexOf(cur) + 1) % order.length]);
    }, 5000);
    return () => clearTimeout(id);
  }, [tab, inView]);

  // An enhanced essay loaded from the Writing Assessment lands in the Upload
  // tab (as a card with a "From Writing" badge), so that tab stays lit
  // during the fromWriting beat.
  const activeTab: "upload" | "repository" | "ai" =
    tab === "fromWriting" ? "upload" : tab;

  return (
    <MockupFrame label="SELECT TEXT · Mr.🆖 ProReader" frameRef={ref}>
      {/* clickable tab strip — three text sources */}
      <div className="flex gap-1 border-b border-[var(--lp-rule)]">
        {tabs.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`flex items-center gap-1 border-b-2 px-2 py-1.5 text-[10px] font-medium transition-colors ${
              activeTab === t.key
                ? "-mb-px border-[var(--lp-accent)] text-[var(--lp-accent)]"
                : "border-transparent text-[var(--lp-ink-soft)] hover:text-[var(--lp-ink)]"
            }`}
          >
            {t.icon}
            {t.label}
          </button>
        ))}
      </div>

      {/* ── Upload Image/PDF tab ── */}
      {tab === "upload" && (
        <div className="mt-3 rounded-xl border-2 border-dashed border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/50 px-4 py-7 text-center">
          <div className="mx-auto flex h-10 w-10 items-center justify-center rounded-full bg-[var(--lp-accent)]/10 text-[var(--lp-accent)]">
            <Upload className="h-4.5 w-4.5" />
          </div>
          <p className="mt-2 text-sm font-semibold text-[var(--lp-ink)]">Drop an image or PDF here</p>
          <p className="text-xs text-[var(--lp-ink-soft)]">or click to select · PNG, JPG, PDF</p>
        </div>
      )}

      {/* ── From Writing beat — an enhanced essay loaded via the Writing
         Assessment's "Use as reading text" lands here as a card with a
         "From Writing" badge (mirrors ImageUpload.tsx) ── */}
      {tab === "fromWriting" && (
        <div className="mt-3">
          <div className="flex items-start gap-3 rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3">
            <div className="shrink-0 rounded-lg bg-[var(--lp-paper-2)] p-2.5">
              <FileText className="h-5 w-5 text-[var(--lp-ink-soft)]" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="truncate text-[11px] font-semibold text-[var(--lp-ink)]">
                  Plastic Pollution in Hong Kong
                </span>
                <span className="inline-flex items-center gap-0.5 rounded-md bg-amber-100 px-1.5 py-0.5 text-[9px] font-medium text-amber-700 dark:bg-amber-900/40 dark:text-amber-300">
                  <PenLine className="h-2.5 w-2.5" /> From Writing
                </span>
              </div>
              <p className="mt-1 text-[9.5px] leading-relaxed text-[var(--lp-ink-soft)]">
                Everyone knows that plastic takes hundreds of years to break down. In Hong Kong, millions of plastic bottles are thrown away every day, and most of them end up in landfills or in the sea…
              </p>
            </div>
          </div>
          <p className="mt-2 flex items-center gap-1.5 text-[9.5px] text-[var(--lp-ink-soft)]">
            <Wand2 className="h-3 w-3 shrink-0 text-amber-600 dark:text-amber-400" />
            Loaded from your essay&apos;s Enhanced Essays tab — keep going with the mind map, adapted text and more.
          </p>
        </div>
      )}

      {/* ── Text Repository tab ── */}
      {tab === "repository" && (
        <div className="mt-3">
          {/* toolbar — search + visibility filter */}
          <div className="mb-2 flex items-center gap-2">
            <div className="relative flex-1">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--lp-ink-soft)]" />
              <div className="w-full rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] py-1.5 pl-8 pr-3 text-[11px] text-[var(--lp-ink-soft)]">
                Search texts…
              </div>
            </div>
            <div className="flex shrink-0 items-center gap-1 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2.5 py-1.5 text-[11px] text-[var(--lp-ink-soft)]">
              All <ChevronDown className="h-3 w-3" />
            </div>
          </div>
          {/* table — Name · Read · Creator · Date · Visibility */}
          <div className="overflow-x-auto rounded-xl border border-[var(--lp-rule)]">
            <table className="w-full border-collapse text-left">
              <thead>
                <tr className="border-b border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/60">
                  <th className="px-3 py-1.5 align-middle font-mono text-[9px] font-medium uppercase tracking-wider text-[var(--lp-ink-soft)]">
                    <span className="flex items-center gap-1">
                      Name <ChevronsUpDown className="h-2.5 w-2.5 opacity-40" />
                    </span>
                  </th>
                  <th className="w-[1%] px-2 py-1.5"></th>
                  <th className="hidden px-3 py-1.5 align-middle font-mono text-[9px] font-medium uppercase tracking-wider text-[var(--lp-ink-soft)] sm:table-cell">
                    <span className="flex items-center gap-1">
                      Creator <ChevronsUpDown className="h-2.5 w-2.5 opacity-40" />
                    </span>
                  </th>
                  <th className="hidden px-3 py-1.5 align-middle font-mono text-[9px] font-medium uppercase tracking-wider text-[var(--lp-ink-soft)] sm:table-cell">
                    <span className="flex items-center gap-1">
                      Date <ChevronDown className="h-2.5 w-2.5" />
                    </span>
                  </th>
                  <th className="px-3 py-1.5 align-middle font-mono text-[9px] font-medium uppercase tracking-wider text-[var(--lp-ink-soft)]">
                    <span className="flex items-center gap-1">
                      Visibility <ChevronsUpDown className="h-2.5 w-2.5 opacity-40" />
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {repoRows.map((r) => (
                  <tr key={r.name} className="border-t border-[var(--lp-rule)] bg-[var(--lp-surface)]">
                    <td className="px-3 py-2 align-middle">
                      <p className="text-[11px] font-semibold leading-snug text-[var(--lp-ink)]">{r.name}</p>
                      {r.sub && (
                        <p className="mt-0.5 max-w-[180px] truncate text-[10px] text-[var(--lp-ink-soft)]" title={r.sub}>
                          {r.sub}
                        </p>
                      )}
                    </td>
                    <td className="px-2 py-2 align-middle text-right">
                      <span className="inline-flex items-center gap-1 rounded-md bg-[var(--lp-accent)] px-2 py-1 text-[10px] font-semibold text-white">
                        <BookOpen className="h-3 w-3" /> Read
                      </span>
                    </td>
                    <td className="hidden px-3 py-2 align-middle text-[10px] text-[var(--lp-ink-soft)] sm:table-cell">
                      {r.creator}
                    </td>
                    <td className="hidden whitespace-nowrap px-3 py-2 align-middle text-[10px] text-[var(--lp-ink-soft)] sm:table-cell">
                      {r.date}
                    </td>
                    <td className="px-3 py-2 align-middle">
                      <RepoVisBadge visibility={r.visibility} label={r.visLabel} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* ── AI Generate tab ── */}
      {tab === "ai" && (
        <>
          {/* AI Text Generator form card */}
          <div className="mt-3 space-y-3 rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3">
            <div className="flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-violet-500" />
              <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">AI Text Generator</span>
            </div>

            {/* Topic input */}
            <div>
              <span className="text-[9px] uppercase tracking-wide text-[var(--lp-ink-soft)]">Topic / Theme</span>
              <div className="mt-0.5 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-1.5 text-[11px] text-[var(--lp-ink)]">
                A day at the beach
              </div>
            </div>

            {/* Description */}
            <div>
              <span className="text-[9px] uppercase tracking-wide text-[var(--lp-ink-soft)]">Further Description (optional)</span>
              <div className="mt-0.5 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-1.5 text-[11px] text-[var(--lp-ink-soft)]">
                The main character is a shy 14-year-old; include a surprising ending
              </div>
            </div>

            {/* 3-col row: Text Type · Approx. Length · Level (CEFR) */}
            <div className="grid grid-cols-3 gap-2">
              <div>
                <span className="text-[9px] uppercase tracking-wide text-[var(--lp-ink-soft)]">Text Type</span>
                <div className="mt-0.5 flex items-center justify-between rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-1.5 text-[11px] text-[var(--lp-ink)]">
                  <span>Short story</span>
                  <ChevronDown className="h-3 w-3 text-[var(--lp-ink-soft)]" />
                </div>
              </div>
              <div>
                <span className="text-[9px] uppercase tracking-wide text-[var(--lp-ink-soft)]">Approx. Length</span>
                <div className="mt-0.5 flex items-center justify-between rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-1.5 text-[11px] text-[var(--lp-ink)]">
                  <span>≈ 400 words</span>
                  <ChevronDown className="h-3 w-3 text-[var(--lp-ink-soft)]" />
                </div>
              </div>
              <div>
                <span className="text-[9px] uppercase tracking-wide text-[var(--lp-ink-soft)]">Level (CEFR)</span>
                <div className="mt-0.5 flex items-center justify-between rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-1.5 text-[11px] text-[var(--lp-ink)]">
                  <span>B1</span>
                  <RotateCcw className="h-3 w-3 text-[var(--lp-ink-soft)]" />
                </div>
              </div>
            </div>

            {/* Generate button */}
            <div className="flex items-center justify-center gap-1.5 rounded-lg bg-[var(--lp-accent)] px-3 py-2 text-[11px] font-semibold text-white">
              <Sparkles className="h-3.5 w-3.5" /> Generate Reading Text
            </div>
          </div>

          {/* QC details card (the result) */}
          <div className="mt-3 space-y-2 rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 p-3">
            <div className="flex items-center gap-1.5">
              <Lightbulb className="h-3.5 w-3.5 text-[var(--lp-accent)]" />
              <span className="text-[11px] font-semibold text-[var(--lp-ink)]">Generated Text Details</span>
            </div>
            {/* badges: Words · Est. FK Grade · CEFR (color-coded) · text type */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="rounded-md bg-[var(--lp-rule)]/60 px-1.5 py-0.5 text-[9px] font-medium text-[var(--lp-ink)]">Words: 248</span>
              <span className="rounded-md bg-[var(--lp-rule)]/60 px-1.5 py-0.5 text-[9px] font-medium text-[var(--lp-ink)]">Est. FK Grade: 6.2</span>
              <span className="rounded-md bg-cyan-100 px-1.5 py-0.5 text-[9px] font-medium text-cyan-800 dark:bg-cyan-900/40 dark:text-cyan-300">CEFR B1</span>
              <span className="rounded-md border border-[var(--lp-rule)] px-1.5 py-0.5 text-[9px] text-[var(--lp-ink-soft)]">Short story</span>
            </div>
            {/* new vocabulary chips */}
            <div>
              <p className="text-[9px] text-[var(--lp-ink-soft)]">New vocabulary to learn</p>
              <div className="mt-1 flex flex-wrap gap-1">
                {newVocab.map((w) => (
                  <span key={w} className="rounded-md border border-[var(--lp-rule)] px-1.5 py-0.5 text-[9px] text-[var(--lp-ink-soft)]">
                    {w}
                  </span>
                ))}
              </div>
            </div>
            {/* regenerate one CEFR band up/down */}
            <div className="flex gap-2 pt-0.5">
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
                <ArrowDown className="h-3 w-3" /> Easier
              </span>
              <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
                <ArrowUp className="h-3 w-3" /> Harder
              </span>
            </div>
          </div>
        </>
      )}
    </MockupFrame>
  );
}

/* ── 3b. AI TUTOR — context-aware reading coach chat ── */
export function AITutorMockup() {
  return (
    <MockupFrame label="AI TUTOR · Mr.🆖 ProReader">
      {/* messages */}
      <div className="space-y-3">
        {/* user (right) */}
        <div className="flex flex-row-reverse gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white dark:bg-blue-600">
            <User className="h-4 w-4" />
          </span>
          <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-blue-500 px-3 py-2 text-sm text-white dark:bg-blue-600">
            Why do defenders say it’s unfair to rush to judgment?
          </div>
        </div>
        {/* assistant (left) */}
        <div className="flex gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] text-[var(--lp-ink-soft)]">
            <Bot className="h-4 w-4" />
          </span>
          <div className="max-w-[80%] rounded-2xl rounded-tl-sm border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-3 py-2 text-sm leading-relaxed text-[var(--lp-ink)]">
            Good thinking! 🤔 The defenders point out recycling has only{" "}
            <em className="not-italic font-semibold text-[var(--lp-accent)]">just begun</em> — so
            they feel it’s too early to judge. What might happen as the industry{" "}
            <em className="not-italic font-semibold text-[var(--lp-accent)]">matures</em>?
          </div>
        </div>
        {/* user (right) */}
        <div className="flex flex-row-reverse gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-blue-500 text-white dark:bg-blue-600">
            <User className="h-4 w-4" />
          </span>
          <div className="max-w-[80%] rounded-2xl rounded-tr-sm bg-blue-500 px-3 py-2 text-sm text-white dark:bg-blue-600">
            Maybe recycling rates will go up as factories get better at it?
          </div>
        </div>
        {/* assistant (left) */}
        <div className="flex gap-2">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] text-[var(--lp-ink-soft)]">
            <Bot className="h-4 w-4" />
          </span>
          <div className="max-w-[80%] rounded-2xl rounded-tl-sm border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-3 py-2 text-sm leading-relaxed text-[var(--lp-ink)]">
            Exactly! ✅ As technology improves and{" "}
            <em className="not-italic font-semibold text-[var(--lp-accent)]">economies of scale</em>{" "}
            kick in, costs drop and recycling becomes more viable. Can you find the sentence in
            paragraph 3 that hints at this?
          </div>
        </div>
      </div>

      {/* quick questions + answer help */}
      <div className="mt-3 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/50 p-2">
        {/* quick questions */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[9px] text-[var(--lp-ink-soft)]">
            <Lightbulb className="h-2.5 w-2.5" /> Quick Questions:
          </p>
          <div className="flex flex-wrap gap-1">
            {[
              { icon: Lightbulb, label: "Main idea" },
              { icon: BookOpen, label: "Vocab help" },
              { icon: MessageSquareQuote, label: "Explain" },
            ].map((q) => (
              <span
                key={q.label}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-0.5 text-[10px] text-[var(--lp-ink)]"
              >
                <q.icon className="h-2.5 w-2.5" /> {q.label}
              </span>
            ))}
          </div>
        </div>
        {/* answer help */}
        <div className="mt-1.5">
          <p className="mb-1 flex items-center gap-1 text-[9px] text-[var(--lp-ink-soft)]">
            <ImagePlus className="h-2.5 w-2.5" /> Answer Help:
          </p>
          <div className="flex flex-wrap gap-1">
            {["Hint me", "Step-by-step", "Give answer", "Check answer"].map((label) => (
              <span
                key={label}
                className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-0.5 text-[10px] text-[var(--lp-ink)]"
              >
                <ImagePlus className="h-2.5 w-2.5" /> {label}
              </span>
            ))}
          </div>
        </div>
      </div>

      {/* input */}
      <div className="mt-3 flex items-center gap-2">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[var(--lp-rule)] text-[var(--lp-ink-soft)]">
          <ImagePlus className="h-4 w-4" />
        </span>
        <div className="flex-1 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-3 py-2.5 text-xs text-[var(--lp-ink-soft)]">
          Type your question...
        </div>
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[var(--lp-accent)] text-white">
          <Send className="h-4 w-4" />
        </span>
      </div>
    </MockupFrame>
  );
}

/* ── 5a. MASTER — reading test results screen (faithful, static) ── */
// Mirrors the completed-test view in ReadingTest.tsx: the TestResultScreen
// tier card + skill breakdown + action-button row.
export function ReadingTestResultsMockup() {
  const score = 85;
  const earnedPoints = 17;
  const totalPoints = 20;
  const scoreColor = (s: number) =>
    s >= 80 ? "text-green-600 dark:text-green-400" : s >= 60 ? "text-yellow-600 dark:text-yellow-400" : "text-red-600 dark:text-red-400";

  // Faithful copy of TEST_TIER_CONFIG.master (ReadingTest.tsx)
  const tier = {
    emoji: "👑",
    Icon: Crown,
    badgeBg: "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
    gradient: "linear-gradient(135deg, rgba(255,237,160,0.15) 0%, rgba(251,191,36,0.08) 50%, rgba(255,237,160,0.15) 100%)",
  };
  const TierIcon = tier.Icon;

  const skills = [
    { l: "Main Idea", earned: 4, total: 4, count: 4 },
    { l: "Vocabulary in Context", earned: 3, total: 4, count: 4 },
    { l: "Inference", earned: 8, total: 10, count: 5 },
    { l: "Referencing", earned: 2, total: 2, count: 2 },
  ];

  return (
    <MockupFrame label="READING TEST · Mr.🆖 ProReader">
      <div className="rounded-md border p-4">
        {/* Header row */}
        <div className="mb-4 flex items-center justify-between border-b pb-4">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            Reading Test
          </h3>
          <span className="inline-flex items-center gap-1 rounded-md bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground">
            <RotateCcw className="h-4 w-4" />
            <span>Retry</span>
          </span>
        </div>

        <div className="space-y-6">
          {/* TestResultScreen card — faithful */}
          <div
            className="relative overflow-hidden rounded-2xl border-2 p-6 text-center shadow-2xl ring-4 ring-amber-400/60"
            style={{ background: tier.gradient }}
          >
            <div className="text-5xl">{tier.emoji}</div>
            <div className="mt-1">
              <div className="text-5xl font-black text-amber-600 dark:text-amber-400">{score}%</div>
              <p className="mt-1 text-sm text-muted-foreground">Excellent!</p>
              <p className="text-sm text-muted-foreground">{earnedPoints} / {totalPoints} points</p>
            </div>
            <div className="mt-3">
              <span className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold ${tier.badgeBg}`}>
                <TierIcon className="h-3.5 w-3.5" />
                Master
              </span>
            </div>
          </div>

          {/* Skill breakdown — faithful */}
          <div className="rounded-lg bg-muted p-4">
            <div className="mb-3 flex items-center gap-2">
              <BarChart3 className="h-4 w-4" />
              <h4 className="font-medium">Skill Breakdown</h4>
            </div>
            <div className="space-y-3">
              {skills.map((s) => {
                const pct = Math.round((s.earned / s.total) * 100);
                return (
                  <div key={s.l}>
                    <div className="mb-1 flex justify-between text-sm">
                      <span>{s.l}</span>
                      <span className={`font-medium ${scoreColor(pct)}`}>
                        {s.earned}/{s.total} points · {s.count} questions ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-muted-foreground/20">
                      <div className="h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Action buttons — faithful */}
          <div className="flex flex-wrap justify-center gap-2">
            <span className="inline-flex items-center rounded-md border px-3 py-1.5 text-xs font-medium">
              <Eye className="mr-1.5 h-4 w-4" /> Review Answers
            </span>
            <span className="inline-flex items-center rounded-md bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground">
              <Target className="mr-1.5 h-4 w-4" /> Practice Skills (3)
            </span>
            <span className="inline-flex items-center rounded-md bg-secondary px-3 py-1.5 text-xs font-medium text-secondary-foreground">
              <RotateCcw className="mr-1.5 h-4 w-4" /> Retry Missed (2)
            </span>
          </div>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 5b. MASTER — targeted practice screen (faithful, static) ── */
// Mirrors the question-by-question in-progress quiz view in ReadingTest.tsx:
// progress bar + renderQuestion() MCQ card + prev/next nav.
export function TargetedPracticeMockup() {
  const options = [
    { letter: "A", text: "They have proof that costs will soon decrease." },
    { letter: "B", text: "They trust that time and experience will help.", selected: true },
    { letter: "C", text: "They plan to redesign the whole process themselves." },
    { letter: "D", text: "They believe the critics exaggerated the costs." },
  ];

  return (
    <MockupFrame label="READING TEST · Mr.🆖 ProReader">
      {/* Section — mirrors ReadingTest.tsx in-progress section */}
      <div className="rounded-md border p-4">
        {/* Header row */}
        <div className="mb-4 flex items-center justify-between border-b pb-4">
          <h3 className="flex items-center gap-2 text-lg font-semibold">
            <ClipboardCheck className="h-5 w-5 text-muted-foreground" />
            Reading Test
          </h3>
          <span className="inline-flex h-8 w-8 items-center justify-center rounded-md text-muted-foreground">
            <Languages className="h-4 w-4" />
          </span>
        </div>

        <div className="space-y-4 py-4">
          {/* Progress */}
          <div className="space-y-2">
            <div className="flex justify-between text-sm text-muted-foreground">
              <span>Question 1 of 6</span>
              <span>Press →/←</span>
            </div>
            <div className="h-2 w-full overflow-hidden rounded-full bg-muted-foreground/20">
              <div className="h-full rounded-full bg-primary" style={{ width: "17%" }} />
            </div>
          </div>

          {/* Question card — mirrors renderQuestion() */}
          <div className="rounded-lg border p-4">
            <div className="mb-3 flex items-start gap-3">
              <span className="font-bold text-primary">1.</span>
              <div className="flex-1">
                <div className="mb-1 flex flex-wrap gap-2">
                  <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">Multiple Choice</span>
                  <span className="rounded bg-muted px-2 py-0.5 text-xs text-muted-foreground">Inference</span>
                </div>
                <p className="font-medium">
                  What can we infer about why the defenders believe recycling will improve?
                </p>
              </div>
            </div>
            <div className="space-y-2 pl-6">
              {options.map((opt) => (
                <div key={opt.letter} className="flex items-center gap-2">
                  <span
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded-full border ${
                      opt.selected ? "border-primary" : "border-input"
                    }`}
                  >
                    {opt.selected && <span className="h-2 w-2 rounded-full bg-primary" />}
                  </span>
                  <span className="text-sm">{opt.letter}) {opt.text}</span>
                </div>
              ))}
            </div>
          </div>

          {/* Navigation */}
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center rounded-md border px-3 py-1.5 text-xs opacity-50">
              <ArrowLeft className="mr-1.5 h-4 w-4" /> Previous
            </span>
            <span className="inline-flex items-center rounded-md bg-primary px-3 py-1.5 text-xs font-medium text-primary-foreground">
              Next <ChevronRight className="ml-1.5 h-4 w-4" />
            </span>
          </div>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 5c. MASTER — achievements screen (faithful, static) ── */
// Mirrors AchievementsTab + AchievementMedal: overall progress banner, a 3×3
// medal grid with progress rings / milestone dots, and the legend row. Medals
// are real ACHIEVEMENT_CONFIG entries (icon + color + name), each showing one
// of the three real states: unlocked-and-progressing (full ring, bar toward
// the next milestone), fully complete ("N unlocked"), or locked (partial ring).
export function AchievementsMockup() {
  // Color maps — mirror AchievementMedal.tsx (keys used by the medals shown)
  const colorBg: Record<string, string> = {
    blue: "bg-blue-500", green: "bg-green-500", indigo: "bg-indigo-500", purple: "bg-purple-500",
    sky: "bg-sky-500", fuchsia: "bg-fuchsia-500", rose: "bg-rose-500", amber: "bg-amber-500",
    cyan: "bg-cyan-500",
  };
  const colorRing: Record<string, string> = {
    blue: "stroke-blue-500", green: "stroke-green-500", indigo: "stroke-indigo-500", purple: "stroke-purple-500",
    sky: "stroke-sky-500", fuchsia: "stroke-fuchsia-500", rose: "stroke-rose-500", amber: "stroke-amber-500",
    cyan: "stroke-cyan-500",
  };
  const colorText: Record<string, string> = {
    blue: "text-blue-600 dark:text-blue-400", green: "text-green-600 dark:text-green-400",
    indigo: "text-indigo-600 dark:text-indigo-400", purple: "text-purple-600 dark:text-purple-400",
    sky: "text-sky-600 dark:text-sky-400", fuchsia: "text-fuchsia-600 dark:text-fuchsia-400",
    rose: "text-rose-600 dark:text-rose-400", amber: "text-amber-600 dark:text-amber-400",
    cyan: "text-cyan-600 dark:text-cyan-400",
  };
  const colorGlow: Record<string, string> = {
    blue: "shadow-blue-400/50", green: "shadow-green-400/50", indigo: "shadow-indigo-400/50", purple: "shadow-purple-400/50",
    sky: "shadow-sky-400/50", fuchsia: "shadow-fuchsia-400/50", rose: "shadow-rose-400/50", amber: "shadow-amber-400/50",
    cyan: "shadow-cyan-400/50",
  };

  // Real achievement types from ACHIEVEMENT_CONFIG (achievements.ts), with
  // milestone ladders that double from the initial target (5 → 10 → 20 …, 7
  // per achievement). `progress` mirrors AchievementMedal's percent toward
  // the next milestone; `complete` = every milestone unlocked (the real card
  // swaps its bar for an "N unlocked" caption). Labels are the real i18n
  // descriptions at the shown target count.
  const medals = [
    { type: "Avid Reader", icon: BookOpen, color: "blue", unlocked: true, complete: false, progress: 20, current: 12, nextTarget: 20, label: "Read 20 texts", dotsUnlocked: 2 },
    { type: "Word Collector", icon: BookText, color: "green", unlocked: true, complete: false, progress: 44, current: 72, nextTarget: 100, label: "Collect 100 vocabulary items", dotsUnlocked: 1 },
    { type: "Memory Master", icon: Layers, color: "indigo", unlocked: false, complete: false, progress: 64, current: 32, nextTarget: 50, label: "Complete 50 flashcard reviews", dotsUnlocked: 0 },
    { type: "Visual Thinker", icon: Network, color: "purple", unlocked: false, complete: false, progress: 60, current: 3, nextTarget: 5, label: "Generate 5 mind maps", dotsUnlocked: 0 },
    { type: "Test Champion", icon: FileCheck, color: "sky", unlocked: false, complete: false, progress: 60, current: 3, nextTarget: 5, label: "Complete 5 reading tests", dotsUnlocked: 0 },
    { type: "Battle Champion", icon: Swords, color: "fuchsia", unlocked: true, complete: false, progress: 0, current: 1, nextTarget: 2, label: "Win 2 multiplayer spelling battles", dotsUnlocked: 1 },
    { type: "On Fire", icon: Flame, color: "rose", unlocked: true, complete: true, progress: 100, current: 64, nextTarget: 0, label: "Achieve a 5+ answer streak 64 times", dotsUnlocked: 7 },
    { type: "Grammar Gamer", icon: Gamepad2, color: "amber", unlocked: false, complete: false, progress: 60, current: 12, nextTarget: 20, label: "Play 20 grammar games", dotsUnlocked: 0 },
    { type: "Curious Learner", icon: Sparkles, color: "cyan", unlocked: false, complete: false, progress: 70, current: 14, nextTarget: 20, label: "Ask AI Tutor 20 questions", dotsUnlocked: 0 },
  ];

  // Banner totals: 11 milestones unlocked of 126 (18 achievements × 7 each)
  const totalUnlocked = 11;
  const totalMilestones = 126;
  const pct = Math.round((totalUnlocked / totalMilestones) * 100);

  return (
    <MockupFrame label="ACHIEVEMENTS · Mr.🆖 ProReader">
      <div className="space-y-4">
        {/* Overall progress banner */}
        <div className="rounded-xl border bg-gradient-to-r from-yellow-500/10 via-amber-500/5 to-orange-500/10 p-4">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-yellow-500/20">
                <Medal className="h-5 w-5 text-yellow-500" />
              </div>
              <div>
                <p className="text-sm font-semibold">Achievements</p>
                <p className="text-xs text-muted-foreground">Celebrate your learning milestones</p>
              </div>
            </div>
            <div className="text-right">
              <p className="text-lg font-bold tabular-nums text-yellow-600 dark:text-yellow-400">
                {totalUnlocked}
                <span className="text-sm font-normal text-muted-foreground">/{totalMilestones}</span>
              </p>
              <p className="text-xs text-muted-foreground">{pct}%</p>
            </div>
          </div>
          <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
            <div
              className="h-full rounded-full bg-gradient-to-r from-yellow-400 to-amber-500"
              style={{ width: `${pct}%` }}
            />
          </div>
          <p className="mt-1.5 text-xs text-muted-foreground">
            {totalUnlocked} / {totalMilestones} milestones unlocked
          </p>
        </div>

        {/* Medal grid — faithful to AchievementMedal (3×3, compact scale) */}
        <div className="grid grid-cols-3 gap-2">
          {medals.map((m) => {
            const cBg = colorBg[m.color];
            const cRing = colorRing[m.color];
            const cText = colorText[m.color];
            const cGlow = colorGlow[m.color];
            const circ = 2 * Math.PI * 44;
            const offset = circ - (m.progress / 100) * circ;
            const Icon = m.icon;
            return (
              <div
                key={m.type}
                className={`relative flex flex-col items-center rounded-2xl border-2 p-2.5 ${
                  m.unlocked
                    ? "border-transparent bg-gradient-to-b from-card to-card/80 shadow-lg"
                    : "border-border/50 bg-card/60"
                }`}
              >
                {m.unlocked && (
                  <div className={`absolute inset-0 rounded-2xl opacity-10 blur-xl ${cBg}`} />
                )}
                {/* Medal circle with progress ring */}
                <div className="relative mb-2 h-14 w-14">
                  <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full -rotate-90">
                    <circle cx="50" cy="50" r="44" fill="none" strokeWidth="5" className="stroke-muted-foreground/20" />
                    {m.unlocked ? (
                      <circle cx="50" cy="50" r="44" fill="none" strokeWidth="5" className={cRing} />
                    ) : (
                      <circle
                        cx="50" cy="50" r="44" fill="none" strokeWidth="5"
                        strokeDasharray={circ} strokeDashoffset={offset} strokeLinecap="round"
                        className={cRing}
                      />
                    )}
                  </svg>
                  <div
                    className={`absolute inset-2 flex items-center justify-center rounded-full ${
                      m.unlocked ? `${cBg} shadow-lg ${cGlow}` : "bg-muted"
                    }`}
                  >
                    {m.unlocked ? (
                      <Icon className="h-6 w-6 text-white" />
                    ) : (
                      <Lock className="h-5 w-5 text-muted-foreground/50" />
                    )}
                  </div>
                  {m.unlocked && (
                    <div className="absolute -bottom-1 -right-1 rounded-full bg-background p-0.5">
                      <CheckCircle2 className={`h-4 w-4 ${cText}`} />
                    </div>
                  )}
                </div>
                <p
                  className={`text-center text-xs font-bold leading-tight ${
                    m.unlocked ? "text-foreground" : "text-muted-foreground"
                  }`}
                >
                  {m.type}
                </p>
                <p
                  className={`text-center text-[10px] leading-tight ${
                    m.unlocked ? cText : "text-muted-foreground/70"
                  }`}
                >
                  {m.label}
                </p>
                {/* Progress bar + count — fully completed medals show "N unlocked" */}
                {m.complete ? (
                  <p className="mt-1 text-center text-[9px] text-muted-foreground">
                    {m.dotsUnlocked} unlocked
                  </p>
                ) : (
                  <div className="mt-2 w-full">
                    <div className="h-1 w-full overflow-hidden rounded-full bg-muted">
                      <div
                        className={`h-full rounded-full ${m.unlocked ? cBg : "bg-muted-foreground/40"}`}
                        style={{ width: `${m.progress}%` }}
                      />
                    </div>
                    <p className="mt-1 text-center text-[9px] text-muted-foreground">
                      {m.current} / {m.nextTarget}
                    </p>
                  </div>
                )}
                {/* Milestone dots */}
                <div className="mt-2 flex justify-center gap-1">
                  {Array.from({ length: 7 }).map((_, i) => (
                    <div
                      key={i}
                      className={`h-1.5 w-1.5 rounded-full ${
                        i < m.dotsUnlocked ? cBg : "bg-muted-foreground/30"
                      }`}
                    />
                  ))}
                </div>
              </div>
            );
          })}
        </div>

        {/* Legend — mirrors AchievementsTab */}
        <div className="flex items-center gap-4 pt-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-primary/40" />
            <span>Locked</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div className="h-3 w-3 rounded-full bg-green-500" />
            <span>Unlocked!</span>
          </div>
          <div className="ml-auto flex items-center gap-1.5">
            <div className="flex gap-0.5">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className={`h-1.5 w-1.5 rounded-full ${
                    i < 2 ? "bg-primary" : "bg-muted-foreground/30"
                  }`}
                />
              ))}
            </div>
            <span>= milestones</span>
          </div>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 5d. MASTER — leaderboard ranking screen (faithful, static) ── */
// Mirrors LeaderboardTable: sort bar + ranked rows with medals, avatars,
// "You" highlight, and rank-trend arrows.
export function LeaderboardMockup() {
  // Leaderboard rows — mirror LeaderboardTable.tsx structure.
  // School-wide ranking: a larger pool, "You" mid-pack at #7.
  // `className` is shown under each name when the school scope is active.
  // Leaderboard rows — mirror LeaderboardTable.tsx structure.
  // School-wide ranking, top-5 view with "You" on the podium at #3.
  // `className` is shown under each name when the school scope is active.
  const rows = [
    { rank: 1, name: "Aisha N.", className: "S5 Gp1", score: 1420, you: false, prior: 1, medal: true, medalColor: "text-yellow-400", rowBg: "bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800" },
    { rank: 2, name: "Diego S.", className: "S6 Gp2", score: 1340, you: false, prior: 4, medal: true, medalColor: "text-yellow-400", rowBg: "bg-yellow-50 dark:bg-yellow-950/30 border-yellow-200 dark:border-yellow-800" },
    { rank: 3, name: "Jamie C.", className: "S4 Gp1", score: 1290, you: true, prior: 5, medal: true, medalColor: "", rowBg: "" },
    { rank: 4, name: "Hana W.", className: "S4 Gp1", score: 1200, you: false, prior: 4, medal: false, medalColor: "", rowBg: "" },
    { rank: 5, name: "Lucas P.", className: "S5 Gp2", score: 1140, you: false, prior: 8, medal: false, medalColor: "", rowBg: "" },
  ];
  const medalEmoji = (r: number) => (r === 1 ? "🥇" : r === 2 ? "🥈" : "🥉");

  const sortCols = [
    { key: "weekly_score", label: "Score", active: true },
    { key: "reading_streak_days", label: "Streak", active: false },
    { key: "avg_test_score", label: "Test", active: false },
    { key: "total_vocabulary_words", label: "Vocab", active: false },
    { key: "total_flashcard_reviews", label: "Flashcards", active: false },
    { key: "improvement_score", label: "Improvement", active: false },
  ];

  return (
    <MockupFrame label="LEADERBOARD · Mr.🆖 ProReader">
      <div className="space-y-2.5">
        {/* Header — mirrors LeaderboardPage header */}
        <div className="flex items-center gap-2">
          <Trophy className="h-5 w-5 text-yellow-500" />
          <div>
            <h2 className="text-base font-bold leading-tight">Leaderboard</h2>
            <p className="text-[10px] text-muted-foreground">See where you rank across your whole school</p>
          </div>
        </div>

        {/* Period toggle — Weekly (active) / All-Time */}
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <span className="flex flex-1 items-center justify-center gap-1 rounded-md bg-background py-1 text-xs font-medium text-foreground shadow-sm">
            <CalendarRange className="h-3.5 w-3.5" />
            Weekly
          </span>
          <span className="flex flex-1 items-center justify-center gap-1 rounded-md py-1 text-xs font-medium text-muted-foreground">
            <InfinityIcon className="h-3.5 w-3.5" />
            All-Time
          </span>
        </div>

        {/* Week selector — Last Week / This Week / Next Week */}
        <div className="flex items-center justify-between text-sm">
          <span className="flex items-center gap-1 text-muted-foreground">
            <ChevronLeft className="h-4 w-4" />
            Last Week
          </span>
          <span className="font-medium tabular-nums">This Week</span>
          <span className="flex cursor-not-allowed items-center gap-1 text-muted-foreground/40">
            Next Week
            <ChevronLeft className="h-4 w-4 rotate-180" />
          </span>
        </div>

        {/* Scope tabs — My Class / My School (active) / Global */}
        <div className="flex gap-2">
          <span className="flex flex-1 items-center justify-center gap-1 rounded-lg border-2 border-border py-1.5 text-xs font-medium text-muted-foreground">
            <Users className="h-3 w-3 shrink-0" />
            My Class
          </span>
          <span className="flex flex-1 items-center justify-center gap-1 rounded-lg border-2 border-primary bg-primary/10 py-1.5 text-xs font-medium text-primary">
            <School className="h-3 w-3 shrink-0" />
            My School
          </span>
          <span className="flex flex-1 items-center justify-center gap-1 rounded-lg border-2 border-border py-1.5 text-xs font-medium text-muted-foreground">
            <Globe className="h-3 w-3 shrink-0" />
            Global
          </span>
        </div>

        {/* Sort bar */}
        <div className="flex items-center gap-3 overflow-x-auto border-b px-2 pb-1">
          <span className="shrink-0 text-xs text-muted-foreground">Rank:</span>
          {sortCols.map((c) => (
            <span
              key={c.key}
              className={`flex shrink-0 items-center gap-0.5 whitespace-nowrap text-xs ${
                c.active ? "font-semibold text-primary" : "text-muted-foreground"
              }`}
            >
              {c.label}
              {c.active && <ChevronDown className="h-3 w-3" />}
            </span>
          ))}
        </div>
        {/* Entries */}
        {rows.map((r) => {
          const isYou = r.you;
          const isMedal = r.medal;
          const delta = r.prior - r.rank;
          return (
            <div
              key={r.rank}
              className={`flex items-center gap-3 rounded-xl border p-2.5 ${
                isYou
                  ? "border-primary/40 bg-primary/5 dark:bg-primary/10"
                  : isMedal
                  ? r.rowBg
                  : "bg-card"
              }`}
            >
              {/* Rank */}
              <div className="w-8 shrink-0 text-center">
                {isMedal ? (
                  <span className="text-xl font-black">{medalEmoji(r.rank)}</span>
                ) : (
                  <span className="text-sm font-bold tabular-nums text-muted-foreground">#{r.rank}</span>
                )}
              </div>
              {/* Avatar */}
              <div className="shrink-0">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/20 text-sm font-bold text-primary">
                  {r.name.charAt(0)}
                </div>
              </div>
              {/* Name + class + rank trend */}
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className={`truncate text-sm font-semibold ${isYou ? "text-primary" : ""}`}>
                    {r.name}
                  </span>
                  {isYou && (
                    <span className="shrink-0 rounded-full bg-primary/20 px-1.5 py-0.5 text-xs font-medium text-primary">
                      You
                    </span>
                  )}
                </div>
                {/* Class name — shown under each student in the school scope */}
                <div className="truncate text-xs text-muted-foreground">{r.className}</div>
                <div className="mt-0.5">
                  {delta > 0 ? (
                    <span className="flex items-center gap-0.5 text-xs text-green-600 dark:text-green-400">
                      <ChevronUp className="h-3 w-3" /> Up {delta}
                    </span>
                  ) : delta < 0 ? (
                    <span className="flex items-center gap-0.5 text-xs text-red-500">
                      <ChevronDown className="h-3 w-3" /> Down {Math.abs(delta)}
                    </span>
                  ) : (
                    <span className="text-xs text-muted-foreground">Same</span>
                  )}
                </div>
              </div>
              {/* Primary stat */}
              <div className="shrink-0 text-right">
                <div
                  className={`text-base font-black tabular-nums ${
                    isYou ? "text-primary" : isMedal ? r.medalColor : ""
                  }`}
                >
                  {r.score.toLocaleString()}
                </div>
                <div className="text-xs text-muted-foreground">Weekly Score</div>
              </div>
            </div>
          );
        })}
      </div>
    </MockupFrame>
  );
}

/* ── 5b. MASTER — the student "Learning Journey" dashboard dialog in two
      faithful static slides, mirroring the real Dashboard dialog one card at
      a time: the dialog header + Overview/Sessions tab list, the three
      summary StatCards (Reading Texts · Total Vocabulary · Avg Learning
      Progress), the stacked Daily Learning Activity chart with its time-range
      pills and 17-series legend, the 2-col Reading Activity + AI Features
      Usage row (horizontal stacked bars with the Mind Map ZH/EN split), the
      bucket-coloured score distributions with "Avg:" header chips,
      Spelling/Grammar trend lines with dashed average ReferenceLines, the
      gradient Vocabulary Growth area with its 13 pills, and the teal Skill
      Profile radar with the "Focus area" caption. ── */

/* Full-width time-series scaffold (320×126 viewBox) — dashed CartesianGrid,
   y tick labels and HORIZONTAL date ticks below, like the live charts'
   fontSize-10 XAxis (the student dashboard plots dates, not students). */
const SD_PLOT = { x0: 28, x1: 314, top: 8, base: 104, labelY: 116 };
const SD_BAR_W = 13;
const SD_STEP = (SD_PLOT.x1 - SD_PLOT.x0) / 14;
const sdBarX = (i: number) => SD_PLOT.x0 + i * SD_STEP + (SD_STEP - SD_BAR_W) / 2;
const sdY = (v: number, max: number) => SD_PLOT.base - (v / max) * (SD_PLOT.base - SD_PLOT.top);

/* Half-width scaffold for the 2-col score grid (152×108 viewBox, 4 slots). */
const SD_HALF = { x0: 24, x1: 148, top: 6, base: 88, labelY: 98 };
const SD_HALF_STEP = (SD_HALF.x1 - SD_HALF.x0) / 4;
const sdHalfY = (v: number, max: number) =>
  SD_HALF.base - (v / max) * (SD_HALF.base - SD_HALF.top);

/** Dashed CartesianGrid + YAxis ticks + baseline for the full-width charts. */
function SdGrid({ yMax, yTicks }: { yMax: number; yTicks: number[] }) {
  return (
    <g>
      {yTicks.map((tick) => (
        <g key={tick}>
          <line x1={SD_PLOT.x0} y1={sdY(tick, yMax)} x2={SD_PLOT.x1} y2={sdY(tick, yMax)} stroke="var(--lp-rule)" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.55" />
          <text x={SD_PLOT.x0 - 3} y={sdY(tick, yMax) + 2} textAnchor="end" fontSize="5.5" fill="var(--lp-ink-soft)">
            {tick}
          </text>
        </g>
      ))}
      <line x1={SD_PLOT.x0} y1={SD_PLOT.base} x2={SD_PLOT.x1} y2={SD_PLOT.base} stroke="var(--lp-rule)" strokeWidth="0.7" />
    </g>
  );
}

/** Stacked Bars (stackId="a") over the 14 day slots — rows[day][series]. */
function SdStackedDays({ rows, colors, yMax }: { rows: number[][]; colors: string[]; yMax: number }) {
  const unit = (SD_PLOT.base - SD_PLOT.top) / yMax;
  return (
    <g>
      {rows.map((row, di) => {
        let cum = 0;
        return row.map((v, ki) => {
          if (v <= 0) return null;
          const y = SD_PLOT.base - (cum + v) * unit;
          cum += v;
          return <rect key={`${di}-${ki}`} x={sdBarX(di)} y={y} width={SD_BAR_W} height={v * unit} fill={colors[ki]} />;
        });
      })}
    </g>
  );
}

/** Dashed grid + y ticks + baseline + category x labels for the half charts. */
function SdHalfAxes({ yMax, yTicks, labels }: { yMax: number; yTicks: number[]; labels: string[] }) {
  return (
    <g>
      {yTicks.map((tick) => (
        <g key={tick}>
          <line x1={SD_HALF.x0} y1={sdHalfY(tick, yMax)} x2={SD_HALF.x1} y2={sdHalfY(tick, yMax)} stroke="var(--lp-rule)" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.55" />
          <text x={SD_HALF.x0 - 3} y={sdHalfY(tick, yMax) + 2} textAnchor="end" fontSize="5" fill="var(--lp-ink-soft)">
            {tick}
          </text>
        </g>
      ))}
      <line x1={SD_HALF.x0} y1={SD_HALF.base} x2={SD_HALF.x1} y2={SD_HALF.base} stroke="var(--lp-rule)" strokeWidth="0.7" />
      {labels.map((l, i) => (
        <text
          key={l}
          x={SD_HALF.x0 + i * SD_HALF_STEP + SD_HALF_STEP / 2}
          y={SD_HALF.labelY}
          textAnchor="middle"
          fontSize="4.6"
          fill="var(--lp-ink-soft)"
        >
          {l}
        </text>
      ))}
    </g>
  );
}

/** Bucket Bars with rounded tops (radius [4,4,0,0]) + per-bucket Cell colors. */
function SdBucketBars({ counts, yMax }: { counts: number[]; yMax: number }) {
  const unit = (SD_HALF.base - SD_HALF.top) / yMax;
  const w = 20;
  return (
    <g>
      {counts.map((c, i) =>
        c <= 0 ? null : (
          <rect
            key={i}
            x={SD_HALF.x0 + i * SD_HALF_STEP + (SD_HALF_STEP - w) / 2}
            y={SD_HALF.base - c * unit}
            width={w}
            height={c * unit}
            rx="1.5"
            fill={TD_SCORE_BUCKETS[i].fill}
          />
        ),
      )}
    </g>
  );
}

/** Smooth monotone Line + r-3 dots (scaled down) in the chart's color. */
function SdTrendLine({ values, yMax, color }: { values: number[]; yMax: number; color: string }) {
  const step = (SD_HALF.x1 - SD_HALF.x0) / (values.length - 1);
  const pts = values.map((v, i) => ({ x: SD_HALF.x0 + i * step, y: sdHalfY(v, yMax) }));
  return (
    <g>
      <path d={tdSmoothPath(pts)} fill="none" stroke={color} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
      {pts.map((p, i) => (
        <circle key={i} cx={p.x} cy={p.y} r="1.4" fill={color} />
      ))}
    </g>
  );
}

/** Dashed #94a3b8 ReferenceLine with the "Avg: N" label inside top right. */
function SdAvgRef({ avg, yMax }: { avg: number; yMax: number }) {
  const y = sdHalfY(avg, yMax);
  return (
    <g>
      <line x1={SD_HALF.x0} y1={y} x2={SD_HALF.x1} y2={y} stroke="#94a3b8" strokeWidth="0.6" strokeDasharray="2.5 1.8" />
      <text x={SD_HALF.x1} y={y - 1.5} textAnchor="end" fontSize="4.5" fill="#94a3b8">
        Avg: {avg}
      </text>
    </g>
  );
}

/* AI Features Usage — half-width horizontal bars (152×108 viewBox). 11
   feature rows (TD_AI_SERIES = AI_USAGE_KEYS + colors); the Mind Map row
   stacks Chinese (#a78bfa fill2) then English (#8b5cf6) segments like the
   live stacked BarChart (zh → en → value). No legend, like the live chart. */
const SD_AI = { x0: 48, x1: 146, top: 6, base: 96, tickY: 104 };
const SD_AI_UNIT = (SD_AI.x1 - SD_AI.x0) / 25;

function SdAiBars({ rows }: { rows: Array<{ zh?: number; en?: number; value: number }> }) {
  const pitch = (SD_AI.base - SD_AI.top) / rows.length;
  return (
    <g>
      {rows.map((r, i) => {
        const cy = SD_AI.top + pitch * i + pitch / 2;
        const segs = [
          { v: r.zh ?? 0, fill: "#a78bfa" },
          { v: r.en ?? 0, fill: TD_AI_SERIES[i].color },
          { v: r.value, fill: TD_AI_SERIES[i].color },
        ];
        let x = SD_AI.x0;
        return (
          <g key={TD_AI_SERIES[i].label}>
            {segs.map((s, si) => {
              if (s.v <= 0) return null;
              const rect = <rect key={si} x={x} y={cy - 2.2} width={s.v * SD_AI_UNIT} height={4.4} fill={s.fill} />;
              x += s.v * SD_AI_UNIT;
              return rect;
            })}
            <text x={SD_AI.x0 - 2} y={cy + 1.5} textAnchor="end" fontSize="4.2" fill="var(--lp-ink-soft)">
              {TD_AI_SERIES[i].label}
            </text>
          </g>
        );
      })}
    </g>
  );
}

/** Gradient Area + 2px stroke — gradSessions (#3b82f6) / gradVocab (#6366f1). */
function SdArea({ pts, baseY, color, gradId, strokeW = 1.4 }: { pts: Array<{ x: number; y: number }>; baseY: number; color: string; gradId: string; strokeW?: number }) {
  const line = tdSmoothPath(pts);
  return (
    <g>
      <defs>
        <linearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
          <stop offset="5%" stopColor={color} stopOpacity={0.3} />
          <stop offset="95%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line} L ${pts[pts.length - 1].x} ${baseY} L ${pts[0].x} ${baseY} Z`} fill={`url(#${gradId})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={strokeW} strokeLinecap="round" strokeLinejoin="round" />
    </g>
  );
}

/** StatCard / HighlightedStatCard — rounded-xl border bg-card p-4 (primary
    border + tint + value when highlighted). */
function SdStatCard({ icon: Icon, tone, label, value, sub, highlight = false }: {
  icon: typeof BookOpen;
  tone: string;
  label: string;
  value: string;
  sub?: string;
  highlight?: boolean;
}) {
  return (
    <div className={`flex flex-col gap-0.5 rounded-xl border p-2 ${highlight ? "border-primary/30 bg-primary/5" : "border-[var(--lp-rule)] bg-card"}`}>
      <p className="flex items-center gap-1 text-[8px] leading-tight text-muted-foreground">
        <Icon className={`h-2.5 w-2.5 shrink-0 ${tone}`} />
        {label}
      </p>
      <p className={`text-[15px] font-bold leading-none tabular-nums ${highlight ? "text-primary" : "text-[var(--lp-ink)]"}`}>{value}</p>
      {sub && <p className="text-[7px] leading-tight text-muted-foreground">{sub}</p>}
    </div>
  );
}

/* Shared slide chrome — the Learning Journey dialog header, description and
   the full-width Overview/Sessions tab list every live chart sits under. */
function StudentDashboardSlide({ children }: { children: React.ReactNode }) {
  return (
    <MockupFrame label="LEARNING JOURNEY · Mr.🆖 ProReader">
      <div className="flex items-center gap-1.5">
        <BarChart3 className="h-4 w-4 text-[var(--lp-accent)]" />
        <span className="text-xs font-semibold text-[var(--lp-ink)]">Learning Journey</span>
        <HelpCircle className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
      </div>
      <p className="mt-0.5 text-[9px] leading-snug text-[var(--lp-ink-soft)]">
        Track your reading and learning activity, scores, and vocabulary growth, and manage or share your reading sessions.
      </p>
      <div className="mb-3 mt-2 flex gap-1 rounded-lg bg-muted p-1">
        <span className="flex flex-1 items-center justify-center gap-1 rounded-md bg-background px-2.5 py-1 text-[9.5px] font-medium text-[var(--lp-ink)] shadow-sm">
          <BarChart3 className="h-2.5 w-2.5" />
          Overview
        </span>
        <span className="flex flex-1 items-center justify-center gap-1 rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
          <Clock className="h-2.5 w-2.5" />
          Sessions
        </span>
      </div>
      <div className="space-y-3">{children}</div>
    </MockupFrame>
  );
}

/* Slide 1/2 — stat cards · Daily Learning Activity · Reading Activity + AI
   Features Usage (the live 2-col row) */
export function StudentDashboardOverviewMockup() {
  // Per-day activity counts (TD_DAILY_SERIES = DAILY_ACTIVITY_KEYS order);
  // only non-zero series paint, like the live stacked BarChart.
  const dailyRows = [
    [1, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], // Oct 19
    [1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 3, 0, 0, 0, 0, 0, 1], // Oct 20
    [0, 0, 0, 0, 0, 0, 0, 0, 2, 0, 2, 0, 0, 0, 0, 0, 0], // Oct 21
    [1, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 0], // Oct 22
    [0, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0], // Oct 23
    [1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 3, 1, 0, 0, 0, 0, 0], // Oct 24
    [0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], // Oct 25
    [1, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1], // Oct 26
    [0, 0, 0, 0, 0, 0, 0, 2, 1, 0, 0, 0, 0, 0, 0, 0, 0], // Oct 27
    [1, 0, 0, 0, 1, 0, 0, 0, 0, 2, 0, 1, 0, 0, 0, 0, 0], // Oct 28
    [0, 1, 0, 0, 0, 0, 0, 0, 2, 0, 0, 0, 0, 1, 0, 0, 0], // Oct 29
    [1, 0, 1, 0, 0, 0, 0, 0, 0, 0, 3, 2, 0, 0, 0, 0, 0], // Oct 30
    [0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0], // Oct 31
    [1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 1], // Nov 1
  ];
  const dates = ["Oct 19", "Oct 20", "Oct 21", "Oct 22", "Oct 23", "Oct 24", "Oct 25", "Oct 26", "Oct 27", "Oct 28", "Oct 29", "Oct 30", "Oct 31", "Nov 1"];
  // Sessions started per week — totals 24, matching the Reading Texts card.
  const weeklyValues = [2, 3, 1, 4, 2, 5, 7];
  const weekLabels = ["Sep 14", "Sep 28", "Oct 12", "Oct 26"];
  const weeklyStep = (SD_HALF.x1 - SD_HALF.x0) / (weeklyValues.length - 1);
  const weeklyPts = weeklyValues.map((v, i) => ({ x: SD_HALF.x0 + i * weeklyStep, y: sdHalfY(v, 8) }));
  // Generated-artifact counts per AI feature (TD_AI_SERIES order); the Mind
  // Map row stacks its Chinese + English counts in place of `value`.
  const aiRows: Array<{ zh?: number; en?: number; value: number }> = [
    { value: 18 }, // Before You Read
    { value: 21 }, // Summary
    { zh: 6, en: 9, value: 0 }, // Mind Map (ZH + EN stacked)
    { value: 9 }, // Text Visualization
    { value: 12 }, // Adapted Text
    { value: 5 }, // Simplified Text
    { value: 24 }, // Sentence Analysis
    { value: 22 }, // Generate Glossary
    { value: 8 }, // Phrases & Collocations
    { value: 11 }, // Grammar Analysis
    { value: 17 }, // AI Tutor
  ];

  return (
    <StudentDashboardSlide>
      {/* Summary Cards Grid: HighlightedStatCard + two StatCards */}
      <div className="grid grid-cols-3 gap-2">
        <SdStatCard
          icon={BookOpen}
          tone="text-primary"
          highlight
          label="Reading Texts"
          value="24"
          sub="12 from uploaded · 9 from repository · 2 from AI · 1 from shared"
        />
        <SdStatCard icon={BookMarked} tone="text-indigo-500" label="Total Vocabulary" value="312" />
        <SdStatCard icon={TrendingUp} tone="text-emerald-500" label="Avg Learning Progress" value="78%" />
      </div>

      {/* Daily Learning Activity: time pills, stacked bars + 17-series legend */}
      <TdCard title="Daily Learning Activity">
        <TdPills options={["7d", "14d", "30d", "60d", "90d", "180d", "270d", "360d"]} active="14d" />
        <svg viewBox="0 0 320 126" className="w-full">
          <SdGrid yMax={8} yTicks={[0, 2, 4, 6, 8]} />
          <SdStackedDays rows={dailyRows} colors={TD_DAILY_SERIES.map((s) => s.color)} yMax={8} />
          {dates.map((d, i) => (
            <text key={d} x={sdBarX(i) + SD_BAR_W / 2} y={SD_PLOT.labelY} textAnchor="middle" fontSize="4.8" fill="var(--lp-ink-soft)">
              {d}
            </text>
          ))}
        </svg>
        <TdLegend items={TD_DAILY_SERIES} />
      </TdCard>

      {/* Charts Row 1: Reading Activity + AI Features Usage (the live
          md:grid-cols-2 row) */}
      <div className="grid grid-cols-2 gap-2">
        {/* Reading Activity: weekly gradient area (gradSessions blue) */}
        <TdCard title="Reading Activity">
          <svg viewBox="0 0 152 108" className="w-full">
            <SdHalfAxes yMax={8} yTicks={[0, 2, 4, 6, 8]} labels={[]} />
            <SdArea pts={weeklyPts} baseY={SD_HALF.base} color="#3b82f6" gradId="sdGradSessions" strokeW={1.2} />
            {[0, 2, 4, 6].map((i, li) => (
              <text key={i} x={SD_HALF.x0 + i * weeklyStep} y={SD_HALF.labelY} textAnchor={i === 0 ? "start" : i === 6 ? "end" : "middle"} fontSize="4.4" fill="var(--lp-ink-soft)">
                {weekLabels[li]}
              </text>
            ))}
          </svg>
        </TdCard>
        {/* AI Features Usage: horizontal stacked bars, Mind Map ZH+EN split */}
        <TdCard title="AI Features Usage">
          <svg viewBox="0 0 152 108" className="w-full">
            {[0, 5, 10, 15, 20, 25].map((t) => (
              <g key={t}>
                <line x1={SD_AI.x0 + t * SD_AI_UNIT} y1={SD_AI.top} x2={SD_AI.x0 + t * SD_AI_UNIT} y2={SD_AI.base} stroke="var(--lp-rule)" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.55" />
                <text x={SD_AI.x0 + t * SD_AI_UNIT} y={SD_AI.tickY} textAnchor="middle" fontSize="4.5" fill="var(--lp-ink-soft)">
                  {t}
                </text>
              </g>
            ))}
            <line x1={SD_AI.x0} y1={SD_AI.top} x2={SD_AI.x0} y2={SD_AI.base} stroke="var(--lp-rule)" strokeWidth="0.7" />
            <SdAiBars rows={aiRows} />
          </svg>
        </TdCard>
      </div>
    </StudentDashboardSlide>
  );
}

/* Slide 2/2 — score distributions & trends · Vocabulary Growth · Skill Profile */
export function StudentDashboardChartsMockup() {
  const spellingValues = [62, 58, 71, 66, 78, 84, 80, 88]; // avg 73
  const grammarValues = [45, 52, 61, 58, 70, 74, 82]; // avg 63
  // Cumulative vocabulary over the picked 3M window — ends at 312, matching
  // the Total Vocabulary stat card.
  const vocabValues = [118, 142, 163, 184, 203, 221, 242, 258, 274, 289, 301, 312];
  const vocabLabels = ["Aug 10", "Sep 7", "Oct 5", "Oct 26"];
  const vocabStep = (SD_PLOT.x1 - SD_PLOT.x0) / (vocabValues.length - 1);
  const vocabPts = vocabValues.map((v, i) => ({ x: SD_PLOT.x0 + i * vocabStep, y: sdY(v, 350) }));
  const skillValues = [82, 76, 58, 84, 69]; // weakest → Inference

  return (
    <StudentDashboardSlide>
      {/* Score Charts 2×2 grid: two bucket distributions + two trends */}
      <div className="grid grid-cols-2 gap-2">
        {/* ScoreDistributionChart — Avg header chip, bucket Cells, no ref line */}
        <TdCard title="Reading Test Score" headerRight={<TdAvgChip value="69" />}>
          <svg viewBox="0 0 152 108" className="w-full">
            <SdHalfAxes yMax={9} yTicks={[0, 3, 6, 9]} labels={TD_SCORE_BUCKETS.map((b) => b.range)} />
            <SdBucketBars counts={[1, 2, 6, 8]} yMax={9} />
          </svg>
        </TdCard>
        <TdCard title="Vocab Quiz Score" headerRight={<TdAvgChip value="68" />}>
          <svg viewBox="0 0 152 108" className="w-full">
            <SdHalfAxes yMax={12} yTicks={[0, 4, 8, 12]} labels={TD_SCORE_BUCKETS.map((b) => b.range)} />
            <SdBucketBars counts={[2, 3, 7, 12]} yMax={12} />
          </svg>
        </TdCard>
        {/* SpellingTrendChart — dashed avg ReferenceLine, no header chip */}
        <TdCard title="Spelling Score">
          <svg viewBox="0 0 152 108" className="w-full">
            <SdHalfAxes yMax={100} yTicks={[0, 25, 50, 75, 100]} labels={spellingValues.map((_, i) => String(i + 1))} />
            <SdTrendLine values={spellingValues} yMax={100} color="#a855f7" />
            <SdAvgRef avg={73} yMax={100} />
          </svg>
        </TdCard>
        <TdCard title="Grammar Game Score">
          <svg viewBox="0 0 152 108" className="w-full">
            <SdHalfAxes yMax={100} yTicks={[0, 25, 50, 75, 100]} labels={grammarValues.map((_, i) => String(i + 1))} />
            <SdTrendLine values={grammarValues} yMax={100} color="#84cc16" />
            <SdAvgRef avg={63} yMax={100} />
          </svg>
        </TdCard>
      </div>

      {/* Vocabulary Growth: 13 time pills, indigo gradient cumulative area */}
      <TdCard title="Vocabulary Growth">
        <TdPills options={["1W", "2W", "3W", "1M", "2M", "3M", "4M", "5M", "6M", "9M", "1Y", "2Y", "3Y"]} active="3M" />
        <svg viewBox="0 0 320 126" className="w-full">
          <SdGrid yMax={350} yTicks={[0, 100, 200, 300]} />
          <SdArea pts={vocabPts} baseY={SD_PLOT.base} color="#6366f1" gradId="sdGradVocab" />
          {[0, 4, 8, 11].map((i, li) => (
            <text key={i} x={SD_PLOT.x0 + i * vocabStep} y={SD_PLOT.labelY} textAnchor={i === 0 ? "start" : i === 11 ? "end" : "middle"} fontSize="5.5" fill="var(--lp-ink-soft)">
              {vocabLabels[li]}
            </text>
          ))}
        </svg>
      </TdCard>

      {/* Skill Profile: dashed pentagon PolarGrid, teal radar (0.4 fill) +
          the "Focus area" caption from SkillProfileCard */}
      <div className="rounded-xl border border-[var(--lp-rule)] p-2.5">
        <h3 className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--lp-ink)]">
          <Target className="h-3 w-3 text-primary" />
          Reading Comprehension Skill Profile
        </h3>
        <svg viewBox="0 0 320 134" className="mt-1 w-full">
          {[13, 26, 39, 52].map((r) => (
            <polygon
              key={r}
              points={[0, 1, 2, 3, 4].map((i) => { const p = tdRadarPoint(i, r); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ")}
              fill="none"
              stroke="var(--lp-rule)"
              strokeWidth="0.5"
              strokeDasharray="2 2"
              opacity="0.7"
            />
          ))}
          {[0, 1, 2, 3, 4].map((i) => {
            const p = tdRadarPoint(i, TD_RADAR_R);
            return <line key={`spoke${i}`} x1={TD_RADAR_CX} y1={TD_RADAR_CY} x2={p.x} y2={p.y} stroke="var(--lp-rule)" strokeWidth="0.5" opacity="0.7" />;
          })}
          <polygon points={tdRadarPoly(skillValues)} fill="#14b8a6" fillOpacity="0.4" stroke="#14b8a6" strokeWidth="1.2" strokeLinejoin="round" />
          {TD_SKILL_LABELS.map((label, i) => {
            const p = tdRadarPoint(i, TD_RADAR_R);
            const cos = Math.cos(((-90 + i * 72) * Math.PI) / 180);
            const sin = Math.sin(((-90 + i * 72) * Math.PI) / 180);
            const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
            const x = anchor === "start" ? p.x + 5 : anchor === "end" ? p.x - 5 : p.x;
            const y = i === 0 ? p.y - 6 : sin > 0.5 ? p.y + 9 : p.y + 3;
            return (
              <text key={label} x={x} y={y} textAnchor={anchor} fontSize="6" fill="var(--lp-ink-soft)">
                {label}
              </text>
            );
          })}
        </svg>
        <p className="mt-0.5 text-center text-[8px] text-[var(--lp-ink-soft)]">
          Focus area: <span className="font-medium text-[var(--lp-ink)]">Inference</span>
        </p>
      </div>
    </StudentDashboardSlide>
  );
}

/* ── 6. CLASSROOMS — Teacher Dashboard, five faithful static slides mirroring
      the real TeacherDashboard dialog one chart-card at a time: the dialog
      header + class filter + Export row, then 3 of the 14 charts per slide
      (2 on the last) for a 10-student class. Each card mirrors its live
      component (DailyActivityChart, ReadingTextsChart, ScoreDistChart,
      GrammarGameChart, SpellingScore/Accuracy, VocabularyGrowth,
      SkillAveragesChart): same series colors, buckets, quartile shading,
      dashed class-average ReferenceLines and rotated student axis. ── */

// The class roster — 10 students, shared by every slide so scores tell a
// consistent story across charts (same students lead/lag everywhere).
const TD_STUDENTS = ["Chloe", "Marcus", "Priya", "Ethan", "Sofia", "Liam", "Ava", "Noah", "Isabella", "Ryan"];

// Colors/buckets mirror utils/teacherDashboardMetrics.ts.
const TD_QUARTILE_COLORS = ["#ef4444", "#f97316", "#22c55e", "#3b82f6"];
const TD_QUARTILE_LEGEND = [
  { label: "Q1 (0-25%)", color: "#ef4444" },
  { label: "Q2 (25-50%)", color: "#f97316" },
  { label: "Q3 (50-75%)", color: "#22c55e" },
  { label: "Q4 (75-100%)", color: "#3b82f6" },
];
const TD_SCORE_BUCKETS = [
  { range: "0-25%", fill: "#ef4444" },
  { range: "26-50%", fill: "#f97316" },
  { range: "51-75%", fill: "#22c55e" },
  { range: "76-100%", fill: "#3b82f6" },
];
// DAILY_ACTIVITY_KEYS + DAILY_ACTIVITY_COLORS (labels mirror dashboard.activities.*).
const TD_DAILY_SERIES = [
  { label: "Read Text", color: "#3b82f6" },
  { label: "Before You Read", color: "#f43f5e" },
  { label: "Summary", color: "#6366f1" },
  { label: "Mind Map", color: "#8b5cf6" },
  { label: "Text Visualization", color: "#0ea5e9" },
  { label: "Adapted Text", color: "#22c55e" },
  { label: "Simplified Text", color: "#14b8a6" },
  { label: "Sentence Analysis", color: "#f97316" },
  { label: "Glossary", color: "#eab308" },
  { label: "Phrases & Collocations", color: "#10b981" },
  { label: "Flashcard Review", color: "#f59e0b" },
  { label: "Spelling Game", color: "#ec4899" },
  { label: "Vocab Quiz", color: "#06b6d4" },
  { label: "Reading Test", color: "#ef4444" },
  { label: "Grammar Quiz", color: "#d946ef" },
  { label: "Grammar Game", color: "#84cc16" },
  { label: "AI Tutor", color: "#a855f7" },
];
// AI_USAGE_KEYS + AI_USAGE_COLORS (labels mirror dashboard.features.*).
const TD_AI_SERIES = [
  { label: "Before You Read", color: "#f43f5e" },
  { label: "Summary", color: "#3b82f6" },
  { label: "Mind Map", color: "#8b5cf6" },
  { label: "Text Visualization", color: "#0ea5e9" },
  { label: "Adapted Text", color: "#22c55e" },
  { label: "Simplified Text", color: "#14b8a6" },
  { label: "Sentence Analysis", color: "#f97316" },
  { label: "Generate Glossary", color: "#eab308" },
  { label: "Phrases & Collocations", color: "#10b981" },
  { label: "Grammar Analysis", color: "#d946ef" },
  { label: "AI Tutor", color: "#a855f7" },
];
// VocabularyGrowthChart's STUDENT_COLORS, indexed by student order.
const TD_GROWTH_COLORS = ["#3b82f6", "#ef4444", "#22c55e", "#f97316", "#8b5cf6", "#14b8a6", "#ec4899", "#eab308", "#06b6d4", "#a855f7"];

/** Mirrors getQuartileColor in utils/teacherDashboardMetrics.ts. */
function tdQuartileColors(values: number[]): string[] {
  const sorted = values.map((v, i) => ({ v, i })).sort((a, b) => a.v - b.v);
  const out = new Array<string>(values.length);
  sorted.forEach((s, i) => {
    out[s.i] = TD_QUARTILE_COLORS[Math.min(3, Math.floor((i * 4) / values.length))];
  });
  return out;
}

/* Mini recharts scaffold — 320×150 viewBox with margins for the y tick labels
   (left) and the -45°-rotated student names (bottom), like the live charts'
   XAxis angle={-45} textAnchor="end". */
const TD_PLOT = { x0: 30, x1: 314, top: 10, base: 116, labelY: 126 };
const TD_BAR_W = 17;
const TD_STEP = (TD_PLOT.x1 - TD_PLOT.x0) / TD_STUDENTS.length;
const tdBarX = (i: number) => TD_PLOT.x0 + i * TD_STEP + (TD_STEP - TD_BAR_W) / 2;
const tdBarCX = (i: number) => tdBarX(i) + TD_BAR_W / 2;
const tdY = (v: number, max: number) => TD_PLOT.base - (v / max) * (TD_PLOT.base - TD_PLOT.top);

/** CartesianGrid (dashed) + YAxis ticks + rotated XAxis student names. */
function TdChartAxes({ yMax, yTicks }: { yMax: number; yTicks: number[] }) {
  return (
    <g>
      {TD_STUDENTS.map((_, i) => (
        <line key={`v${i}`} x1={tdBarCX(i)} y1={TD_PLOT.top} x2={tdBarCX(i)} y2={TD_PLOT.base} stroke="var(--lp-rule)" strokeWidth="0.4" opacity="0.3" />
      ))}
      {yTicks.map((tick) => (
        <g key={`h${tick}`}>
          <line x1={TD_PLOT.x0} y1={tdY(tick, yMax)} x2={TD_PLOT.x1} y2={tdY(tick, yMax)} stroke="var(--lp-rule)" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.55" />
          <text x={TD_PLOT.x0 - 3} y={tdY(tick, yMax) + 2} textAnchor="end" fontSize="5.5" fill="var(--lp-ink-soft)">
            {tick}
          </text>
        </g>
      ))}
      <line x1={TD_PLOT.x0} y1={TD_PLOT.base} x2={TD_PLOT.x1} y2={TD_PLOT.base} stroke="var(--lp-rule)" strokeWidth="0.7" />
      {TD_STUDENTS.map((name, i) => (
        <text
          key={name}
          x={tdBarCX(i)}
          y={TD_PLOT.labelY}
          textAnchor="end"
          fontSize="6"
          fill="var(--lp-ink-soft)"
          transform={`rotate(-45 ${tdBarCX(i)} ${TD_PLOT.labelY})`}
        >
          {name}
        </text>
      ))}
    </g>
  );
}

/** Stacked Bars (stackId="a") — rows[student][series]; zero series paint nothing. */
function TdStackedBars({ rows, colors, yMax }: { rows: number[][]; colors: string[]; yMax: number }) {
  const unit = (TD_PLOT.base - TD_PLOT.top) / yMax;
  return (
    <g>
      {rows.map((row, si) => {
        let cum = 0;
        return row.map((v, ki) => {
          if (v <= 0) return null;
          const y = TD_PLOT.base - (cum + v) * unit;
          cum += v;
          return <rect key={`${si}-${ki}`} x={tdBarX(si)} y={y} width={TD_BAR_W} height={v * unit} fill={colors[ki]} />;
        });
      })}
    </g>
  );
}

/** Single-series Bar — optional per-student Cell colors and rounded tops. */
function TdSingleBars({ values, yMax, fill, colors, rounded = false }: { values: number[]; yMax: number; fill?: string; colors?: string[]; rounded?: boolean }) {
  const unit = (TD_PLOT.base - TD_PLOT.top) / yMax;
  return (
    <g>
      {values.map((v, i) =>
        v <= 0 ? null : (
          <rect key={i} x={tdBarX(i)} y={TD_PLOT.base - v * unit} width={TD_BAR_W} height={v * unit} rx={rounded ? 2 : 0} fill={colors?.[i] ?? fill} />
        ),
      )}
    </g>
  );
}

/** Dashed class-average ReferenceLine (y = the rounded classAvg, as live). */
function TdAvgLine({ avg, yMax }: { avg: number; yMax: number }) {
  return (
    <line
      x1={TD_PLOT.x0}
      y1={tdY(avg, yMax)}
      x2={TD_PLOT.x1}
      y2={tdY(avg, yMax)}
      stroke="var(--lp-ink)"
      strokeWidth="0.6"
      strokeDasharray="3 2"
      opacity="0.45"
    />
  );
}

/** Wrapped legend chips — the rounded-sm color squares the live charts use. */
function TdLegend({ items }: { items: Array<{ label: string; color: string }> }) {
  return (
    <div className="mt-1.5 flex flex-wrap gap-x-2 gap-y-1">
      {items.map((it) => (
        <span key={it.label} className="inline-flex items-center gap-1 text-[7px] leading-none text-[var(--lp-ink-soft)]">
          <span className="h-1.5 w-1.5 shrink-0 rounded-sm" style={{ background: it.color }} />
          {it.label}
        </span>
      ))}
    </div>
  );
}

/** The small period / time-range pill buttons (variant default = filled). */
function TdPills({ options, active }: { options: string[]; active: string }) {
  return (
    <div className="mb-1.5 flex flex-wrap gap-1">
      {options.map((o) => (
        <span
          key={o}
          className={`rounded-md border px-1.5 py-0.5 text-[7px] font-medium leading-none ${
            o === active
              ? "border-transparent bg-[var(--lp-accent)] text-white"
              : "border-[var(--lp-rule)] text-[var(--lp-ink-soft)]"
          }`}
        >
          {o}
        </span>
      ))}
    </div>
  );
}

/** Chart card — mirrors the live `rounded-xl border bg-card p-4` cards. */
function TdCard({ title, headerRight, children }: { title: string; headerRight?: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--lp-rule)] p-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-[10px] font-semibold text-[var(--lp-ink-soft)]">{title}</p>
        {headerRight != null && <p className="text-[9px] text-[var(--lp-ink-soft)]">{headerRight}</p>}
      </div>
      {children}
    </div>
  );
}

/** The Total/Avg strip under the titles of ReadingTexts/TotalVocabulary/AiFeatures. */
function TdTotalAvgRow({ total, avg }: { total: string; avg: string }) {
  return (
    <p className="mb-1.5 mt-0.5 flex items-center justify-between text-[8px] text-[var(--lp-ink-soft)]">
      <span>
        Total: <strong className="font-semibold tabular-nums text-[var(--lp-ink)]">{total}</strong>
      </span>
      <span>
        Avg: <strong className="font-semibold tabular-nums text-[var(--lp-ink)]">{avg}</strong>
      </span>
    </p>
  );
}

/** The "Avg: N" header chip used by ScoreDist/GrammarGame/Spelling cards. */
function TdAvgChip({ value, percent = false }: { value: string; percent?: boolean }) {
  return (
    <span>
      Avg: <strong className="font-semibold tabular-nums text-[var(--lp-ink)]">{value}{percent ? "%" : ""}</strong>
    </span>
  );
}

/** Shared slide chrome — the dialog header, description and filter row
    (class combobox + Export to Excel) every live chart sits under. */
function TeacherDashboardSlide({ children }: { children: React.ReactNode }) {
  return (
    <MockupFrame label="TEACHER DASHBOARD · Mr.🆖 ProReader">
      <div className="flex items-center gap-1.5">
        <GraduationCap className="h-4 w-4 text-[var(--lp-accent)]" />
        <span className="text-xs font-semibold text-[var(--lp-ink)]">Teacher Dashboard</span>
        <HelpCircle className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
      </div>
      <p className="mt-0.5 text-[9px] leading-snug text-[var(--lp-ink-soft)]">
        Track your students&apos; reading and learning activity, AI usage, scores, and vocabulary growth over time.
      </p>
      <div className="mb-3 mt-2 flex items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2.5 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
          Form 3B
          <ChevronsUpDown className="h-3 w-3 text-[var(--lp-ink-soft)]" />
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--lp-rule)] px-2 py-1 text-[10px] font-medium text-[var(--lp-ink-soft)]">
          <FileDown className="h-3 w-3" />
          Export to Excel
        </span>
      </div>
      <div className="space-y-3">{children}</div>
    </MockupFrame>
  );
}

/* Slide 1/5 — Daily Learning Activity · Reading Texts · Total Vocabulary */
export function TeacherDashboardActivityMockup() {
  // Per-student activity counts on the picked day (TD_DAILY_SERIES order);
  // only non-zero series paint, like the live stacked BarChart.
  const dailyRows = [
    [3, 0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0], // Chloe
    [2, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0], // Marcus
    [2, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], // Priya
    [3, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 1], // Ethan
    [3, 1, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0, 0, 0], // Sofia
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], // Liam
    [2, 0, 1, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 0, 1, 0], // Ava
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0], // Noah
    [2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1], // Isabella
    [1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0, 0], // Ryan
  ];
  const readingValues = [14, 11, 9, 10, 15, 7, 12, 5, 9, 4]; // total 96, avg 10
  const vocabValues = [186, 132, 104, 121, 172, 76, 158, 61, 98, 48]; // total 1156, avg 116

  return (
    <TeacherDashboardSlide>
      {/* DailyActivityChart: title + ‹ date › nav (forward disabled on today) */}
      <TdCard
        title="Daily Learning Activity"
        headerRight={
          <span className="inline-flex items-center gap-1">
            <ChevronLeft className="h-3 w-3" />
            <Calendar className="h-2.5 w-2.5 opacity-70" />
            <span className="tabular-nums">Nov 1, 2026</span>
            <ChevronRight className="h-3 w-3 opacity-30" />
          </span>
        }
      >
        <svg viewBox="0 0 320 150" className="mt-1 w-full">
          <TdChartAxes yMax={8} yTicks={[0, 2, 4, 6, 8]} />
          <TdStackedBars rows={dailyRows} colors={TD_DAILY_SERIES.map((s) => s.color)} yMax={8} />
        </svg>
        <TdLegend items={TD_DAILY_SERIES} />
      </TdCard>

      {/* ReadingTextsChart: Total/Avg strip, period pills, quartile bars + avg line */}
      <TdCard title="Reading Texts">
        <TdTotalAvgRow total="96" avg="10" />
        <TdPills options={["All", "1W", "2W", "1M", "2M", "3M", "6M", "9M", "1Y"]} active="All" />
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={16} yTicks={[0, 4, 8, 12, 16]} />
          <TdAvgLine avg={10} yMax={16} />
          <TdSingleBars values={readingValues} yMax={16} colors={tdQuartileColors(readingValues)} rounded />
        </svg>
        <TdLegend items={TD_QUARTILE_LEGEND} />
      </TdCard>

      {/* TotalVocabularyChart: same layout, no period pills */}
      <TdCard title="Total Vocabulary">
        <TdTotalAvgRow total="1156" avg="116" />
        <svg viewBox="0 0 320 150" className="mt-2 w-full">
          <TdChartAxes yMax={200} yTicks={[0, 50, 100, 150, 200]} />
          <TdAvgLine avg={116} yMax={200} />
          <TdSingleBars values={vocabValues} yMax={200} colors={tdQuartileColors(vocabValues)} rounded />
        </svg>
        <TdLegend items={TD_QUARTILE_LEGEND} />
      </TdCard>
    </TeacherDashboardSlide>
  );
}

/* Slide 2/5 — Avg Learning Progress · AI Features Usage · Reading Test Score */
export function TeacherDashboardProgressMockup() {
  const progressValues = [92, 78, 63, 74, 88, 52, 85, 41, 66, 38]; // avg 68%
  // Per-student AI usage (TD_AI_SERIES order); totals 82, avg 8.
  const aiRows = [
    [0, 6, 4, 0, 0, 0, 0, 5, 0, 0, 3], // Chloe
    [0, 4, 0, 0, 3, 0, 0, 0, 0, 2, 0], // Marcus
    [0, 3, 0, 0, 0, 0, 0, 2, 0, 0, 0], // Priya
    [0, 4, 3, 0, 0, 0, 0, 0, 0, 2, 3], // Ethan
    [2, 5, 0, 4, 0, 0, 0, 4, 0, 0, 0], // Sofia
    [0, 1, 0, 0, 0, 0, 0, 2, 0, 0, 0], // Liam
    [0, 4, 2, 0, 2, 0, 0, 0, 3, 0, 0], // Ava
    [0, 0, 0, 0, 0, 0, 0, 1, 0, 0, 0], // Noah
    [0, 3, 0, 0, 0, 1, 0, 0, 0, 0, 2], // Isabella
    [0, 1, 0, 0, 0, 0, 0, 1, 0, 0, 0], // Ryan
  ];
  // Reading Test scores per bucket (0-25/26-50/51-75/76-100) per student.
  const testDistRows = [
    [0, 0, 1, 4],
    [0, 1, 2, 2],
    [0, 1, 3, 1],
    [0, 0, 3, 2],
    [0, 0, 1, 4],
    [1, 2, 2, 0],
    [0, 1, 2, 2],
    [2, 2, 1, 0],
    [0, 1, 3, 1],
    [2, 2, 1, 0],
  ];

  return (
    <TeacherDashboardSlide>
      {/* AvgProgressChart: Avg in the title row, quartile bars, 0-100 domain */}
      <TdCard title="Avg Learning Progress" headerRight={<TdAvgChip value="68" percent />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={100} yTicks={[0, 25, 50, 75, 100]} />
          <TdAvgLine avg={68} yMax={100} />
          <TdSingleBars values={progressValues} yMax={100} colors={tdQuartileColors(progressValues)} rounded />
        </svg>
        <TdLegend items={TD_QUARTILE_LEGEND} />
      </TdCard>

      {/* AiFeaturesChart: Total/Avg strip, stacked bars (11 series) + avg line */}
      <TdCard title="AI Features Usage">
        <TdTotalAvgRow total="82" avg="8" />
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={20} yTicks={[0, 5, 10, 15, 20]} />
          <TdAvgLine avg={8.2} yMax={20} />
          <TdStackedBars rows={aiRows} colors={TD_AI_SERIES.map((s) => s.color)} yMax={20} />
        </svg>
        <TdLegend items={TD_AI_SERIES} />
      </TdCard>

      {/* ScoreDistChart (Reading Test): stacked bucket counts, no ref line */}
      <TdCard title="Reading Test Score" headerRight={<TdAvgChip value="72" />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={6} yTicks={[0, 2, 4, 6]} />
          <TdStackedBars rows={testDistRows} colors={TD_SCORE_BUCKETS.map((b) => b.fill)} yMax={6} />
        </svg>
        <TdLegend items={TD_SCORE_BUCKETS.map((b) => ({ label: b.range, color: b.fill }))} />
      </TdCard>
    </TeacherDashboardSlide>
  );
}

/* Slide 3/5 — Vocab Quiz Score · Grammar Quiz Score · Grammar Game Score */
export function TeacherDashboardQuizScoresMockup() {
  const quizDistRows = [
    [0, 0, 1, 5],
    [0, 1, 2, 2],
    [0, 1, 3, 1],
    [0, 1, 2, 2],
    [0, 0, 2, 4],
    [1, 2, 1, 0],
    [0, 1, 2, 2],
    [2, 1, 1, 0],
    [0, 1, 3, 1],
    [1, 2, 1, 0],
  ];
  const grammarQuizDistRows = [
    [0, 1, 2, 2],
    [0, 1, 3, 1],
    [1, 2, 2, 0],
    [0, 1, 2, 1],
    [0, 1, 2, 2],
    [1, 2, 1, 0],
    [0, 1, 2, 2],
    [2, 2, 0, 0],
    [1, 2, 1, 0],
    [2, 2, 0, 0],
  ];
  // GrammarGameChart: per-student avg game score, lime bars + avg line, no legend.
  const gameScores = [88, 72, 55, 66, 84, 47, 81, 39, 58, 35]; // avg 63

  return (
    <TeacherDashboardSlide>
      <TdCard title="Vocab Quiz Score" headerRight={<TdAvgChip value="74" />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={6} yTicks={[0, 2, 4, 6]} />
          <TdStackedBars rows={quizDistRows} colors={TD_SCORE_BUCKETS.map((b) => b.fill)} yMax={6} />
        </svg>
        <TdLegend items={TD_SCORE_BUCKETS.map((b) => ({ label: b.range, color: b.fill }))} />
      </TdCard>

      <TdCard title="Grammar Quiz Score" headerRight={<TdAvgChip value="65" />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={5} yTicks={[0, 1, 2, 3, 4, 5]} />
          <TdStackedBars rows={grammarQuizDistRows} colors={TD_SCORE_BUCKETS.map((b) => b.fill)} yMax={5} />
        </svg>
        <TdLegend items={TD_SCORE_BUCKETS.map((b) => ({ label: b.range, color: b.fill }))} />
      </TdCard>

      <TdCard title="Grammar Game Score" headerRight={<TdAvgChip value="63" />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={100} yTicks={[0, 25, 50, 75, 100]} />
          <TdAvgLine avg={63} yMax={100} />
          <TdSingleBars values={gameScores} yMax={100} fill="#84cc16" rounded />
        </svg>
      </TdCard>
    </TeacherDashboardSlide>
  );
}

/* Slide 4/5 — Grammar Game Accuracy · Spelling Score · Spelling Accuracy */
export function TeacherDashboardSpellingMockup() {
  const gameAccDistRows = [
    [0, 0, 1, 3],
    [0, 1, 2, 1],
    [0, 2, 2, 0],
    [0, 1, 2, 1],
    [0, 0, 2, 2],
    [1, 2, 1, 0],
    [0, 1, 2, 1],
    [2, 1, 1, 0],
    [1, 2, 1, 0],
    [1, 2, 1, 0],
  ];
  // SpellingScoreChart / SpellingAccuracyChart: single bars + avg line, no legend.
  const spellingScores = [92, 76, 61, 70, 85, 52, 82, 44, 64, 40]; // avg 67
  const spellingAccuracies = [95, 82, 68, 76, 90, 58, 88, 49, 70, 45]; // avg 72%

  return (
    <TeacherDashboardSlide>
      <TdCard title="Grammar Game Accuracy" headerRight={<TdAvgChip value="68" />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={4} yTicks={[0, 1, 2, 3, 4]} />
          <TdStackedBars rows={gameAccDistRows} colors={TD_SCORE_BUCKETS.map((b) => b.fill)} yMax={4} />
        </svg>
        <TdLegend items={TD_SCORE_BUCKETS.map((b) => ({ label: b.range, color: b.fill }))} />
      </TdCard>

      <TdCard title="Spelling Score" headerRight={<TdAvgChip value="67" />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={100} yTicks={[0, 25, 50, 75, 100]} />
          <TdAvgLine avg={67} yMax={100} />
          <TdSingleBars values={spellingScores} yMax={100} fill="#a855f7" rounded />
        </svg>
      </TdCard>

      <TdCard title="Spelling Accuracy" headerRight={<TdAvgChip value="72" percent />}>
        <svg viewBox="0 0 320 150" className="w-full">
          <TdChartAxes yMax={100} yTicks={[0, 25, 50, 75, 100]} />
          <TdAvgLine avg={72} yMax={100} />
          <TdSingleBars values={spellingAccuracies} yMax={100} fill="#ec4899" rounded />
        </svg>
      </TdCard>
    </TeacherDashboardSlide>
  );
}

/* Slide 5/5 — Vocabulary Growth · Class Reading Comprehension Skill Profile */

/** Monotone-ish 30-day growth series (8 weekly-ish points, deterministic). */
function tdGrowLine(start: number, end: number): number[] {
  const pts: number[] = [];
  for (let i = 0; i < 8; i++) {
    const t = i / 7;
    const wobble = ((i * 7 + start) % 5) - 2; // deterministic -2..2 wiggle
    pts.push(Math.max(0, Math.round(start + (end - start) * t + wobble * (1 - t))));
  }
  pts[7] = end;
  return pts;
}

/** Catmull-Rom → cubic Bézier, approximating recharts' type="monotone". */
function tdSmoothPath(pts: Array<{ x: number; y: number }>): string {
  if (pts.length < 2) return "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[Math.max(0, i - 1)];
    const p1 = pts[i];
    const p2 = pts[i + 1];
    const p3 = pts[Math.min(pts.length - 1, i + 2)];
    const c1x = (p1.x + (p2.x - p0.x) / 6).toFixed(1);
    const c1y = (p1.y + (p2.y - p0.y) / 6).toFixed(1);
    const c2x = (p2.x - (p3.x - p1.x) / 6).toFixed(1);
    const c2y = (p2.y - (p3.y - p1.y) / 6).toFixed(1);
    d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${p2.x} ${p2.y}`;
  }
  return d;
}

const TD_RADAR_CX = 160;
const TD_RADAR_CY = 70;
const TD_RADAR_R = 52;
const TD_SKILL_LABELS = ["Main Idea", "Detail", "Inference", "Vocabulary", "Author's Purpose"];
const TD_SKILL_VALUES = [78, 71, 58, 81, 66]; // weakest → Inference

function tdRadarPoint(i: number, r: number): { x: number; y: number } {
  const ang = ((-90 + i * 72) * Math.PI) / 180;
  return { x: TD_RADAR_CX + r * Math.cos(ang), y: TD_RADAR_CY + r * Math.sin(ang) };
}

function tdRadarPoly(values: number[], max = 100): string {
  return values
    .map((v, i) => {
      const p = tdRadarPoint(i, (v / max) * TD_RADAR_R);
      return `${p.x.toFixed(1)},${p.y.toFixed(1)}`;
    })
    .join(" ");
}

export function TeacherDashboardGrowthMockup() {
  // Vocabulary totals at Nov 1 with their 30-day starting points.
  const growthSeries = [
    { name: "Chloe", start: 154, end: 186 },
    { name: "Marcus", start: 111, end: 132 },
    { name: "Priya", start: 88, end: 104 },
    { name: "Ethan", start: 103, end: 121 },
    { name: "Sofia", start: 143, end: 172 },
    { name: "Liam", start: 68, end: 76 },
    { name: "Ava", start: 133, end: 158 },
    { name: "Noah", start: 56, end: 61 },
    { name: "Isabella", start: 84, end: 98 },
    { name: "Ryan", start: 44, end: 48 },
  ];
  const growthXs = Array.from({ length: 8 }, (_, i) => TD_PLOT.x0 + (i * (TD_PLOT.x1 - TD_PLOT.x0)) / 7);
  const growthPaths = growthSeries.map((s) => {
    const pts = tdGrowLine(s.start, s.end).map((v, i) => ({ x: growthXs[i], y: tdY(v, 200) }));
    return { name: s.name, line: tdSmoothPath(pts), area: `${tdSmoothPath(pts)} L ${TD_PLOT.x1} ${TD_PLOT.base} L ${TD_PLOT.x0} ${TD_PLOT.base} Z` };
  });

  return (
    <TeacherDashboardSlide>
      {/* VocabularyGrowthChart: 13 time-range pills ("1M" active), smooth
          monotone areas (fillOpacity 0.1), toggle-chip legend */}
      <TdCard title="Vocabulary Growth">
        <TdPills options={["1W", "2W", "3W", "1M", "2M", "3M", "4M", "5M", "6M", "9M", "1Y", "2Y", "3Y"]} active="1M" />
        <svg viewBox="0 0 320 134" className="w-full">
          {[0, 50, 100, 150, 200].map((tick) => (
            <g key={tick}>
              <line x1={TD_PLOT.x0} y1={tdY(tick, 200)} x2={TD_PLOT.x1} y2={tdY(tick, 200)} stroke="var(--lp-rule)" strokeWidth="0.4" strokeDasharray="2 2" opacity="0.55" />
              <text x={TD_PLOT.x0 - 3} y={tdY(tick, 200) + 2} textAnchor="end" fontSize="5.5" fill="var(--lp-ink-soft)">
                {tick}
              </text>
            </g>
          ))}
          <line x1={TD_PLOT.x0} y1={TD_PLOT.base} x2={TD_PLOT.x1} y2={TD_PLOT.base} stroke="var(--lp-rule)" strokeWidth="0.7" />
          {growthPaths.map((g) => (
            <path key={`a-${g.name}`} d={g.area} fill={TD_GROWTH_COLORS[TD_STUDENTS.indexOf(g.name)]} opacity="0.1" />
          ))}
          {growthPaths.map((g) => (
            <path key={`l-${g.name}`} d={g.line} fill="none" stroke={TD_GROWTH_COLORS[TD_STUDENTS.indexOf(g.name)]} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" />
          ))}
          {[
            { label: "Oct 3", x: TD_PLOT.x0, anchor: "start" as const },
            { label: "Oct 10", x: 101, anchor: "middle" as const },
            { label: "Oct 17", x: 172, anchor: "middle" as const },
            { label: "Oct 24", x: 243, anchor: "middle" as const },
            { label: "Oct 31", x: TD_PLOT.x1, anchor: "end" as const },
          ].map((d) => (
            <text key={d.label} x={d.x} y={126} textAnchor={d.anchor} fontSize="6" fill="var(--lp-ink-soft)">
              {d.label}
            </text>
          ))}
        </svg>
        <TdLegend items={TD_STUDENTS.map((name, i) => ({ label: name, color: TD_GROWTH_COLORS[i] }))} />
      </TdCard>

      {/* SkillAveragesChart: dashed pentagon PolarGrid, teal radar (0.4 fill),
          "Students: 10" chip and the "Focus area" footer */}
      <TdCard
        title="Class Reading Comprehension Skill Profile"
        headerRight={
          <span>
            Students: <strong className="font-semibold tabular-nums text-[var(--lp-ink)]">10</strong>
          </span>
        }
      >
        <svg viewBox="0 0 320 134" className="w-full">
          {/* concentric rings (0/25/50/75/100%) + spokes, dashed like PolarGrid */}
          {[13, 26, 39, 52].map((r) => (
            <polygon
              key={r}
              points={[0, 1, 2, 3, 4].map((i) => { const p = tdRadarPoint(i, r); return `${p.x.toFixed(1)},${p.y.toFixed(1)}`; }).join(" ")}
              fill="none"
              stroke="var(--lp-rule)"
              strokeWidth="0.5"
              strokeDasharray="2 2"
              opacity="0.7"
            />
          ))}
          {[0, 1, 2, 3, 4].map((i) => {
            const p = tdRadarPoint(i, TD_RADAR_R);
            return <line key={`spoke${i}`} x1={TD_RADAR_CX} y1={TD_RADAR_CY} x2={p.x} y2={p.y} stroke="var(--lp-rule)" strokeWidth="0.5" opacity="0.7" />;
          })}
          <polygon points={tdRadarPoly(TD_SKILL_VALUES)} fill="#14b8a6" fillOpacity="0.4" stroke="#14b8a6" strokeWidth="1.2" strokeLinejoin="round" />
          {TD_SKILL_LABELS.map((label, i) => {
            const p = tdRadarPoint(i, TD_RADAR_R);
            const cos = Math.cos(((-90 + i * 72) * Math.PI) / 180);
            const sin = Math.sin(((-90 + i * 72) * Math.PI) / 180);
            const anchor = cos > 0.3 ? "start" : cos < -0.3 ? "end" : "middle";
            const x = anchor === "start" ? p.x + 5 : anchor === "end" ? p.x - 5 : p.x;
            const y = i === 0 ? p.y - 6 : sin > 0.5 ? p.y + 9 : p.y + 3;
            return (
              <text key={label} x={x} y={y} textAnchor={anchor} fontSize="6" fill="var(--lp-ink-soft)">
                {label}
              </text>
            );
          })}
        </svg>
        <p className="mt-0.5 text-center text-[8px] text-[var(--lp-ink-soft)]">
          Focus area: <span className="font-medium text-[var(--lp-ink)]">Inference</span>
        </p>
      </TdCard>
    </TeacherDashboardSlide>
  );
}

/* ── 7. ASSIGNMENTS — two faithful, static mockups of the real /assignments pages ── */
// Both mirror the live components with static <span>s standing in for buttons:
//  - AssignmentDetailMockup → /assignments/[id] teacher view (AssignmentStats + roster table)
//  - AssignmentsListMockup  → /assignments with the "My Assignments" tab active
//    (header tabs, saved-roster bar, status filter, assignment cards with teacher actions)

// Tier colors mirror TIER_COLORS in utils/assignmentStats.ts, and the 70/50
// thresholds mirror PASS_THRESHOLD / STRUGGLE_THRESHOLD there.
const TIER = { below: "#ef4444", mid: "#f59e0b", pass: "#22c55e" } as const;
const tierColor = (score: number) => (score < 50 ? TIER.below : score < 70 ? TIER.mid : TIER.pass);

/** Per-activity accents mirror ACTIVITY_META in components/Assignments/AssignmentStats.tsx. */
const ROSTER_ACTIVITIES = [
  { key: "test", label: "Reading test", icon: BookOpenCheck, accent: "#14b8a6" },
  { key: "vocab", label: "Vocab quiz", icon: ClipboardList, accent: "#3b82f6" },
  { key: "spell", label: "Spelling", icon: SpellCheck, accent: "#ec4899" },
  { key: "gq", label: "Grammar quiz", icon: GraduationCap, accent: "#d946ef" },
  { key: "gg", label: "Grammar game", icon: Gamepad2, accent: "#f59e0b" },
] as const;

export function AssignmentDetailMockup() {
  // Performance-by-activity chart data — hardest (lowest mean) at the top,
  // exactly like the real AssignmentStats bar chart.
  const performance = [
    { key: "gg", mean: 48 },
    { key: "gq", mean: 64 },
    { key: "spell", mean: 72 },
    { key: "vocab", mean: 78 },
    { key: "test", mean: 81 },
  ] as const;

  // Participation & mastery cards — attempted/pass/avg kept consistent with
  // the chart means above and the 28-student roster.
  const participation: Record<
    string,
    { attempted: number; pass: number; mid: number; below: number; passRate: number; avg: number }
  > = {
    test: { attempted: 24, pass: 18, mid: 4, below: 2, passRate: 75, avg: 81 },
    vocab: { attempted: 22, pass: 16, mid: 4, below: 2, passRate: 73, avg: 78 },
    spell: { attempted: 20, pass: 13, mid: 5, below: 2, passRate: 65, avg: 72 },
    gq: { attempted: 18, pass: 9, mid: 6, below: 3, passRate: 50, avg: 64 },
    gg: { attempted: 15, pass: 5, mid: 6, below: 4, passRate: 33, avg: 48 },
  };
  const total = 28;

  // Students needing attention — every chip score is below the 50 threshold.
  const atRisk = [
    { name: "Priya K.", email: "priya.k@school.edu.hk", weak: [{ key: "gg", score: 45 }] },
    { name: "Wong Ka-ho", email: "khwong@school.edu.hk", weak: [{ key: "gq", score: 42 }, { key: "gg", score: 38 }] },
    { name: "Johnson A.", email: "a.johnson@school.edu.hk", weak: [{ key: "spell", score: 48 }] },
  ] as const;

  // Roster rows — score columns match the real activity meta; the table loads
  // sorted by student name asc (the real default sort). Scores render as blue
  // drill-down links, missing scores as "-", empty view dates as "Never".
  const roster = [
    { name: "Chloe L.", email: "chloe.l@school.edu.hk", progress: 100, scores: { test: 92, vocab: 88, spell: 90, gq: 85, gg: 80 }, viewed: "Jun 9, 2026, 02:22 PM" },
    { name: "Ethan W.", email: "ethan.w@school.edu.hk", progress: 24, scores: { test: null, vocab: null, spell: null, gq: null, gg: null }, viewed: "Never" },
    { name: "Johnson A.", email: "a.johnson@school.edu.hk", progress: 60, scores: { test: 66, vocab: 60, spell: 48, gq: 52, gg: 55 }, viewed: "Jun 6, 2026, 11:05 AM" },
    { name: "Marcus T.", email: "marcus.t@school.edu.hk", progress: 80, scores: { test: 74, vocab: 70, spell: 78, gq: 72, gg: 68 }, viewed: "Jun 8, 2026, 09:10 AM" },
  ] as const;

  const labelFor = (key: string) => ROSTER_ACTIVITIES.find((a) => a.key === key)!.label;

  return (
    <MockupFrame label="ASSIGNMENT DETAIL · Mr.🆖 ProReader">
      {/* ── back row (real page: ghost Button + ArrowLeft) ── */}
      <div className="flex">
        <span className="inline-flex items-center gap-1 text-[10px] font-medium text-[var(--lp-ink-soft)]">
          <ArrowLeft className="h-3 w-3" /> Back
        </span>
      </div>

      {/* ── header card: title / subject / badges + meta row ── */}
      <div className="mt-2 rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate font-display text-sm font-bold text-[var(--lp-ink)]">
              DSE 2023 Paper 1 — Reading
            </p>
            <p className="mt-0.5 text-[9px] text-[var(--lp-ink-soft)]">English · Paper 1</p>
          </div>
          <div className="flex shrink-0 items-center gap-1">
            {/* Badge variant="default" */}
            <span className="rounded-md bg-[var(--lp-accent)] px-1.5 py-0.5 text-[8px] font-semibold text-white">
              Active
            </span>
            {/* Badge variant="destructive" — past due with progress < 100% */}
            <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[8px] font-semibold text-white">
              Overdue
            </span>
          </div>
        </div>
        <p className="mt-1.5 text-[9px] leading-snug text-[var(--lp-ink-soft)]">
          Read the passage and complete all sections before the deadline.
        </p>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-[var(--lp-rule)] pt-2 text-[9px] text-[var(--lp-ink-soft)]">
          <span className="inline-flex items-center gap-1 text-red-500">
            <Calendar className="h-2.5 w-2.5" /> Due Jun 12, 2026
          </span>
          <span className="inline-flex items-center gap-1">
            <BadgeCheck className="h-2.5 w-2.5" /> Completed: 18/28 students
          </span>
          <span className="inline-flex items-center gap-1">
            <TrendingUp className="h-2.5 w-2.5" /> Avg progress: 64%
          </span>
        </div>
      </div>

      {/* ── export button (right-aligned outline Button, like the real page) ── */}
      <div className="mt-2 flex justify-end">
        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--lp-rule)] px-2 py-1 text-[9px] font-medium text-[var(--lp-ink)]">
          <Download className="h-2.5 w-2.5" /> Export to Excel
        </span>
      </div>

      {/* ── "Class insights" section heading (AssignmentStats SectionHeading) ── */}
      <div className="mt-2.5 flex items-center gap-1.5">
        <span className="flex h-5 w-5 items-center justify-center rounded-md bg-[var(--lp-accent)]/10 text-[var(--lp-accent)]">
          <Sparkles className="h-3 w-3" />
        </span>
        <div>
          <p className="text-[9px] font-semibold leading-tight text-[var(--lp-ink)]">Class insights</p>
          <p className="text-[7px] text-[var(--lp-ink-soft)]">Aggregated performance across all assigned students.</p>
        </div>
      </div>

      {/* ── overview strip — mirrors the real StatCard layout (icon+label → value → sub) ── */}
      <div className="mt-1.5 grid grid-cols-4 gap-1.5">
        <div className="rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2">
          <div className="flex items-center gap-1 text-[7px] text-[var(--lp-ink-soft)]">
            <Users className="h-2 w-2 text-[var(--lp-accent)]" /> Students assessed
          </div>
          <div className="mt-0.5 font-display text-sm font-bold tabular-nums text-[var(--lp-ink)]">
            24<span className="text-[9px] font-normal text-[var(--lp-ink-soft)]"> / 28</span>
          </div>
          <div className="text-[6.5px] text-[var(--lp-ink-soft)]">have at least one score</div>
        </div>
        <div className="rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2">
          <div className="flex items-center gap-1 text-[7px] text-[var(--lp-ink-soft)]">
            <TrendingUp className="h-2 w-2 text-emerald-500" /> Avg participation
          </div>
          <div className="mt-0.5 font-display text-sm font-bold tabular-nums text-[var(--lp-ink)]">71%</div>
          <div className="text-[6.5px] text-[var(--lp-ink-soft)]">across all activities</div>
        </div>
        <div className="rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2">
          <div className="flex items-center gap-1 text-[7px] text-[var(--lp-ink-soft)]">
            <Award className="h-2 w-2 text-indigo-500" /> Class average
          </div>
          <div className="mt-0.5 font-display text-sm font-bold tabular-nums text-[var(--lp-ink)]">69</div>
          <div className="text-[6.5px] text-[var(--lp-ink-soft)]">all attempts</div>
        </div>
        <div className="rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2">
          <div className="flex items-center gap-1 text-[7px] text-[var(--lp-ink-soft)]">
            <TriangleAlert className="h-2 w-2 text-amber-500" /> Needing attention
          </div>
          <div className="mt-0.5 font-display text-sm font-bold tabular-nums text-amber-500">3</div>
          <div className="text-[6.5px] text-[var(--lp-ink-soft)]">below 50</div>
        </div>
      </div>

      {/* ── performance by activity (static bar chart, hardest at the top) ── */}
      <div className="mt-1.5 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2.5">
        <div className="flex items-start justify-between gap-2">
          <div>
            <p className="text-[8px] font-semibold text-[var(--lp-ink-soft)]">Performance by activity</p>
            <p className="text-[6.5px] text-[var(--lp-ink-soft)] opacity-70">Mean score (0–100), hardest at the top</p>
          </div>
          <div className="flex flex-wrap items-center justify-end gap-x-1.5 gap-y-0.5">
            <span className="inline-flex items-center gap-0.5 text-[6.5px] text-[var(--lp-ink-soft)]">
              <span className="h-1.5 w-1.5 rounded-sm" style={{ background: TIER.below }} /> Struggling
            </span>
            <span className="inline-flex items-center gap-0.5 text-[6.5px] text-[var(--lp-ink-soft)]">
              <span className="h-1.5 w-1.5 rounded-sm" style={{ background: TIER.mid }} /> Developing
            </span>
            <span className="inline-flex items-center gap-0.5 text-[6.5px] text-[var(--lp-ink-soft)]">
              <span className="h-1.5 w-1.5 rounded-sm" style={{ background: TIER.pass }} /> Mastery
            </span>
            <span className="inline-flex items-center gap-0.5 text-[6.5px] text-[var(--lp-ink-soft)]">
              <span className="h-0 w-2 border-t border-dashed border-[var(--lp-ink-soft)]" /> Pass (70)
            </span>
          </div>
        </div>
        <div className="relative mt-1.5 space-y-1.5">
          {/* dashed pass line across the bar area (labels are w-14 + gap-1.5) */}
          <span
            aria-hidden="true"
            className="absolute top-0 h-full border-l border-dashed border-[var(--lp-ink-soft)]"
            style={{ left: "calc(62px + (100% - 62px) * 0.7)" }}
          />
          {performance.map((d) => (
            <div key={d.key} className="flex items-center gap-1.5">
              <span className="w-14 shrink-0 truncate text-right text-[7.5px] text-[var(--lp-ink-soft)]">
                {labelFor(d.key)}
              </span>
              <div className="relative h-2.5 flex-1">
                <div
                  className="h-full rounded-r-sm"
                  style={{ width: `${d.mean}%`, background: tierColor(d.mean) }}
                />
                <span
                  className="absolute top-1/2 -translate-y-1/2 text-[7px] font-medium tabular-nums text-[var(--lp-ink)]"
                  style={{ left: `calc(${d.mean}% + 3px)` }}
                >
                  {d.mean}
                </span>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* ── participation & mastery grid (5 ParticipationCards) ── */}
      <div className="mt-1.5 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2.5">
        <p className="text-[8px] font-semibold text-[var(--lp-ink-soft)]">Participation &amp; mastery</p>
        <div className="mt-1.5 grid grid-cols-5 gap-1.5">
          {ROSTER_ACTIVITIES.map((a) => {
            const p = participation[a.key];
            const notStarted = total - p.attempted;
            const Icon = a.icon;
            return (
              <div key={a.key} className="rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/50 px-1.5 py-1.5">
                <div className="flex items-center gap-0.5">
                  <span style={{ color: a.accent }}>
                    <Icon className="h-2 w-2" />
                  </span>
                  <span className="truncate text-[6.5px] font-medium text-[var(--lp-ink)]/80">{a.label}</span>
                </div>
                <div className="mt-1 flex items-end justify-between gap-1">
                  <div>
                    <div className="text-[10px] font-bold leading-none tabular-nums text-[var(--lp-ink)]">
                      {Math.round((p.attempted / total) * 100)}%
                    </div>
                    <div className="mt-0.5 text-[6px] text-[var(--lp-ink-soft)]">attempted {p.attempted}/{total}</div>
                  </div>
                  <div className="text-right">
                    <div className="text-[10px] font-bold leading-none tabular-nums text-[var(--lp-ink)]">{p.passRate}%</div>
                    <div className="mt-0.5 text-[6px] text-[var(--lp-ink-soft)]">passed</div>
                  </div>
                </div>
                {/* tier distribution strip: below / mid / pass / not started */}
                <div className="mt-1.5 flex h-1 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
                  <div style={{ width: `${(p.below / total) * 100}%`, background: TIER.below }} />
                  <div style={{ width: `${(p.mid / total) * 100}%`, background: TIER.mid }} />
                  <div style={{ width: `${(p.pass / total) * 100}%`, background: TIER.pass }} />
                  {notStarted > 0 && (
                    <div className="bg-[var(--lp-ink-soft)]/20" style={{ width: `${(notStarted / total) * 100}%` }} />
                  )}
                </div>
                <div className="mt-1 flex items-center justify-between text-[6px] tabular-nums text-[var(--lp-ink-soft)]">
                  <span>Avg: {p.avg}</span>
                  <span>{p.pass}/{p.attempted}</span>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* ── students needing attention (at-risk list with weak-area chips) ── */}
      <div className="mt-1.5 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2.5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <p className="text-[8px] font-semibold text-[var(--lp-ink-soft)]">Students needing attention</p>
            <p className="text-[6.5px] text-[var(--lp-ink-soft)] opacity-70">Scored below 50 in at least one activity</p>
          </div>
          <span className="rounded-md bg-[var(--lp-paper-2)] px-1.5 py-0.5 text-[7px] font-semibold tabular-nums text-[var(--lp-ink-soft)]">
            3
          </span>
        </div>
        <ul className="mt-1 divide-y divide-[var(--lp-rule)]">
          {atRisk.map((s) => (
            <li key={s.name} className="flex flex-wrap items-center gap-x-2 gap-y-0.5 py-1.5">
              <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-[var(--lp-paper-2)] text-[7px] font-bold text-[var(--lp-ink)]">
                {s.name[0]}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-[8px] font-medium leading-tight text-[var(--lp-ink)]">{s.name}</p>
                <p className="truncate text-[6.5px] leading-tight text-[var(--lp-ink-soft)]">{s.email}</p>
              </div>
              <div className="flex items-center gap-1">
                <span className="text-[6.5px] text-[var(--lp-ink-soft)]">Needs support in</span>
                {s.weak.map((w) => (
                  <span
                    key={w.key}
                    className="inline-flex items-center gap-0.5 rounded-md bg-red-100 px-1 py-0.5 text-[6.5px] font-medium tabular-nums text-red-700 dark:bg-red-900/40 dark:text-red-300"
                  >
                    {labelFor(w.key)}
                    <span className="text-red-500 dark:text-red-400">{w.score}</span>
                  </span>
                ))}
              </div>
            </li>
          ))}
        </ul>
      </div>

      {/* ── roster table (8 sortable columns, faithful header labels) — scrolls
          horizontally on narrow screens, like the real /assignments/[id] page ── */}
      <div className="mt-1.5 overflow-x-auto rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)]">
        <table className="w-full border-collapse text-[var(--lp-ink)]">
          <thead>
            <tr className="border-b border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 text-[7px] uppercase tracking-wide text-[var(--lp-ink-soft)]">
              <th className="px-1.5 py-1.5 text-left font-semibold">
                <span className="inline-flex items-center gap-0.5">Student <ChevronsUpDown className="h-1.5 w-1.5 opacity-50" /></span>
              </th>
              <th className="px-1 py-1.5 text-left font-semibold">
                <span className="inline-flex items-center gap-0.5">Progress <ChevronsUpDown className="h-1.5 w-1.5 opacity-50" /></span>
              </th>
              {ROSTER_ACTIVITIES.map((a) => (
                <th key={a.key} className="px-1 py-1.5 text-center font-semibold">
                  <span className="inline-flex items-center gap-0.5 whitespace-nowrap">
                    {a.label} <ChevronsUpDown className="h-1.5 w-1.5 opacity-50" />
                  </span>
                </th>
              ))}
              <th className="px-1.5 py-1.5 text-right font-semibold">
                <span className="inline-flex items-center gap-0.5">Last viewed <ChevronsUpDown className="h-1.5 w-1.5 opacity-50" /></span>
              </th>
            </tr>
          </thead>
          <tbody>
            {roster.map((r, i) => (
              <tr key={r.name} className={`text-[8px] ${i !== roster.length - 1 ? "border-b border-[var(--lp-rule)]" : ""}`}>
                <td className="px-1.5 py-1.5">
                  <div className="flex items-center gap-1.5">
                    <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--lp-paper-2)] text-[8px] font-bold text-[var(--lp-ink)]">
                      {r.name[0]}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-[8px] font-medium leading-tight">{r.name}</div>
                      <div className="truncate text-[6.5px] leading-tight text-[var(--lp-ink-soft)]">{r.email}</div>
                    </div>
                  </div>
                </td>
                <td className="px-1 py-1.5">
                  <div className="flex items-center gap-1">
                    <div className="h-1 w-8 overflow-hidden rounded-full bg-[var(--lp-rule)]">
                      <div className="h-full bg-[var(--lp-accent)]" style={{ width: `${r.progress}%` }} />
                    </div>
                    <span className="text-[7px] tabular-nums text-[var(--lp-ink-soft)]">{r.progress}%</span>
                  </div>
                </td>
                {ROSTER_ACTIVITIES.map((a) => (
                  <td key={a.key} className="px-0.5 py-1.5 text-center tabular-nums">
                    {/* real page: blue drill-down link; "-" when not attempted */}
                    {r.scores[a.key] == null ? (
                      <span className="text-[var(--lp-ink-soft)]">-</span>
                    ) : (
                      <span className="text-blue-600 dark:text-blue-400">{r.scores[a.key]}</span>
                    )}
                  </td>
                ))}
                <td className="px-1.5 py-1.5 text-right text-[6.5px] tabular-nums text-[var(--lp-ink-soft)]">
                  {r.viewed}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </MockupFrame>
  );
}

/* ── 7b. ASSIGNMENTS LIST — /assignments with the "My Assignments" tab active ── */
// Mirrors AssignmentsList: header + SegmentedTabs (admin view), the collapsed
// saved-roster bar (PresetsSection), the status filter + create button row and
// assignment cards with teacher actions. Pagination is omitted — it only
// renders past 10 assignments.
export function AssignmentsListMockup() {
  const cards = [
    {
      title: "DSE 2023 Paper 1 — Reading",
      subject: "English · Paper 1",
      status: "active" as const,
      overdue: true,
      description: "Read the passage and complete all sections before the deadline.",
      due: "Overdue",
      dueRed: true,
      completed: "18/28",
      avg: 64,
      archiveLabel: "Archive",
    },
    {
      title: "The Water Cycle — Comprehension",
      subject: "Geography",
      status: "active" as const,
      overdue: false,
      description: "Read about how water moves through its cycle, then answer the questions.",
      due: "Due Jun 26, 2026",
      dueRed: false,
      completed: "9/24",
      avg: 38,
      archiveLabel: "Archive",
    },
    {
      title: "News Clip — Plastic-free Week",
      subject: "English · Reading",
      status: "archived" as const,
      overdue: false,
      description: "Summarise the article and list three plastic-free swaps from the text.",
      due: "Due May 2, 2026",
      dueRed: false,
      completed: "22/26",
      avg: 91,
      archiveLabel: "Unarchive",
    },
  ];

  return (
    <MockupFrame label="MY ASSIGNMENTS · Mr.🆖 ProReader">
      {/* ── header row: title + help + view switch (SegmentedTabs) ── */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5">
          <ClipboardCheck className="h-4 w-4 text-[var(--lp-accent)]" />
          <span className="font-display text-sm font-bold text-[var(--lp-ink)]">My Assignments</span>
          <HelpCircle className="h-3 w-3 text-[var(--lp-ink-soft)]" />
        </div>
        {/* SegmentedTabs — "My Assignments" active */}
        <div className="flex gap-0.5 rounded-lg bg-[var(--lp-paper-2)] p-0.5">
          <span className="rounded-md bg-[var(--lp-surface)] px-2 py-0.5 text-[9px] font-medium text-[var(--lp-ink)] shadow-sm">
            My Assignments
          </span>
          <span className="rounded-md px-2 py-0.5 text-[9px] font-medium text-[var(--lp-ink-soft)]">
            All Teachers
          </span>
        </div>
      </div>

      {/* ── saved rosters bar (PresetsSection, collapsed) ── */}
      <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1 text-[9px] text-[var(--lp-ink-soft)]">
          <Bookmark className="h-2.5 w-2.5" />
          Saved rosters
          <span className="rounded-md bg-[var(--lp-paper-2)] px-1 py-px text-[7px] font-semibold text-[var(--lp-ink-soft)]">3</span>
          <ChevronDown className="h-2.5 w-2.5" />
        </span>
        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--lp-rule)] px-2 py-1 text-[9px] font-medium text-[var(--lp-ink)]">
          <Plus className="h-2.5 w-2.5" /> Create roster
        </span>
      </div>

      {/* ── status filter + create assignment row ── */}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <span className="inline-flex items-center gap-3 rounded-lg border border-[var(--lp-rule)] px-2 py-1 text-[9px] font-medium text-[var(--lp-ink)]">
          All <ChevronDown className="h-2.5 w-2.5 text-[var(--lp-ink-soft)]" />
        </span>
        <span className="flex-1" />
        <span className="inline-flex items-center gap-1 rounded-lg border border-[var(--lp-rule)] px-2 py-1 text-[9px] font-medium text-[var(--lp-ink)]">
          <Plus className="h-2.5 w-2.5" /> Create assignment
        </span>
      </div>

      {/* ── assignment cards ── */}
      <div className="mt-2 space-y-2">
        {cards.map((c) => (
          <div
            key={c.title}
            className={`overflow-hidden rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] ${
              c.status === "archived" ? "opacity-60" : ""
            }`}
          >
            <div className="px-3 pb-1 pt-2.5">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-[11px] font-semibold text-[var(--lp-ink)]">{c.title}</p>
                  <p className="mt-0.5 text-[8px] text-[var(--lp-ink-soft)]">{c.subject}</p>
                </div>
                <div className="flex shrink-0 items-center gap-1">
                  {c.status === "active" ? (
                    <span className="rounded-md bg-[var(--lp-accent)] px-1.5 py-0.5 text-[8px] font-semibold text-white">
                      Active
                    </span>
                  ) : (
                    <span className="rounded-md bg-[var(--lp-paper-2)] px-1.5 py-0.5 text-[8px] font-semibold text-[var(--lp-ink-soft)]">
                      Archived
                    </span>
                  )}
                  {c.overdue && (
                    <span className="rounded-md bg-red-600 px-1.5 py-0.5 text-[8px] font-semibold text-white">
                      Overdue
                    </span>
                  )}
                </div>
              </div>
            </div>
            <div className="px-3 pb-2">
              <p className="mt-0.5 line-clamp-2 text-[9px] text-[var(--lp-ink-soft)]">{c.description}</p>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[8.5px] text-[var(--lp-ink-soft)]">
                <span className={`inline-flex items-center gap-1 ${c.dueRed ? "text-red-500" : ""}`}>
                  <Calendar className="h-2.5 w-2.5" /> {c.due}
                </span>
                <span className="inline-flex items-center gap-1">
                  <BadgeCheck className="h-2.5 w-2.5" /> Completed: {c.completed} students
                </span>
                <span className="inline-flex items-center gap-1">
                  <TrendingUp className="h-2.5 w-2.5" /> Avg progress: {c.avg}%
                </span>
              </div>
              {/* teacher action row */}
              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 border-t border-[var(--lp-rule)] pt-1.5">
                <span className="inline-flex items-center gap-0.5 text-[8.5px] text-[var(--lp-ink-soft)]">
                  <BookOpen className="h-2.5 w-2.5" /> View session
                </span>
                <span className="inline-flex items-center gap-0.5 text-[8.5px] text-[var(--lp-ink-soft)]">
                  <Pencil className="h-2.5 w-2.5" /> Edit
                </span>
                <span className="inline-flex items-center gap-0.5 text-[8.5px] text-[var(--lp-ink-soft)]">
                  {c.status === "active" ? <Archive className="h-2.5 w-2.5" /> : <ArchiveRestore className="h-2.5 w-2.5" />}
                  {c.archiveLabel}
                </span>
                <span className="inline-flex items-center gap-0.5 text-[8.5px] text-red-500">
                  <Trash2 className="h-2.5 w-2.5" /> Delete
                </span>
              </div>
            </div>
          </div>
        ))}
      </div>
    </MockupFrame>
  );
}

/* ── 8a. VOCABULARY — Words table screen (faithful, static) ── */
// Mirrors the My Vocabulary page with the Words tab active: page header (title +
// stat cards) + the Review Auto Select pill toolbar (sits ABOVE the tab strip,
// left of Export) + 7-tab strip + sortable word table + pagination.
export function WordsTableMockup() {
  // Overview stat cards (word stats — the page header on the Words tab).
  // The Total Words card breaks the bank down by source: Own · Teacher · Student.
  const wordStats = [
    // Word of the Day renders FIRST on the real page (VocabularyContainer) — hidden
    // only in the staff student view, which this mockup does not depict.
    { label: "Word of the Day", value: "gather", icon: CalendarDays, color: "text-emerald-600", sub: "🔥 3 · Tap to learn today's word", wotd: true },
    { label: "Total Words", value: "128", icon: BookMarked, color: "text-[var(--lp-ink)]", sub: "Own: 96 · Teacher: 20 · Student: 12", wotd: false },
    { label: "Due for Review", value: "14", icon: Clock, color: "text-orange-500", sub: null, wotd: false },
    { label: "Mastered", value: "47", icon: CheckCircle2, color: "text-green-500", sub: null, wotd: false },
    { label: "New Words", value: "21", icon: Brain, color: "text-blue-500", sub: null, wotd: false },
  ];

  // Full 7-tab strip matches the real page; static (Words active).
  const tabs = [
    { key: "table", label: "Words", icon: TableIcon },
    { key: "phrases", label: "Phrases", icon: Combine },
    { key: "flashcard", label: "Flashcard", icon: Layers },
    { key: "spelling", label: "Spelling", icon: SpellCheck },
    { key: "quiz", label: "Quiz", icon: ClipboardList },
    { key: "lists", label: "Review Lists", icon: ListPlus },
    { key: "history", label: "History", icon: History },
  ];

  // Mastery level badges: 0 New → 5 Mastered (gray→red→orange→yellow→blue→green ramp).
  const masteryStyle: Record<string, string> = {
    "5": "bg-green-100 text-green-700 dark:bg-green-900/40 dark:text-green-400",
    "4": "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-400",
    "3": "bg-yellow-100 text-yellow-700 dark:bg-yellow-900/40 dark:text-yellow-400",
    "2": "bg-orange-100 text-orange-700 dark:bg-orange-900/40 dark:text-orange-400",
    "1": "bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-400",
    "0": "bg-gray-100 text-gray-600 dark:bg-gray-800 dark:text-gray-400",
  };
  const masteryLabel: Record<string, string> = {
    "5": "Mastered", "4": "L4", "3": "L3", "2": "L2", "1": "L1", "0": "New",
  };
  const ratingDot: Record<string, string> = {
    easy: "bg-green-500", medium: "bg-yellow-500", hard: "bg-red-500", none: "bg-gray-300 dark:bg-gray-600",
  };
  const ratingLabel: Record<string, string> = { easy: "Easy", medium: "Medium", hard: "Hard", none: "—" };

  type Level = "0" | "1" | "2" | "3" | "4" | "5";
  type Rating = "easy" | "medium" | "hard" | "none";
  type Source = "own" | "teacher" | "student";

  // Source badge styles mirror VocabularyTable.tsx: Own = slate,
  // Teacher = purple, Student = blue (student-shared words).
  const sourceStyle: Record<Source, string> = {
    own: "bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-400",
    teacher: "bg-purple-100 text-purple-700 dark:bg-purple-900/30 dark:text-purple-300",
    student: "bg-blue-100 text-blue-700 dark:bg-blue-900/30 dark:text-blue-300",
  };
  const sourceLabel: Record<Source, string> = { own: "Own", teacher: "Teacher", student: "Student" };

  const wordRows: { word: string; pos: string; def: string; zh: string; source: Source; rating: Rating; level: Level }[] = [
    { word: "flourish", pos: "verb", def: "to grow or develop successfully", zh: "茁壯成長", source: "own", rating: "easy", level: "5" },
    { word: "luminous", pos: "adj.", def: "full of light; brightly glowing", zh: "發光的", source: "own", rating: "medium", level: "4" },
    { word: "inefficient", pos: "adj.", def: "not using time or energy well", zh: "效率低的", source: "teacher", rating: "hard", level: "2" },
    { word: "defenders", pos: "noun", def: "people who support or protect", zh: "捍衛者", source: "student", rating: "hard", level: "1" },
    { word: "verdict", pos: "noun", def: "a formal decision or judgment", zh: "裁決", source: "own", rating: "none", level: "0" },
  ];

  return (
    <MockupFrame label="MY VOCABULARY · Mr.🆖 ProReader">
      {/* title row */}
      <div className="flex items-center gap-2">
        <BookMarked className="h-4 w-4 text-indigo-500" />
        <span className="font-display text-base font-semibold text-[var(--lp-ink)]">My Vocabulary</span>
        <HelpCircle className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
      </div>

      {/* 5 stat cards — Word of the Day first, as on the real page */}
      <div className="mt-3 grid grid-cols-5 gap-2">
        {wordStats.map((s) => (
          <div key={s.label} className={
            s.wotd
              ? "rounded-lg border border-amber-300/70 bg-gradient-to-br from-amber-50 to-emerald-50 dark:border-amber-700/50 dark:from-amber-950/30 dark:to-emerald-950/30 p-2"
              : "rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2"
          }>
            <div className="flex items-center gap-1 text-[var(--lp-ink-soft)]">
              <s.icon className={`h-3 w-3 ${s.color}`} />
              <span className="truncate text-[8px] uppercase tracking-wide">{s.label}</span>
            </div>
            <div className={`mt-0.5 font-display text-lg font-bold ${s.color}`}>{s.value}</div>
            {s.sub && <div className="text-[7px] leading-tight text-[var(--lp-ink-soft)]">{s.sub}</div>}
          </div>
        ))}
      </div>

      {/* toolbar — Review Auto Select pill (left) + Export (right). On the real
          page this row renders ABOVE the tab strip, on Words/Phrases tabs only. */}
      <div className="mt-3 flex items-center gap-2">
        {/* AutoSelectPanel — primary-tinted pill: BookOpen + "Review" label +
            a solid primary "Auto Select" trigger with a chevron */}
        <span className="inline-flex items-center gap-1.5 rounded-lg border border-[var(--lp-accent)]/25 bg-[var(--lp-accent)]/5 py-0.5 pl-2 pr-0.5 shadow-sm">
          <span className="flex items-center gap-1 text-[10px] font-semibold text-[var(--lp-accent)]">
            <BookOpen className="h-3 w-3" />
            Review
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--lp-accent)] px-1.5 py-1 text-[9px] font-medium text-white shadow-sm">
            Auto Select
            <ChevronDown className="h-2.5 w-2.5" />
          </span>
        </span>
        <span className="flex-1" />
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
          <Download className="h-3 w-3" /> Export
        </span>
      </div>

      {/* tab strip — 7 tabs match the real page; Words active */}
      <div className="mt-2.5 flex flex-wrap gap-1 border-b border-[var(--lp-rule)]">
        {tabs.map((tb) => {
          const active = tb.key === "table";
          return (
            <span
              key={tb.key}
              className={`flex items-center gap-1 px-2 py-1.5 text-[10px] font-medium -mb-px border-b-2 transition-colors ${
                active
                  ? "border-[var(--lp-accent)] text-[var(--lp-accent)]"
                  : "border-transparent text-[var(--lp-ink-soft)]"
              }`}
            >
              <tb.icon className="h-3 w-3" />
              {tb.label}
            </span>
          );
        })}
      </div>

      {/* meta row */}
      <div className="mt-2 flex items-center justify-between text-[9px] text-[var(--lp-ink-soft)]">
        <span>Showing 5 of 128 words</span>
        <span>Page 1 of 3</span>
      </div>

      {/* table */}
      <div className="mt-1.5 overflow-hidden rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)]">
        <table className="w-full border-collapse">
          <thead>
            <tr className="border-b border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 text-[8px] uppercase tracking-wide text-[var(--lp-ink-soft)]">
              <th className="px-2 py-1.5 text-left font-semibold">Word</th>
              <th className="hidden px-1.5 py-1.5 text-left font-semibold sm:table-cell">PoS</th>
              <th className="px-1.5 py-1.5 text-left font-semibold">Definition</th>
              <th className="px-1.5 py-1.5 text-left font-semibold">中文</th>
              <th className="hidden px-1.5 py-1.5 text-center font-semibold sm:table-cell">Source</th>
              <th className="hidden px-1.5 py-1.5 text-center font-semibold sm:table-cell">Rating</th>
              <th className="px-2 py-1.5 text-center font-semibold">Level</th>
            </tr>
          </thead>
          <tbody>
            {wordRows.map((r, i) => (
              <tr
                key={r.word}
                className={`text-[10px] text-[var(--lp-ink)] ${i !== wordRows.length - 1 ? "border-b border-[var(--lp-rule)]" : ""}`}
              >
                <td className="px-2 py-1.5 font-medium">
                  <span className="inline-flex items-center gap-1">
                    <Volume2 className="h-3 w-3 text-[var(--lp-ink-soft)]" />
                    {r.word}
                  </span>
                </td>
                <td className="hidden px-1.5 py-1.5 sm:table-cell">
                  <span className="italic text-[var(--lp-ink-soft)]">{r.pos}</span>
                </td>
                <td className="max-w-[110px] truncate px-1.5 py-1.5">{r.def}</td>
                <td className="px-1.5 py-1.5 text-[var(--lp-ink-soft)]">{r.zh}</td>
                <td className="hidden px-1.5 py-1.5 text-center sm:table-cell">
                  <span className={`inline-flex rounded px-1.5 py-0.5 text-[8px] font-medium ${sourceStyle[r.source]}`}>
                    {sourceLabel[r.source]}
                  </span>
                </td>
                <td className="hidden px-1.5 py-1.5 text-center sm:table-cell">
                  <span className="inline-flex items-center gap-1 text-[9px] text-[var(--lp-ink-soft)]">
                    <span className={`h-1.5 w-1.5 rounded-full ${ratingDot[r.rating]}`} />
                    {ratingLabel[r.rating]}
                  </span>
                </td>
                <td className="px-2 py-1.5 text-center">
                  <span className={`inline-flex rounded px-1.5 py-0.5 text-[8px] font-medium ${masteryStyle[r.level]}`}>
                    {masteryLabel[r.level]}
                  </span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* pagination */}
      <div className="mt-2 flex items-center justify-between text-[9px] text-[var(--lp-ink-soft)]">
        <span className="inline-flex items-center gap-1">
          Per page:
          {[25, 50, 75, 100].map((n, idx) => (
            <span
              key={n}
              className={`rounded px-1 py-0.5 ${idx === 1 ? "bg-[var(--lp-accent)] font-medium text-white" : ""}`}
            >
              {n}
            </span>
          ))}
        </span>
        <span className="inline-flex items-center gap-1">
          <ChevronRight className="h-3 w-3 rotate-180" />
          <span className="rounded bg-[var(--lp-accent)] px-1.5 py-0.5 font-medium text-white">1</span>
          <span>2</span>
          <span>3</span>
          <ChevronRight className="h-3 w-3" />
        </span>
      </div>
    </MockupFrame>
  );
}

/* ── 8b. VOCABULARY — Create Review List from My Own Words dialog (faithful, static) ── */
// Mirrors CreateReviewListDialog.tsx on the Review Lists tab at step 3
// (review): the AI-filled entry cards (word vs phrase pills, syllables, PoS,
// bilingual definitions, example), one failed item with Retry, and the
// Back / Save list footer. The provenance row above ties the dialog to its
// green banner entry point on the Review Lists tab.
export function CreateOwnListMockup() {
  return (
    <div className="w-full">
      {/* provenance row — where the dialog opens from */}
      <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[10px] text-[var(--lp-ink-soft)]">
        <span className="inline-flex items-center gap-1 rounded-full border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2 py-0.5 font-medium text-[var(--lp-ink)]">
          <ListPlus className="h-3 w-3 text-[var(--lp-accent)]" />
          Review Lists tab
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/5 px-2 py-0.5 font-medium text-emerald-600 dark:text-emerald-400">
          <Sparkles className="h-3 w-3" />
          Create from my own words
        </span>
        <span className="ml-auto inline-flex items-center gap-1 font-mono">
          <Keyboard className="h-3 w-3" /> type · paste · AI meanings
        </span>
      </div>

      <MockupFrame label="MY VOCABULARY · CREATE REVIEW LIST">
        {/* dialog header — Sparkles + title + the ? guide added in v8.41 */}
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 shrink-0 text-emerald-500" />
          <span className="min-w-0 truncate font-display text-sm font-semibold text-[var(--lp-ink)]">
            Create Review List from My Own Words
          </span>
          <HelpCircle className="ml-auto h-3.5 w-3.5 shrink-0 text-[var(--lp-ink-soft)]" />
        </div>
        <p className="mt-1 text-[10px] text-[var(--lp-ink-soft)]">
          Step 3 of 3 · Check the entries, edit anything, then save.
        </p>

        {/* list name + item count */}
        <div className="mt-3 flex items-center justify-between gap-2">
          <span className="truncate text-[11px] font-medium text-[var(--lp-ink)]">Words from my novel</span>
          <span className="shrink-0 text-[9px] text-[var(--lp-ink-soft)]">3 items</span>
        </div>

        {/* failed banner — AI couldn't finish one item */}
        <div className="mt-2 flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/10 px-2 py-1.5 text-[9px] text-amber-700 dark:text-amber-300">
          <TriangleAlert className="h-3 w-3 shrink-0 text-amber-500" />
          <span className="flex-1">AI couldn&rsquo;t finish 1 item. Retry, or fill them in yourself.</span>
          <span className="inline-flex shrink-0 items-center gap-0.5 rounded border border-amber-500/50 bg-[var(--lp-surface)] px-1 py-0.5 font-medium">
            <RefreshCw className="h-2.5 w-2.5" /> Retry
          </span>
        </div>
        <p className="mt-1.5 text-[9px] text-[var(--lp-ink-soft)]">
          Edit anything that looks wrong. Saving adds every item to your Words/Phrases tables, tagged
          &ldquo;Added&rdquo;.
        </p>

        {/* entry card 1 — word */}
        <div className="mt-2 rounded-lg border border-[var(--lp-rule)] p-2">
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 break-words text-[11px] font-semibold text-[var(--lp-ink)]">grudge</span>
            <span className="shrink-0 rounded bg-[var(--lp-paper-2)] px-1 py-0.5 text-[8px] font-medium text-[var(--lp-ink-soft)]">
              Word
            </span>
            <X className="ml-auto h-3 w-3 shrink-0 text-[var(--lp-ink-soft)]" />
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                Syllabification
              </div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">grudge</div>
            </div>
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                Part of Speech
              </div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">noun</div>
            </div>
          </div>
          <div className="mt-1.5 rounded border border-[var(--lp-rule)] px-1.5 py-1">
            <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
              English Definition
            </div>
            <div className="truncate text-[9px] text-[var(--lp-ink)]">
              a persistent feeling of resentment or ill will
            </div>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                中文解釋
              </div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">怨恨；芥蒂</div>
            </div>
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">Example</div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">&ldquo;She held a grudge for years.&rdquo;</div>
            </div>
          </div>
        </div>

        {/* entry card 2 — phrase (cyan pill mirrors the real phrase tag) */}
        <div className="mt-1.5 rounded-lg border border-[var(--lp-rule)] p-2">
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 break-words text-[11px] font-semibold text-[var(--lp-ink)]">take off</span>
            <span className="shrink-0 rounded bg-cyan-500/10 px-1 py-0.5 text-[8px] font-medium text-cyan-600 dark:text-cyan-400">
              Phrase
            </span>
            <span className="shrink-0 text-[8px] text-[var(--lp-ink-soft)]">Already in My Vocabulary</span>
            <X className="ml-auto h-3 w-3 shrink-0 text-[var(--lp-ink-soft)]" />
          </div>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                Part of Speech
              </div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">phrasal verb</div>
            </div>
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                English Definition
              </div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">to leave the ground and fly</div>
            </div>
          </div>
          <div className="mt-1 grid grid-cols-2 gap-1.5">
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                中文解釋
              </div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">起飛</div>
            </div>
            <div className="min-w-0 rounded border border-[var(--lp-rule)] px-1.5 py-1">
              <div className="text-[7px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">Example</div>
              <div className="truncate text-[9px] text-[var(--lp-ink)]">&ldquo;The plane took off on time.&rdquo;</div>
            </div>
          </div>
        </div>

        {/* entry card 3 — the failed item, amber border + empty fields */}
        <div className="mt-1.5 rounded-lg border border-amber-500/50 p-2">
          <div className="flex items-center gap-1.5">
            <span className="min-w-0 break-words text-[11px] font-semibold text-[var(--lp-ink)]">serendipity</span>
            <span className="shrink-0 rounded bg-[var(--lp-paper-2)] px-1 py-0.5 text-[8px] font-medium text-[var(--lp-ink-soft)]">
              Word
            </span>
            <X className="ml-auto h-3 w-3 shrink-0 text-[var(--lp-ink-soft)]" />
          </div>
          <div className="mt-1.5 rounded border border-dashed border-[var(--lp-rule)] px-1.5 py-1.5 text-center text-[8px] text-[var(--lp-ink-soft)]">
            Empty — press Retry, or type the meanings yourself
          </div>
        </div>

        {/* footer */}
        <div className="mt-2.5 flex items-center justify-end gap-2">
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2.5 py-1.5 text-[10px] font-medium text-[var(--lp-ink)]">
            <ArrowLeft className="h-3 w-3" /> Back
          </span>
          <span className="inline-flex items-center gap-1 rounded-md bg-[var(--lp-accent)] px-2.5 py-1.5 text-[10px] font-medium text-white shadow-sm">
            Save list (3)
          </span>
        </div>
      </MockupFrame>
    </div>
  );
}

/* ── 8c. VOCABULARY — Flashcard review (scripted front↔back flip) ──
// Mirrors the My Vocabulary page with the Flashcard tab active (page header +
// 7-tab strip) and the glossary flashcard game beneath (VocabularyFlashcard):
// Prioritize/Shuffle toolbar, progress row with SRS counts, the 3D flip card
// (word · syllables · part of speech on the front; EN + ZH definitions and a
// highlighted example on the back) and the Again/Hard/Good/Easy rating row.
// The card is SCRIPTED: it shows the word, flips to the definitions on its
// own, presses "Good" and advances to the next card — front → back → rate →
// next, looping. The script pauses while the mockup is scrolled out of view
// (useInView) and the flip animation is skipped under prefers-reduced-motion. */

interface MockFlashcard {
  word: string;
  syllables: string | null;
  partOfSpeech: string;
  english: string;
  chinese: string;
  example: string;
}

/* Deck words come from the hero mockup's ocean passage (CaptureBeat), so the
   landing tells one story: capture the page → review its words. */
const FLASHCARD_DECK: MockFlashcard[] = [
  {
    word: "luminous",
    syllables: "lu·mi·nous",
    partOfSpeech: "adjective",
    english: "full of light; brightly glowing",
    chinese: "發光的；明亮的",
    example: "The luminous jellyfish pulsed gently in the dark water.",
  },
  {
    word: "drift",
    syllables: null,
    partOfSpeech: "verb",
    english: "to move slowly, carried by water or wind",
    chinese: "漂流；漂移",
    example: "The boat began to drift with the tide.",
  },
  {
    word: "current",
    syllables: "cur·rent",
    partOfSpeech: "noun",
    english: "a steady flow of water in the sea or a river",
    chinese: "水流；洋流",
    example: "A cold current runs beneath the surface.",
  },
];

type FlashcardStage = "front" | "back" | "rated";

/* One beat per stage: read the word, study the definitions, watch "Good" get
   pressed before the deck advances. */
const FLASHCARD_BEAT_MS: Record<FlashcardStage, number> = {
  front: 2400,
  back: 2800,
  rated: 900,
};

export function FlashcardMockup() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const reduceMotion = useReducedMotion();
  const [cardIndex, setCardIndex] = useState(0);
  const [stage, setStage] = useState<FlashcardStage>("front");
  const [goodCount, setGoodCount] = useState(0);

  const card = FLASHCARD_DECK[cardIndex];
  const flipped = stage !== "front";

  // Script loop — re-runs on every stage/card change; paused off-screen.
  useEffect(() => {
    if (!inView) return;
    const id = setTimeout(() => {
      if (stage === "front") {
        setStage("back");
      } else if (stage === "back") {
        setGoodCount((n) => n + 1);
        setStage("rated");
      } else {
        const next = (cardIndex + 1) % FLASHCARD_DECK.length;
        if (next === 0) setGoodCount(0); // deck wrapped — fresh pass
        setCardIndex(next);
        setStage("front");
      }
    }, FLASHCARD_BEAT_MS[stage]);
    return () => clearTimeout(id);
  }, [stage, cardIndex, inView]);

  // Progress mirrors the real game bar; it creeps within a card (front 10% ·
  // back 55% · rated 100% of that card) so the loop always shows motion.
  const progress =
    ((cardIndex + (stage === "front" ? 0.1 : stage === "back" ? 0.55 : 1)) /
      FLASHCARD_DECK.length) *
    100;

  const tabs = [
    { key: "table", label: "Words", icon: TableIcon },
    { key: "phrases", label: "Phrases", icon: Combine },
    { key: "flashcard", label: "Flashcard", icon: Layers },
    { key: "spelling", label: "Spelling", icon: SpellCheck },
    { key: "quiz", label: "Quiz", icon: ClipboardList },
    { key: "lists", label: "Review Lists", icon: ListPlus },
    { key: "history", label: "History", icon: History },
  ];

  const ratings = [
    { label: "Again", classes: "border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-400" },
    { label: "Hard", classes: "border-orange-300 text-orange-600 dark:border-orange-800 dark:text-orange-400" },
    { label: "Good", classes: "border-blue-300 text-blue-600 dark:border-blue-800 dark:text-blue-400" },
    { label: "Easy", classes: "border-green-300 text-green-600 dark:border-green-800 dark:text-green-400" },
  ];

  // The back face highlights the deck word inside the example, like the real
  // card's highlightWord().
  const exampleParts = card.example.split(new RegExp(`(${card.word})`, "i"));

  return (
    <MockupFrame label="MY VOCABULARY · Mr.🆖 ProReader" frameRef={ref}>
      {/* title row */}
      <div className="flex items-center gap-2">
        <BookMarked className="h-4 w-4 text-indigo-500" />
        <span className="font-display text-base font-semibold text-[var(--lp-ink)]">My Vocabulary</span>
        <HelpCircle className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
      </div>

      {/* tab strip — 7 tabs match the real page; Flashcard active */}
      <div className="mt-3 flex flex-wrap gap-1 border-b border-[var(--lp-rule)]">
        {tabs.map((tb) => {
          const active = tb.key === "flashcard";
          return (
            <span
              key={tb.key}
              className={`flex items-center gap-1 px-2 py-1.5 text-[10px] font-medium -mb-px border-b-2 transition-colors ${
                active
                  ? "border-[var(--lp-accent)] text-[var(--lp-accent)]"
                  : "border-transparent text-[var(--lp-ink-soft)]"
              }`}
            >
              <tb.icon className="h-3 w-3" />
              {tb.label}
            </span>
          );
        })}
      </div>

      {/* toolbar — mirrors VocabularyFlashcard's Prioritize / Shuffle row */}
      <div className="mt-3 flex items-center justify-center gap-2">
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2.5 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
          <Target className="h-3 w-3" /> Prioritize hard words
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2.5 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
          <Shuffle className="h-3 w-3" /> Shuffle
        </span>
      </div>

      {/* progress row — remaining + live SRS counts, like the real game */}
      <div className="mx-auto mt-2.5 w-full max-w-sm space-y-1">
        <div className="flex items-center justify-between gap-2 text-[10px] text-[var(--lp-ink-soft)]">
          <span className="tabular-nums">
            {FLASHCARD_DECK.length - cardIndex} / {FLASHCARD_DECK.length} remaining
          </span>
          <span className="inline-flex items-center gap-1 font-medium tabular-nums">
            <span className="text-rose-500">Again 0</span>
            <span className="text-[var(--lp-rule)]">|</span>
            <span className="text-orange-500">Hard 0</span>
            <span className="text-[var(--lp-rule)]">|</span>
            <span className="text-blue-500">Good {goodCount}</span>
            <span className="text-[var(--lp-rule)]">|</span>
            <span className="text-green-500">Easy 0</span>
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-[var(--lp-paper-2)]">
          <div
            className="h-full rounded-full bg-gradient-to-r from-[var(--lp-accent)] to-[var(--lp-accent)]/60 transition-[width] duration-500"
            style={{ width: `${progress}%` }}
          />
        </div>
      </div>

      {/* the card — scripted 3D flip, same faces as VocabularyFlashcard */}
      <div className="relative mx-auto mt-3 h-60 w-full max-w-sm perspective-1000">
        <motion.div
          className="absolute inset-0 transform-style-preserve-3d"
          initial={false}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ duration: reduceMotion ? 0 : 0.55, ease: "easeInOut" }}
        >
          {/* front — word · syllables · part of speech */}
          <div className="absolute inset-0 backface-hidden flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-[var(--lp-rule)] bg-gradient-to-br from-[var(--lp-surface)] via-[var(--lp-surface)] to-[var(--lp-accent)]/5 p-5 shadow-lg">
            <div className="flex items-center gap-2">
              <span className="font-display text-3xl font-extrabold tracking-tight text-[var(--lp-ink)]">
                {card.word}
              </span>
              <Volume2 className="h-4 w-4 text-[var(--lp-ink-soft)]" />
            </div>
            {card.syllables && (
              <span className="text-sm font-medium text-[var(--lp-ink-soft)]">{card.syllables}</span>
            )}
            <span className="rounded-full bg-[var(--lp-accent)]/10 px-3 py-0.5 text-[11px] font-medium text-[var(--lp-accent)]">
              {card.partOfSpeech}
            </span>
            <span className="absolute bottom-3 text-[10px] text-[var(--lp-ink-soft)]">Click to flip</span>
          </div>

          {/* back — EN + ZH definitions + example with the word highlighted */}
          <div className="absolute inset-0 backface-hidden rotate-y-180 flex flex-col justify-center gap-1.5 rounded-xl border-2 border-emerald-200 bg-gradient-to-br from-[var(--lp-surface)] via-[var(--lp-surface)] to-emerald-100 p-4 shadow-lg dark:border-emerald-800 dark:to-emerald-950/50">
            <div className="flex items-center justify-center gap-1.5">
              <span className="font-display text-lg font-extrabold text-[var(--lp-ink)]">{card.word}</span>
              <Volume2 className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
              {card.syllables && (
                <span className="text-[10px] text-[var(--lp-ink-soft)]">{card.syllables}</span>
              )}
            </div>
            <div className="rounded-md bg-[var(--lp-paper-2)]/60 px-2.5 py-1">
              <div className="text-[8px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                English Definition
              </div>
              <div className="text-[11px] leading-snug text-[var(--lp-ink)]">{card.english}</div>
            </div>
            <div className="rounded-md bg-[var(--lp-paper-2)]/60 px-2.5 py-1">
              <div className="text-[8px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                中文解釋
              </div>
              <div className="text-[11px] leading-snug text-[var(--lp-ink)]">{card.chinese}</div>
            </div>
            <div className="rounded-md bg-[var(--lp-paper-2)]/60 px-2.5 py-1">
              <div className="text-[8px] font-medium uppercase tracking-wide text-[var(--lp-ink-soft)]">
                Example 例句
              </div>
              <div className="text-[10px] italic leading-snug text-[var(--lp-ink)]">
                &ldquo;
                {exampleParts.map((part, i) =>
                  part.toLowerCase() === card.word ? (
                    <span key={i} className="font-semibold not-italic text-[var(--lp-accent)]">
                      {part}
                    </span>
                  ) : (
                    part
                  )
                )}
                &rdquo;
              </div>
            </div>
          </div>
        </motion.div>
      </div>

      {/* SRS rating row — space reserved while hidden so the flip never
          changes the document height (same trick as the real game) */}
      <div className="mx-auto mt-3 w-full max-w-sm">
        <div
          className={`text-center text-[10px] text-[var(--lp-ink-soft)] transition-opacity duration-200 ${
            flipped ? "opacity-100" : "opacity-0"
          }`}
        >
          How well did you know this?
        </div>
        <div
          className={`mt-1 grid grid-cols-4 gap-1.5 ${flipped ? "" : "invisible"}`}
          aria-hidden={!flipped}
        >
          {ratings.map((r) => (
            <span
              key={r.label}
              className={`rounded-md border px-1 py-1 text-center text-[10px] font-medium transition-colors duration-150 ${
                r.label === "Good" && stage === "rated"
                  ? "border-blue-500 bg-blue-500 text-white shadow-sm"
                  : r.classes
              }`}
            >
              {r.label}
            </span>
          ))}
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 8d. VOCABULARY — Student analytics (faithful, static) ──
// Mirrors /vocabulary?view=analytics (staff view) with the Overview tab
// active, split across two shorter slides: shared chrome (page header +
// My vocabulary/Student analytics switch, the staff filter bar, the
// Overview/Review sessions/Activity tabs + time range), then the top half of
// the Overview tab per slide — stat cards, the daily-activity chart, the
// mastery distribution and review modes, then review-accuracy history,
// most-missed words and the per-student table with the footnote. */

/** Shared slide chrome — page header, scope switch, staff filter bar and the
    tab row (Overview active) every Overview-tab card sits under. */
function VocabularyAnalyticsSlide({ children }: { children: React.ReactNode }) {
  return (
    <MockupFrame label="STUDENT ANALYTICS · Mr.🆖 ProReader">
      {/* Page header + My vocabulary / Student analytics switch (SegmentedTabs) */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--lp-ink)]">
          <BarChart3 className="h-4 w-4 text-indigo-500" />
          Student analytics
          <HelpCircle className="h-3 w-3 text-muted-foreground" />
        </h3>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            My vocabulary
          </span>
          <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-medium text-[var(--lp-ink)] shadow-sm">
            Student analytics
          </span>
        </div>
      </div>

      {/* Staff filter bar — scope label + class & student pickers */}
      <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-2 py-1.5">
        <span className="flex items-center gap-1 text-[8.5px] font-medium text-muted-foreground">
          <Users className="h-3 w-3" />
          Students in your classes
        </span>
        <div className="ml-auto flex items-center gap-1.5">
          <span className="inline-flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1 text-[9px] text-[var(--lp-ink)]">
            My Classes
            <ChevronsUpDown className="h-2.5 w-2.5 text-muted-foreground" />
          </span>
          <span className="inline-flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1 text-[9px] text-[var(--lp-ink)]">
            All students
            <ChevronsUpDown className="h-2.5 w-2.5 text-muted-foreground" />
          </span>
        </div>
      </div>

      {/* Overview / Review sessions / Activity + time range */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-medium text-[var(--lp-ink)] shadow-sm">
            Overview
          </span>
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            Review sessions
          </span>
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            Activity
          </span>
        </div>
        <div className="flex gap-1 rounded-lg bg-muted p-1">
          {["All time", "7 days", "30 days", "90 days"].map((r, i) => (
            <span
              key={r}
              className={`rounded-md px-2 py-1 text-[8.5px] font-medium ${
                i === 2
                  ? "bg-background text-[var(--lp-ink)] shadow-sm"
                  : "text-muted-foreground"
              }`}
            >
              {r}
            </span>
          ))}
        </div>
      </div>

      <div className="space-y-2">{children}</div>
    </MockupFrame>
  );
}

/** Percent badge — green ≥ 80, amber ≥ 50, red below. */
const vaPctBadge = (v: number) =>
  `rounded-full px-1.5 py-0.5 text-[8px] font-semibold tabular-nums ${
    v >= 80
      ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
      : v >= 50
        ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
        : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
  }`;

/* Slide 1/2 — stat cards · Daily activity · Mastery levels + Review modes */
export function VocabularyAnalyticsOverviewMockup() {
  // 8 overview stat cards — mirrors Stat in LearnDashboardView.tsx + the icon/
  // tone choices in VocabularyDashboardView.tsx.
  const stats: { icon: typeof BookMarked; tone: string; label: string; value: string; hint?: string }[] = [
    { icon: BookMarked, tone: "text-primary", label: "Word bank", value: "372", hint: "358 words · 14 phrases" },
    { icon: Trophy, tone: "text-green-500", label: "Mastered (L5)", value: "118", hint: "32% of the word bank" },
    { icon: AlarmClock, tone: "text-orange-500", label: "Due for review", value: "27", hint: "41 rated hard" },
    { icon: Brain, tone: "text-violet-500", label: "Average level", value: "2.6", hint: "0 (new) to 5 (mastered)" },
    { icon: Target, tone: "text-indigo-500", label: "Review sessions", value: "146", hint: "78% average accuracy" },
    { icon: Layers, tone: "text-sky-500", label: "Words reviewed", value: "1,284" },
    { icon: Plus, tone: "text-emerald-500", label: "Words added", value: "96" },
    { icon: Activity, tone: "text-rose-500", label: "Active days", value: "18" },
  ];

  // Daily activity — stacked reviewed/added bars + accuracy line. Colours
  // mirror COLORS in VocabularyDashboardView.tsx.
  const days = ["10-18", "10-19", "10-20", "10-21", "10-22", "10-23", "10-24"];
  const reviewed = [18, 26, 14, 32, 21, 38, 27];
  const added = [4, 2, 7, 1, 6, 3, 2];
  const accLine = "12,36 48,30 84,41 120,26 156,33 192,20 228,29";

  // Mastery levels — one bar per level, colours mirror LEVEL_COLORS.
  const levels = [
    { label: "New", count: 24, fill: "#9ca3af" },
    { label: "L1", count: 38, fill: "#ef4444" },
    { label: "L2", count: 71, fill: "#f97316" },
    { label: "L3", count: 62, fill: "#eab308" },
    { label: "L4", count: 59, fill: "#3b82f6" },
    { label: "L5", count: 118, fill: "#22c55e" },
  ];

  // Review modes table rows.
  const modes = [
    { mode: "Flashcards", icon: Layers, sessions: 82, reviewed: 712, acc: 81 },
    { mode: "Quiz", icon: ClipboardList, sessions: 39, reviewed: 356, acc: 74 },
    { mode: "Spelling", icon: SpellCheck, sessions: 25, reviewed: 216, acc: 76 },
  ];

  return (
    <VocabularyAnalyticsSlide>

        {/* Stat grid */}
        <div className="grid grid-cols-4 gap-1.5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg border bg-muted/40 px-2 py-1.5">
              <p className="flex items-center gap-1 text-[8px] text-muted-foreground">
                <s.icon className={`h-2.5 w-2.5 ${s.tone}`} />
                {s.label}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold leading-tight tabular-nums text-[var(--lp-ink)]">
                {s.value}
              </p>
              {s.hint && <p className="text-[7.5px] leading-tight text-muted-foreground">{s.hint}</p>}
            </div>
          ))}
        </div>

        {/* Daily activity — stacked bars (reviewed/added) + accuracy line */}
        <div className="rounded-lg border p-2">
          <p className="mb-1 text-[9.5px] font-semibold text-muted-foreground">Daily activity</p>
          <svg viewBox="0 0 264 96" className="w-full">
            {[20, 42, 64].map((y) => (
              <line key={y} x1="6" y1={y} x2="258" y2={y} stroke="var(--lp-rule)" strokeDasharray="2 2" strokeWidth="0.5" opacity="0.6" />
            ))}
            <line x1="6" y1="78" x2="258" y2="78" stroke="var(--lp-rule)" strokeWidth="0.7" />
            {reviewed.map((rv, i) => {
              const x = 10 + i * 36;
              const hR = rv * 1.5;
              const hA = added[i] * 1.5;
              return (
                <g key={i}>
                  <rect x={x} y={78 - hR} width="16" height={hR} fill="#38bdf8" rx="1" />
                  <rect x={x} y={78 - hR - hA} width="16" height={hA} fill="#6366f1" rx="1" />
                </g>
              );
            })}
            <polyline points={accLine} fill="none" stroke="#f97316" strokeWidth="1.6" />
            {days.map((d, i) => (
              <text key={d} x={18 + i * 36} y={88} textAnchor="middle" fontSize="6" fill="var(--lp-ink-soft)">
                {d}
              </text>
            ))}
          </svg>
          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
            {[
              { c: "#38bdf8", l: "Words reviewed" },
              { c: "#6366f1", l: "Words added" },
              { c: "#f97316", l: "Accuracy" },
            ].map((x) => (
              <span key={x.l} className="inline-flex items-center gap-0.5 text-[7.5px] text-[var(--lp-ink-soft)]">
                <span className="h-1.5 w-1.5 rounded-sm" style={{ background: x.c }} />
                {x.l}
              </span>
            ))}
          </div>
        </div>

        {/* Mastery distribution + review modes */}
        <div className="grid grid-cols-2 gap-2">
          <div className="rounded-lg border p-2">
            <p className="mb-1 text-[9.5px] font-semibold text-muted-foreground">
              Mastery levels (current word bank)
            </p>
            <svg viewBox="0 0 200 100" className="w-full">
              {[24, 46, 68].map((y) => (
                <line key={y} x1="8" y1={y} x2="192" y2={y} stroke="var(--lp-rule)" strokeDasharray="2 2" strokeWidth="0.5" opacity="0.6" />
              ))}
              <line x1="8" y1="84" x2="192" y2="84" stroke="var(--lp-rule)" strokeWidth="0.7" />
              {levels.map((lv, i) => {
                const barH = (lv.count / 118) * 66;
                return (
                  <g key={lv.label}>
                    <rect x={16 + i * 30} y={84 - barH} width="18" height={barH} fill={lv.fill} rx="1.5" />
                    <text x={25 + i * 30} y={94} textAnchor="middle" fontSize="7" fill="var(--lp-ink-soft)">
                      {lv.label}
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
          <div className="rounded-lg border p-2">
            <p className="mb-1 text-[9.5px] font-semibold text-muted-foreground">Review modes</p>
            <table className="w-full text-[8.5px]">
              <thead>
                <tr className="border-b text-left uppercase tracking-wide text-muted-foreground">
                  <th className="py-1 pr-2 font-medium">Mode</th>
                  <th className="py-1 pr-2 font-medium">Sessions</th>
                  <th className="py-1 pr-2 font-medium">Reviewed</th>
                  <th className="py-1 font-medium">Accuracy</th>
                </tr>
              </thead>
              <tbody>
                {modes.map((m) => {
                  const Icon = m.icon;
                  return (
                    <tr key={m.mode} className="border-b last:border-0">
                      <td className="py-1 pr-2">
                        <span className="flex items-center gap-1 font-medium text-[var(--lp-ink)]">
                          <Icon className="h-2.5 w-2.5 text-muted-foreground" />
                          {m.mode}
                        </span>
                      </td>
                      <td className="py-1 pr-2 tabular-nums">{m.sessions}</td>
                      <td className="py-1 pr-2 tabular-nums">{m.reviewed}</td>
                      <td className="py-1">
                        <span className={vaPctBadge(m.acc)}>{m.acc}%</span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
    </VocabularyAnalyticsSlide>
  );
}

/* Slide 2/2 — Review accuracy · Most missed words · Per-student table */
export function VocabularyAnalyticsStudentsMockup() {
  // Accuracy-over-time line (per review session).
  const historyPts = [72, 78, 69, 81, 76, 84, 79, 86];

  // Most missed words (checkbox + accuracy PercentBadge).
  const hardWords = [
    { word: "necessary", wrong: 9, attempts: 14, learners: 6 },
    { word: "receive", wrong: 7, attempts: 11, learners: 5 },
    { word: "rhythm", wrong: 6, attempts: 8, learners: 3 },
    { word: "beautiful", wrong: 3, attempts: 8, learners: 3 },
  ];

  // Per-student table — Due > 0 renders orange, Trend green, ghost "Vocabulary" action.
  const students = [
    { name: "Chloe Chan", email: "chloe.chan@school.edu.hk", bank: "96", phrases: "3 phrases", mastered: 34, due: 6, sessions: 22, acc: 84, trend: "+6", last: "31/10 14:32" },
    { name: "Marcus Wong", email: "marcus.wong@school.edu.hk", bank: "88", phrases: "5 phrases", mastered: 25, due: 9, sessions: 18, acc: 76, trend: "+4", last: "30/10 16:05" },
    { name: "Ka Yan Lam", email: "kayan.lam@school.edu.hk", bank: "74", phrases: null, mastered: 19, due: 12, sessions: 14, acc: 63, trend: "+2", last: "29/10 09:47" },
  ];

  return (
    <VocabularyAnalyticsSlide>
        {/* Review accuracy over time */}
        <div className="rounded-lg border p-2">
          <p className="mb-1 text-[9.5px] font-semibold text-muted-foreground">
            Review accuracy over time
          </p>
          <svg viewBox="0 0 264 80" className="w-full">
            {[16, 34, 52].map((y) => (
              <line key={y} x1="6" y1={y} x2="258" y2={y} stroke="var(--lp-rule)" strokeDasharray="2 2" strokeWidth="0.5" opacity="0.6" />
            ))}
            <line x1="6" y1="68" x2="258" y2="68" stroke="var(--lp-rule)" strokeWidth="0.7" />
            <polyline
              points={historyPts
                .map((v, i) => `${10 + i * 35},${68 - ((v - 60) / 40) * 52}`)
                .join(" ")}
              fill="none"
              stroke="#6366f1"
              strokeWidth="1.6"
            />
            {historyPts.map((v, i) => (
              <circle
                key={i}
                cx={10 + i * 35}
                cy={68 - ((v - 60) / 40) * 52}
                r="2"
                fill="#6366f1"
              />
            ))}
          </svg>
        </div>

        {/* Most missed words */}
        <div className="overflow-hidden rounded-lg border">
          <div className="flex items-center gap-2 px-2 pt-1.5">
            <p className="text-[9.5px] font-semibold text-muted-foreground">Most missed words</p>
            <span className="flex-1" />
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] px-1.5 py-0.5 text-[8.5px] font-medium text-[var(--lp-ink)]">
              <ListPlus className="h-2.5 w-2.5" />
              Add to review list
            </span>
          </div>
          <table className="w-full text-[8.5px]">
            <thead>
              <tr className="border-b bg-muted/40 text-left uppercase tracking-wide text-muted-foreground">
                <th className="w-6 px-2 py-1" />
                <th className="px-2 py-1 font-medium">Word</th>
                <th className="px-2 py-1 font-medium">Missed</th>
                <th className="px-2 py-1 font-medium">Students who missed it</th>
                <th className="px-2 py-1 font-medium">Accuracy</th>
              </tr>
            </thead>
            <tbody>
              {hardWords.map((w) => (
                <tr key={w.word} className="border-b last:border-0">
                  <td className="px-2 py-1">
                    <span className="inline-block h-2.5 w-2.5 rounded-sm border border-muted-foreground/50" />
                  </td>
                  <td className="px-2 py-1 font-medium text-[var(--lp-ink)]">{w.word}</td>
                  <td className="px-2 py-1 tabular-nums">{w.wrong}/{w.attempts}</td>
                  <td className="px-2 py-1 tabular-nums">{w.learners}</td>
                  <td className="px-2 py-1">
                    <span className={vaPctBadge(Math.round(((w.attempts - w.wrong) / w.attempts) * 100))}>
                      {Math.round(((w.attempts - w.wrong) / w.attempts) * 100)}%
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Per-student table */}
        <div className="space-y-1">
          <p className="text-[9.5px] font-semibold text-muted-foreground">Students</p>
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-[8.5px]">
              <thead>
                <tr className="border-b bg-muted/40 text-left uppercase tracking-wide text-muted-foreground">
                  <th className="px-2 py-1 font-medium">Student</th>
                  <th className="px-2 py-1 font-medium">Word bank</th>
                  <th className="px-2 py-1 font-medium">Mastered</th>
                  <th className="px-2 py-1 font-medium">Due</th>
                  <th className="px-2 py-1 font-medium">Sessions</th>
                  <th className="px-2 py-1 font-medium">Accuracy</th>
                  <th className="px-2 py-1 font-medium">Trend</th>
                  <th className="px-2 py-1 font-medium">Last active</th>
                  <th className="px-2 py-1" />
                </tr>
              </thead>
              <tbody>
                {students.map((s) => (
                  <tr key={s.name} className="border-b last:border-0">
                    <td className="max-w-[7rem] px-2 py-1">
                      <span className="block truncate font-medium text-[var(--lp-ink)]">{s.name}</span>
                      <span className="block truncate text-[7.5px] text-muted-foreground">{s.email}</span>
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 tabular-nums">
                      {s.bank}
                      {s.phrases && <span className="ml-1 text-[7.5px] text-muted-foreground">({s.phrases})</span>}
                    </td>
                    <td className="px-2 py-1 tabular-nums">{s.mastered}</td>
                    <td className="px-2 py-1 font-medium tabular-nums text-orange-600 dark:text-orange-400">
                      {s.due}
                    </td>
                    <td className="px-2 py-1 tabular-nums">{s.sessions}</td>
                    <td className="px-2 py-1">
                      <span className={vaPctBadge(s.acc)}>{s.acc}%</span>
                    </td>
                    <td className="px-2 py-1 font-medium tabular-nums text-green-600 dark:text-green-400">
                      {s.trend}
                    </td>
                    <td className="whitespace-nowrap px-2 py-1 text-[8px] text-muted-foreground">{s.last}</td>
                    <td className="whitespace-nowrap px-2 py-1 text-right">
                      <span className="inline-flex items-center gap-0.5 text-[8.5px] text-[var(--lp-ink-soft)]">
                        <Eye className="h-2.5 w-2.5" />
                        Vocabulary
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Footnote — mirrors vocabulary.analytics.note */}
        <p className="text-[7.5px] leading-snug text-[var(--lp-ink-soft)]">
          Word bank figures show the current state of each student&apos;s vocabulary; sessions,
          accuracy and activity cover the selected time range. Accuracy is the share of correct
          answers across review sessions.
        </p>
    </VocabularyAnalyticsSlide>
  );
}

/* ════════════════════════════════════════════════════════════════
   PRACTICE carousel slides (Chapter 04) — 10 faithful mockups.
   Each slide is a standalone view of a real in-app screen.
   ════════════════════════════════════════════════════════════════ */

/* Shared chrome for the flashcard slides: toolbar + progress row */
function FlashcardChrome() {
  return (
    <>
      {/* toolbar — Prioritize hard words · Shuffle · Regenerate */}
      <div className="mb-2 flex flex-wrap items-center justify-center gap-1.5">
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
          <Target className="h-3 w-3 text-[var(--lp-ink-soft)]" /> Prioritize hard
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
          <Shuffle className="h-3 w-3 text-[var(--lp-ink-soft)]" /> Shuffle
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink-soft)]">
          <RotateCcw className="h-3 w-3" /> Regenerate
        </span>
      </div>
      {/* progress row — remaining counter + SRS stats + bar */}
      <div className="mb-2 flex items-center justify-between font-mono text-[10px] text-[var(--lp-ink-soft)]">
        <span>3 / 12 remaining</span>
        <span className="flex items-center gap-1.5">
          <span className="text-rose-500">Again: 1</span>
          <span className="text-[var(--lp-rule)]">|</span>
          <span className="text-orange-500">Hard: 0</span>
          <span className="text-[var(--lp-rule)]">|</span>
          <span className="text-blue-500">Good: 2</span>
          <span className="text-[var(--lp-rule)]">|</span>
          <span className="text-green-500">Easy: 9</span>
        </span>
      </div>
      <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
        <div className="h-full rounded-full bg-gradient-to-r from-[var(--lp-accent)] to-[var(--lp-accent)]/60" style={{ width: "75%" }} />
      </div>
    </>
  );
}

/* ── Slide 1. Flashcard — FRONT ── */
export function FlashcardFrontMockup() {
  return (
    <MockupFrame label="FLASHCARDS · Mr.🆖 ProReader">
      <FlashcardChrome />
      {/* card — front */}
      <div className="flex h-64 w-full flex-col overflow-hidden rounded-xl border-2 border-[var(--lp-rule)] bg-gradient-to-br from-[var(--lp-surface)] via-[var(--lp-surface)] to-[var(--lp-accent)]/5 shadow-lg">
        <div className="flex flex-1 flex-col items-center justify-center px-4 text-center">
          <div className="flex items-center gap-2">
            <span className="font-display text-4xl font-extrabold text-[var(--lp-ink)]">flourish</span>
            <span className="flex h-8 w-8 items-center justify-center rounded-full bg-[var(--lp-accent)]/10">
              <Volume2 className="h-4 w-4 text-[var(--lp-ink-soft)]" />
            </span>
          </div>
          <span className="mt-2 font-mono text-base text-[var(--lp-ink-soft)]">flour·ish</span>
          <span className="mt-2 rounded-full bg-[var(--lp-accent)]/10 px-3 py-1 text-sm font-medium text-[var(--lp-accent)]">
            verb
          </span>
        </div>
        <span className="pb-4 text-center text-[10px] text-[var(--lp-ink-soft)]">
          Click to flip
        </span>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 2. Flashcard — BACK ── */
export function FlashcardBackMockup() {
  return (
    <MockupFrame label="FLASHCARDS · Mr.🆖 ProReader">
      <FlashcardChrome />
      {/* card — back */}
      <div className="relative max-h-72 w-full overflow-hidden rounded-xl border-2 border-emerald-300 bg-gradient-to-br from-[var(--lp-surface)] via-[var(--lp-surface)] to-emerald-100 p-3 shadow-lg dark:border-emerald-800 dark:to-emerald-950/50">
        <div className="flex items-center gap-2">
          <span className="font-display text-xl font-extrabold text-[var(--lp-ink)]">flourish</span>
          <Volume2 className="h-4 w-4 text-[var(--lp-ink-soft)]" />
          <span className="font-mono text-[10px] text-[var(--lp-ink-soft)]">flour·ish</span>
          <span className="ml-auto rounded-full bg-[var(--lp-accent)]/10 px-2 py-0.5 text-[10px] font-medium text-[var(--lp-accent)]">
            verb
          </span>
        </div>
        <div className="mt-2 space-y-1.5">
          <div className="rounded-lg bg-[var(--lp-paper-2)] p-2">
            <p className="text-[9px] font-semibold uppercase tracking-wide text-[var(--lp-ink-soft)]">English Definition</p>
            <p className="text-[11px] leading-snug text-[var(--lp-ink)]">to grow or develop successfully; to thrive</p>
          </div>
          <div className="rounded-lg bg-[var(--lp-paper-2)] p-2">
            <p className="text-[9px] font-semibold uppercase tracking-wide text-[var(--lp-ink-soft)]">中文解釋</p>
            <p className="text-[11px] leading-snug text-[var(--lp-ink)]">茁壯成長；繁榮</p>
          </div>
          <div className="rounded-lg bg-[var(--lp-paper-2)] p-2">
            <p className="text-[9px] font-semibold uppercase tracking-wide text-[var(--lp-ink-soft)]">Example 例句</p>
            <p className="text-[11px] leading-snug italic text-[var(--lp-ink)]">
              “They predicted recycling would{" "}
              <span className="not-italic font-semibold text-[var(--lp-accent)]">flourish</span> as the industry matured.”
            </p>
          </div>
        </div>
      </div>
      {/* SRS rating buttons */}
      <div className="mt-3">
        <p className="mb-1.5 text-center text-[10px] text-[var(--lp-ink-soft)]">How well did you know this?</p>
        <div className="grid grid-cols-4 gap-1.5">
          <span className="rounded-lg border border-rose-300 px-2 py-1.5 text-center text-[11px] font-semibold text-rose-600">Again</span>
          <span className="rounded-lg border border-orange-300 px-2 py-1.5 text-center text-[11px] font-semibold text-orange-600">Hard</span>
          <span className="rounded-lg border border-blue-300 px-2 py-1.5 text-center text-[11px] font-semibold text-blue-600">Good</span>
          <span className="rounded-lg border border-green-300 px-2 py-1.5 text-center text-[11px] font-semibold text-green-600">Easy</span>
        </div>
      </div>
    </MockupFrame>
  );
}

/* Shared header for the spelling slides — counter · streak · hint · timer + bar.
   Every number is a prop with these static defaults, so Fill Blanks /
   Scramble render exactly as before; the live mixed demo (below) builds its
   own header so the hint button can really be tapped. */
function SpellingHeader({
  mode,
  counter = "3 / 10",
  streak = 4,
  hints = 3,
  seconds = 18,
  progressPct = 30,
}: {
  mode: string;
  counter?: string;
  streak?: number;
  hints?: number;
  seconds?: number;
  progressPct?: number;
}) {
  // Timer colour mirrors the real game's timerColor (≤3s red, ≤7s yellow).
  const timerCls = seconds <= 3 ? "text-red-500" : seconds <= 7 ? "text-yellow-500" : "";
  return (
    <>
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2 text-[var(--lp-ink-soft)]">
          <span>{counter}</span>
          <span className="inline-flex items-center gap-0.5 font-semibold text-orange-500">
            <Flame className="h-3.5 w-3.5 animate-pulse" />
            {streak}
          </span>
        </div>
        <div className="flex items-center gap-2 text-[var(--lp-ink-soft)]">
          <span className="inline-flex items-center gap-0.5">
            <Lightbulb className="h-3.5 w-3.5" />
            {hints}
          </span>
          <span className={`inline-flex items-center gap-0.5 ${timerCls}`}>
            <Timer className="h-3.5 w-3.5" />
            {seconds}s
          </span>
        </div>
      </div>
      <div className="mb-3 h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
        <div
          className="h-full rounded-full bg-[var(--lp-accent)] transition-[width] duration-500"
          style={{ width: `${progressPct}%` }}
        />
      </div>
      <div className="mb-2 text-center">
        <span className="rounded-full bg-[var(--lp-rule)]/60 px-2 py-0.5 text-[10px] text-[var(--lp-ink-soft)]">{mode}</span>
      </div>
    </>
  );
}

/* Shared bottom score row for the spelling slides */
function SpellingScoreRow({ score = 340, streak = 4 }: { score?: number; streak?: number }) {
  return (
    <div className="mt-3 flex items-center justify-center gap-2 text-[11px] text-[var(--lp-ink-soft)]">
      <span>Score:</span>
      <span className="font-semibold tabular-nums text-[var(--lp-ink)]">{score}</span>
      <span className="text-[var(--lp-rule)]">|</span>
      <Flame className="h-3.5 w-3.5 text-orange-500" />
      <span className="font-semibold tabular-nums text-[var(--lp-ink)]">{streak}</span>
    </div>
  );
}

/* ── Slide 3. Spelling — Mixed Mode solo round (live) ──
   The old Listen & Type demo, re-created as a round of the solo game's
   Mixed Mode: each word rolls one of the three base challenges — Listen &
   Type, Letter Scramble, Fill Blanks — on its own clock, scored by the
   game's real rules. Scripted autoplay + tappable (see SpellingMixedLiveDemo;
   `SpellingFillBlanksMockup` / `SpellingScrambleMockup` below remain the
   static per-mode first paints). */
export function SpellingMixedLiveMockup() {
  return (
    <MockupFrame label="SPELLING · Mr.🆖 ProReader">
      <SpellingMixedLiveDemo />
    </MockupFrame>
  );
}

/* ── Slide 4. Spelling — Fill Blanks ── */
export function SpellingFillBlanksMockup() {
  return (
    <MockupFrame label="SPELLING · Mr.🆖 ProReader">
      <SpellingHeader mode="Fill Blanks" />
      <div className="rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-4">
        <p className="mb-2 flex items-center justify-center gap-1 text-center text-[11px] text-[var(--lp-ink-soft)]">
          <Eye className="h-3 w-3" /> the process by which plants use sunlight · 光合作用
        </p>
        {/* word display — letters with blanks */}
        <div className="flex justify-center gap-0.5 font-mono text-lg tracking-wider">
          {["p", "h", "o", "t", "_", "_", "_", "_", "t", "h", "_", "s", "_", "s"].map((ch, i) => (
            <span
              key={i}
              className={`inline-flex h-7 w-4 items-center justify-center ${
                ch === "_" ? "border-b-2 border-[var(--lp-accent)]" : "text-[var(--lp-ink)]"
              }`}
            >
              {ch === "_" ? "" : ch}
            </span>
          ))}
        </div>
        <div className="mt-3 w-full rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-3 py-2.5 text-center text-sm text-[var(--lp-ink-soft)]">
          Type the missing letters...
        </div>
      </div>
      <SpellingScoreRow />
    </MockupFrame>
  );
}

/* ── Slide 5. Spelling — Letter Scramble ── */
export function SpellingScrambleMockup() {
  return (
    <MockupFrame label="SPELLING · Mr.🆖 ProReader">
      <SpellingHeader mode="Letter Scramble" />
      <div className="rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-4">
        <p className="mb-2 flex items-center justify-center gap-1 text-center text-[11px] text-[var(--lp-ink-soft)]">
          <Eye className="h-3 w-3" /> to grow or develop successfully; to thrive · 茁壯成長
        </p>
        {/* assembly area */}
        <div className="flex min-h-[2.25rem] items-center justify-center border-b-2 border-dashed border-[var(--lp-rule)] p-1.5 font-mono text-lg tracking-widest text-[var(--lp-ink)]">
          F L O U
        </div>
        {/* scrambled letter tiles */}
        <div className="mt-3 flex flex-wrap justify-center gap-1.5">
          {["R", "I", "S", "H"].map((ch, i) => (
            <span
              key={i}
              className="flex h-9 w-9 items-center justify-center rounded-lg border-2 border-[var(--lp-accent)] bg-[var(--lp-accent)]/10 font-display text-sm font-semibold text-[var(--lp-accent)]"
            >
              {ch}
            </span>
          ))}
          {["F", "L", "O", "U"].map((ch, i) => (
            <span
              key={`u-${i}`}
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)] text-sm font-semibold text-[var(--lp-ink-soft)] opacity-40"
            >
              {ch}
            </span>
          ))}
        </div>
        <div className="mt-3 flex justify-center">
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2.5 py-1 text-[10px] text-[var(--lp-ink-soft)]">
            <RotateCcw className="h-3 w-3" /> Clear
          </span>
        </div>
      </div>
      <SpellingScoreRow />
    </MockupFrame>
  );
}

/* ── Slide 6. Grammar — Topics table/card grid ── */
export function GrammarTopicsMockup() {
  const tabs = [
    { key: "topics", label: "Topics", icon: BookOpen, active: true },
    { key: "lessons", label: "Lessons", icon: GraduationCap },
    { key: "games", label: "Games", icon: Gamepad2 },
    { key: "quiz", label: "Quiz", icon: CheckCircle2 },
  ];
  const topics = [
    { name: "Present Perfect", zh: "現在完成式", cefr: "B2", cefrCls: "bg-orange-100 text-orange-800", count: "3x", catCls: "bg-blue-100 text-blue-800", desc: "have/has + past participle — past actions connected to the present." },
    { name: "Conditionals", zh: "條件句", cefr: "B1", cefrCls: "bg-yellow-100 text-yellow-800", count: "2x", catCls: "bg-purple-100 text-purple-800", desc: "If-clause + main clause; real & hypothetical conditions." },
    { name: "Passive Voice", zh: "被動語態", cefr: "B1", cefrCls: "bg-yellow-100 text-yellow-800", count: "2x", catCls: "bg-green-100 text-green-800", desc: "be + past participle — focus on the receiver of the action." },
    { name: "Modal Verbs", zh: "情態動詞", cefr: "A2", cefrCls: "bg-lime-100 text-lime-800", count: "1x", catCls: "bg-cyan-100 text-cyan-800", desc: "can · could · may · might — ability, possibility & permission." },
  ];
  return (
    <MockupFrame label="GRAMMAR · Mr.🆖 ProReader">
      {/* tab bar */}
      <div className="mb-3 flex gap-1 border-b border-[var(--lp-rule)]">
        {tabs.map((tb) => (
          <span
            key={tb.key}
            className={`flex items-center gap-1 px-2 py-1.5 text-[10px] font-medium -mb-px border-b-2 ${
              tb.active
                ? "border-[var(--lp-accent)] text-[var(--lp-accent)]"
                : "border-transparent text-[var(--lp-ink-soft)]"
            }`}
          >
            <tb.icon className="h-3 w-3" />
            {tb.label}
          </span>
        ))}
      </div>
      {/* topic card grid */}
      <div className="grid gap-2 sm:grid-cols-2">
        {topics.map((tp) => (
          <div key={tp.name} className="rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2.5">
            <div className="flex items-start justify-between gap-1.5">
              <div className="min-w-0">
                <p className="truncate text-[11px] font-medium text-[var(--lp-ink)]">{tp.name}</p>
                <p className="text-[9px] text-[var(--lp-ink-soft)]">{tp.zh}</p>
              </div>
              <div className="flex shrink-0 gap-1">
                <span className={`rounded px-1.5 py-0.5 text-[8px] font-medium ${tp.cefrCls}`}>{tp.cefr}</span>
                <span className={`rounded px-1.5 py-0.5 text-[8px] font-medium ${tp.catCls}`}>{tp.count}</span>
              </div>
            </div>
            <p className="mt-1.5 line-clamp-2 text-[9px] leading-snug text-[var(--lp-ink-soft)]">{tp.desc}</p>
            <div className="mt-1.5 flex gap-1">
              <span className="inline-flex items-center gap-0.5 rounded-md bg-[var(--lp-accent)] px-1.5 py-0.5 text-[8px] font-semibold text-white">
                <GraduationCap className="h-2.5 w-2.5" /> Lesson
              </span>
              <span className="inline-flex items-center gap-0.5 rounded-md border border-[var(--lp-rule)] px-1.5 py-0.5 text-[8px] text-[var(--lp-ink-soft)]">
                <Highlighter className="h-2.5 w-2.5" /> Highlight
              </span>
            </div>
          </div>
        ))}
      </div>
    </MockupFrame>
  );
}

/* ── Slide 7. Grammar Game — Roulette ── */
const WHEEL_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
const WHEEL_TOPICS = ["Pres. Perfect", "Conditionals", "Passive", "Modals", "Articles", "Prepositions", "Comparatives", "Conjunctions"];

function wheelSlicePath(cx: number, cy: number, r: number, startAngle: number, endAngle: number): string {
  const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
  const x1 = cx + r * Math.cos(toRad(startAngle));
  const y1 = cy + r * Math.sin(toRad(startAngle));
  const x2 = cx + r * Math.cos(toRad(endAngle));
  const y2 = cy + r * Math.sin(toRad(endAngle));
  const largeArc = endAngle - startAngle > 180 ? 1 : 0;
  return `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
}

export function GrammarRouletteMockup() {
  const options = [
    { label: "They has eaten dinner.", correct: false },
    { label: "They have eaten dinner.", correct: true },
    { label: "They have eat dinner.", correct: false },
    { label: "They having eaten dinner.", correct: false },
  ];
  return (
    <MockupFrame label="GRAMMAR ROULETTE · Mr.🆖 ProReader">
      {/* header — back | streak | hot-topic | coins (real playing-state layout) */}
      <div className="mb-1.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--lp-ink-soft)]">
          <ArrowLeft className="h-3 w-3" /> Back to Games
        </span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-orange-500">
            <Flame className="h-3.5 w-3.5" /> 2
          </span>
          <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500 px-2 py-0.5 text-[9px] font-bold text-white">
            🔥 ×2
          </span>
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-amber-600">
            <Coins className="h-3.5 w-3.5" /> 350
          </span>
        </div>
      </div>
      <div className="mb-2 flex items-center justify-between font-mono text-[9px] text-[var(--lp-ink-soft)]">
        <span>10 rounds · 1/10</span>
        <span className="inline-flex items-center gap-0.5"><Timer className="h-3 w-3" />24s</span>
      </div>

      {/* wheel — real geometry: top pointer, 2px white slice strokes, bold
          labels, landed slice brightened, plain white hub */}
      <div className="relative mx-auto mb-2 h-36 w-36">
        <div
          className="absolute left-1/2 top-0 z-10 h-0 w-0 -translate-x-1/2"
          style={{ borderLeft: "8px solid transparent", borderRight: "8px solid transparent", borderTop: "20px solid var(--lp-accent)" }}
        />
        <svg viewBox="0 0 220 220" className="h-full w-full" role="img" aria-label="Grammar roulette wheel">
          {WHEEL_COLORS.map((color, i) => {
            const start = i * 45;
            const end = start + 45;
            const mid = start + 22.5;
            const toRad = (a: number) => ((a - 90) * Math.PI) / 180;
            const lx = 110 + 65 * Math.cos(toRad(mid));
            const ly = 110 + 65 * Math.sin(toRad(mid));
            const isLanded = i === 0; // the wheel just landed on Pres. Perfect
            return (
              <g key={i}>
                <path d={wheelSlicePath(110, 110, 100, start, end)} fill={color} stroke="#fff" strokeWidth="2" opacity={isLanded ? 1 : 0.85} />
                <text
                  x={lx}
                  y={ly}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="6"
                  fontWeight="600"
                  fill="white"
                  style={{ fontFamily: "var(--font-sans), sans-serif" }}
                >
                  {WHEEL_TOPICS[i]}
                </text>
              </g>
            );
          })}
          <circle cx="110" cy="110" r="14" fill="white" stroke="var(--lp-stroke)" strokeWidth="2" />
        </svg>
      </div>

      {/* landed topic pill */}
      <div className="mb-2 flex justify-center">
        <span className="rounded-full bg-[#3b82f6] px-3 py-1 text-[10px] font-semibold text-white">Pres. Perfect 🔥 Hot Topic!</span>
      </div>

      {/* question box — plain option buttons, correct answer revealed */}
      <div className="rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-2.5">
        <p className="mb-2 text-[11px] font-medium text-[var(--lp-ink)]">Which sentence is correct?</p>
        <div className="space-y-1.5">
          {options.map((o, i) => (
            <div
              key={i}
              className={`rounded-lg border px-2.5 py-1.5 text-left text-[10px] ${
                o.correct
                  ? "border-green-500 bg-green-50 font-medium text-green-800 dark:bg-green-900/20 dark:text-green-200"
                  : "border-[var(--lp-rule)] opacity-50 text-[var(--lp-ink-soft)]"
              }`}
            >
              {o.label}
            </div>
          ))}
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 7 (live). Grammar Roulette — the REAL game loop ──
   A scripted 10-round arcade run on the real rules: 3s wheel spin with the
   game's slice-alignment math, Hot Topic ×2 streaks, a deliberate miss, the
   countdown, the result screen — all replaying forever. Visitors can spin and
   answer themselves; the autoplay steps aside. Pure SVG/CSS (no dynamic
   import needed). `GrammarRouletteMockup` above remains the no-JS first
   paint. */
export function GrammarRouletteLiveMockup() {
  return (
    <MockupFrame label="GRAMMAR ROULETTE · Mr.🆖 ProReader">
      <RouletteLiveDemo />
    </MockupFrame>
  );
}

/* ── Slide 8. Grammar Game — Error Surgery ── */
export function GrammarErrorSurgeryMockup() {
  const sentence = [
    { w: "She", sel: false },
    { w: "have", sel: true },
    { w: "gone", sel: false },
    { w: "to", sel: false },
    { w: "the", sel: false },
    { w: "store", sel: false },
  ];
  return (
    <MockupFrame label="ERROR SURGERY · Mr.🆖 ProReader">
      {/* header */}
      <div className="mb-1.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--lp-ink-soft)]">
          <ArrowLeft className="h-3 w-3" /> Back to Games
        </span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-500">
            <Flame className="h-3 w-3" /> ×3
          </span>
          <span className="text-[10px] font-semibold text-[var(--lp-ink-soft)]">240 pts</span>
        </div>
      </div>
      {/* progress + round counter + timer */}
      <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
        <div className="h-full rounded-full bg-[var(--lp-accent)]" style={{ width: "30%" }} />
      </div>
      <div className="mb-2 flex items-center justify-between text-[9px] text-[var(--lp-ink-soft)]">
        <span className="inline-flex items-center gap-0.5"><Timer className="h-3 w-3" />18s</span>
        <span className="rounded-md border border-[var(--lp-rule)] px-1.5 py-0.5 text-[8px]">Present Perfect</span>
        <span>3 / 10</span>
      </div>

      {/* instruction strip */}
      <div className="mb-2 flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700 dark:border-red-800 dark:bg-red-900/10 dark:text-red-400">
        <Stethoscope className="h-3.5 w-3.5 shrink-0" />
        <span className="text-[10px] font-medium">Tap the error word in the sentence</span>
      </div>

      {/* sentence box — clickable word buttons */}
      <div className="mb-2 rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3">
        <div className="flex flex-wrap gap-x-1 gap-y-1.5 text-[11px]">
          {sentence.map((s, i) => (
            <span
              key={i}
              className={`rounded border px-1.5 py-0.5 ${
                s.sel
                  ? "border-2 border-amber-500 bg-amber-100 font-semibold text-amber-800"
                  : "border-transparent text-[var(--lp-ink)]"
              }`}
            >
              {s.w}
            </span>
          ))}
        </div>
      </div>

      {/* correction panel */}
      <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3 dark:bg-amber-900/10">
        <p className="mb-2 text-[9px] font-medium text-amber-800">
          Replace: <span className="font-mono">have</span> →
        </p>
        <div className="grid grid-cols-2 gap-1.5">
          {[
            { w: "has", correct: true },
            { w: "had", correct: false },
            { w: "having", correct: false },
            { w: "is", correct: false },
          ].map((c) => (
            <span
              key={c.w}
              className={`rounded-lg border px-2 py-1.5 text-center text-[10px] font-medium ${
                c.correct
                  ? "border-green-500 bg-green-100 text-green-800"
                  : "border-[var(--lp-rule)] bg-[var(--lp-surface)] text-[var(--lp-ink)]"
              }`}
            >
              {c.w}
            </span>
          ))}
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 8 (live). Error Surgery — the REAL Three.js operating theatre ──
   The game's own `SurgeryScene` runs a scripted autoplay loop you can also tap
   into (see SurgeryLiveTheatre.tsx). Three.js is loaded on demand so the
   landing bundle never carries it; while the chunk loads — and on devices
   without WebGL — the static mockup above stands in. */
const SurgeryLiveTheatre = dynamic(() => import("./SurgeryLiveTheatre"), {
  ssr: false,
  loading: () => <GrammarErrorSurgeryMockup />,
});

export function GrammarErrorSurgeryLiveMockup() {
  return (
    <Suspense fallback={<GrammarErrorSurgeryMockup />}>
      <SurgeryLiveTheatre fallback={<GrammarErrorSurgeryMockup />} />
    </Suspense>
  );
}

/* ── Slide 9. Grammar Game — Workshop ── */
export function GrammarWorkshopMockup() {
  return (
    <MockupFrame label="GRAMMAR WORKSHOP · Mr.🆖 ProReader">
      {/* header */}
      <div className="mb-1.5 flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--lp-ink-soft)]">
          <ArrowLeft className="h-3 w-3" /> Back to Games
        </span>
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-500">
            <Flame className="h-3 w-3" /> ×3
          </span>
          <span className="text-[10px] font-semibold text-[var(--lp-ink-soft)]">180 pts</span>
        </div>
      </div>
      {/* progress + counter + timer */}
      <div className="mb-2 h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
        <div className="h-full rounded-full bg-[var(--lp-accent)]" style={{ width: "25%" }} />
      </div>
      <div className="mb-2 flex items-center justify-between text-[9px] text-[var(--lp-ink-soft)]">
        <span className="inline-flex items-center gap-0.5"><Timer className="h-3 w-3" />22s</span>
        <span className="rounded-md border border-[var(--lp-rule)] px-1.5 py-0.5 text-[8px]">Conditionals</span>
        <span>2 / 8</span>
      </div>

      {/* sentence box with slots */}
      <div className="rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/30 p-3">
        <p className="text-[11px] leading-relaxed text-[var(--lp-ink)]">
          If it rains,{" "}
          <span className="mx-0.5 inline-block rounded-md border-2 border-[var(--lp-accent)] bg-[var(--lp-accent)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--lp-accent)]">
            we
          </span>{" "}
          <span className="mx-0.5 inline-block rounded-md border-2 border-[var(--lp-accent)] bg-[var(--lp-accent)]/10 px-2 py-0.5 text-[10px] font-semibold text-[var(--lp-accent)]">
            will
          </span>{" "}
          stay home.
        </p>
      </div>

      {/* pattern hint */}
      <p className="mt-2 font-mono text-[9px] text-[var(--lp-ink-soft)]">Pattern: [subject] + [auxiliary] + [verb]</p>

      {/* word bank */}
      <div className="mt-2">
        <p className="mb-1.5 text-[9px] uppercase tracking-wide text-[var(--lp-ink-soft)]">Word Bank</p>
        <div className="flex flex-wrap gap-1.5">
          {[
            { w: "we", used: true },
            { w: "will", used: true },
            { w: "stay", used: false },
            { w: "go", used: false },
            { w: "home", used: false },
            { w: "it", used: false },
            { w: "would", used: false },
          ].map((c) => (
            <span
              key={c.w}
              className={`rounded-lg border px-2.5 py-1 text-[10px] font-medium ${
                c.used
                  ? "border-[var(--lp-rule)] bg-[var(--lp-paper-2)] text-[var(--lp-ink-soft)] opacity-40"
                  : "border-[var(--lp-rule)] bg-[var(--lp-surface)] text-[var(--lp-ink)]"
              }`}
            >
              {c.w}
            </span>
          ))}
        </div>
      </div>

      {/* check answer button */}
      <div className="mt-3 flex items-center justify-center gap-1.5 rounded-lg bg-[var(--lp-accent)] px-3 py-2 text-[11px] font-semibold text-white">
        <CheckCircle2 className="h-3.5 w-3.5" /> Check Answer
      </div>
    </MockupFrame>
  );
}

/* ── Slide 10. Multiplayer Spelling Battle — LIVE demo ──
   A scripted autoplay MIXED-mode battle (see BattleLiveDemo): every word
   resolves to one of the three base challenges — Listen & Type words are
   heard and typed letter by letter, "necessary" lands as Letter Scramble
   where the autoplay drops the classic double-letter miss (8 of 9 tiles
   spell "necesary"), "volcano" is Fill Blanks — then the autoplay claws the
   lead back on the final word where a clean fast answer crosses the ×3
   streak milestone and flips the gold medal. All points follow the
   authoritative scoring engine — tap the speaker, tiles, a hint or Send to
   step ahead. */
export function SpellingBattleLiveMockup() {
  return (
    <MockupFrame label="SPELLING BATTLE · Mr.🆖 ProReader">
      <BattleLiveDemo />
    </MockupFrame>
  );
}

/* ════════════════════════════════════════════════════════════════
   UNDERSTAND carousel slides (Chapter 02) — 6 faithful mockups.
   Each slide is a standalone view of a real in-app screen.
   ════════════════════════════════════════════════════════════════ */

/* The three Text Analysis versions — the scripted Level & readability demo
   walks this order forever (Original → Adapted → Simplified). */
type TextVersion = "original" | "adapted" | "simplified";
const TEXT_VERSIONS: TextVersion[] = ["original", "adapted", "simplified"];
const nextTextVersion = (v: TextVersion): TextVersion =>
  TEXT_VERSIONS[(TEXT_VERSIONS.indexOf(v) + 1) % TEXT_VERSIONS.length];

/* Shared two-paragraph passage (Original) — same recycling text, split
   into two paragraphs so the mockups look like real reading passages. */
const UNDERSTAND_PARAGRAPHS = {
  original: [
    "I presented plenty of evidence that recycling was costly and inefficient, but its defenders said that it was unfair to rush to judgment. Noting that the modern recycling movement had really just begun a few years earlier, they predicted it would flourish as the industry matured and the public learned how to recycle properly.",
    "Critics, however, were not convinced. They pointed to studies showing that collecting, sorting, and reprocessing waste often consumed more energy than it saved, and that the costs fell heavily on local governments already struggling to balance their budgets.",
  ],
  adapted: [
    "I gave a lot of proof that recycling cost too much and was not efficient. But people who supported recycling said it was unfair to judge too quickly. They said the modern recycling movement had just started a few years earlier. They predicted it would get better as the industry grew and people learned how to recycle.",
    "However, critics did not agree. They showed studies proving that collecting and sorting waste often used more energy than it saved. They also noted that the high costs hurt local governments that were already struggling with money.",
  ],
  simplified: [
    "I showed it cost too much. It was not efficient (not working well). Supporters said it was unfair to judge. They said recycling was new. It would get better.",
    "But critics did not agree. They showed proof. Collecting and sorting waste used too much energy. It also cost too much money for towns.",
  ],
} as const;

/* Shared text-analysis header: title + download dropdown, mirrors
   AdaptedText.tsx (BookOpen + "Text Analysis & Adaptation" + FileDown). */
function TextAnalysisHeader() {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--lp-rule)] pb-3">
      <BookOpen className="h-4 w-4 text-[var(--lp-ink-soft)]" />
      <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">Text Analysis &amp; Adaptation</span>
      <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink-soft)]">
        <FileDown className="h-3 w-3" /> Word
        <ChevronDown className="h-2.5 w-2.5" />
      </span>
    </div>
  );
}

/* Shared text-analysis tab strip — Original · Adapted · Simplified. Static
   slides pass only `active` (chips stay decorative spans). The scripted
   Level & readability demo also passes `onTabChange`, which upgrades the
   chips to real buttons so visitors can drive the script themselves, plus
   `cursorKey`/`pressedKey` for the visitor cursor: a shared-layout pointer
   glides from chip to chip (motion's `layoutId` animates the hop between
   parents) and the target chip dips as the scripted click lands. */
function TextAnalysisTabs({
  active,
  onTabChange,
  cursorKey,
  pressedKey,
}: {
  active: TextVersion;
  onTabChange?: (tab: TextVersion) => void;
  cursorKey?: TextVersion | null;
  pressedKey?: TextVersion | null;
}) {
  const tabs: { key: TextVersion; label: string; icon: React.ReactNode }[] = [
    { key: "original", label: "Original", icon: <FileText className="h-3 w-3" /> },
    { key: "adapted", label: "Adapted", icon: <FileEdit className="h-3 w-3" /> },
    { key: "simplified", label: "Simplified", icon: <FileMinus className="h-3 w-3" /> },
  ];
  const interactive = Boolean(onTabChange);
  return (
    <div className="mb-3 flex gap-1 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 p-0.5">
      {tabs.map((tb) => {
        const selected = active === tb.key;
        const cls = `relative flex flex-1 items-center justify-center gap-1 rounded-md px-2 py-1.5 text-[10px] font-medium transition-all duration-150 ${
          selected
            ? "bg-[var(--lp-accent)] text-white"
            : "text-[var(--lp-ink-soft)]"
        } ${interactive ? "cursor-pointer" : ""} ${
          pressedKey === tb.key ? "translate-y-[1px] scale-[0.97]" : ""
        }`;
        const inner = (
          <>
            {tb.icon}
            {tb.label}
            {interactive && cursorKey === tb.key && (
              <motion.span
                layoutId="lp-ta-cursor"
                className="pointer-events-none absolute -bottom-1.5 -right-1 z-10"
                transition={{ duration: 0.6, ease: [0.3, 0.7, 0.2, 1] }}
                aria-hidden="true"
              >
                <MousePointer2 className="h-3.5 w-3.5 fill-[var(--lp-cta)] text-[var(--lp-cta)] drop-shadow-[1px_2px_0_rgba(21,33,59,0.35)]" />
              </motion.span>
            )}
          </>
        );
        return interactive ? (
          <button
            key={tb.key}
            type="button"
            aria-pressed={selected}
            onClick={() => onTabChange?.(tb.key)}
            className={cls}
          >
            {inner}
          </button>
        ) : (
          <span key={tb.key} className={cls}>
            {inner}
          </span>
        );
      })}
    </div>
  );
}

/* Shared collapsed Text Difficulty bar — the difficulty panel now sits at the
   top of the Text Analysis & Adaptation section, above the tabs. Mirrors the
   header row of TextDifficultyAnalyzer.tsx in its collapsed state (cards and
   CEFR highlighter hidden, "Show" still offered). */
function TextDifficultyBar() {
  return (
    <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2.5 py-2">
      <BarChart3 className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
      <span className="font-display text-[10px] font-semibold text-[var(--lp-ink)]">Text Difficulty Analysis</span>
      <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
        <Gauge className="h-3 w-3" /> Analyze
      </span>
      <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
        <Eye className="h-3 w-3" /> Show
      </span>
    </div>
  );
}

/* Shared Text Difficulty result data — one entry per text version, mirroring
   DifficultyCard in TextDifficultyAnalyzer.tsx: CEFR badge, words, sentences,
   avg sentence length, Flesch Reading Ease and the HK grade equivalent. The
   results panel and the scripted demo's version chip both read this record so
   the numbers can never drift apart. */
const TEXT_DIFFICULTY: Record<
  TextVersion,
  {
    title: string;
    cefr: string;
    cefrCls: string;
    words: number;
    sentences: number;
    avgLen: string;
    flesch: string;
    grade: string;
  }
> = {
  original: {
    title: "Original",
    cefr: "B2",
    cefrCls: "bg-orange-200 text-orange-900 dark:bg-orange-800 dark:text-orange-100",
    words: 96, sentences: 4, avgLen: "24.0", flesch: "49.5", grade: "S5",
  },
  adapted: {
    title: "Adapted",
    cefr: "B1",
    cefrCls: "bg-amber-200 text-amber-900 dark:bg-amber-800 dark:text-amber-100",
    words: 88, sentences: 6, avgLen: "14.7", flesch: "71.3", grade: "S2",
  },
  simplified: {
    title: "Simplified",
    cefr: "A2",
    cefrCls: "bg-green-200 text-green-900 dark:bg-green-800 dark:text-green-100",
    words: 52, sentences: 8, avgLen: "6.5", flesch: "88.4", grade: "P6",
  },
};

/* Shared expanded Text Difficulty header + result cards — the same panel as
   above in its expanded state ("Show" already pressed). `activeTitle` (scripted
   demo only) lights up the card whose text version is on screen. */
function TextDifficultyResults({ activeTitle }: { activeTitle?: string }) {
  const cards = [TEXT_DIFFICULTY.original, TEXT_DIFFICULTY.adapted, TEXT_DIFFICULTY.simplified];

  return (
    <>
      {/* panel header — title + analyze + "Hide" (cards are visible) */}
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--lp-rule)] pb-3">
        <BarChart3 className="h-4 w-4 text-[var(--lp-ink-soft)]" />
        <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">Text Difficulty Analysis</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
          <Gauge className="h-3 w-3" /> Analyze
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--lp-accent)] px-2 py-1 text-[10px] font-medium text-white">
          <EyeOff className="h-3 w-3" /> Hide
        </span>
      </div>

      {/* 3 DifficultyCards in a row */}
      <div className="mb-4 grid grid-cols-3 gap-2">
        {cards.map((c) => {
          const isActive = activeTitle === c.title;
          return (
            <div
              key={c.title}
              className={`rounded-md border p-2.5 transition-colors duration-300 ${
                isActive
                  ? "border-[var(--lp-accent)] bg-[var(--lp-accent)]/5"
                  : "border-[var(--lp-rule)] bg-[var(--lp-surface)]"
              }`}
            >
              <p
                className={`mb-2 border-b border-[var(--lp-rule)] pb-1.5 text-center text-[10px] ${
                  isActive ? "font-semibold text-[var(--lp-accent)]" : "font-medium text-[var(--lp-ink)]"
                }`}
              >
                {c.title}
              </p>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[var(--lp-ink-soft)]">CEFR</span>
                  <span className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${c.cefrCls}`}>{c.cefr}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[var(--lp-ink-soft)]">Words</span>
                  <span className="text-[10px] text-[var(--lp-ink)]">{c.words}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[var(--lp-ink-soft)]">Sentences</span>
                  <span className="text-[10px] text-[var(--lp-ink)]">{c.sentences}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[var(--lp-ink-soft)]">Avg length</span>
                  <span className="text-[10px] text-[var(--lp-ink)]">{c.avgLen}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[var(--lp-ink-soft)]">Flesch</span>
                  <span className="text-[10px] text-[var(--lp-ink)]">{c.flesch}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-[9px] text-[var(--lp-ink-soft)]">Grade</span>
                  <span className="text-[10px] text-[var(--lp-ink)]">{c.grade}</span>
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </>
  );
}

/* Shared CEFR Word Highlight panel — mirrors CefrTextHighlighter: legend of
   clickable CEFR level chips + colour-coded text body. `compact` clamps the
   body to ~2 lines so the panel can ride along in the Level & readability
   slide without stretching the mockup (Slide 3 keeps the full max-h-48).

   `version` (scripted demo only) swaps BOTH halves of the card to match the
   text on screen: the legend counts slide down the CEFR scale as the passage
   gets easier (Original carries B2/C1 words; by Simplified they are gone) and
   the highlighted words re-tint to the easier wording. The legend + body
   crossfade on every version change; static slides pass nothing and keep the
   Original view forever. */

/* Level tint per highlighted word — mirrors the analyzer's B1 amber · B2
   orange · C1 red mapping used across the mockups. */
const CEFR_WORD_CLS = {
  B1: "bg-amber-200 dark:bg-amber-800 dark:text-amber-100",
  B2: "bg-orange-200 dark:bg-orange-800 dark:text-orange-100",
  C1: "bg-red-200 dark:bg-red-800 dark:text-red-100",
} as const;

const cefrWord = (level: keyof typeof CEFR_WORD_CLS, word: string) => (
  <span className={`rounded px-0.5 text-[var(--lp-ink)] ${CEFR_WORD_CLS[level]}`}>{word}</span>
);

/* Per-version card content. Legend counts sum to the version's word count
   (96 / 88 / 52, same numbers as TEXT_DIFFICULTY) and shift down the scale
   with the wording; each body is the version's own text with its CEFR words
   tinted. */
const CEFR_HIGHLIGHT_VERSIONS: Record<
  TextVersion,
  { legend: Array<{ level: string; count: number; dot: string }>; body: React.ReactNode }
> = {
  original: {
    legend: [
      { level: "A1", count: 14, dot: "bg-cyan-500" },
      { level: "A2", count: 22, dot: "bg-green-500" },
      { level: "B1", count: 31, dot: "bg-amber-500" },
      { level: "B2", count: 18, dot: "bg-orange-500" },
      { level: "C1", count: 8, dot: "bg-red-500" },
      { level: "C2", count: 3, dot: "bg-purple-500" },
    ],
    body: (
      <>
        <p>
          I {cefrWord("B2", "presented")} plenty of {cefrWord("B1", "evidence")} that{" "}
          {cefrWord("B1", "recycling")} was {cefrWord("B2", "costly")} and{" "}
          {cefrWord("C1", "inefficient")}, but its {cefrWord("C1", "defenders")} said that it was{" "}
          {cefrWord("B1", "unfair")} to rush to {cefrWord("B2", "judgment")}. They{" "}
          {cefrWord("B2", "predicted")} it would {cefrWord("C1", "flourish")} as the industry{" "}
          {cefrWord("C1", "matured")}.
        </p>
        <p>
          {cefrWord("C1", "Critics")}, however, were not {cefrWord("B1", "convinced")}. They pointed
          to {cefrWord("B1", "studies")} showing that collecting and {cefrWord("B2", "reprocessing")}{" "}
          waste often consumed more {cefrWord("B1", "energy")} than it saved.
        </p>
      </>
    ),
  },
  adapted: {
    legend: [
      { level: "A1", count: 22, dot: "bg-cyan-500" },
      { level: "A2", count: 26, dot: "bg-green-500" },
      { level: "B1", count: 28, dot: "bg-amber-500" },
      { level: "B2", count: 12, dot: "bg-orange-500" },
      { level: "C1", count: 0, dot: "bg-red-500" },
      { level: "C2", count: 0, dot: "bg-purple-500" },
    ],
    body: (
      <>
        <p>
          I gave a lot of {cefrWord("B1", "proof")} that {cefrWord("B1", "recycling")} cost too much
          and was not {cefrWord("B2", "efficient")}. But people who {cefrWord("B1", "supported")}{" "}
          recycling said it was {cefrWord("B1", "unfair")} to judge too quickly. They{" "}
          {cefrWord("B2", "predicted")} it would get better as the {cefrWord("B1", "industry")} grew
          and people learned how to recycle.
        </p>
        <p>
          However, {cefrWord("B2", "critics")} did not agree. They showed {cefrWord("B1", "studies")}{" "}
          proving that collecting and sorting waste often used more {cefrWord("B1", "energy")} than
          it saved. They also noted that the high costs hurt local{" "}
          {cefrWord("B2", "governments")} that were already {cefrWord("B2", "struggling")} with
          money.
        </p>
      </>
    ),
  },
  simplified: {
    legend: [
      { level: "A1", count: 30, dot: "bg-cyan-500" },
      { level: "A2", count: 16, dot: "bg-green-500" },
      { level: "B1", count: 4, dot: "bg-amber-500" },
      { level: "B2", count: 2, dot: "bg-orange-500" },
      { level: "C1", count: 0, dot: "bg-red-500" },
      { level: "C2", count: 0, dot: "bg-purple-500" },
    ],
    body: (
      <>
        <p>
          I showed it cost too much. It was not {cefrWord("B2", "efficient")} (not working well).{" "}
          {cefrWord("B1", "Supporters")} said it was {cefrWord("B1", "unfair")} to judge. They said{" "}
          {cefrWord("B1", "recycling")} was new. It would get better.
        </p>
        <p>
          But {cefrWord("B2", "critics")} did not agree. They showed proof. Collecting and sorting
          waste used too much {cefrWord("B1", "energy")}. It also cost too much money for towns.
        </p>
      </>
    ),
  },
};

function CefrHighlightPanel({
  compact = false,
  version = "original",
}: {
  compact?: boolean;
  version?: TextVersion;
}) {
  const reduceMotion = useReducedMotion();
  const { legend, body } = CEFR_HIGHLIGHT_VERSIONS[version];

  return (
    <div className="rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3">
      <div className="mb-2 flex items-center justify-between">
        <div className="flex items-center gap-1.5">
          <Highlighter className="h-3.5 w-3.5 text-[var(--lp-ink-soft)]" />
          <span className="text-[11px] font-medium text-[var(--lp-ink)]">CEFR Word Highlight</span>
        </div>
        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--lp-accent)] px-2 py-1 text-[10px] font-medium text-white">
          <X className="h-3 w-3" /> Hide
        </span>
      </div>

      {/* legend + body swap together with every version change (scripted demo). */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={version}
          initial={{ opacity: 0, y: reduceMotion ? 0 : 5 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.1 } }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
        >
          {/* legend — clickable CEFR level chips; a level the version no longer
              contains dims to 0 (Original's C-words vanish by Simplified) */}
          <div className="mb-3 flex flex-wrap gap-1.5 border-b border-[var(--lp-rule)] pb-2">
            {legend.map((c) => (
              <span
                key={c.level}
                className={`inline-flex items-center gap-1 text-[9px] text-[var(--lp-ink)] transition-opacity duration-300 ${
                  c.count === 0 ? "opacity-40" : ""
                }`}
              >
                <span className={`h-2.5 w-2.5 rounded ${c.dot}`} />
                <span className="font-medium">{c.level}</span>
                <span className="text-[var(--lp-ink-soft)]">({c.count})</span>
              </span>
            ))}
          </div>

          {/* highlighted text body — 2 paragraphs with CEFR-colored words */}
          <div
            className={`space-y-2 overflow-hidden text-[10px] leading-relaxed text-[var(--lp-ink)] ${
              compact ? "max-h-8" : "max-h-48"
            }`}
          >
            {body}
          </div>
        </motion.div>
      </AnimatePresence>
    </div>
  );
}

/* ── Slide 1. Mind map + genre-matched AI visualization ──
   The mind map mirrors the app's default Mermaid `mindmap` view: an indigo
   root circle in the centre with four branches in the four corners — violet
   top-left, emerald top-right, amber bottom-left, red bottom-right — each
   with its leaves fanned around it and thick, straight branch-coloured
   connectors. Based on the Mermaid mindmap:
     root((The Myth of Recycling))
       Political Pressure                (4 leaves, violet, top-left)
       What Actually Works               (4 leaves, emerald, top-right)
       Overstated Environmental Benefits (4 leaves, amber, bottom-left)
       Costly and Inefficient            (3 leaves, red, bottom-right)
   Below it sits the companion AI visualization: an authentic poster generated
   from the passage with the app's generateVisualizationPrompt — it reads the
   genre (argumentative / expository → infographic poster) and asks for a
   vivid, picture-led educational image covering the same four branches. */
export function UnderstandMindMapMockup() {
  // Four-corner radial layout: root at the centre, one branch in each corner
  // (the app's default Mermaid view). Branch colour matches the generated
  // poster below: violet = Political Pressure, emerald = What Actually Works,
  // amber = Overstated Benefits, red = Costly & Inefficient.
  type Leaf = { text: string; cx: number; cy: number; w: number };
  type Branch = {
    label: string;
    color: string;
    leafFill: string;
    cx: number;
    cy: number;
    w: number;
    leaves: Leaf[];
  };

  const BRANCHES: Branch[] = [
    {
      label: "Political Pressure",
      color: "#8B5CF6",
      leafFill: "#EDE9FE",
      cx: 155,
      cy: 68,
      w: 68,
      leaves: [
        { text: "National rate has stagnated", cx: 72, cy: 24, w: 90 },
        { text: "Zero-waste goals unrealistic", cx: 174, cy: 24, w: 92 },
        { text: "Recycling seen as morality", cx: 64, cy: 67, w: 87 },
        { text: "Rich vs low-income areas", cx: 100, cy: 104, w: 85 },
      ],
    },
    {
      label: "What Actually Works",
      color: "#10B981",
      leafFill: "#D1FAE5",
      cx: 315,
      cy: 70,
      w: 79,
      leaves: [
        { text: "Modern incinerators are clean", cx: 272, cy: 24, w: 96 },
        { text: "Paper, cardboard, aluminum", cx: 378, cy: 24, w: 91 },
        { text: "Landfills capture methane", cx: 413, cy: 72, w: 86 },
        { text: "Most else not worth it", cx: 330, cy: 114, w: 75 },
      ],
    },
    {
      label: "Overstated Benefits",
      color: "#F59E0B",
      leafFill: "#FEF3C7",
      cx: 155,
      cy: 190,
      w: 76,
      leaves: [
        { text: "Plastic recycling: little impact", cx: 98, cy: 146, w: 94 },
        { text: "Rinsing bottles adds emissions", cx: 57, cy: 190, w: 99 },
        { text: "40,000 bottles offset one flight", cx: 98, cy: 233, w: 101 },
        { text: "90% benefits from few materials", cx: 208, cy: 233, w: 103 },
      ],
    },
    {
      label: "Costly & Inefficient",
      color: "#EF4444",
      leafFill: "#FEE2E2",
      cx: 315,
      cy: 190,
      w: 74,
      leaves: [
        { text: "Companies shutting down plants", cx: 411, cy: 168, w: 105 },
        { text: "Material prices have plummeted", cx: 411, cy: 194, w: 102 },
        { text: "More expensive than landfills", cx: 315, cy: 233, w: 93 },
      ],
    },
  ];

  // SVG layout — 470×258 canvas; root circle (r=46) in the centre; boxes sized
  // to their label (text width + padding), square corners like Mermaid's nodes.
  const ROOT_CX = 235, ROOT_CY = 128, ROOT_R = 46;
  const BRANCH_H = 18.5;
  const LEAF_H = 18.5;

  return (
    <MockupFrame label="MIND MAP & AI VISUALIZATION · Mr.🆖 ProReader">
      {/* toolbar row — EN toggle · Download · Regenerate */}
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--lp-rule)] pb-3">
        <Brain className="h-4 w-4 text-[var(--lp-accent)]" />
        <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">Mind Map</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink-soft)]">
          <Languages className="h-3 w-3" /> EN
        </span>
        <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink-soft)]">
          <RotateCcw className="h-3 w-3" /> Regenerate
        </span>
      </div>

      <div className="rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 p-3">
        <svg viewBox="0 0 470 258" className="w-full" role="img" aria-label="Mind map: The Myth of Recycling">
          {/* ── connectors: root → branches (thick straight spokes) ── */}
          {BRANCHES.map((b) => (
            <line key={`rc-${b.label}`} x1={ROOT_CX} y1={ROOT_CY} x2={b.cx} y2={b.cy} stroke={b.color} strokeWidth="4.6" />
          ))}

          {/* ── connectors: branches → leaves (thin straight spokes) ── */}
          {BRANCHES.map((b) =>
            b.leaves.map((leaf, li) => (
              <line
                key={`bc-${b.label}-${li}`}
                x1={b.cx}
                y1={b.cy}
                x2={leaf.cx}
                y2={leaf.cy}
                stroke={b.color}
                strokeWidth="2"
              />
            )),
          )}

          {/* ── leaves (light tints, dark text, square corners) ── */}
          {BRANCHES.map((b) =>
            b.leaves.map((leaf, li) => (
              <g key={`l-${b.label}-${li}`}>
                <rect x={leaf.cx - leaf.w / 2} y={leaf.cy - LEAF_H / 2} width={leaf.w} height={LEAF_H} fill={b.leafFill} />
                <text
                  x={leaf.cx}
                  y={leaf.cy}
                  textAnchor="middle"
                  dominantBaseline="central"
                  fontSize="5.8"
                  fill="#37474F"
                  style={{ fontFamily: "var(--font-sans), sans-serif" }}
                >
                  {leaf.text}
                </text>
              </g>
            )),
          )}

          {/* ── branches (saturated fills, white text, square corners) ── */}
          {BRANCHES.map((b) => (
            <g key={`b-${b.label}`}>
              <rect x={b.cx - b.w / 2} y={b.cy - BRANCH_H / 2} width={b.w} height={BRANCH_H} fill={b.color} />
              <text
                x={b.cx}
                y={b.cy}
                textAnchor="middle"
                dominantBaseline="central"
                fontSize="6.2"
                fontWeight="500"
                fill="white"
                style={{ fontFamily: "var(--font-sans), sans-serif" }}
              >
                {b.label}
              </text>
            </g>
          ))}

          {/* ── root (indigo circle with the wrapped title, like Mermaid's root node) ── */}
          <circle cx={ROOT_CX} cy={ROOT_CY} r={ROOT_R} fill="#5C6BC0" />
          <text
            x={ROOT_CX}
            y={ROOT_CY - 6.5}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="10.5"
            fontWeight="500"
            fill="white"
            style={{ fontFamily: "var(--font-sans), sans-serif" }}
          >
            The Myth of
          </text>
          <text
            x={ROOT_CX}
            y={ROOT_CY + 6.5}
            textAnchor="middle"
            dominantBaseline="central"
            fontSize="10.5"
            fontWeight="500"
            fill="white"
            style={{ fontFamily: "var(--font-sans), sans-serif" }}
          >
            Recycling
          </text>
        </svg>
      </div>

      {/* AI visualization — the genre-matched companion to the mind map.
          Style auto-picked from the passage's genre (argumentative → infographic poster). */}
      <div className="mt-4 border-t border-[var(--lp-rule)] pt-3">
        <div className="mb-2.5 flex flex-wrap items-center gap-2">
          <ImageIcon className="h-4 w-4 text-[var(--lp-accent)]" />
          <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">
            AI Visualization
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-accent)]/40 bg-[var(--lp-accent)]/10 px-2 py-1 text-[10px] font-semibold text-[var(--lp-accent)]">
            <Sparkles className="h-3 w-3" /> Genre-matched · Infographic poster
          </span>
          <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink-soft)]">
            <Download className="h-3 w-3" /> PNG
          </span>
        </div>
        <div className="overflow-hidden rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 p-3">
          <Image
            src="/landing/recycling-infographic.png"
            alt="AI-generated infographic poster for The Myth of Recycling — critics' concerns, environmental re-evaluation, and what actually works"
            width={1376}
            height={768}
            sizes="(min-width: 1024px) 700px, 92vw"
            className="h-auto w-full rounded-lg"
          />
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 2. AI Visualization — recycling infographic (User Manual §4.6) ── */
export function UnderstandVisualizationMockup() {
  return (
    <MockupFrame label="AI VISUALIZATION · Mr.🆖 ProReader">
      {/* toolbar — Download · Chinese toggle · Regenerate · remaining quota */}
      <div className="mb-3 flex flex-wrap items-center gap-2 border-b border-[var(--lp-rule)] pb-3">
        <ImageIcon className="h-4 w-4 text-[var(--lp-accent)]" />
        <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">Text Visualization</span>
        <span className="ml-auto inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink-soft)]">
          <Download className="h-3 w-3" /> PNG
        </span>
        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--lp-ink-soft)]">
          <span className="relative h-3 w-5 rounded-full bg-[var(--lp-accent)]">
            <span className="absolute right-0.5 top-0.5 h-2 w-2 rounded-full bg-white" />
          </span>
          中文
        </span>
        <span className="inline-flex items-center gap-1 rounded-md bg-[var(--lp-accent)] px-2 py-1 text-[10px] font-semibold text-white">
          <ImageIcon className="h-3 w-3" /> Regenerate
        </span>
        <span className="text-[9px] text-[var(--lp-ink-soft)]">1 left today</span>
      </div>

      {/* the infographic poster — same SVG as User Manual §4.6 */}
      <div className="rounded-xl border border-[var(--lp-rule)] bg-gradient-to-br from-[var(--lp-accent)]/10 via-[var(--lp-highlight)]/15 to-transparent p-3">
        <div className="flex items-center justify-center">
          <svg
            viewBox="0 0 240 200"
            xmlns="http://www.w3.org/2000/svg"
            className="h-full w-full max-h-72"
            role="img"
            aria-label="Infographic poster: The recycling movement is ready to flourish"
          >
            <defs>
              <clipPath id="lpPosterClip2">
                <rect width="240" height="200" rx="4" />
              </clipPath>
            </defs>
            <g clipPath="url(#lpPosterClip2)">
              {/* poster paper */}
              <rect width="240" height="200" fill="#FBF8F1" />
              {/* top accent bars */}
              <rect x="0" y="0" width="240" height="5" fill="#1E3A8A" />
              <rect x="0" y="5" width="240" height="1.5" fill="#F5C842" />
              {/* title */}
              <text x="120" y="22" textAnchor="middle" fontSize="16" fontWeight="900" fill="#17161A" style={{ fontFamily: "var(--font-display), Georgia, serif" }}>RECYCLING</text>
              <text x="120" y="31" textAnchor="middle" fontSize="5.5" fontWeight="600" letterSpacing="1.5" fill="#5C5751" style={{ fontFamily: "var(--font-mono), monospace" }}>A MOVEMENT IN PROGRESS</text>
              <line x1="85" y1="36" x2="155" y2="36" stroke="#DCD5C6" strokeWidth="0.8" />
              <circle cx="120" cy="36" r="2" fill="#F5C842" />
              {/* critics panel (left) */}
              <rect x="14" y="42" width="100" height="46" rx="4" fill="#FEF2F2" stroke="#FCA5A5" strokeWidth="0.5" />
              <text x="64" y="51" textAnchor="middle" fontSize="5.5" fontWeight="700" letterSpacing="1" fill="#B91C1C" style={{ fontFamily: "var(--font-mono), monospace" }}>CRITICS SAY</text>
              <g transform="translate(56, 54)" stroke="#DC2626" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M -5,0 L -5,5 M -7,3 L -5,5 L -3,3" />
                <path d="M 1,0 L 1,7 M -1,5 L 1,7 L 3,5" />
                <path d="M 7,0 L 7,6 M 5,4 L 7,6 L 9,4" />
              </g>
              <text x="64" y="76" textAnchor="middle" fontSize="7" fontWeight="700" fill="#17161A" style={{ fontFamily: "var(--font-sans), sans-serif" }}>&ldquo;Costly&rdquo;</text>
              <text x="64" y="84" textAnchor="middle" fontSize="5" fill="#5C5751" style={{ fontFamily: "var(--font-sans), sans-serif" }}>inefficient &middot; rush to judge</text>
              {/* VS badge */}
              <circle cx="120" cy="65" r="9" fill="#17161A" />
              <text x="120" y="68" textAnchor="middle" fontSize="7" fontWeight="900" fill="#F5C842" style={{ fontFamily: "var(--font-display), Georgia, serif" }}>VS</text>
              {/* defenders panel (right) */}
              <rect x="126" y="42" width="100" height="46" rx="4" fill="#EFF6FF" stroke="#93C5FD" strokeWidth="0.5" />
              <text x="176" y="51" textAnchor="middle" fontSize="5.5" fontWeight="700" letterSpacing="1" fill="#1E40AF" style={{ fontFamily: "var(--font-mono), monospace" }}>DEFENDERS SAY</text>
              <g transform="translate(168, 54)" stroke="#2563EB" strokeWidth="1.4" fill="none" strokeLinecap="round" strokeLinejoin="round">
                <path d="M -5,8 L -5,3 M -7,5 L -5,3 L -3,5" />
                <path d="M 1,8 L 1,1 M -1,3 L 1,1 L 3,3" />
                <path d="M 7,8 L 7,2 M 5,4 L 7,2 L 9,4" />
              </g>
              <text x="176" y="76" textAnchor="middle" fontSize="7" fontWeight="700" fill="#17161A" style={{ fontFamily: "var(--font-sans), sans-serif" }}>&ldquo;Too soon&rdquo;</text>
              <text x="176" y="84" textAnchor="middle" fontSize="5" fill="#5C5751" style={{ fontFamily: "var(--font-sans), sans-serif" }}>just begun &middot; will flourish</text>
              {/* growth chart */}
              <text x="14" y="100" fontSize="5.5" fontWeight="700" letterSpacing="0.8" fill="#5C5751" style={{ fontFamily: "var(--font-mono), monospace" }}>PROJECTED GROWTH</text>
              <line x1="14" y1="115" x2="226" y2="115" stroke="#DCD5C6" strokeWidth="0.4" strokeDasharray="2 2" />
              <line x1="14" y1="127" x2="226" y2="127" stroke="#DCD5C6" strokeWidth="0.4" strokeDasharray="2 2" />
              <line x1="14" y1="132" x2="226" y2="132" stroke="#DCD5C6" strokeWidth="0.8" />
              <rect x="24" y="125" width="28" height="7" rx="1" fill="#1E3A8A" opacity="0.25" />
              <rect x="62" y="120" width="28" height="12" rx="1" fill="#1E3A8A" opacity="0.4" />
              <rect x="100" y="115" width="28" height="17" rx="1" fill="#1E3A8A" opacity="0.58" />
              <rect x="138" y="109" width="28" height="23" rx="1" fill="#1E3A8A" opacity="0.78" />
              <rect x="176" y="102" width="28" height="30" rx="1" fill="#F5C842" />
              <rect x="176" y="102" width="28" height="30" rx="1" fill="none" stroke="#1E3A8A" strokeWidth="0.5" />
              <path d="M 38,125 L 76,120 L 114,115 L 152,109 L 190,102" stroke="#17161A" strokeWidth="0.8" fill="none" strokeDasharray="1.5 1.5" opacity="0.4" />
              <text x="38" y="140" textAnchor="middle" fontSize="4.5" fill="#5C5751" style={{ fontFamily: "var(--font-sans), sans-serif" }}>now</text>
              <text x="76" y="140" textAnchor="middle" fontSize="4.5" fill="#5C5751" style={{ fontFamily: "var(--font-sans), sans-serif" }}>early</text>
              <text x="114" y="140" textAnchor="middle" fontSize="4.5" fill="#5C5751" style={{ fontFamily: "var(--font-sans), sans-serif" }}>growing</text>
              <text x="152" y="140" textAnchor="middle" fontSize="4.5" fill="#5C5751" style={{ fontFamily: "var(--font-sans), sans-serif" }}>maturing</text>
              <text x="190" y="140" textAnchor="middle" fontSize="4.5" fontWeight="700" fill="#1E3A8A" style={{ fontFamily: "var(--font-sans), sans-serif" }}>flourish!</text>
              {/* key takeaway box */}
              <rect x="14" y="148" width="212" height="44" rx="4" fill="#17161A" />
              <text x="120" y="162" textAnchor="middle" fontSize="6" fontStyle="italic" fill="#9CA3AF" style={{ fontFamily: "var(--font-display), Georgia, serif" }}>the verdict?</text>
              <rect x="62" y="167" width="104" height="16" fill="#F5C842" opacity="0.9" rx="1" />
              <text x="114" y="179" textAnchor="middle" fontSize="14" fontWeight="900" fill="#17161A" style={{ fontFamily: "var(--font-display), Georgia, serif" }}>FLOURISH</text>
              <g transform="translate(182, 158)">
                <line x1="5" y1="20" x2="5" y2="10" stroke="#15803D" strokeWidth="0.9" />
                <path d="M 5,12 Q 0,11 0.5,6 Q 5,7 5,12 Z" fill="#22C55E" />
                <path d="M 5,10 Q 10,9 9.5,4 Q 5,5 5,10 Z" fill="#16A34A" />
              </g>
            </g>
            <rect x="0.5" y="0.5" width="239" height="199" fill="none" stroke="#DCD5C6" rx="4" />
          </svg>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 4. Text Analysis — Words & sentences in context (scripted demo)
   (the landing workbench "Words & sentences in context" tab, sharing the
   recycling passage with the other Text Analysis slides). A scripted
   visitor cursor walks the passage's word & sentence tools in order,
   forever: it taps the yellow "flourish" chip (the glossary popup opens),
   selects the long "They pointed to studies…" sentence (the selection bar
   pops up) and taps "Analyze sentence" (the full bilingual Sentence
   Analysis report opens — 句意概要 · 詞彙分析 · 句法分析 ·
   語用分析 · 學習建議 — and slowly auto-scrolls to show how much is inside).
   Visitors can drive every step themselves; the script politely steps aside
   and resumes from the chosen stage. The cursor and its glide are
   decorative, so they disappear under prefers-reduced-motion (stages then
   fade on a calm cadence, without the auto-scroll). The loop pauses while
   scrolled out of view. */

/* Script pace: dwell on a stage → cursor glides to the next target → the
   target dips as the scripted click lands and the stage swaps. The dialog
   dwells longer so its auto-scroll can travel through the five sections. */
const WIC_BEAT_MS: Record<"dwell" | "glide" | "press", number> = {
  dwell: 2800,
  glide: 600,
  press: 280,
};
const WIC_DIALOG_DWELL_MS = 5200;
/* Reduced motion: no cursor theatre, no auto-scroll — a calm, direct stage fade. */
const WIC_REDUCED_BEAT_MS = 3400;

type WicStage = "idle" | "word" | "select" | "dialog";

const WIC_STAGES: WicStage[] = ["idle", "word", "select", "dialog"];

const nextWicStage = (stage: WicStage): WicStage =>
  WIC_STAGES[(WIC_STAGES.indexOf(stage) + 1) % WIC_STAGES.length];

/* The scripted click's press-dip. */
const WIC_PRESSED_CLS = "translate-y-[1px] scale-[0.97]";

/* List styles inside the analysis report — mirrors the markdown bullets and
   the numbered 難點解析 / 學習建議 lists. */
const WIC_UL_CLS = "list-disc space-y-1.5 pl-4 marker:text-[var(--lp-ink-soft)]";
const WIC_OL_CLS = "list-decimal space-y-1.5 pl-4 marker:text-[var(--lp-ink-soft)]";

/* The demo cursor — same shared-layout pointer trick as TextAnalysisTabs
   (unique layoutId so the two scripted demos never fight over it). */
function WicCursor({ show }: { show: boolean }) {
  if (!show) return null;
  return (
    <motion.span
      layoutId="lp-wic-cursor"
      className="pointer-events-none absolute -bottom-2 -right-1.5 z-10"
      transition={{ duration: 0.6, ease: [0.3, 0.7, 0.2, 1] }}
      aria-hidden="true"
    >
      <MousePointer2 className="h-4 w-4 fill-[var(--lp-cta)] text-[var(--lp-cta)] drop-shadow-[1px_2px_0_rgba(21,33,59,0.35)]" />
    </motion.span>
  );
}

/* Yellow glossary chip — mirrors highlightedWords marks in AdaptedText.tsx,
   with the small amber 譯 badge that signals a saved glossary entry. */
function WicChip({ children }: { children: React.ReactNode }) {
  return (
    <mark className="rounded bg-yellow-200 px-0.5 text-[var(--lp-ink)] dark:bg-yellow-400/80">
      {children}
      <sup className="ml-0.5 inline-flex h-[11px] min-w-[11px] items-center justify-center rounded-full bg-amber-500/90 align-super text-[7px] font-bold leading-none text-white">
        譯
      </sup>
    </mark>
  );
}

/* Inline code chip inside the analysis body — mirrors the report's markdown
   `code` spans (look, like, just, thick …). */
function Ac({ children }: { children: React.ReactNode }) {
  return (
    <code className="rounded bg-[var(--lp-paper-2)] px-1 py-px font-mono text-[9px] text-[var(--lp-ink)]">
      {children}
    </code>
  );
}

/* One analysis section — heading + body, mirroring the report's markdown
   headings (句意概要 / 詞彙分析 / 句法分析 / 語用分析 / 學習建議). */
function AnalysisSection({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <section className="mt-3">
      <h4 className="text-[12px] font-bold text-[var(--lp-ink)]">{title}</h4>
      <div className="mt-1.5 text-[10px] leading-relaxed text-[var(--lp-ink)]">{children}</div>
    </section>
  );
}

export function WordsSentencesDemoMockup() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const reduceMotion = useReducedMotion();
  const dialogBodyRef = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState<WicStage>("idle");
  const [cursorAt, setCursorAt] = useState<WicStage>("idle");
  const [beat, setBeat] = useState<"dwell" | "glide" | "press">("dwell");
  const showCursor = !reduceMotion;

  // Script loop — re-runs on every beat/stage change; paused off-screen.
  useEffect(() => {
    if (!inView) return;
    if (reduceMotion) {
      const id = setTimeout(
        () => setActive((cur) => nextWicStage(cur)),
        WIC_REDUCED_BEAT_MS,
      );
      return () => clearTimeout(id);
    }
    if (beat === "dwell") {
      const id = setTimeout(() => {
        setCursorAt((cur) => nextWicStage(cur)); // pointer sets off
        setBeat("glide");
      }, active === "dialog" ? WIC_DIALOG_DWELL_MS : WIC_BEAT_MS.dwell);
      return () => clearTimeout(id);
    }
    if (beat === "glide") {
      const id = setTimeout(() => setBeat("press"), WIC_BEAT_MS.glide);
      return () => clearTimeout(id);
    }
    // press — the scripted click lands: the stage swaps.
    const id = setTimeout(() => {
      setActive(cursorAt);
      setBeat("dwell");
    }, WIC_BEAT_MS.press);
    return () => clearTimeout(id);
  }, [beat, cursorAt, active, inView, reduceMotion]);

  // While the report is open it gently auto-scrolls through the five
  // sections — the analysis is deliberately long, and the drift shows it.
  // (Reduced motion keeps the report at the top; visitors scroll themselves.)
  useEffect(() => {
    if (active !== "dialog" || reduceMotion || !inView) return;
    const el = dialogBodyRef.current;
    if (!el) return;
    el.scrollTop = 0;
    let raf = 0;
    let last: number | null = null;
    const tick = (now: number) => {
      if (last !== null) {
        const maxScroll = Math.max(el.scrollHeight - el.clientHeight, 0);
        el.scrollTop = Math.min(el.scrollTop + (now - last) * 0.12, maxScroll);
        if (el.scrollTop >= maxScroll) return; // reached the bottom; stop drifting
      }
      last = now;
      raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [active, inView, reduceMotion]);

  // Manual clicks step aside: jump to the chosen stage and let the script
  // resume its dwell → glide → press cadence from there.
  const jumpTo = (stage: WicStage) => {
    if (stage === active) return;
    setCursorAt(stage);
    setActive(stage);
    setBeat("dwell");
  };

  const pressedCls = (stage: WicStage) =>
    showCursor && beat === "press" && cursorAt === stage ? WIC_PRESSED_CLS : "";

  return (
    <MockupFrame label="TEXT ANALYSIS · Mr.🆖 ProReader" frameRef={ref}>
      <TextAnalysisHeader />
      <TextDifficultyBar />
      <TextAnalysisTabs active="original" />

      <div className="relative">
        {/* control row — Read Along · Edit (mirrors AdaptedText.tsx) */}
        <div className="mb-3 flex items-center justify-end gap-1.5">
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
            <Volume2 className="h-3 w-3" /> Read Along
          </span>
          <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1 text-[10px] text-[var(--lp-ink)]">
            <Pencil className="h-3 w-3" /> Edit
          </span>
        </div>

        {/* green tip banner — mirrors AdaptedText.tsx highlightTip */}
        <div className="mb-3 rounded-md border border-emerald-200 bg-emerald-50 px-3 py-2 text-[10px] text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-200">
          💡 Tap a <span className="font-medium">yellow word</span> for its
          meaning, or select a sentence and press{" "}
          <Brain className="inline h-3 w-3 align-text-bottom" />{" "}
          <span className="font-medium">Analyze sentence</span>.
        </div>

        {/* the passage — numbered paragraphs with saved glossary chips (譯) */}
        <div className="space-y-2.5 text-[11px] leading-relaxed text-[var(--lp-ink)]">
          <div>
            <span className="mr-1 font-mono text-[10px] text-[var(--lp-ink-soft)]">[1]</span>
            I presented plenty of evidence that recycling was <WicChip>costly</WicChip> and{" "}
            <WicChip>inefficient</WicChip>, but its <WicChip>defenders</WicChip> said that it was
            unfair to <WicChip>rush to judgment</WicChip>. Noting that the modern recycling
            movement had really just begun a few years earlier, they <WicChip>predicted</WicChip>{" "}
            it would{" "}
            <div className="relative inline-block">
              <button
                type="button"
                aria-pressed={active === "word"}
                onClick={() => jumpTo("word")}
                className={`relative cursor-pointer rounded bg-yellow-200 px-0.5 text-left text-[var(--lp-ink)] dark:bg-yellow-400/80 ${pressedCls("word")}`}
              >
                flourish
                <sup className="ml-0.5 inline-flex h-[11px] min-w-[11px] items-center justify-center rounded-full bg-amber-500/90 align-super text-[7px] font-bold leading-none text-white">
                  譯
                </sup>
                <WicCursor show={showCursor && cursorAt === "word"} />
              </button>
              {/* stage: word — the glossary popup (mirrors the .glossary-popover) */}
              {active === "word" && (
                <motion.div
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.16 }}
                  className="absolute left-0 top-[calc(100%+8px)] z-20 w-[290px] max-w-full rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3 shadow-lg"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <span className="text-sm font-bold text-[var(--lp-ink)]">flourish</span>
                      <span className="ml-1.5 text-[10px] text-[var(--lp-ink-soft)]">flou·rish</span>
                      <Volume2 className="ml-1 inline h-3 w-3 text-[var(--lp-ink-soft)]" />
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <span className="rounded bg-[var(--lp-paper-2)] px-1.5 py-0.5 text-[9px] text-[var(--lp-ink-soft)]">
                        verb
                      </span>
                      <button
                        type="button"
                        aria-label="Close word popup"
                        onClick={() => jumpTo("idle")}
                        className="cursor-pointer text-[var(--lp-ink-soft)] hover:text-[var(--lp-ink)]"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                  <div className="mt-1 text-sm font-semibold text-[var(--lp-accent)]">蓬勃發展；興盛</div>
                  <div className="text-[11px] text-[var(--lp-ink-soft)]">
                    to grow or develop in a healthy, strong way; to thrive.
                  </div>
                  <div className="mt-2 border-t border-[var(--lp-rule)] pt-2 text-[10px] italic text-[var(--lp-ink-soft)]">
                    “They predicted it would flourish as the industry matured.”
                  </div>
                </motion.div>
              )}
            </div>{" "}
            as the industry <WicChip>matured</WicChip> and the public learned how to recycle
            properly.
          </div>
          <div>
            <span className="mr-1 font-mono text-[10px] text-[var(--lp-ink-soft)]">[2]</span>
            Critics, however, were not convinced.{" "}
            <div className="relative inline-block">
              <button
                type="button"
                aria-pressed={active === "select"}
                onClick={() => jumpTo("select")}
                className={`relative cursor-pointer rounded-sm text-left underline decoration-[1.5px] decoration-blue-500/70 underline-offset-[3px] ${
                  active === "select" ? "bg-blue-300/70 dark:bg-blue-500/40" : ""
                } ${pressedCls("select")}`}
              >
                They pointed to studies showing that collecting, sorting, and reprocessing waste
                often consumed more energy than it saved, and that the costs fell heavily on{" "}
                <WicChip>local</WicChip> governments already struggling to balance their budgets.
                <WicCursor show={showCursor && cursorAt === "select"} />
              </button>
              {/* stage: select — the floating selection bar (mirrors the .selection-popup) */}
              {active === "select" && (
                <motion.div
                  initial={{ opacity: 0, y: reduceMotion ? 0 : 4 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: reduceMotion ? 0 : 0.16 }}
                  className="absolute left-0 top-[calc(100%+8px)] z-20 flex w-max max-w-full flex-wrap items-stretch gap-0.5 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-0.5 shadow-md"
                >
                  <span className="inline-flex items-center gap-1 whitespace-nowrap rounded-md border-r border-[var(--lp-rule)] px-2 py-1.5 text-[10px] font-medium text-[var(--lp-ink)]">
                    <Plus className="h-3 w-3" /> Add to vocabulary
                  </span>
                  <button
                    type="button"
                    onClick={() => jumpTo("dialog")}
                    className={`relative inline-flex cursor-pointer items-center gap-1 whitespace-nowrap rounded-md border-r border-[var(--lp-rule)] bg-[var(--lp-paper-2)] px-2 py-1.5 text-[10px] font-semibold text-[var(--lp-ink)] ${pressedCls("dialog")}`}
                  >
                    <Brain className="h-3 w-3 text-[var(--lp-accent)]" /> Analyze sentence
                    <WicCursor show={showCursor && cursorAt === "dialog"} />
                  </button>
                  <span className="inline-flex items-center gap-1 whitespace-nowrap px-2 py-1.5 text-[10px] font-medium text-[var(--lp-ink)]">
                    <Volume2 className="h-3 w-3 text-green-500" /> Read aloud
                  </span>
                </motion.div>
              )}
            </div>
          </div>
        </div>

        {/* stage: dialog — the full Sentence Analysis report, scrollable */}
        {active === "dialog" && (
          <motion.div
            initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
            className="absolute inset-0 z-30 flex flex-col overflow-hidden rounded-xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] shadow-[6px_6px_0_0_var(--lp-shadow)]"
          >
            {/* dialog header — mirrors the real Sentence Analysis dialog */}
            <div className="flex items-center justify-between gap-2 border-b border-[var(--lp-rule)] px-3.5 py-2.5">
              <span className="text-sm font-bold text-[var(--lp-ink)]">Sentence Analysis</span>
              <button
                type="button"
                aria-label="Close sentence analysis"
                onClick={() => jumpTo("idle")}
                className="cursor-pointer rounded p-0.5 text-[var(--lp-ink-soft)] hover:text-[var(--lp-ink)]"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* worksheet action — mirrors the Create lesson worksheet entry */}
            <div className="border-b border-[var(--lp-rule)] px-3.5 py-2">
              <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-md border border-[var(--lp-rule)] px-3 py-1.5 text-[10px] font-medium text-[var(--lp-ink)]">
                <ClipboardList className="h-3 w-3" /> Create lesson worksheet
              </span>
            </div>

            {/* scrollable report body — 句意概要 · 詞彙分析 · 句法分析 · 語用分析 · 學習建議 */}
            <div ref={dialogBodyRef} className="min-h-0 flex-1 overflow-y-auto px-3.5 pb-3 pt-2">
              <p className="pt-1 text-[11px] font-semibold leading-snug text-[var(--lp-ink)]">
                They pointed to studies showing that collecting, sorting, and reprocessing waste
                often consumed more energy than it saved, and that the costs fell heavily on local
                governments already struggling to balance their budgets.
              </p>

              <AnalysisSection title="句意概要">
                <p>這句話的意思是，批評者提出研究結果來反駁支持者：收集、分類和重新處理廢物所消耗的能源，往往比回收所節省的還要多，而這些成本更沉重地落在本來已經財政緊絀的地方政府身上。</p>
              </AnalysisSection>

              <AnalysisSection title="詞彙分析">
                <ul className={WIC_UL_CLS}>
                  <li>
                    <strong>難詞</strong>: pointed to, reprocessing, consumed, struggling
                  </li>
                  <li>
                    <strong>解釋</strong>:
                    <ul className={WIC_UL_CLS}>
                      <li>
                        <strong>pointed to</strong>: mentioned something as evidence for an idea（提出……作為證據）
                      </li>
                      <li>
                        <strong>reprocessing</strong>: treating waste again so that it can be reused（重新處理）
                      </li>
                      <li>
                        <strong>consumed</strong>: used up time, energy, or money（消耗）
                      </li>
                      <li>
                        <strong>struggling</strong>: having great difficulty doing something（苦苦掙扎）
                      </li>
                    </ul>
                  </li>
                  <li>
                    <strong>用法示例</strong>:
                    <ul className={WIC_UL_CLS}>
                      <li>
                        <strong>consumed</strong>: The broken fridge <Ac>consumed</Ac> a lot of electricity.（這部壞雪櫃耗電很多。）
                      </li>
                      <li>
                        <strong>struggling</strong>: He is <Ac>struggling</Ac> to keep up with the class.（他很吃力才能跟上班上進度。）
                      </li>
                    </ul>
                  </li>
                </ul>
              </AnalysisSection>

              <AnalysisSection title="句法分析">
                <ul className={WIC_UL_CLS}>
                  <li>
                    <strong>句子結構</strong>: 複合句（Complex sentence）—— 一個主句，帶出 showing 後面由 that 引導的從句
                  </li>
                  <li>
                    <strong>主要從句</strong>:
                    <ul className={WIC_UL_CLS}>
                      <li>
                        <strong>主語（Subject）</strong>: They（批評者）
                      </li>
                      <li>
                        <strong>動詞（Verb）</strong>: <Ac>pointed to</Ac>（提出）
                      </li>
                      <li>
                        <strong>受詞（Object）</strong>: <Ac>studies</Ac>（一些研究，後面由 showing that ... 補充研究的內容）
                      </li>
                    </ul>
                  </li>
                  <li>
                    <strong>難點解析</strong>:
                    <ol className={WIC_OL_CLS}>
                      <li>
                        <strong>「point at」和「point to」的分別</strong>: point at 只是「指著」某物（例如：<em>She pointed at the map</em>）；但 point to 是「提出某事物作為證據」，後面常接 research、studies、facts 等字（例如：<em>pointed to studies</em>）。
                      </li>
                      <li>
                        <strong>動名詞作主語</strong>: collecting、sorting 和 reprocessing 都是動名詞（gerunds），用 and 連接後一起作從句的主語，代表「收集、分類、重新處理」這三個動作合起來所耗用的能源。
                      </li>
                      <li>
                        <strong>「more ... than」的比較結構</strong>: <Ac>consumed more energy than it saved</Ac> 用 than 連接兩個比較項——「耗用的能源」和「節省的能源」——意思是做回收所消耗的能源，往往比它省下來的更多。
                      </li>
                    </ol>
                  </li>
                </ul>
              </AnalysisSection>

              <AnalysisSection title="語用分析">
                <ul className={WIC_UL_CLS}>
                  <li>
                    <strong>語境功能</strong>: 提出反方證據，用具體的研究去反駁上一句支持者的樂觀預測，令議論更全面、更有說服力。
                  </li>
                  <li>
                    <strong>修辭手法</strong>: 對比（Contrast）。支持者說回收「會蓬勃發展」（<Ac>flourish</Ac>），批評者卻用數據指出它「耗用比節省多」（<Ac>consumed more energy than it saved</Ac>），兩種觀點形成強烈對照。
                  </li>
                  <li>
                    <strong>語氣語調</strong>: 正式、客觀、以事實為本（<Ac>pointed to studies</Ac> 令人覺得有根有據；<Ac>often</Ac> 留有餘地，避免語氣過於絕對）。
                  </li>
                </ul>
              </AnalysisSection>

              <AnalysisSection title="學習建議">
                <ol className={WIC_OL_CLS}>
                  <li>
                    <strong>記住「point to + 證據」的搭配</strong>: 議論文常用 <Ac>point to</Ac>、cite 或 present 帶出 <Ac>studies</Ac>、evidence、facts；見到這些搭配，就知道作者正準備提出理由支持自己的立場。
                  </li>
                  <li>
                    <strong>長句先抓「主語 + 動詞」</strong>: 這句的主幹其實只是 <Ac>They pointed to studies</Ac>；後面的 <Ac>showing that ...</Ac> 只是在說明「研究顯示了甚麼」，先抓住主幹，長句就不再可怕。
                  </li>
                  <li>
                    <strong>留意比較句背後的立場</strong>: 見到 more X than Y（耗用多過節省）時，想一想作者想帶出甚麼結論——這裡正是用數字說明回收「未必化算」，這就是批評者的核心論點。
                  </li>
                </ol>
              </AnalysisSection>
            </div>
          </motion.div>
        )}
      </div>
    </MockupFrame>
  );
}

/* ── Slide 5. Text Analysis — scripted Original → Adapted → Simplified demo
   (the landing workbench "Level & readability" tab). A scripted visitor
   cursor clicks through the three text tabs in order, forever. Each click
   swaps the passage AND everything that reads it: the CEFR Word Highlight
   card re-counts its legend down the CEFR scale and re-tints its words to
   the easier wording, the matching Text Difficulty card lights up, and the
   version chip above the text follows. Visitors can click the tabs
   themselves — the script politely steps aside and resumes from the chosen
   version. The cursor and its glide are decorative, so they disappear under
   prefers-reduced-motion (versions then fade on a calm cadence). Like the
   other scripted mockups, the loop pauses while scrolled out of view. */

/* Script pace: dwell on a version → cursor glides to the next chip → the
   chip dips as the scripted click lands and the version swaps. */
const TA_BEAT_MS: Record<"dwell" | "glide" | "press", number> = {
  dwell: 2600,
  glide: 600,
  press: 280,
};
/* Reduced motion: no cursor theatre — a calm, direct version fade. */
const TA_REDUCED_BEAT_MS = 3400;

export function UnderstandAdaptedMockup() {
  const ref = useRef<HTMLDivElement>(null);
  const inView = useInView(ref);
  const reduceMotion = useReducedMotion();
  const [active, setActive] = useState<TextVersion>("original");
  const [cursorAt, setCursorAt] = useState<TextVersion>("original");
  const [beat, setBeat] = useState<"dwell" | "glide" | "press">("dwell");

  // Script loop — re-runs on every beat/version change; paused off-screen.
  useEffect(() => {
    if (!inView) return;
    if (reduceMotion) {
      const id = setTimeout(
        () => setActive((cur) => nextTextVersion(cur)),
        TA_REDUCED_BEAT_MS,
      );
      return () => clearTimeout(id);
    }
    if (beat === "dwell") {
      const id = setTimeout(() => {
        setCursorAt((cur) => nextTextVersion(cur)); // pointer sets off
        setBeat("glide");
      }, TA_BEAT_MS.dwell);
      return () => clearTimeout(id);
    }
    if (beat === "glide") {
      const id = setTimeout(() => setBeat("press"), TA_BEAT_MS.glide);
      return () => clearTimeout(id);
    }
    // press — the scripted click lands: the version (text + CEFR card) swaps.
    const id = setTimeout(() => {
      setActive(cursorAt);
      setBeat("dwell");
    }, TA_BEAT_MS.press);
    return () => clearTimeout(id);
  }, [beat, cursorAt, active, inView, reduceMotion]);

  // Manual clicks step aside: jump to the chosen version and let the script
  // resume its dwell → glide → press cadence from there.
  const handleTab = (tab: TextVersion) => {
    if (tab === active) return;
    setCursorAt(tab);
    setActive(tab);
    setBeat("dwell");
  };

  const meta = TEXT_DIFFICULTY[active];

  return (
    <MockupFrame label="TEXT ANALYSIS · Mr.🆖 ProReader" frameRef={ref}>
      <TextAnalysisHeader />
      <TextDifficultyResults activeTitle={meta.title} />
      <CefrHighlightPanel compact version={active} />

      <div className="mt-3">
        <TextAnalysisTabs
          active={active}
          onTabChange={handleTab}
          cursorKey={reduceMotion ? null : cursorAt}
          pressedKey={!reduceMotion && beat === "press" ? cursorAt : null}
        />
      </div>

      {/* version chip + text body — the passage itself swaps with each click,
          height-clamped with a fade so the demo keeps one constant height */}
      <AnimatePresence mode="wait" initial={false}>
        <motion.div
          key={active}
          initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.1 } }}
          transition={{ duration: reduceMotion ? 0 : 0.18, ease: "easeOut" }}
        >
          <div className="mb-2 flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/60 px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
              {active === "original" ? (
                <FileText className="h-3 w-3" />
              ) : active === "adapted" ? (
                <FileEdit className="h-3 w-3" />
              ) : (
                <FileMinus className="h-3 w-3" />
              )}
              {meta.title} text
            </span>
            <span className={`rounded px-1.5 py-0.5 text-[9px] font-medium ${meta.cefrCls}`}>
              CEFR {meta.cefr}
            </span>
            <span className="ml-auto text-[9px] text-[var(--lp-ink-soft)]">
              {meta.flesch} Flesch · Grade {meta.grade}
            </span>
          </div>
          <div className="relative max-h-20 space-y-3 overflow-hidden">
            <p className="text-[11px] leading-relaxed text-[var(--lp-ink)]">
              {UNDERSTAND_PARAGRAPHS[active][0]}
            </p>
            <p className="text-[11px] leading-relaxed text-[var(--lp-ink)]">
              {UNDERSTAND_PARAGRAPHS[active][1]}
            </p>
            <div
              className="pointer-events-none absolute inset-x-0 bottom-0 h-5 bg-gradient-to-t from-[var(--lp-surface)] to-transparent"
              aria-hidden="true"
            />
          </div>
        </motion.div>
      </AnimatePresence>

      {/* Simplify further button — mirrors AdaptedText.tsx */}
      <div className="mt-4 border-t border-[var(--lp-rule)] pt-3">
        <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--lp-paper-2)] px-3 py-2 text-[10px] font-medium text-[var(--lp-ink)]">
          <ArrowDown className="h-3 w-3" /> Simplify Further
        </span>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 6. Text Analysis — Simplified tab ── */
export function UnderstandSimplifiedMockup() {
  return (
    <MockupFrame label="TEXT ANALYSIS · Mr.🆖 ProReader">
      <TextAnalysisHeader />
      <TextDifficultyBar />
      <TextAnalysisTabs active="simplified" />

      {/* simplified text body — 2 short paragraphs */}
      <div className="space-y-3">
        <p className="text-[11px] leading-relaxed text-[var(--lp-ink)]">
          {UNDERSTAND_PARAGRAPHS.simplified[0]}
        </p>
        <p className="text-[11px] leading-relaxed text-[var(--lp-ink)]">
          {UNDERSTAND_PARAGRAPHS.simplified[1]}
        </p>
      </div>

      {/* Simplify further button — mirrors AdaptedText.tsx */}
      <div className="mt-4 border-t border-[var(--lp-rule)] pt-3">
        <span className="inline-flex w-full items-center justify-center gap-1.5 rounded-md bg-[var(--lp-paper-2)] px-3 py-2 text-[10px] font-medium text-[var(--lp-ink)]">
          <ArrowDown className="h-3 w-3" /> Simplify Further
        </span>
      </div>
    </MockupFrame>
  );
}

/* ── Slide 3. Text Difficulty Analysis + CEFR Word Highlight ──
   The difficulty panel now sits at the TOP of the Text Analysis &
   Adaptation section, above the three text tabs (see AdaptedText.tsx) —
   mocked here with the section header above and the tab strip below. */
export function UnderstandDifficultyMockup() {
  return (
    <MockupFrame label="TEXT ANALYSIS · Mr.🆖 ProReader">
      <TextAnalysisHeader />
      <TextDifficultyResults />
      <CefrHighlightPanel />

      {/* the three text tabs follow below the difficulty panel */}
      <div className="mt-3">
        <TextAnalysisTabs active="original" />
      </div>
    </MockupFrame>
  );
}

/* ════════════════════════════════════════════════════════════════
   CHAPTER 06 — WRITING ASSESSMENT (from reading to writing)
   Faithful, static mockups of /writing-assessment and its "Learn from
   your mistakes" session, mirroring:
     1. ReviewStage.tsx + ScanViewer.tsx   — scan ↔ transcript review
     2. ResultsView.tsx + ErrorSpan.tsx + CorrectionCard.tsx
     3. AssessmentPanel.tsx                — AI Writing Assessment
     3b. EnhancedEssayPanel.tsx            — Enhanced Essays (light / heavy)
     4. LessonView.tsx (+ LearnPath sidebar)
     5. PracticePlayer.tsx + ExerciseCard.tsx (practice mode)
     6. QuizPlayer.tsx + ExerciseCard.tsx (quiz mode)
     7. LanguageCheckHome.tsx + StaffLearning.tsx + LearnDashboardView.tsx
     8. Follow-up worksheet — printable "Fix It!" Word file (buildFollowUpDocx)
     9. Priority handout — printable student handout (buildPriorityHandoutDocx)
   ════════════════════════════════════════════════════════════════ */

/* Category styles for the corrections shown — faithful subset of
   LANGUAGE_CHECK_CATEGORY_STYLES (src/constants/languageCheck.ts). */
const LC_STYLE = {
  svo: {
    highlight: "bg-red-200 dark:bg-red-900/70",
    badge: "bg-red-600 text-white",
    dot: "bg-red-500",
    border: "border-l-red-500",
    label: "Subject-verb agreement",
  },
  plural: {
    highlight: "bg-yellow-200 dark:bg-yellow-800/70",
    badge: "bg-yellow-600 text-white",
    dot: "bg-yellow-500",
    border: "border-l-yellow-500",
    label: "Plurals & countability",
  },
  chinglish: {
    highlight:
      "bg-[#f7cdee] dark:bg-[#57194c] underline decoration-dotted decoration-2 underline-offset-4 decoration-[#b6209b]",
    badge: "bg-[#8b1876] text-white",
    dot: "bg-[#b6209b]",
    border: "border-l-[#b6209b]",
    label: "Chinglish (literal translation)",
  },
  choice: {
    highlight: "bg-teal-200 dark:bg-teal-900/70",
    badge: "bg-teal-600 text-white",
    dot: "bg-teal-500",
    border: "border-l-teal-500",
    label: "Word choice",
  },
  wform: {
    highlight: "bg-emerald-200 dark:bg-emerald-900/70",
    badge: "bg-emerald-600 text-white",
    dot: "bg-emerald-500",
    border: "border-l-emerald-500",
    label: "Word form",
  },
  tense: {
    highlight: "bg-orange-200 dark:bg-orange-900/70",
    badge: "bg-orange-600 text-white",
    dot: "bg-orange-500",
    border: "border-l-orange-500",
    label: "Tense / time frame",
  },
} as const;

type LcCategory = keyof typeof LC_STYLE;

/* Inline highlight — mirrors ErrorSpan (ErrorSpan.tsx): rounded chip with the
   category highlight + superscript number; `active` adds the selection ring. */
function LcSpan({
  cat,
  n,
  active = false,
  children,
}: {
  cat: LcCategory;
  n: number;
  active?: boolean;
  children: React.ReactNode;
}) {
  return (
    <span
      className={`rounded-md border border-black/10 px-1 py-0.5 box-decoration-clone dark:border-white/10 ${LC_STYLE[cat].highlight} ${
        active ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : ""
      }`}
    >
      {children}
      <sup className="ml-0.5 text-[0.6em] font-semibold opacity-80">({n})</sup>
    </span>
  );
}

/* Legend chip — mirrors the ResultsView legend buttons (dot + label + count). */
function LcLegendChip({ cat, count }: { cat: LcCategory; count: number }) {
  const s = LC_STYLE[cat];
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[9px] text-[var(--lp-ink)]">
      <span className={`h-2 w-2 rounded-full ${s.dot}`} />
      <span>{s.label}</span>
      <span className="font-semibold tabular-nums text-muted-foreground">{count}</span>
    </span>
  );
}

/* The transcribed essay — the same text in every slide of this chapter. */
const LC_TRANSCRIPT_P1 =
  "Everyone know that plastic takes hundreds of years to break down. Every year, million of plastic bottles are thrown away and we continue to cause serious pollution to the environment. The government should introduce a levy on plastic bags as soon as possible.";
const LC_TRANSCRIPT_P2 =
  "However, many citizens think recycling is troublesome. They rather throw everything into one bin than wash and separate their rubbish. If we do not act now, the situation will become more and more worse.";

/* ── 06 · 1. WRITING ASSESSMENT — transcription review stage (faithful, static) ──
   Mirrors ReviewStage.tsx: step indicator, hint + verify switch + action row,
   and the scan ↔ transcript split panes. */
export function LanguageCheckTranscribeMockup() {
  return (
    <MockupFrame label="WRITING ASSESSMENT · Mr.🆖 ProReader">
      <div className="space-y-2.5">
        {/* Step indicator — Scan ✓ · Review transcript (current) · Assessment */}
        <ol className="flex flex-wrap items-center gap-1.5 text-[11px]">
          <li className="flex items-center gap-1.5 text-muted-foreground">
            <span className="flex h-5 w-5 items-center justify-center rounded-full bg-green-600 text-white">
              <Check className="h-3 w-3" />
            </span>
            Scan
          </li>
          <li className="flex items-center gap-1.5">
            <span className="h-px w-4 bg-border" aria-hidden />
            <span className="flex items-center gap-1.5 rounded-full bg-primary/10 px-2 py-0.5 font-semibold text-[var(--lp-ink)]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs tabular-nums text-primary-foreground">
                2
              </span>
              Review transcript
            </span>
          </li>
          <li className="flex items-center gap-1.5 text-muted-foreground">
            <span className="h-px w-4 bg-border" aria-hidden />
            <span className="flex items-center gap-1.5 rounded-full px-2 py-0.5 opacity-50">
              <span className="flex h-5 w-5 items-center justify-center rounded-full border text-xs tabular-nums">
                3
              </span>
              Assessment
            </span>
          </li>
        </ol>

        {/* Hint + verify switch + actions */}
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1.5">
          <p className="text-[10px] text-muted-foreground">
            Compare the transcript with the original scan and fix any misread words.
          </p>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 text-[9px] text-muted-foreground">
              <span className="inline-flex h-3.5 w-6 items-center rounded-full bg-primary px-0.5">
                <span className="ml-auto h-2.5 w-2.5 rounded-full bg-white" />
              </span>
              Double-check transcription
            </span>
            <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
              <RefreshCw className="mr-1 h-3 w-3" />
              Re-transcribe
            </span>
            <span className="inline-flex items-center rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">
              <SpellCheck className="mr-1 h-3 w-3" />
              Mark writing
            </span>
          </div>
        </div>

        {/* Scan ↔ transcript split — ResizablePanelGroup on desktop */}
        <div className="grid grid-cols-2 gap-2">
          {/* ScanViewer pane: page nav + zoom toolbar over the photographed page */}
          <div className="flex min-w-0 flex-col overflow-hidden rounded-xl border bg-muted/40">
            <div className="flex items-center justify-between border-b bg-background/80 px-1.5 py-1">
              <div className="flex items-center gap-0.5">
                <ChevronLeft className="h-3 w-3 text-muted-foreground/40" />
                <span className="px-1 text-[9px] tabular-nums text-muted-foreground">Page 1 / 2</span>
                <ChevronRight className="h-3 w-3 text-muted-foreground" />
              </div>
              <div className="flex items-center gap-1 text-muted-foreground">
                <ZoomOut className="h-3 w-3" />
                <ZoomIn className="h-3 w-3" />
                <RotateCcw className="h-3 w-3" />
              </div>
            </div>
            <div
              className="min-h-0 flex-1 px-3 py-2"
              style={{
                backgroundImage:
                  "repeating-linear-gradient(transparent, transparent 19px, rgba(59,130,246,0.18) 19px, rgba(59,130,246,0.18) 20px)",
                fontFamily: "'Bradley Hand','Segoe Script','Comic Sans MS',cursive",
              }}
            >
              <p className="text-[10px] italic leading-[20px] text-slate-700 dark:text-slate-200">
                {LC_TRANSCRIPT_P1}
              </p>
              <p className="mt-5 text-right text-[10px] italic leading-[20px] text-slate-400 dark:text-slate-500">
                … continued on page 2
              </p>
            </div>
          </div>

          {/* Transcript pane: editable textarea, spell-check suppressed */}
          <div className="flex min-w-0 flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <p className="text-[11px] font-medium text-[var(--lp-ink)]">Transcript</p>
              <p className="text-[9px] text-muted-foreground">78 words</p>
            </div>
            <div className="min-h-0 flex-1 rounded-md border px-2.5 py-2">
              <p className="whitespace-pre-wrap text-[9.5px] leading-relaxed text-[var(--lp-ink)]">
                {LC_TRANSCRIPT_P1}
                {"\n\n"}
                {LC_TRANSCRIPT_P2}
                <span className="ml-px inline-block h-3 w-px animate-pulse bg-[var(--lp-ink)] align-middle" />
              </p>
            </div>
            <p className="text-[9px] text-muted-foreground">Separate paragraphs with a blank line.</p>
          </div>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 06 · 2. WRITING ASSESSMENT — checked results + correction popover (faithful) ──
   Mirrors the results workspace: toolbar, the results tabs (Corrections &
   explanations active), ResultsSummary line, two-tier legend, the highlighted
   essay with an open ErrorSpan popover, and CorrectionCards. */
export function LanguageCheckResultsMockup() {
  return (
    <MockupFrame label="WRITING ASSESSMENT · Mr.🆖 ProReader">
      <div className="space-y-2.5">
        {/* Toolbar — ExplanationLanguageToggle · Learn · Export · More */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-1 text-[9px] text-[var(--lp-ink)]">
            <span className="font-semibold">English</span>
            <span className="inline-flex h-3.5 w-6 items-center rounded-full bg-muted-foreground/30 px-0.5">
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
            </span>
            <span className="text-muted-foreground">繁體中文</span>
          </span>
          <span className="inline-flex items-center rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">
            <GraduationCap className="mr-1 h-3 w-3" />
            Learn from mistakes
          </span>
          <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
            <Download className="mr-1 h-3 w-3" />
            Export to Word
          </span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground">
            <MoreHorizontal className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Results tabs — SegmentedTabs (shared.tsx): the essay workspace splits
            into "AI Writing Assessment", "Corrections & Explanations" and
            "Enhanced Essays" */}
        <div className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            AI Writing Assessment
          </span>
          <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-semibold text-[var(--lp-ink)] shadow-sm">
            Corrections & Explanations
          </span>
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            Enhanced Essays
          </span>
        </div>

        {/* ResultsSummary line */}
        <p className="text-[10px] text-muted-foreground">
          <span className="font-medium text-[var(--lp-ink)]">5 corrections · 1 suggestion</span>
          <span className="mx-1.5">·</span>
          Model: claude-sonnet-5-6
        </p>

        {/* Two-tier legend — errors, then optional-expression suggestions */}
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-0.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
              Errors
            </span>
            <LcLegendChip cat="svo" count={1} />
            <LcLegendChip cat="plural" count={1} />
            <LcLegendChip cat="choice" count={1} />
            <LcLegendChip cat="wform" count={1} />
            <span className="text-[8px] text-muted-foreground">Hide group</span>
          </div>
          <div className="flex flex-wrap items-center gap-1">
            <span className="mr-0.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
              Suggestions
            </span>
            <LcLegendChip cat="chinglish" count={1} />
            <span className="text-[8px] text-muted-foreground">Hide group</span>
          </div>
        </div>

        {/* Highlighted essay (left) + correction cards (right) */}
        <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_42%]">
          <div className="min-w-0 rounded-xl border bg-card p-3">
            <div className="relative pt-[6.75rem]">
              {/* Open ErrorSpan popover — side="top", arrow pointing at mistake ① */}
              <div className="absolute inset-x-2 top-0 z-20 rounded-xl border bg-popover p-2.5 text-popover-foreground shadow-xl">
                <p className="text-[9px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                  Subject-verb agreement{" "}
                  <span className="font-semibold text-indigo-400">(1)</span>
                </p>
                <div className="mt-1.5 rounded-lg bg-muted px-2 py-1 text-[10px]">
                  <span className="font-medium text-muted-foreground">Correction:</span>{" "}
                  <span className="font-semibold text-green-700 dark:text-green-400">knows</span>
                </div>
                <p className="mt-1.5 text-[10px] leading-snug">
                  “Everyone” is singular, so the verb takes -s: everyone knows. Chinese verbs never
                  change form, so the -s is easy to drop.
                </p>
                <span className="absolute bottom-[-4px] left-6 h-2 w-2 rotate-45 border-b border-r border-border bg-popover" />
              </div>

              <p className="whitespace-pre-wrap break-words text-[11.5px] leading-[1.7rem]" lang="en">
                Everyone <LcSpan cat="svo" n={1} active>know</LcSpan> that plastic takes hundreds of
                years to break down. Every year, <LcSpan cat="plural" n={2}>million of</LcSpan>{" "}
                plastic bottles are thrown away and we continue to{" "}
                <LcSpan cat="chinglish" n={3}>cause serious pollution to the environment</LcSpan>.
                The government should introduce a levy on plastic bags as soon as possible.
                {"\n\n"}
                However, many citizens think recycling is troublesome.{" "}
                <LcSpan cat="choice" n={4}>They rather throw</LcSpan> everything into one bin than
                wash and separate their rubbish. If we do not act now, the situation will become{" "}
                <LcSpan cat="wform" n={5}>more and more worse</LcSpan>.
              </p>
            </div>
          </div>

          {/* CorrectionCard column — cross-linked to the highlights */}
          <div className="flex min-w-0 flex-col gap-2">
            {/* Card ① — active (selected from the highlight above) */}
            <div
              className="rounded-xl border border-l-4 bg-card p-2.5 shadow-sm ring-2 ring-primary"
              style={{ borderLeftColor: "#ef4444" }}
            >
              <div className="flex items-center gap-1.5">
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[8px] font-bold text-white">
                  1
                </span>
                <p className="text-[10px] font-medium text-muted-foreground">
                  Subject-verb agreement
                </p>
              </div>
              <p className="mt-1.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
                Original
              </p>
              <p className="mt-0.5 text-[10px] leading-snug">
                Everyone{" "}
                <span className="rounded bg-red-100 px-0.5 font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">
                  know
                </span>{" "}
                that plastic takes hundreds of years to break down.
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                <span className="rounded bg-red-100 px-1 py-0.5 font-semibold text-red-700 line-through decoration-red-700/70 dark:bg-red-950 dark:text-red-300">
                  know
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="rounded bg-green-100 px-1 py-0.5 font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
                  knows
                </span>
              </div>
              <p className="mt-1.5 text-[8px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400">
                Corrections
              </p>
              <p className="mt-0.5 text-[10px] leading-snug text-green-700 dark:text-green-400">
                Everyone <span className="font-semibold">knows</span> that plastic takes hundreds of
                years to break down.
              </p>
              <p className="mt-1.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
                Explanation
              </p>
              <p className="mt-0.5 text-[10px] leading-snug">
                Chinese verbs never change form, so the third-person -s is easy to drop.
              </p>
            </div>

            {/* Card ② */}
            <div className="rounded-xl border border-l-4 bg-card p-2.5 shadow-sm" style={{ borderLeftColor: "#eab308" }}>
              <div className="flex items-center gap-1.5">
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-yellow-600 px-1 text-[8px] font-bold text-white">
                  2
                </span>
                <p className="text-[10px] font-medium text-muted-foreground">Plurals & countability</p>
              </div>
              <p className="mt-1.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
                Original
              </p>
              <p className="mt-0.5 text-[10px] leading-snug">
                Every year,{" "}
                <span className="rounded bg-red-100 px-0.5 font-semibold text-red-700 dark:bg-red-950 dark:text-red-300">
                  million of
                </span>{" "}
                plastic bottles are thrown away…
              </p>
              <div className="mt-1.5 flex items-center gap-1.5 text-[10px]">
                <span className="rounded bg-red-100 px-1 py-0.5 font-semibold text-red-700 line-through decoration-red-700/70 dark:bg-red-950 dark:text-red-300">
                  million
                </span>
                <ArrowRight className="h-3 w-3 shrink-0 text-muted-foreground" />
                <span className="rounded bg-green-100 px-1 py-0.5 font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
                  millions
                </span>
              </div>
              <p className="mt-1.5 text-[8px] font-bold uppercase tracking-wider text-green-700 dark:text-green-400">
                Corrections
              </p>
              <p className="mt-0.5 text-[10px] leading-snug text-green-700 dark:text-green-400">
                Every year, <span className="font-semibold">millions of</span> plastic bottles are
                thrown away…
              </p>
              <p className="mt-1.5 text-[10px] leading-snug">
                “Millions of” is the fixed plural form for large, unspecified numbers.
              </p>
            </div>

            {/* Card ③ — suggestion tier, cropped by the scroll edge */}
            <div className="overflow-hidden rounded-xl border border-l-4 bg-card p-2.5 shadow-sm" style={{ borderLeftColor: "#b6209b", maxHeight: "2.6rem" }}>
              <div className="flex items-center gap-1.5">
                <span className="flex h-4 min-w-4 items-center justify-center rounded-full bg-[#8b1876] px-1 text-[8px] font-bold text-white">
                  3
                </span>
                <p className="text-[10px] font-medium text-muted-foreground">
                  Chinglish (literal translation)
                </p>
                <span className="ml-auto rounded-full border border-dashed px-1.5 py-0.5 text-[7px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Suggestion
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 06 · 3. WRITING ASSESSMENT — AI Writing Assessment expanded (faithful) ──
   Mirrors AssessmentPanel.tsx expanded on the results view's assessment tab:
   the results tabs, the violet gradient panel with the overall 0–21 band and
   the Content/Language/Organization criterion cards, then the Language (L)
   section — sub-score bars (tone colours per score) and bilingual-style
   strengths & areas cards. */
export function LanguageCheckAssessmentMockup() {
  /* Faithful subset of the real rubric dimensions + tone() from
     AssessmentPanel.tsx (≥6 emerald · ≥4 sky · ≥3 amber · else rose). */
  const criteria = [
    { label: "Content (C)", score: 3 },
    { label: "Language (L)", score: 4 },
    { label: "Organization (O)", score: 4 },
  ];
  const subScores = [
    { label: "Grammar", score: 4 },
    { label: "Sentence Structure", score: 4 },
    { label: "Vocabulary", score: 5 },
    { label: "Spelling & Punctuation", score: 5 },
    { label: "Register, Tone & Style", score: 4 },
  ];
  const tone = (score: number) =>
    score >= 6
      ? "bg-emerald-500"
      : score >= 4
        ? "bg-sky-500"
        : score >= 3
          ? "bg-amber-500"
          : "bg-rose-500";
  const strengths = [
    "Good range of topic vocabulary — “introduce a levy on plastic bags” is used naturally.",
    "Simple sentences are generally accurate and easy to follow.",
    "Most common words are spelt correctly and basic punctuation is accurate.",
  ];
  const weaknesses = [
    "Subject-verb agreement slips — “Everyone know that plastic takes…” needs “knows”.",
    "Countability and comparatives — “million of plastic bottles”, “more and more worse”.",
    "Some phrasing reads as direct translation — try “harm the environment” instead of “cause serious pollution to the environment”.",
  ];

  return (
    <MockupFrame label="WRITING ASSESSMENT · Mr.🆖 ProReader">
      <div className="space-y-2.5">
        {/* Toolbar — same workspace chrome as slide 2 */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-1 text-[9px] text-[var(--lp-ink)]">
            <span className="font-semibold">English</span>
            <span className="inline-flex h-3.5 w-6 items-center rounded-full bg-muted-foreground/30 px-0.5">
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
            </span>
            <span className="text-muted-foreground">繁體中文</span>
          </span>
          <span className="inline-flex items-center rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">
            <GraduationCap className="mr-1 h-3 w-3" />
            Learn from mistakes
          </span>
          <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
            <Download className="mr-1 h-3 w-3" />
            Export to Word
          </span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground">
            <MoreHorizontal className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Results tabs — SegmentedTabs (shared.tsx), assessment tab active */}
        <div className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-semibold text-[var(--lp-ink)] shadow-sm">
            AI Writing Assessment
          </span>
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            Corrections & Explanations
          </span>
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            Enhanced Essays
          </span>
        </div>

        {/* AssessmentPanel — expanded (chevron rotated, outline button) */}
        <div className="rounded-xl border bg-gradient-to-br from-violet-50 to-sky-50 p-3 dark:from-violet-950/30 dark:to-sky-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <span className="inline-flex h-5 w-5 shrink-0 items-center justify-center">
                <ChevronDown className="h-3 w-3 rotate-180 text-muted-foreground" />
              </span>
              <Award className="h-3.5 w-3.5 shrink-0 text-violet-600 dark:text-violet-400" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--lp-ink)]">AI Writing Assessment</p>
                <p className="text-[9px] text-muted-foreground">
                  Each HKDSE Writing criterion (Content, Language, Organization) is scored 0–7;
                  the overall is their sum, out of 21 · Assessed 31/10/2026, 14:32
                </p>
              </div>
            </div>
            <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
              <Sparkles className="mr-1 h-3 w-3" />
              Re-assess
            </span>
          </div>

          {/* Overall band + the three HKDSE criterion cards */}
          <div className="mt-2.5 grid gap-2 sm:grid-cols-[7rem_minmax(0,1fr)]">
            <div className="flex flex-col items-center justify-center rounded-lg border bg-card p-2">
              <span className="text-[8px] font-medium uppercase tracking-wider text-muted-foreground">
                Overall
              </span>
              <span className="text-xl font-bold tabular-nums text-[var(--lp-ink)]">
                11
                <span className="text-[10px] font-normal text-muted-foreground"> / 21</span>
              </span>
            </div>
            <div className="grid grid-cols-3 gap-2">
              {criteria.map((c) => (
                <div
                  key={c.label}
                  className="flex min-w-0 flex-col items-center justify-center rounded-lg border bg-card p-2 text-center"
                >
                  <span className="text-[8px] font-medium text-muted-foreground">{c.label}</span>
                  <span className="text-lg font-bold tabular-nums text-[var(--lp-ink)]">
                    {c.score}
                    <span className="text-[9px] font-normal text-muted-foreground"> / 7</span>
                  </span>
                </div>
              ))}
            </div>
          </div>

          {/* Language (L) section — sub-scores + strengths/weaknesses (a faithful
              subset of the per-criterion sections) */}
          <section className="mt-2.5 flex min-w-0 flex-col gap-2 rounded-lg border bg-card/60 p-2">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-[10px] font-semibold text-[var(--lp-ink)]">Language (L)</h3>
              <span className="rounded-full bg-violet-600/10 px-1.5 py-0.5 text-[9px] font-semibold tabular-nums text-violet-700 dark:bg-violet-400/10 dark:text-violet-300">
                4 / 7
              </span>
            </div>
            {/* Sub-scores — label · tone bar · score, mirroring the real rows */}
            <div className="flex min-w-0 flex-col gap-1.5 rounded-lg border bg-card p-2">
              <span className="text-[8px] font-medium uppercase tracking-wider text-muted-foreground">
                Sub-scores
              </span>
              {subScores.map((d) => (
                <div key={d.label} className="flex min-w-0 items-center gap-1.5 text-[10px]">
                  <span className="w-24 shrink-0 text-[var(--lp-ink)] sm:w-32">{d.label}</span>
                  <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={`h-full rounded-full ${tone(d.score)}`}
                      style={{ width: `${(d.score / 7) * 100}%` }}
                    />
                  </div>
                  <span className="w-5 shrink-0 text-right font-semibold tabular-nums text-[var(--lp-ink)]">
                    {d.score}
                  </span>
                </div>
              ))}
            </div>

            <div className="grid gap-2 md:grid-cols-2">
              <div className="min-w-0 rounded-lg border bg-card p-2">
                <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-400">
                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                  Strengths
                </p>
                <ul className="list-disc space-y-1 pl-4 text-[9.5px] leading-snug text-[var(--lp-ink)] [overflow-wrap:anywhere]">
                  {strengths.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
              <div className="min-w-0 rounded-lg border bg-card p-2">
                <p className="mb-1 flex items-center gap-1 text-[10px] font-semibold text-amber-700 dark:text-amber-400">
                  <TriangleAlert className="h-3 w-3 shrink-0" />
                  Areas to improve
                </p>
                <ul className="list-disc space-y-1 pl-4 text-[9.5px] leading-snug text-[var(--lp-ink)] [overflow-wrap:anywhere]">
                  {weaknesses.map((b, i) => (
                    <li key={i}>{b}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── 06 · 3b. WRITING ASSESSMENT — Enhanced Essays tab + useful-language
   highlights (faithful) ──
   Mirrors EnhancedEssayPanel.tsx with the highlights switched on
   (UsefulLanguageView): the amber gradient panel, the light/heavy switcher,
   the amber "Highlights on" toggle, the Learning Note legend, then the essay
   carrying both highlight layers — a tint for words/phrases, an underline for
   sentence patterns/grammar — with an open popover on highlight ① and the
   study-note cards beside it. Each version has its own highlights, exactly
   like the real panel. */

/* Useful-language data + helpers for the Enhanced Essays mockup. Styles and
   legend order import the canonical USEFUL_LANGUAGE_STYLES /
   USEFUL_LANGUAGE_CATEGORIES (src/constants/languageCheck.ts) so the mockup
   cannot drift from the real highlights. */
type UlVersion = "light" | "heavy";

type UlItem = {
  cat: UsefulLanguageCategory;
  phrase: string;
  pos?: string;
  syll?: string;
  meaning: string;
  pattern?: string;
  tip: string;
  example: string;
};

const UL_LABELS: Record<UsefulLanguageCategory, string> = {
  vocabulary: "Vocabulary",
  expression: "Phrases & Expressions",
  pattern: "Sentence Patterns",
  grammar: "Grammar Structures",
};

/* One study-note set per version — every phrase is an exact substring of that
   version's essay, mirroring how anchorUsefulLanguage() pins the real items.
   The marked paragraphs below hand-split the same copy. */
const UL_ITEMS: Record<UlVersion, UlItem[]> = {
  light: [
    {
      cat: "expression",
      phrase: "hundreds of years",
      meaning:
        "A very long time — stresses that something outlasts the people who threw it away.",
      tip: "Quantify long durations instead of writing “a very very long time”.",
      example: "These bottles can drift in the sea for hundreds of years.",
    },
    {
      cat: "vocabulary",
      phrase: "landfills",
      pos: "noun",
      syll: "land·fills",
      meaning: "Places where rubbish is buried in the ground.",
      tip: "A precise topic word for pollution essays — stronger than “a big hole for rubbish”.",
      example: "Hong Kong’s remaining landfills will be full within a decade.",
    },
    {
      cat: "pattern",
      phrase: "When people have to pay, they will",
      pattern: "When + present simple, … will + verb",
      meaning: "Links a condition to its future result in one flowing sentence.",
      tip: "Use the present tense after “when”, even for future meaning.",
      example: "When fees rise, families will rethink every purchase.",
    },
    {
      cat: "expression",
      phrase: "think twice",
      meaning: "To consider something carefully before deciding — warns of consequences.",
      tip: "Pair it with “before + -ing”: think twice before taking more bags.",
      example: "Shoppers think twice before buying bottled drinks.",
    },
    {
      cat: "grammar",
      phrase: "more bags than they need",
      meaning: "Comparative “more + noun + than + clause” — comparing amounts.",
      tip: "Keep both halves parallel: more bags than they need.",
      example: "The office printed more copies than were needed.",
    },
  ],
  heavy: [
    {
      cat: "pattern",
      phrase: "It is widely acknowledged that",
      pattern: "It is widely acknowledged that + clause",
      meaning: "States a view as common ground, without saying who holds it.",
      tip: "Vary the adverb: widely / generally / often acknowledged.",
      example: "It is widely acknowledged that exercise aids concentration.",
    },
    {
      cat: "vocabulary",
      phrase: "persists",
      pos: "verb",
      syll: "per·sists",
      meaning: "Continues to exist for a long time despite efforts to stop it.",
      tip: "Upgrades “stays / remains” in cause-and-effect writing.",
      example: "The habit of single-use plastic persists in many cities.",
    },
    {
      cat: "expression",
      phrase: "worse still",
      meaning: "Introduces an even more serious point — a formal “even worse”.",
      tip: "Front position, set off by commas: “…, worse still, …”.",
      example: "The waste is never collected; worse still, it is burned in the open.",
    },
    {
      cat: "grammar",
      phrase: "Being made to pay",
      meaning: "Passive gerund opener (“being + past participle”) — the citizen is acted upon.",
      tip: "Follow it with the consequence: “Being made to pay, customers would…”.",
      example: "Being reminded daily, students soon formed the habit.",
    },
    {
      cat: "expression",
      phrase: "give customers pause for thought",
      meaning: "To make someone stop and think carefully about what they are doing.",
      tip: "Use for policies: “would give + person + pause for thought”.",
      example: "The fuel levy gave drivers pause for thought.",
    },
  ],
};

/* Inline highlight — mirrors UsefulLanguageView's marks: a tint for the
   lexical layer, an underline for the structural layer, with the superscript
   number at the highlight's end. */
function UlMark({
  cat,
  n,
  active = false,
  children,
}: {
  cat: UsefulLanguageCategory;
  n: number;
  active?: boolean;
  children: React.ReactNode;
}) {
  const structural = USEFUL_LANGUAGE_STYLES[cat].layer === "structural";
  return (
    <span
      className={`box-decoration-clone ${
        structural ? "pb-0.5" : ""
      } ${USEFUL_LANGUAGE_STYLES[cat].mark} ${
        active ? "ring-2 ring-primary ring-offset-1 ring-offset-background" : ""
      }`}
    >
      {children}
      <sup className="ml-0.5 text-[0.6em] font-semibold opacity-80">({n})</sup>
    </span>
  );
}

/* Legend chip — mirrors the UsefulLanguageView legend buttons (dot + label +
   count), drawn statically for the mockup. */
function UlLegendChip({
  cat,
  count,
}: {
  cat: UsefulLanguageCategory;
  count: number;
}) {
  return (
    <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[9px] text-[var(--lp-ink)]">
      <span className={`h-2 w-2 rounded-full ${USEFUL_LANGUAGE_STYLES[cat].dot}`} />
      <span>{UL_LABELS[cat]}</span>
      <span className="font-semibold tabular-nums text-muted-foreground">{count}</span>
    </span>
  );
}

/* Study-note card — mirrors the UsefulLanguageView note list items. */
function UlNote({
  n,
  item,
  active = false,
  cropped = false,
}: {
  n: number;
  item: UlItem;
  active?: boolean;
  cropped?: boolean;
}) {
  const style = USEFUL_LANGUAGE_STYLES[item.cat];
  return (
    <li
      className={`shrink-0 overflow-hidden rounded-xl border border-l-4 bg-card p-2.5 shadow-sm transition-all ${style.border} ${
        active ? "ring-2 ring-primary" : ""
      }`}
      style={cropped ? { maxHeight: "2.6rem" } : undefined}
    >
      <span className="flex items-center gap-1.5 text-[9px] text-muted-foreground">
        <span className={`h-2 w-2 shrink-0 rounded-full ${style.dot}`} />
        <span className="min-w-0 flex-1 truncate">
          {n} · {UL_LABELS[item.cat]}
        </span>
      </span>
      <p className="mt-1 text-[11px] font-semibold text-[var(--lp-ink)]" lang="en">
        {item.phrase}
      </p>
      {(item.pos || item.syll) && (
        <p className="mt-0.5 text-[8.5px] text-muted-foreground" lang="en">
          {[item.pos, item.syll].filter(Boolean).join(" · ")}
        </p>
      )}
      <p className="mt-1 text-[9.5px] leading-snug">{item.meaning}</p>
      {item.pattern && (
        <div className="mt-1.5">
          <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
            Pattern
          </p>
          <p className="mt-0.5 rounded-md bg-muted px-1.5 py-0.5 text-[9.5px] font-medium text-[var(--lp-ink)]" lang="en">
            {item.pattern}
          </p>
        </div>
      )}
      <div className="mt-1.5">
        <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
          Why learn it
        </p>
        <p className="mt-0.5 text-[9.5px] leading-snug">{item.tip}</p>
      </div>
      <div className="mt-1.5">
        <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
          Another example
        </p>
        <p className="mt-0.5 text-[9.5px] italic leading-snug" lang="en">
          {item.example}
        </p>
      </div>
    </li>
  );
}

export function LanguageCheckEnhancedMockup() {
  // Interactive so the landing page can actually flip between the versions.
  const [version, setVersion] = useState<UlVersion>("light");
  const descriptions = {
    light:
      "Polishing and minor corrections: fixes slips, typos, awkward phrasing and punctuation while keeping your own voice, sentence structures and ideas.",
    heavy:
      "Upgraded language, variety and sophistication: advanced vocabulary, varied sentence structures and stronger transitions toward HKDSE Level 5**.",
  } as const;
  const items = UL_ITEMS[version];
  const first = items[0];

  return (
    <MockupFrame label="WRITING ASSESSMENT · Mr.🆖 ProReader">
      <div className="space-y-2.5">
        {/* Toolbar — same workspace chrome as the other slides */}
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="inline-flex items-center gap-1.5 rounded-full border bg-card px-2 py-1 text-[9px] text-[var(--lp-ink)]">
            <span className="font-semibold">English</span>
            <span className="inline-flex h-3.5 w-6 items-center rounded-full bg-muted-foreground/30 px-0.5">
              <span className="h-2.5 w-2.5 rounded-full bg-white" />
            </span>
            <span className="text-muted-foreground">繁體中文</span>
          </span>
          <span className="inline-flex items-center rounded-md bg-primary px-2 py-1 text-[10px] font-medium text-primary-foreground">
            <GraduationCap className="mr-1 h-3 w-3" />
            Learn from mistakes
          </span>
          <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
            <Download className="mr-1 h-3 w-3" />
            Export to Word
          </span>
          <span className="inline-flex h-6 w-6 items-center justify-center rounded-md border text-muted-foreground">
            <MoreHorizontal className="h-3.5 w-3.5" />
          </span>
        </div>

        {/* Results tabs — SegmentedTabs (shared.tsx), enhanced tab active */}
        <div className="flex w-fit gap-1 rounded-lg bg-muted p-1">
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            AI Writing Assessment
          </span>
          <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
            Corrections & Explanations
          </span>
          <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-semibold text-[var(--lp-ink)] shadow-sm">
            Enhanced Essays
          </span>
        </div>

        {/* EnhancedEssayPanel — generated state with the switcher working */}
        <div className="rounded-xl border bg-gradient-to-br from-amber-50 to-rose-50 p-3 dark:from-amber-950/30 dark:to-rose-950/30">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-1.5">
              <Wand2 className="h-3.5 w-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <div className="min-w-0">
                <p className="text-[11px] font-semibold text-[var(--lp-ink)]">Enhanced Essays</p>
                <p className="text-[9px] text-muted-foreground">
                  Two improved versions of your essay, generated on request · Generated
                  31/10/2026, 14:32
                </p>
              </div>
            </div>
            <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
              <Sparkles className="mr-1 h-3 w-3" />
              Regenerate
            </span>
          </div>

          {/* Light / Heavy switcher + "Highlights on" + "Use as reading text" */}
          <div className="mt-2.5 flex flex-col gap-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex w-fit gap-1 rounded-lg bg-muted p-1">
                {(["light", "heavy"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    onClick={() => setVersion(v)}
                    className={`rounded-md px-2.5 py-1 text-[9.5px] font-medium transition-colors ${
                      version === v
                        ? "bg-background font-semibold text-[var(--lp-ink)] shadow-sm"
                        : "text-muted-foreground"
                    }`}
                  >
                    {v === "light" ? "Light Enhancement" : "Heavy Enhancement"}
                  </button>
                ))}
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {/* The useful-language toggle in its ON state — the amber
                    active styling of EnhancedEssayPanel.tsx */}
                <span className="inline-flex items-center gap-1.5 rounded-md border border-amber-500 bg-amber-100 px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)] dark:bg-amber-950">
                  <Highlighter className="h-3 w-3" />
                  Highlights on
                </span>
                <span className="inline-flex items-center rounded-md border px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
                  <BookOpen className="mr-1 h-3 w-3" />
                  Use as reading text
                </span>
              </div>
            </div>
            <p className="text-[9px] text-muted-foreground">{descriptions[version]}</p>

            {/* Learning Note legend — mirrors UsefulLanguageView's legend */}
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-0.5 text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
                Learning Note
              </span>
              {USEFUL_LANGUAGE_CATEGORIES.map((cat) => (
                <UlLegendChip
                  key={cat}
                  cat={cat}
                  count={items.filter((i) => i.cat === cat).length}
                />
              ))}
              <span className="text-[8px] text-muted-foreground">
                Tap a highlight to see its note.
              </span>
              <span className="ml-auto inline-flex items-center gap-1 rounded-md border bg-card px-2 py-1 text-[10px] font-medium text-[var(--lp-ink)]">
                <ListPlus className="h-3 w-3" />
                Add to new review list
              </span>
            </div>

            {/* Highlighted essay (left) + study-note cards (right) */}
            <div className="grid gap-2.5 lg:grid-cols-[minmax(0,1fr)_40%]">
              <div className="min-w-0 rounded-xl border bg-card p-3">
                <div className="relative pt-[8.5rem]">
                  {/* Open popover anchored above highlight ① */}
                  <div className="absolute inset-x-2 top-0 z-20 rounded-xl border bg-popover p-2.5 text-popover-foreground shadow-xl">
                    <p className="text-[9px] font-bold uppercase tracking-wide text-indigo-600 dark:text-indigo-400">
                      {UL_LABELS[first.cat]}{" "}
                      <span className="font-semibold text-indigo-400">(1)</span>
                    </p>
                    <p className="mt-1.5 text-[10px] leading-snug">{first.meaning}</p>
                    {first.pattern && (
                      <div className="mt-1.5 rounded-lg bg-muted px-2 py-1 text-[10px]" lang="en">
                        <span className="font-semibold">{first.pattern}</span>
                      </div>
                    )}
                    <p className="mt-1.5 text-[10px] leading-snug">
                      <span className="font-semibold">Why learn it: </span>
                      {first.tip}
                    </p>
                    <span
                      className={`absolute bottom-[-4px] ${
                        version === "light" ? "left-[10.5rem]" : "left-1.5"
                      } h-2 w-2 rotate-45 border-b border-r border-border bg-popover`}
                    />
                  </div>

                  {/* The enhanced essay with both highlight layers — a tint for
                      words/phrases, an underline for patterns/grammar */}
                  <p
                    className="whitespace-pre-wrap break-words text-[10px] leading-[1.9] text-[var(--lp-ink)]"
                    lang="en"
                  >
                    {version === "light" ? (
                      <>
                        Everyone knows that plastic takes{" "}
                        <UlMark cat="expression" n={1} active>hundreds of years</UlMark> to break
                        down. In Hong Kong, millions of plastic bottles are thrown away every day,
                        and most of them end up in{" "}
                        <UlMark cat="vocabulary" n={2}>landfills</UlMark> or in the sea.
                        {"\n\n"}
                        First, the government should introduce a levy on plastic bags.{" "}
                        <UlMark cat="pattern" n={3}>When people have to pay, they will</UlMark>{" "}
                        <UlMark cat="expression" n={4}>think twice</UlMark> before taking{" "}
                        <UlMark cat="grammar" n={5}>more bags than they need</UlMark>.
                      </>
                    ) : (
                      <>
                        <UlMark cat="pattern" n={1} active>It is widely acknowledged that</UlMark>{" "}
                        plastic <UlMark cat="vocabulary" n={2}>persists</UlMark> in our environment
                        for centuries. In Hong Kong, millions of plastic bottles are discarded every
                        single day — the majority of them destined for overflowing landfills or,{" "}
                        <UlMark cat="expression" n={3}>worse still</UlMark>, our fragile marine
                        ecosystems.
                        {"\n\n"}
                        To begin with, the government should introduce a levy on plastic bags.{" "}
                        <UlMark cat="grammar" n={4}>Being made to pay</UlMark>, even a little, would{" "}
                        <UlMark cat="expression" n={5}>give customers pause for thought</UlMark>{" "}
                        before taking more bags than they genuinely need.
                      </>
                    )}
                  </p>
                </div>
              </div>

              {/* Study-note cards — ① open (matches the popover), ② full, ③ cropped */}
              <ol className="flex min-w-0 flex-col gap-2">
                {items.slice(0, 2).map((item, i) => (
                  <UlNote key={item.phrase} n={i + 1} item={item} active={i === 0} />
                ))}
                <UlNote n={3} item={items[2]} cropped />
              </ol>
            </div>
          </div>
        </div>
      </div>
    </MockupFrame>
  );
}

/* ── Learn-session chrome shared by slides 4-6 — LearnWorkspace header
   (LearnContainer.tsx) + LearnPath sidebar. ────────────────────────────── */
const LEARN_STAGE_ICONS = { lesson: BookOpen, practice: PenLine, quiz: Trophy } as const;

function LearnPathMock({
  active,
  practicePct = null,
  lessonDone = false,
  practiceDone = false,
}: {
  active: { unit: number; stage: keyof typeof LEARN_STAGE_ICONS };
  /** Practice % shown beside unit 0's practice row (null = not finished). */
  practicePct?: number | null;
  lessonDone?: boolean;
  practiceDone?: boolean;
}) {
  const units: { cat: LcCategory; label: string }[] = [
    { cat: "svo", label: "Subject-verb agreement" },
    { cat: "tense", label: "Tense / time frame" },
    { cat: "chinglish", label: "Chinglish (literal trans.)" },
  ];
  const stages: (keyof typeof LEARN_STAGE_ICONS)[] = ["lesson", "practice", "quiz"];

  return (
    <nav className="space-y-1.5" aria-label="Learning path">
      <ol className="space-y-1.5">
        {units.map((u, ui) => {
          const unitActive = ui === active.unit;
          return (
            <li
              key={u.cat}
              className={`rounded-xl border bg-card p-1.5 ${
                unitActive ? "shadow-md ring-1 ring-primary/40" : ""
              }`}
            >
              <p className="mb-1 flex items-center gap-1 text-[9px] font-semibold text-[var(--lp-ink)]">
                <span className={`h-2 w-2 shrink-0 rounded-full ${LC_STYLE[u.cat].dot}`} />
                <span className="min-w-0 flex-1 truncate">{u.label}</span>
              </p>
              <ul className="space-y-0.5">
                {stages.map((stage) => {
                  const Icon = LEARN_STAGE_ICONS[stage];
                  const isActive = unitActive && active.stage === stage;
                  // Stage locks: lesson opens freely; practice follows it;
                  // quiz opens only once practice is done (stageUnlocked()).
                  const unlocked =
                    stage === "lesson" ||
                    (ui === 0 && (stage === "practice" || (stage === "quiz" && practiceDone)));
                  const done =
                    ui === 0 &&
                    ((stage === "lesson" && lessonDone) ||
                      (stage === "practice" && practiceDone));
                  const pct = ui === 0 && stage === "practice" ? practicePct : null;
                  return (
                    <li key={stage}>
                      <span
                        className={`flex w-full items-center gap-1 rounded-lg px-1.5 py-1 text-left text-[9px] ${
                          isActive
                            ? "bg-primary text-primary-foreground"
                            : unlocked
                              ? "text-[var(--lp-ink)]"
                              : "text-muted-foreground/60"
                        }`}
                      >
                        {unlocked ? (
                          <Icon className="h-2.5 w-2.5 shrink-0" />
                        ) : (
                          <Lock className="h-2.5 w-2.5 shrink-0" />
                        )}
                        <span className="flex-1 capitalize">{stage}</span>
                        {pct !== null && (
                          <span className="text-[8px] font-semibold tabular-nums">{pct}%</span>
                        )}
                        {done && pct === null && <Check className="h-2.5 w-2.5 shrink-0" />}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </li>
          );
        })}
      </ol>
      <span className="flex w-full items-center gap-1.5 rounded-xl border px-2 py-1.5 text-[9px] font-semibold text-muted-foreground/60">
        <Lock className="h-2.5 w-2.5" />
        Summary
      </span>
    </nav>
  );
}

function LearnChrome({
  path,
  children,
}: {
  path: React.ReactNode;
  children: React.ReactNode;
}) {
  return (
    <div className="space-y-2.5">
      {/* Workspace header */}
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="inline-flex items-center gap-1 text-[9px] text-muted-foreground">
          <ArrowLeft className="h-3 w-3" />
          Back to results
        </span>
        <div className="flex min-w-[7rem] flex-1 items-center gap-1.5">
          <GraduationCap className="h-3.5 w-3.5 shrink-0 text-primary" />
          <div className="min-w-0">
            <p className="truncate text-[10px] font-bold leading-tight text-[var(--lp-ink)]">
              Learn from your mistakes
            </p>
            <p className="truncate text-[8px] text-muted-foreground">
              The Problem with Plastic · Secondary 4
            </p>
          </div>
        </div>
        <span className="text-[8px] text-muted-foreground">Saved</span>
        <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-0.5 text-[8.5px] font-medium text-[var(--lp-ink)]">
          <FileDown className="h-3 w-3" />
          Export to Word
        </span>
        <span className="inline-flex items-center gap-1 rounded-full border bg-card px-2 py-0.5 text-[8.5px] text-[var(--lp-ink)]">
          <span className="font-semibold">English</span>
          <span className="inline-flex h-3 w-5 items-center rounded-full bg-muted-foreground/30 px-0.5">
            <span className="h-2 w-2 rounded-full bg-white" />
          </span>
          <span className="text-muted-foreground">繁體中文</span>
        </span>
      </div>
      <div className="grid grid-cols-[7.75rem_minmax(0,1fr)] gap-2.5">
        {path}
        <div className="min-w-0">{children}</div>
      </div>
    </div>
  );
}

/* ── 06 · 4. LEARN — the lesson stage (faithful, static) ──
   Mirrors LessonView.tsx: header card, the learner's own mistakes with marked
   sentences + diff chips, the rule with pattern + examples, a wrong/right
   contrast, and the "Start practice" button. */
export function LearnLessonMockup() {
  return (
    <MockupFrame label="LEARN FROM YOUR MISTAKES · Mr.🆖 ProReader">
      <LearnChrome
        path={
          <LearnPathMock
            active={{ unit: 0, stage: "lesson" }}
            lessonDone={false}
            practiceDone={false}
          />
        }
      >
        <div className="space-y-2.5">
          {/* Lesson header card */}
          <header className="space-y-1.5 rounded-2xl border border-l-8 bg-card p-3" style={{ borderLeftColor: "#ef4444" }}>
            <p className="text-[8px] font-bold uppercase tracking-wider text-muted-foreground">
              Lesson · Subject-verb agreement
            </p>
            <h3 className="text-sm font-bold leading-tight text-[var(--lp-ink)]">
              Everyone is singular
            </h3>
            <p className="flex items-start gap-1.5 text-[10.5px] leading-snug text-[var(--lp-ink)]">
              <Target className="mt-0.5 h-3 w-3 shrink-0 text-primary" />
              <span>
                With <em>everyone</em>, <em>each</em> and <em>every one</em>, the verb is singular.
              </span>
            </p>
            <p className="text-[9px] text-muted-foreground">
              This single mark covers many of the points lost in the Language domain.
            </p>
          </header>

          {/* Your mistakes — start from the learner's own sentences */}
          <section className="space-y-1.5">
            <h4 className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-wider text-muted-foreground">
              <TriangleAlert className="h-3 w-3 text-rose-500" />
              Your 3 mistakes
            </h4>
            <div className="grid grid-cols-2 gap-1.5">
              <div className="space-y-1 rounded-xl border bg-card p-2">
                <p className="text-[9.5px] leading-snug text-muted-foreground" lang="en">
                  “My teacher always{" "}
                  <span className="font-medium text-[var(--lp-ink)] underline decoration-red-500 decoration-2 underline-offset-2">
                    give
                  </span>{" "}
                  us homework.”
                </p>
                <div className="flex items-center gap-1 text-[9px]">
                  <span className="rounded bg-red-100 px-1 py-0.5 font-semibold text-red-700 line-through decoration-red-700/70 dark:bg-red-950 dark:text-red-300">
                    give
                  </span>
                  <ArrowRight className="h-2.5 w-2.5 shrink-0 text-muted-foreground" />
                  <span className="rounded bg-green-100 px-1 py-0.5 font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
                    gives
                  </span>
                </div>
                <p className="text-[8.5px] leading-snug">
                  <em>My teacher</em> is third-person singular.
                </p>
              </div>
              <div className="space-y-1 rounded-xl border bg-card p-2">
                <p className="text-[9.5px] leading-snug text-muted-foreground" lang="en">
                  “Everyone{" "}
                  <span className="font-medium text-[var(--lp-ink)] underline decoration-red-500 decoration-2 underline-offset-2">
                    know
                  </span>{" "}
                  the answer.”
                </p>
                <div className="flex items-center gap-1 text-[9px]">
                  <span className="rounded bg-red-100 px-1 py-0.5 font-semibold text-red-700 line-through decoration-red-700/70 dark:bg-red-950 dark:text-red-300">
                    know
                  </span>
                  <ArrowRight className="h-2.5 w-2.5 shrink-0 text-muted-foreground" />
                  <span className="rounded bg-green-100 px-1 py-0.5 font-medium text-green-800 dark:bg-green-950 dark:text-green-300">
                    knows
                  </span>
                </div>
                <p className="text-[8.5px] leading-snug">
                  <em>Everyone</em> feels plural but takes a singular verb.
                </p>
              </div>
            </div>
          </section>

          {/* The rule */}
          <section className="space-y-1.5">
            <h4 className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-wider text-muted-foreground">
              <BookOpenCheck className="h-3 w-3 text-primary" />
              The rule
            </h4>
            <div className="space-y-1.5 rounded-xl border bg-card p-2.5">
              <div className="flex items-start gap-1.5">
                <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-primary text-[8px] font-bold text-primary-foreground">
                  1
                </span>
                <div className="min-w-0 space-y-1">
                  <p className="text-[10px] font-semibold text-[var(--lp-ink)]">
                    Singular subjects take a singular verb
                  </p>
                  <p className="text-[9.5px] leading-snug text-[var(--lp-ink)]">
                    Third-person singular subjects — he, she, it, everyone, each — add -s to the
                    present-simple verb.
                  </p>
                </div>
              </div>
              <p className="rounded-lg bg-muted px-2 py-1 font-mono text-[9px]" lang="en">
                Everyone / Each / Every one + verb-s
              </p>
              <ul className="space-y-1">
                <li
                  lang="en"
                  className="rounded-md border-l-4 border-green-500 bg-green-50 px-2 py-1 text-[10px] dark:bg-green-950/30"
                >
                  Everyone knows the answer.
                </li>
                <li
                  lang="en"
                  className="rounded-md border-l-4 border-green-500 bg-green-50 px-2 py-1 text-[10px] dark:bg-green-950/30"
                >
                  My teacher gives us homework every day.
                </li>
              </ul>
            </div>
          </section>

          {/* Common mistakes — wrong / right contrast */}
          <section className="space-y-1.5">
            <h4 className="flex items-center gap-1.5 text-[8.5px] font-bold uppercase tracking-wider text-muted-foreground">
              <TriangleAlert className="h-3 w-3 text-amber-500" />
              Common mistakes
            </h4>
            <div className="overflow-hidden rounded-xl border text-[10px]" lang="en">
              <p className="flex items-start gap-1.5 bg-red-50 px-2.5 py-1.5 dark:bg-red-950/40">
                <span className="mt-0.5 text-[7px] font-bold uppercase text-red-600 dark:text-red-400">
                  Wrong
                </span>
                <span className="text-muted-foreground line-through">Everyone know the answer.</span>
              </p>
              <p className="flex items-start gap-1.5 bg-green-50 px-2.5 py-1.5 dark:bg-green-950/40">
                <span className="mt-0.5 text-[7px] font-bold uppercase text-green-600 dark:text-green-400">
                  Right
                </span>
                <span className="font-medium">Everyone knows the answer.</span>
              </p>
              <p className="border-t bg-card px-2.5 py-1.5 text-[9px] text-muted-foreground">
                Chinese verbs never change form — English adds -s after he / she / it and everyone.
              </p>
            </div>
          </section>

          <div className="flex justify-end pt-0.5">
            <span className="inline-flex items-center rounded-md bg-primary px-2.5 py-1.5 text-[10px] font-medium text-primary-foreground">
              Start practice
              <ArrowRight className="ml-1 h-3 w-3" />
            </span>
          </div>
        </div>
      </LearnChrome>
    </MockupFrame>
  );
}

/* ── 06 · 5. LEARN — practice stage (faithful, static) ──
   Mirrors PracticePlayer + ExerciseCard in practice mode: progress row, type
   pills, fill-blank input graded wrong, hint, "Not quite" feedback with model
   answer, Try again / Show answer. */
export function LearnPracticeMockup() {
  return (
    <MockupFrame label="LEARN FROM YOUR MISTAKES · Mr.🆖 ProReader">
      <LearnChrome
        path={
          <LearnPathMock
            active={{ unit: 0, stage: "practice" }}
            lessonDone
            practiceDone={false}
          />
        }
      >
        <div className="space-y-2">
          {/* Progress row */}
          <div className="flex items-center gap-2">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted-foreground/20">
              <span className="block h-full rounded-full bg-primary" style={{ width: "20%" }} />
            </span>
            <span className="text-[9px] font-medium tabular-nums text-muted-foreground">1/5</span>
          </div>

          {/* ExerciseCard — practice mode, graded wrong on the first try */}
          <article className="space-y-2 rounded-2xl border bg-card p-3 shadow-sm">
            <header className="flex flex-wrap items-center gap-1.5 text-[8.5px]">
              <span className="rounded-full bg-muted px-2 py-0.5 font-semibold tabular-nums text-[var(--lp-ink)]">
                1 of 5
              </span>
              <span className="rounded-full border px-2 py-0.5 text-muted-foreground">
                Fill in the blank
              </span>
            </header>

            <p className="text-[9px] font-medium text-muted-foreground">
              Type the missing word or words.
            </p>

            {/* FillBlankInput — the typed answer was marked wrong (red) */}
            <p className="text-[12px] leading-[2rem] text-[var(--lp-ink)]" lang="en">
              Everyone{" "}
              <span className="mx-0.5 inline-block min-w-[3.5rem] rounded-md border-0 border-b-2 border-red-500 bg-red-100 px-1 py-0.5 text-center text-[11px] dark:bg-red-950/50">
                know
              </span>{" "}
              the answer to this question.
            </p>

            {/* Hint — shown after a wrong attempt */}
            <p className="flex items-start gap-1.5 rounded-lg bg-amber-50 px-2 py-1.5 text-[9.5px] text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <Lightbulb className="mt-0.5 h-3 w-3 shrink-0" />
              <span>Third-person singular subjects need verb + -s.</span>
            </p>

            {/* Feedback — "Not quite" + model answer */}
            <div className="space-y-1.5 rounded-xl border border-red-500/60 bg-red-50 p-2.5 dark:bg-red-950/30">
              <p className="flex items-center gap-1.5 text-[10px] font-semibold text-[var(--lp-ink)]">
                <CircleAlert className="h-3.5 w-3.5 text-red-600" />
                Not quite
              </p>
              <p className="text-[9.5px]">
                <span className="font-semibold">Model answer: </span>
                <span lang="en" className="font-medium">
                  knows
                </span>
              </p>
              <p className="text-[9px] text-muted-foreground">
                “Everyone” is singular, so the verb takes -s: everyone knows.
              </p>
            </div>

            <footer className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center rounded-md border px-2 py-1 text-[9.5px] font-medium text-[var(--lp-ink)]">
                <RotateCcw className="mr-1 h-3 w-3" />
                Try again
              </span>
              <span className="inline-flex items-center gap-1 px-1.5 py-1 text-[9.5px] text-muted-foreground">
                <Eye className="h-3 w-3" />
                Show answer
              </span>
            </footer>
          </article>

          <span className="inline-flex items-center px-1 py-0.5 text-[9px] text-muted-foreground">
            Previous exercise
          </span>
        </div>
      </LearnChrome>
    </MockupFrame>
  );
}

/* ── 06 · 6. LEARN — quiz stage (faithful, static) ──
   Mirrors QuizPlayer + ExerciseCard in quiz mode: progress row, choice
   question with a picked option, and a single "Submit answer" — no hints,
   no feedback until the review at the end. */
export function LearnQuizMockup() {
  const options = ["take", "takes", "taking", "took"];
  const picked = "take";
  return (
    <MockupFrame label="LEARN FROM YOUR MISTAKES · Mr.🆖 ProReader">
      <LearnChrome
        path={
          <LearnPathMock
            active={{ unit: 0, stage: "quiz" }}
            lessonDone
            practiceDone
            practicePct={100}
          />
        }
      >
        <div className="space-y-2">
          {/* Progress row */}
          <div className="flex items-center gap-2">
            <span className="h-2 flex-1 overflow-hidden rounded-full bg-muted-foreground/20">
              <span className="block h-full rounded-full bg-primary" style={{ width: "50%" }} />
            </span>
            <span className="text-[9px] font-medium tabular-nums text-muted-foreground">3/6</span>
          </div>

          {/* ExerciseCard — quiz mode: one submission, no hint */}
          <article className="space-y-2 rounded-2xl border bg-card p-3 shadow-sm">
            <header className="flex flex-wrap items-center gap-1.5 text-[8.5px]">
              <span className="rounded-full bg-muted px-2 py-0.5 font-semibold tabular-nums text-[var(--lp-ink)]">
                3 of 6
              </span>
              <span className="rounded-full border px-2 py-0.5 text-muted-foreground">Choose</span>
            </header>

            <p className="text-[9px] font-medium text-muted-foreground">Choose the best answer.</p>

            {/* Prompt with a BlankText gap */}
            <p className="text-[12px] font-medium leading-relaxed text-[var(--lp-ink)]" lang="en">
              Everyone in my class{" "}
              <span
                aria-label="blank"
                className="mx-0.5 inline-block w-12 translate-y-0.5 border-b-2 border-[var(--lp-ink)]/60"
              />{" "}
              part in the beach clean-up.
            </p>

            {/* ChoiceInput radiogroup — one option picked */}
            <div className="grid gap-1.5">
              {options.map((option, i) => {
                const isPicked = option === picked;
                const letter = String.fromCharCode(65 + i);
                return (
                  <span
                    key={option}
                    className={`flex w-full items-center gap-2 rounded-lg border px-2.5 py-1.5 text-left text-[11px] text-[var(--lp-ink)] ${
                      isPicked ? "border-primary bg-primary/10" : ""
                    }`}
                  >
                    <span
                      className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border text-[9px] font-semibold ${
                        isPicked ? "border-primary bg-primary text-primary-foreground" : ""
                      }`}
                    >
                      {letter}
                    </span>
                    <span className="min-w-0 flex-1 break-words">{option}</span>
                  </span>
                );
              })}
            </div>

            <footer className="flex flex-wrap items-center">
              <span className="ml-auto inline-flex items-center rounded-md bg-primary px-2.5 py-1.5 text-[9.5px] font-medium text-primary-foreground">
                Submit answer
              </span>
            </footer>
          </article>
        </div>
      </LearnChrome>
    </MockupFrame>
  );
}

/* ── 06 · 7. WRITING ASSESSMENT — Student learning overview (faithful, static) ──
   Mirrors /writing-assessment?view=students&tab=learning: scope switch, section
   tabs, staff filter bar, Overview/Sessions/Activity tabs + range, the stat
   grid, the activity chart and the per-topic + per-student tables. */
export function LanguageCheckStaffOverviewMockup() {
  /* Activity per day — stacked practice/quizzes bars + average-quiz line.
     Colours mirror CHART_COLORS in LearnDashboardView.tsx. */
  const days = ["10-25", "10-26", "10-27", "10-28", "10-29", "10-30", "10-31"];
  const practice = [12, 8, 15, 9, 18, 14, 11];
  const quizzes = [3, 2, 4, 2, 5, 3, 4];
  const avgLine = "18,30.4 54,29 90,26.2 126,28.3 162,22.7 198,24.1 234,21.3";

  const topics = [
    { cat: "svo" as LcCategory, learners: 14, quizzes: 22, latest: 87, delta: 9, acc: 81, bar: [12, 2, 0] },
    { cat: "tense" as LcCategory, learners: 11, quizzes: 15, latest: 72, delta: 6, acc: 74, bar: [7, 4, 1] },
    { cat: "chinglish" as LcCategory, learners: 9, quizzes: 12, latest: 55, delta: 4, acc: 66, bar: [3, 5, 3] },
  ];
  const students = [
    { name: "Chloe Chan", email: "chloe.chan@school.edu", sessions: "5/6", quizzes: 9, avg: 88, delta: 12, acc: 84, weak: "Tense / time frame", weakPct: 72, weakCat: "tense" as LcCategory, time: "2 h 41 min", last: "31/10 14:32" },
    { name: "Marcus Wong", email: "marcus.wong@school.edu", sessions: "4/5", quizzes: 8, avg: 76, delta: 8, acc: 79, weak: "Chinglish (literal trans.)", weakPct: 55, weakCat: "chinglish" as LcCategory, time: "1 h 58 min", last: "30/10 16:05" },
    { name: "Ka Yan Lam", email: "kayan.lam@school.edu", sessions: "4/4", quizzes: 6, avg: 64, delta: 5, acc: 71, weak: "Chinglish (literal trans.)", weakPct: 58, weakCat: "chinglish" as LcCategory, time: "1 h 12 min", last: "29/10 09:47" },
  ];

  const stats: { icon: typeof BookOpenCheck; tone: string; label: string; value: string; hint?: string }[] = [
    { icon: BookOpenCheck, tone: "text-primary", label: "Sessions started", value: "24", hint: "18 completed" },
    { icon: PenLine, tone: "text-sky-500", label: "Practice answers", value: "312", hint: "78% right first time" },
    { icon: Trophy, tone: "text-indigo-500", label: "Quizzes finished", value: "41", hint: "average 76%" },
    { icon: TrendingUp, tone: "text-green-500", label: "Improvement", value: "+12", hint: "points gained on retaken topics" },
    { icon: Award, tone: "text-green-500", label: "Secure topics", value: "9", hint: "4 developing · 2 need review" },
    { icon: Target, tone: "text-amber-500", label: "Lessons read", value: "35" },
    { icon: Activity, tone: "text-rose-500", label: "Active days", value: "12" },
    { icon: Clock, tone: "text-violet-500", label: "Time on task", value: "6 h 24 min", hint: "estimated from activity" },
  ];

  return (
    <MockupFrame label="STUDENT LEARNING · Mr.🆖 ProReader">
      <div className="space-y-2">
        {/* Page header + staff scope switch */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="flex items-center gap-1.5 text-[13px] font-bold text-[var(--lp-ink)]">
            <SpellCheck className="h-4 w-4 text-primary" />
            Writing Assessment
          </h3>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
              My work
            </span>
            <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-medium text-[var(--lp-ink)] shadow-sm">
              My students
            </span>
          </div>
        </div>

        {/* Section tabs */}
        <div className="flex items-center gap-1 border-b">
          <span className="-mb-px flex items-center gap-1 border-b-2 border-transparent px-2.5 py-1.5 text-[10px] font-medium text-muted-foreground">
            <FileText className="h-3 w-3" />
            Student essays
          </span>
          <span className="-mb-px flex items-center gap-1 border-b-2 border-primary px-2.5 py-1.5 text-[10px] font-medium text-[var(--lp-ink)]">
            <GraduationCap className="h-3 w-3" />
            Student learning
          </span>
        </div>

        {/* Shared staff filter bar */}
        <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-card px-2 py-1.5">
          <span className="flex items-center gap-1 text-[8.5px] font-medium text-muted-foreground">
            <Users className="h-3 w-3" />
            Students in your classes
          </span>
          <div className="ml-auto flex items-center gap-1.5">
            <span className="inline-flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1 text-[9px] text-[var(--lp-ink)]">
              My Classes
              <ChevronsUpDown className="h-2.5 w-2.5 text-muted-foreground" />
            </span>
            <span className="inline-flex items-center justify-between gap-2 rounded-md border bg-background px-2 py-1 text-[9px] text-[var(--lp-ink)]">
              All students
              <ChevronsUpDown className="h-2.5 w-2.5 text-muted-foreground" />
            </span>
          </div>
        </div>

        {/* Overview / Sessions / Activity + time range */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            <span className="rounded-md bg-background px-2.5 py-1 text-[9.5px] font-medium text-[var(--lp-ink)] shadow-sm">
              Overview
            </span>
            <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
              Sessions
            </span>
            <span className="rounded-md px-2.5 py-1 text-[9.5px] font-medium text-muted-foreground">
              Activity
            </span>
          </div>
          <div className="flex gap-1 rounded-lg bg-muted p-1">
            {["All time", "7 days", "30 days", "90 days"].map((r, i) => (
              <span
                key={r}
                className={`rounded-md px-2 py-1 text-[8.5px] font-medium ${
                  i === 2
                    ? "bg-background text-[var(--lp-ink)] shadow-sm"
                    : "text-muted-foreground"
                }`}
              >
                {r}
              </span>
            ))}
          </div>
        </div>

        {/* Stat grid */}
        <div className="grid grid-cols-4 gap-1.5">
          {stats.map((s) => (
            <div key={s.label} className="rounded-lg border bg-muted/40 px-2 py-1.5">
              <p className="flex items-center gap-1 text-[8px] text-muted-foreground">
                <s.icon className={`h-2.5 w-2.5 ${s.tone}`} />
                {s.label}
              </p>
              <p className="mt-0.5 text-[13px] font-semibold leading-tight tabular-nums text-[var(--lp-ink)]">
                {s.value}
              </p>
              {s.hint && <p className="text-[7.5px] leading-tight text-muted-foreground">{s.hint}</p>}
            </div>
          ))}
        </div>

        {/* Activity per day — stacked bars + average line */}
        <div className="rounded-lg border p-2">
          <p className="mb-1 text-[9.5px] font-semibold text-muted-foreground">Activity per day</p>
          <svg viewBox="0 0 264 96" className="w-full">
            {[20, 42, 64].map((y) => (
              <line key={y} x1="6" y1={y} x2="258" y2={y} stroke="var(--lp-rule)" strokeDasharray="2 2" strokeWidth="0.5" opacity="0.6" />
            ))}
            <line x1="6" y1="78" x2="258" y2="78" stroke="var(--lp-rule)" strokeWidth="0.7" />
            {practice.map((p, i) => {
              const x = 10 + i * 36;
              const hP = p * 2.4;
              const hQ = quizzes[i] * 2.4;
              return (
                <g key={i}>
                  <rect x={x} y={78 - hP} width="16" height={hP} fill="#38bdf8" rx="1" />
                  <rect x={x} y={78 - hP - hQ} width="16" height={hQ} fill="#6366f1" rx="1" />
                </g>
              );
            })}
            <polyline points={avgLine} fill="none" stroke="#f97316" strokeWidth="1.6" />
            {days.map((d, i) => (
              <text key={d} x={18 + i * 36} y={88} textAnchor="middle" fontSize="6" fill="var(--lp-ink-soft)">
                {d}
              </text>
            ))}
          </svg>
          <div className="mt-1 flex flex-wrap gap-x-2 gap-y-0.5">
            {[
              { c: "#38bdf8", l: "Practice answers" },
              { c: "#6366f1", l: "Quizzes finished" },
              { c: "#f97316", l: "Average quiz score" },
            ].map((x) => (
              <span key={x.l} className="inline-flex items-center gap-0.5 text-[7.5px] text-[var(--lp-ink-soft)]">
                <span className="h-1.5 w-1.5 rounded-sm" style={{ background: x.c }} />
                {x.l}
              </span>
            ))}
          </div>
        </div>

        {/* Per-topic mastery table */}
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-[8.5px]">
            <thead>
              <tr className="border-b bg-muted/40 text-left uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1 font-medium">Topic</th>
                <th className="px-2 py-1 font-medium">Learners</th>
                <th className="px-2 py-1 font-medium">Quizzes</th>
                <th className="px-2 py-1 font-medium">Latest score</th>
                <th className="px-2 py-1 font-medium">Impr.</th>
                <th className="px-2 py-1 font-medium">Practice</th>
                <th className="px-2 py-1 font-medium">Mastery</th>
              </tr>
            </thead>
            <tbody>
              {topics.map((t) => {
                const total = t.bar[0] + t.bar[1] + t.bar[2];
                return (
                  <tr key={t.cat} className="border-b last:border-0">
                    <td className="px-2 py-1">
                      <span className="flex items-center gap-1 font-medium text-[var(--lp-ink)]">
                        <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${LC_STYLE[t.cat].dot}`} />
                        {LC_STYLE[t.cat].label}
                      </span>
                    </td>
                    <td className="px-2 py-1 tabular-nums">{t.learners}</td>
                    <td className="px-2 py-1 tabular-nums">{t.quizzes}</td>
                    <td className="px-2 py-1">
                      <span
                        className={`rounded-full px-1.5 py-0.5 text-[8px] font-semibold tabular-nums ${
                          t.latest >= 80
                            ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                            : t.latest >= 50
                              ? "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                              : "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300"
                        }`}
                      >
                        {t.latest}%
                      </span>
                    </td>
                    <td className="px-2 py-1 font-medium tabular-nums text-green-600 dark:text-green-400">
                      +{t.delta}
                    </td>
                    <td className="px-2 py-1 tabular-nums">{t.acc}%</td>
                    <td className="px-2 py-1">
                      <span className="flex h-1.5 w-16 overflow-hidden rounded-full bg-muted">
                        <span style={{ width: `${(t.bar[0] / total) * 100}%`, background: "#22c55e" }} />
                        <span style={{ width: `${(t.bar[1] / total) * 100}%`, background: "#f59e0b" }} />
                        <span style={{ width: `${(t.bar[2] / total) * 100}%`, background: "#ef4444" }} />
                      </span>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {/* Per-student table */}
        <div className="overflow-hidden rounded-lg border">
          <table className="w-full text-[8.5px]">
            <thead>
              <tr className="border-b bg-muted/40 text-left uppercase tracking-wide text-muted-foreground">
                <th className="px-2 py-1 font-medium">Student</th>
                <th className="px-2 py-1 font-medium">Sessions</th>
                <th className="px-2 py-1 font-medium">Quizzes</th>
                <th className="px-2 py-1 font-medium">Average</th>
                <th className="px-2 py-1 font-medium">Impr.</th>
                <th className="px-2 py-1 font-medium">Practice</th>
                <th className="px-2 py-1 font-medium">Weakest topic</th>
                <th className="px-2 py-1 font-medium">Time on task</th>
                <th className="px-2 py-1 font-medium">Last active</th>
              </tr>
            </thead>
            <tbody>
              {students.map((s) => (
                <tr key={s.name} className="border-b last:border-0">
                  <td className="max-w-[6.5rem] px-2 py-1">
                    <span className="block truncate font-medium text-[var(--lp-ink)]">{s.name}</span>
                    <span className="block truncate text-[7.5px] text-muted-foreground">{s.email}</span>
                  </td>
                  <td className="px-2 py-1 tabular-nums">{s.sessions}</td>
                  <td className="px-2 py-1 tabular-nums">{s.quizzes}</td>
                  <td className="px-2 py-1">
                    <span
                      className={`rounded-full px-1.5 py-0.5 text-[8px] font-semibold tabular-nums ${
                        s.avg >= 80
                          ? "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300"
                          : "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300"
                      }`}
                    >
                      {s.avg}%
                    </span>
                  </td>
                  <td className="px-2 py-1 font-medium tabular-nums text-green-600 dark:text-green-400">
                    +{s.delta}
                  </td>
                  <td className="px-2 py-1 tabular-nums">{s.acc}%</td>
                  <td className="px-2 py-1">
                    <span className="flex items-center gap-1 text-[8px]">
                      <span className={`h-1.5 w-1.5 shrink-0 rounded-full ${LC_STYLE[s.weakCat].dot}`} />
                      <span className="truncate">{s.weak}</span>
                      <span className="tabular-nums text-muted-foreground">{s.weakPct}%</span>
                    </span>
                  </td>
                  <td className="whitespace-nowrap px-2 py-1 text-[8px]">{s.time}</td>
                  <td className="whitespace-nowrap px-2 py-1 text-[8px] text-muted-foreground">{s.last}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Legend + practice note */}
        <p className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[7.5px] text-[var(--lp-ink-soft)]">
          {[
            { c: "#22c55e", l: "Secure" },
            { c: "#f59e0b", l: "Developing" },
            { c: "#ef4444", l: "Needs review" },
          ].map((m) => (
            <span key={m.l} className="inline-flex items-center gap-1">
              <span className="h-1.5 w-1.5 rounded-full" style={{ background: m.c }} />
              {m.l}
            </span>
          ))}
          <span>
            Practice accuracy is self-reported by the learner&apos;s browser; quiz scores are
            re-marked by the server.
          </span>
        </p>
      </div>
    </MockupFrame>
  );
}

/* ── 06 · 9. CLASS ASSESSMENT REPORT — the staff AI teaching report (faithful, static) ──
   Mirrors TopicAiReport.tsx: the header (topic meta + Print / follow-up exercise /
   Regenerate actions), the gradient overview hero with stat tiles and the criteria
   radar, per-criterion cards with Strength / Developing / Priority badges, the score
   distribution + strengths pair, the mistake-frequency chart, a common-mistake card
   quoting the class's own wrong → corrected sentences, teaching priorities, the three
   differentiation tiers and quick tips. Data continues the chapter's plastic-levy
   story (same class, students and sentences as the earlier slides). */
const CRIT_TONE = {
  content: { bar: "bg-sky-500", soft: "border-sky-200 bg-sky-50/70 dark:border-sky-900 dark:bg-sky-950/40", text: "text-sky-700 dark:text-sky-300" },
  language: { bar: "bg-violet-500", soft: "border-violet-200 bg-violet-50/70 dark:border-violet-900 dark:bg-violet-950/40", text: "text-violet-700 dark:text-violet-300" },
  organization: { bar: "bg-emerald-500", soft: "border-emerald-200 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/40", text: "text-emerald-700 dark:text-emerald-300" },
} as const;
const LEVEL_TONE = {
  strength: "bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300",
  developing: "bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300",
  priority: "bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300",
} as const;
const TIER_TONE = {
  support: { dot: "bg-red-500", box: "border-red-200 bg-red-50/60 dark:border-red-900 dark:bg-red-950/30" },
  developing: { dot: "bg-amber-500", box: "border-amber-200 bg-amber-50/60 dark:border-amber-900 dark:bg-amber-950/30" },
  secure: { dot: "bg-green-500", box: "border-green-200 bg-green-50/60 dark:border-green-900 dark:bg-green-950/30" },
} as const;

export function LanguageCheckClassReportMockup() {
  /* Radar — same polar maths as the page's Radar() (rings at .25/.5/.75/1, violet
     polygon, criterion-coloured dots), scaled for the frame. */
  const radar = [
    { label: "Content", pct: 66, hex: "#0ea5e9" },
    { label: "Language", pct: 61, hex: "#8b5cf6" },
    { label: "Organization", pct: 72, hex: "#10b981" },
  ];
  const size = 176;
  const c = size / 2;
  const R = 46;
  const pt = (i: number, f: number): [number, number] => {
    const a = (Math.PI * 2 * i) / radar.length - Math.PI / 2;
    return [c + Math.cos(a) * R * f, c + Math.sin(a) * R * f];
  };
  const poly = (f: (i: number) => number) => radar.map((_, i) => pt(i, f(i)).join(",")).join(" ");

  const criteria = [
    { key: "content" as const, avg: "4.6", max: "7", pct: 66, level: "developing" as const, finding: "Points are relevant and letter format is secure, but most paragraphs stop after the first idea.", next: "Push each paragraph to add one concrete example or effect." },
    { key: "language" as const, avg: "4.3", max: "7", pct: 61, level: "priority" as const, finding: "Subject–verb agreement and tense slips appear in over half of the class's letters.", next: "Reteach third-person -s using the class's own sentences." },
    { key: "organization" as const, avg: "5.0", max: "7", pct: 72, level: "strength" as const, finding: "Clear paragraphs with logical linking — the class's strongest criterion.", next: "Extend with varied paragraph openings." },
  ];
  const distribution = [1, 6, 9, 6, 1];
  const bandLabels = ["<20%", "20–39%", "40–59%", "60–79%", "80%+"];
  const bandColors = ["bg-red-500", "bg-orange-500", "bg-amber-500", "bg-lime-500", "bg-green-500"];
  const frequency = [
    { cat: "svo" as const, students: 18, pct: 78, suggestion: false },
    { cat: "tense" as const, students: 13, pct: 57, suggestion: false },
    { cat: "plural" as const, students: 10, pct: 43, suggestion: false },
    { cat: "choice" as const, students: 8, pct: 35, suggestion: false },
    { cat: "chinglish" as const, students: 7, pct: 30, suggestion: true },
  ];
  const priorities = [
    { title: "Reteach third-person -s and tense consistency", minutes: 15, why: "The two most widespread error patterns, both mechanical and quick to fix.", activity: "Sort the class's own sentences into right / wrong on the board, then rewrite three together." },
    { title: "Model one fully developed paragraph", minutes: 10, why: "Content loses marks to under-developed points, not off-topic ones.", activity: "Expand a “point → explain → example” paragraph from the levy task as a class." },
  ];
  const tiers = [
    { tier: "support" as const, hint: "Below 40% — small-group reteaching", students: [{ name: "Jason Ho", weak: "language" as const, pct: 38 }, { name: "Tiffany Lau", weak: "content" as const, pct: 44 }] },
    { tier: "developing" as const, hint: "40–69% — targeted practice", students: [{ name: "Ka Yan Lam", weak: "language" as const, pct: 58 }, { name: "Marcus Wong", weak: "content" as const, pct: 63 }] },
    { tier: "secure" as const, hint: "70%+ — extend and stretch", students: [{ name: "Chloe Chan", weak: null, pct: 86 }, { name: "Wing Yan Cheung", weak: null, pct: 78 }] },
  ];
  const freqMax = Math.max(...frequency.map((f) => f.students));

  return (
    <MockupFrame label="CLASS ASSESSMENT REPORT · Mr.🆖 ProReader">
      <div className="space-y-2.5">
        {/* Header — back link, title + topic meta, action row */}
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="flex items-center gap-1 text-[8px] text-muted-foreground">
              <ArrowLeft className="h-2.5 w-2.5" />
              Back to topic report
            </p>
            <h3 className="mt-0.5 text-[14px] font-extrabold tracking-tight text-[var(--lp-ink)]">
              Class Assessment Report
            </h3>
            <p className="text-[10px] text-muted-foreground">Letter to the editor — the plastic levy</p>
            <p className="mt-0.5 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[8px] text-muted-foreground">
              <span className="font-semibold text-primary">4A</span>
              <span>· DSE Part A</span>
              <span>· 23 marked essays analysed</span>
              <span>· Generated 14/11/2026, 09:32</span>
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[8px] font-medium text-[var(--lp-ink)]">
              <Languages className="h-2.5 w-2.5" />
              EN
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[8px] font-medium text-[var(--lp-ink)]">
              <Printer className="h-2.5 w-2.5" />
              Print / PDF
            </span>
            <span className="inline-flex items-center gap-1 rounded-md bg-gradient-to-r from-violet-600 to-sky-600 px-2 py-1 text-[8px] font-medium text-white shadow-sm">
              <Sparkles className="h-2.5 w-2.5" />
              Generate follow-up exercise
            </span>
            <span className="inline-flex items-center gap-1 rounded-md border px-1.5 py-1 text-[8px] font-medium text-[var(--lp-ink)]">
              <RefreshCw className="h-2.5 w-2.5" />
              Regenerate
            </span>
          </div>
        </div>

        {/* Overview hero — gradient card, headline + summary + stat tiles, radar */}
        <div className="overflow-hidden rounded-xl border bg-gradient-to-br from-violet-50 via-background to-sky-50 p-3 dark:from-violet-950/30 dark:to-sky-950/20">
          <div className="grid items-center gap-3 grid-cols-[1fr_150px]">
            <div className="flex flex-col gap-1.5">
              <p className="flex items-center gap-1 text-[10px] font-bold text-violet-700 dark:text-violet-300">
                <Sparkles className="h-3 w-3" />
                Overview
              </p>
              <p className="text-[10.5px] font-semibold leading-snug text-[var(--lp-ink)]">
                Ideas are on topic and well organised — accuracy is what holds the class back.
              </p>
              <p className="text-[8.5px] leading-relaxed text-muted-foreground">
                Most students answered the letter task with relevant points and a clear format. Errors
                cluster in subject–verb agreement and tense, which caps the Language band.
              </p>
              <div className="grid grid-cols-4 gap-1">
                {[
                  { label: "Average overall", value: <span>13.9<span className="font-normal text-muted-foreground"> / 21</span></span> },
                  { label: "Highest / lowest", value: "18 / 8" },
                  { label: "Avg. word count", value: "268" },
                  { label: "Avg. comments / essay", value: "14" },
                ].map((s) => (
                  <div key={s.label} className="rounded-lg border bg-card p-1.5">
                    <p className="text-[7px] leading-tight text-muted-foreground">{s.label}</p>
                    <p className="text-[11px] font-bold tabular-nums text-[var(--lp-ink)]">{s.value}</p>
                  </div>
                ))}
              </div>
            </div>
            {/* Criteria radar */}
            <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto h-[9.5rem] w-[9.5rem]" role="img">
              {[0.25, 0.5, 0.75, 1].map((f) => (
                <polygon key={f} points={poly(() => f)} fill="none" className="stroke-muted-foreground/25" strokeWidth="1" />
              ))}
              {radar.map((_, i) => {
                const [x, y] = pt(i, 1);
                return <line key={i} x1={c} y1={c} x2={x} y2={y} className="stroke-muted-foreground/25" />;
              })}
              <polygon
                points={poly((i) => Math.max(0.03, radar[i].pct / 100))}
                fill="#8b5cf6"
                fillOpacity="0.25"
                stroke="#8b5cf6"
                strokeWidth="2"
              />
              {radar.map((it, i) => {
                const [x, y] = pt(i, Math.max(0.03, it.pct / 100));
                const [lx, ly] = pt(i, 1.34);
                return (
                  <g key={it.label}>
                    <circle cx={x} cy={y} r="4" fill={it.hex} />
                    <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" className="fill-foreground text-[8px] font-medium">
                      {it.label}
                    </text>
                    <text x={lx} y={ly + 8} textAnchor="middle" dominantBaseline="middle" className="fill-muted-foreground text-[7px]">
                      {it.pct}%
                    </text>
                  </g>
                );
              })}
            </svg>
          </div>
        </div>

        {/* Performance by criterion — level badge, score bar, finding + next step */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-sky-700 dark:text-sky-300">
            <Target className="h-3 w-3" />
            Performance by criterion
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {criteria.map((k) => (
              <div key={k.key} className={`flex flex-col gap-1.5 rounded-xl border p-2 ${CRIT_TONE[k.key].soft}`}>
                <div className="flex items-center justify-between gap-1">
                  <span className={`text-[9px] font-bold capitalize ${CRIT_TONE[k.key].text}`}>{k.key}</span>
                  <span className={`rounded-full px-1.5 py-0.5 text-[7px] font-semibold capitalize ${LEVEL_TONE[k.level]}`}>{k.level}</span>
                </div>
                <div>
                  <div className="mb-0.5 flex items-baseline justify-between text-[8px]">
                    <span className="font-semibold tabular-nums text-[var(--lp-ink)]">{k.avg} / {k.max}</span>
                    <span className="text-muted-foreground">{k.pct}%</span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-background/80">
                    <div className={`h-full rounded-full ${CRIT_TONE[k.key].bar}`} style={{ width: `${k.pct}%` }} />
                  </div>
                </div>
                <p className="text-[8px] leading-snug text-[var(--lp-ink)]">{k.finding}</p>
                <p className="flex items-start gap-1 rounded-md bg-background/70 p-1 text-[8px] leading-snug text-[var(--lp-ink)]">
                  <ArrowRight className={`mt-0.5 h-2.5 w-2.5 shrink-0 ${CRIT_TONE[k.key].text}`} />
                  <span>{k.next}</span>
                </p>
              </div>
            ))}
          </div>
        </div>

        {/* Score distribution + strengths */}
        <div className="grid grid-cols-2 gap-1.5">
          <div className="rounded-xl border bg-card p-2">
            <p className="mb-1 text-[8.5px] font-semibold text-[var(--lp-ink)]">Score distribution (overall)</p>
            <div className="flex h-16 items-end gap-1.5">
              {distribution.map((n, i) => (
                <div key={i} className="flex h-full flex-1 flex-col items-center justify-end gap-0.5">
                  <span className="text-[7px] font-semibold tabular-nums text-[var(--lp-ink)]">{n}</span>
                  <div className={`w-full rounded-t-sm ${bandColors[i]}`} style={{ height: `${Math.max(6, (n / 9) * 72)}%` }} />
                  <span className="text-[6.5px] text-muted-foreground">{bandLabels[i]}</span>
                </div>
              ))}
            </div>
          </div>
          <div>
            <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-green-700 dark:text-green-400">
              <ThumbsUp className="h-3 w-3" />
              What the class does well
            </p>
            <ul className="flex flex-col gap-1">
              {[
                { title: "Letter format mastered", detail: "21 of 23 used a correct opening and closing." },
                { title: "Strong topic vocabulary", detail: "levy, disposable and landfills recycled accurately." },
              ].map((s) => (
                <li key={s.title} className="flex gap-1.5 rounded-lg border border-green-200 bg-green-50/70 p-1.5 dark:border-green-900 dark:bg-green-950/30">
                  <CheckCircle2 className="mt-0.5 h-2.5 w-2.5 shrink-0 text-green-600" />
                  <p className="text-[8px] leading-snug text-[var(--lp-ink)]">
                    <span className="font-semibold">{s.title}. </span>
                    {s.detail}
                  </p>
                </li>
              ))}
            </ul>
          </div>
        </div>

        {/* Mistake frequency — share of students per category */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-red-700 dark:text-red-400">
            <TriangleAlert className="h-3 w-3" />
            How widespread are the mistakes?
          </p>
          <div className="flex flex-col gap-1 rounded-xl border bg-card p-2">
            {frequency.map((f) => (
              <div key={f.cat} className="flex items-center gap-2 text-[8px]">
                <span className="w-24 shrink-0 truncate text-[var(--lp-ink)]">
                  {LC_STYLE[f.cat].label.split(" (")[0]}
                  {f.suggestion && <span className="ml-0.5 text-[6.5px] text-muted-foreground">(suggestion)</span>}
                </span>
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full rounded-full ${LC_STYLE[f.cat].dot} ${f.suggestion ? "opacity-60" : ""}`}
                    style={{ width: `${(f.students / freqMax) * 100}%` }}
                  />
                </div>
                <span className="w-16 shrink-0 text-right text-[7px] tabular-nums text-muted-foreground">
                  {f.students} students · {f.pct}%
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* Common mistakes — rule + the class's own wrong → corrected sentences */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-red-700 dark:text-red-400">
            <XCircle className="h-3 w-3" />
            Common mistakes &amp; the rules behind them
          </p>
          <div className={`flex flex-col gap-1.5 rounded-xl border border-l-4 bg-card p-2 ${LC_STYLE.svo.border}`}>
            <div className="flex flex-wrap items-center justify-between gap-1">
              <span className="text-[9px] font-bold text-[var(--lp-ink)]">Third-person singular -s</span>
              <span className={`rounded-full px-1.5 py-0.5 text-[6.5px] font-semibold text-white ${LC_STYLE.svo.badge}`}>
                {LC_STYLE.svo.label}
              </span>
            </div>
            <p className="text-[7.5px] text-muted-foreground">18 students · 78%</p>
            <p className="text-[8px] leading-snug text-[var(--lp-ink)]">
              In the simple present, he / she / it verbs take -s: <em>everyone knows</em>, <em>the government plans</em>.
            </p>
            {[
              {
                wrong: <span>Everyone <span className="line-through decoration-red-400/60">know</span> that plastic takes hundreds of years.</span>,
                right: <span>Everyone <span className="font-medium">knows</span> that plastic takes hundreds of years.</span>,
                note: "Everyone = he / she / it, so the verb takes -s.",
              },
              {
                wrong: <span>My brother <span className="line-through decoration-red-400/60">think</span> the levy is too high.</span>,
                right: <span>My brother <span className="font-medium">thinks</span> the levy is too high.</span>,
                note: "A singular subject needs the -s form.",
              },
            ].map((e, i) => (
              <div key={i} className="rounded-lg border bg-muted/30 p-1.5">
                <p className="flex items-start gap-1 text-[8px] text-red-600 dark:text-red-400">
                  <XCircle className="mt-0.5 h-2.5 w-2.5 shrink-0" />
                  <span>{e.wrong}</span>
                </p>
                <p className="mt-0.5 flex items-start gap-1 text-[8px] text-green-700 dark:text-green-400">
                  <CheckCircle2 className="mt-0.5 h-2.5 w-2.5 shrink-0" />
                  <span>{e.right}</span>
                </p>
                <p className="mt-0.5 text-[7px] text-muted-foreground">{e.note}</p>
              </div>
            ))}
            <p className="flex items-start gap-1 rounded-md bg-amber-50 p-1 text-[8px] leading-snug text-amber-900 dark:bg-amber-950/40 dark:text-amber-200">
              <Lightbulb className="mt-0.5 h-2.5 w-2.5 shrink-0" />
              <span>Drill with a “spot the -s” starter — project sentences from their own letters.</span>
            </p>
          </div>
        </div>

        {/* Teaching priorities */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-orange-700 dark:text-orange-400">
            <Target className="h-3 w-3" />
            Teaching priorities
          </p>
          <ol className="flex flex-col gap-1.5">
            {priorities.map((p, i) => (
              <li key={p.title} className="flex gap-2 rounded-xl border bg-card p-2">
                <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-orange-500 text-[9px] font-bold text-white">
                  {i + 1}
                </span>
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span className="text-[8.5px] font-bold text-[var(--lp-ink)]">{p.title}</span>
                    <span className="flex items-center gap-0.5 rounded-full bg-muted px-1.5 py-0.5 text-[7px] text-muted-foreground">
                      <Clock className="h-2 w-2" />
                      ~{p.minutes} min
                    </span>
                  </div>
                  <p className="mt-0.5 text-[7.5px] text-muted-foreground">{p.why}</p>
                  <p className="mt-1 rounded-md bg-orange-50 p-1 text-[8px] leading-snug text-[var(--lp-ink)] dark:bg-orange-950/30">{p.activity}</p>
                  <span className="mt-1 inline-flex w-fit items-center gap-0.5 rounded-md border px-1.5 py-0.5 text-[7px] font-medium text-[var(--lp-ink)]">
                    <FileText className="h-2 w-2 text-orange-600" />
                    Student handout
                  </span>
                </div>
              </li>
            ))}
          </ol>
        </div>

        {/* Differentiation — three tiers, weakest criterion tagged */}
        <div>
          <p className="mb-1 flex items-center gap-1 text-[10px] font-bold text-indigo-700 dark:text-indigo-300">
            <Users className="h-3 w-3" />
            Differentiation: who needs what
          </p>
          <div className="grid grid-cols-3 gap-1.5">
            {tiers.map((t) => (
              <div key={t.tier} className={`flex flex-col gap-1 rounded-xl border p-2 ${TIER_TONE[t.tier].box}`}>
                <p className="flex items-center gap-1 text-[8.5px] font-bold text-[var(--lp-ink)]">
                  <span className={`h-1.5 w-1.5 rounded-full ${TIER_TONE[t.tier].dot}`} />
                  {t.tier === "support" ? "Needs support" : t.tier === "developing" ? "Developing" : "Secure"}
                  <span className="ml-auto text-[7.5px] font-normal text-muted-foreground">{t.students.length}</span>
                </p>
                <p className="text-[6.5px] leading-tight text-muted-foreground">{t.hint}</p>
                <ul className="flex flex-col gap-0.5">
                  {t.students.map((s) => (
                    <li key={s.name} className="flex items-center justify-between gap-1 text-[8px] text-[var(--lp-ink)]">
                      <span className="truncate">{s.name}</span>
                      <span className="flex shrink-0 items-center gap-1 text-[7px] text-muted-foreground">
                        {s.weak && (
                          <span className={`rounded px-1 py-0.5 ${CRIT_TONE[s.weak].soft} ${CRIT_TONE[s.weak].text}`}>
                            {s.weak === "language" ? "Lang." : s.weak === "content" ? "Content" : "Org."}
                          </span>
                        )}
                        <span className="tabular-nums">{s.pct}%</span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </div>

        {/* Quick teaching tips */}
        <div className="rounded-xl border border-yellow-300 bg-yellow-50 p-2 dark:border-yellow-800 dark:bg-yellow-950/30">
          <p className="mb-1 flex items-center gap-1 text-[9.5px] font-bold text-yellow-800 dark:text-yellow-300">
            <Lightbulb className="h-3 w-3" />
            Quick teaching tips
          </p>
          <ul className="list-disc space-y-0.5 pl-4 text-[8px] text-yellow-900 dark:text-yellow-200">
            <li>Collect the follow-up worksheet as an exit ticket — same patterns, ten questions.</li>
            <li>Pair a “secure” student with a “needs support” student to compare first drafts.</li>
          </ul>
        </div>

        <p className="text-center text-[7px] text-muted-foreground">
          AI-generated from the students&apos; marked essays (gpt-6.2-sol). Review before sharing.
        </p>
      </div>
    </MockupFrame>
  );
}

/* ────────────────────────────────────────────────────────────────
   CHAPTER 06 — PRINTABLES (Word exports, shown as print previews)

   The two Word files the Class Assessment Report produces, drawn as
   white "paper" sheets (they stay light in dark mode, like a print
   preview) and mirroring the docx builders' real layout:
      8. languageCheckFollowUpExport.ts  — Fix It! Follow-up Practice
      9. languageCheckPriorityHandoutExport.ts — Student handout
   ══════════════════════════════════════════════════════════════ */

/* Shared paper sheet + pieces used by the two print-preview slides. */
const SHEET = "mx-auto w-full max-w-[460px] rounded-md border border-slate-200 bg-white p-3.5 text-slate-700 shadow-sm";

function SheetRuledNameRow() {
  return (
    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[8px] text-slate-500">
      {["Name", "Class", "Date"].map((k) => (
        <span key={k} className="inline-flex items-baseline gap-1">
          {k}:
          <span className="inline-block w-20 border-b border-slate-400">&nbsp;</span>
        </span>
      ))}
    </div>
  );
}

function SheetSectionTitle({ tone, children }: { tone: string; children: React.ReactNode }) {
  return (
    <p className={`flex items-center gap-1 text-[8px] font-bold uppercase tracking-[0.14em] ${tone}`}>
      <span className="text-[7px]">■</span>
      {children}
    </p>
  );
}

function SheetPageBreak() {
  return (
    <div className="my-1 flex items-center gap-1.5" aria-hidden>
      <span className="h-px flex-1 border-t border-dashed border-slate-300" />
      <span className="text-[6.5px] uppercase tracking-[0.18em] text-slate-400">page break</span>
      <span className="h-px flex-1 border-t border-dashed border-slate-300" />
    </div>
  );
}

function SheetFooter() {
  return (
    <p className="mt-1 text-center text-[6.5px] text-slate-400">
      Generated 14 November 2026 · Mr.🆖 ProReader
    </p>
  );
}

/* ── 06 · 10. FOLLOW-UP EXERCISE — printable Word worksheet (faithful, static) ──
   Mirrors languageCheckFollowUpExport.ts: school header, Fix It! title,
   name/class/date row, Part 1 rule recap with wrong/correct pairs, Part 2
   fix-the-error + fill-in-the-blank questions, and the answer key banner. */
export function LanguageCheckFollowUpMockup() {
  return (
    <MockupFrame label="FOLLOW-UP EXERCISE · WORD">
      <div className={SHEET}>
        <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-slate-500">Bauhinia College</p>
        <h3 className="mt-0.5 text-[15px] font-extrabold tracking-tight text-slate-900">Fix It! Follow-up Practice</h3>
        <p className="text-[8.5px] text-slate-500">Letter to the editor — the plastic levy &nbsp;·&nbsp; 4A</p>
        <div className="mt-2">
          <SheetRuledNameRow />
        </div>

        {/* Part 1 — our common mistakes */}
        <div className="mt-2.5">
          <p className="text-[10px] font-bold text-slate-900">Part 1 · Our common mistakes</p>
          <p className="text-[7.5px] text-slate-500">Read each rule and compare the wrong and correct sentences before you start.</p>
        </div>
        <div className="mt-1.5 rounded-md border border-slate-200 border-l-4 border-l-red-500 p-2">
          <p className="text-[9.5px] font-bold text-slate-900">
            <span className="text-red-600">1.</span> Third-person singular -s
            <span className="ml-1.5 text-[7px] font-normal text-slate-400">Subject-verb agreement</span>
          </p>
          <p className="mt-0.5 text-[8px] leading-snug text-slate-700">
            In the simple present, he / she / it verbs take -s: <em>everyone knows</em>, <em>the government plans</em>.
          </p>
          <div className="mt-1.5 grid grid-cols-2 gap-1.5">
            <div className="rounded-sm border-l-4 border-l-red-500 bg-red-50 p-1.5">
              <p className="text-[6.5px] font-bold uppercase tracking-widest text-red-700">✗ Wrong</p>
              <p className="mt-0.5 text-[8px] leading-snug text-slate-600">
                Everyone <span className="font-bold text-red-600 line-through">know</span> that plastic takes hundreds of years.
              </p>
            </div>
            <div className="rounded-sm border-l-4 border-l-green-600 bg-green-50 p-1.5">
              <p className="text-[6.5px] font-bold uppercase tracking-widest text-green-700">✓ Correct</p>
              <p className="mt-0.5 text-[8px] leading-snug text-slate-700">
                Everyone <span className="font-bold text-green-700">knows</span> that plastic takes hundreds of years.
              </p>
            </div>
          </div>
          <p className="mt-1.5 rounded-sm bg-amber-50 p-1 text-[7.5px] leading-snug text-amber-900">
            <span className="font-bold">Tip:</span> after he / she / it or a singular noun, listen for the -s.
          </p>
        </div>

        <SheetPageBreak />

        {/* Part 2 — practice */}
        <p className="text-[10px] font-bold text-slate-900">Part 2 · Practice</p>
        <p className="text-[7.5px] text-slate-500">10 questions on the mistakes above. Write your answers in the spaces.</p>

        <p className="mt-1.5 text-[9px] font-bold text-slate-900">A. Fix the error</p>
        {[
          { n: 1, cat: "Subject-verb agreement", sentence: <>Everyone know that plastic takes hundreds of years to break down.</> },
          { n: 2, cat: "Plurals & countability", sentence: <>Every year, million of plastic bottles are thrown away.</> },
        ].map((q) => (
          <div key={q.n} className="mt-1 rounded-md border border-slate-200 p-2">
            <p className="text-[8px]">
              <span className="mr-1.5 inline-block bg-slate-900 px-1.5 py-px text-[7.5px] font-bold text-white">{q.n}</span>
              <span className="text-slate-400">{q.cat}</span>
            </p>
            <div className="mt-1 border-b border-dashed border-slate-300" />
            <p className="text-[9px] leading-relaxed text-slate-800">{q.sentence}</p>
          </div>
        ))}

        <p className="mt-1.5 text-[9px] font-bold text-slate-900">B. Fill in the blank</p>
        <div className="mt-1 rounded-md border border-slate-200 p-2">
          <p className="text-[8px]">
            <span className="mr-1.5 inline-block bg-slate-900 px-1.5 py-px text-[7.5px] font-bold text-white">3</span>
            <span className="text-slate-400">Verb forms</span>
          </p>
          <p className="mt-1 text-[9px] leading-relaxed text-slate-800">
            Many citizens <span className="mx-0.5 inline-block w-14 border-b border-slate-500">&nbsp;</span> recycling is too
            troublesome to bother with.
          </p>
          <p className="mt-1 text-[7.5px] text-amber-900">
            <span className="font-bold">Hint:</span> (think)
          </p>
        </div>

        {/* Answer key — its own page */}
        <SheetPageBreak />
        <div className="rounded-md border border-green-200 border-l-4 border-l-green-600 bg-green-50 p-2">
          <p className="text-[10px] font-bold text-green-800">Teacher answer key</p>
          <p className="text-[7.5px] text-slate-500">Accepted answers and the rule behind each one.</p>
          <div className="mt-1 grid grid-cols-[1.4rem_1fr_1.6fr] gap-x-1.5 text-[7.5px]">
            <span className="font-bold text-slate-700">#</span>
            <span className="font-bold text-slate-700">Answer</span>
            <span className="font-bold text-slate-700">Rule</span>
            {[
              { n: "1", a: "knows", r: "everyone = he / she / it + verb-s" },
              { n: "2", a: "millions", r: "millions of + plural noun" },
              { n: "3", a: "think", r: "citizens is a plural subject" },
            ].map((row) => (
              <div key={row.n} className="col-span-3 grid grid-cols-[1.4rem_1fr_1.6fr] gap-x-1.5 border-t border-slate-200 py-0.5">
                <span className="font-semibold text-slate-700">{row.n}</span>
                <span className="font-bold text-green-700">{row.a}</span>
                <span className="text-slate-500">{row.r}</span>
              </div>
            ))}
          </div>
        </div>
        <SheetFooter />
      </div>
    </MockupFrame>
  );
}

/* ── 06 · 11. PRIORITY STUDENT HANDOUT — printable Word handout (faithful, static) ──
   Mirrors languageCheckPriorityHandoutExport.ts: the FOCUS banner with the
   learning goal, learning notes (big idea, rule card, wrong/right pair,
   self-check checklist), the Try-it task, an exercise card and the answer key. */
export function LanguageCheckPriorityHandoutMockup() {
  return (
    <MockupFrame label="STUDENT HANDOUT · WORD">
      <div className={SHEET}>
        <p className="text-[8px] font-bold uppercase tracking-[0.2em] text-slate-500">Bauhinia College · Student handout</p>

        {/* Banner — focus chip, topic, title, learning goal */}
        <div className="mt-1.5 rounded-md border border-orange-200 border-l-4 border-l-orange-600 bg-orange-50 p-2">
          <p className="flex flex-wrap items-center gap-1.5">
            <span className="rounded-sm bg-orange-600 px-1.5 py-px text-[7px] font-bold uppercase tracking-widest text-white">Focus 1</span>
            <span className="text-[7.5px] text-slate-500">Letter to the editor — the plastic levy · 4A</span>
          </p>
          <h3 className="mt-1 text-[15px] font-extrabold tracking-tight text-slate-900">Keep Your Tenses Consistent</h3>
          <p className="mt-1 text-[9px] leading-snug text-slate-800">
            <span className="font-bold text-orange-700">🎯 Learning goal:</span>{" "}
            <span className="font-semibold">I can keep every verb in the same time frame.</span>
          </p>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-3 text-[8px] text-slate-500">
          <SheetRuledNameRow />
        </div>
        <p className="mt-1 text-[6.5px] text-slate-400">Secondary 4 · 14 November 2026</p>

        {/* Learning notes */}
        <div className="mt-2.5">
          <SheetSectionTitle tone="text-orange-600">Learning notes</SheetSectionTitle>
        </div>

        {/* Big idea */}
        <div className="mt-1 rounded-md border border-slate-200 border-l-4 border-l-amber-500 p-2">
          <p className="text-[6.5px] font-bold uppercase tracking-[0.16em] text-slate-400">💡 The big idea</p>
          <p className="mt-0.5 text-[10px] font-bold leading-snug text-slate-900">
            One piece of writing, one time frame — check every verb against the first one you wrote.
          </p>
          <p className="mt-1 rounded-sm bg-amber-50 p-1 text-[7.5px] leading-snug text-amber-900">
            <span className="font-bold">Why it matters:</span> examiners read tense slips as carelessness, and they cap the
            Language band.
          </p>
        </div>

        {/* Rule card */}
        <div className="mt-1.5 rounded-md border border-slate-200 p-2">
          <p className="text-[9px]">
            <span className="mr-1.5 inline-block bg-orange-600 px-1.5 py-px text-[7.5px] font-bold text-white">1</span>
            <span className="font-bold text-slate-900">One time frame per sentence</span>
          </p>
          <p className="mt-0.5 text-[8px] leading-snug text-slate-700">
            Pick your time frame, then make every verb agree with it. A clause starting with <em>when</em> sets the past —
            the main clause stays in the past too.
          </p>
          <p className="mt-1 text-[8px]">
            <span className="mr-1">🧩</span>
            <span className="rounded-sm bg-slate-100 px-1.5 py-px font-mono text-[7.5px] text-slate-800">when + past → past</span>
          </p>
          <p className="mt-1 rounded-sm border-l-4 border-l-green-500 bg-green-50 p-1 text-[8px] text-slate-700">
            <span className="font-bold text-green-700">✓</span> When I arrived home, my brother{" "}
            <span className="font-semibold">took</span> the levy money.
          </p>
        </div>

        {/* Wrong → right pair */}
        <div className="mt-1.5 overflow-hidden rounded-md border border-slate-200">
          <p className="border-l-4 border-slate-400 bg-red-50 px-2 py-1 text-[8px] text-slate-600">
            <span className="font-bold uppercase tracking-widest text-red-700">✗ Wrong</span>
            {"    "}When I arrived home, my brother <span className="font-bold text-red-600 line-through">takes</span> the levy
            money.
          </p>
          <p className="border-l-4 border-slate-400 bg-green-50 px-2 py-1 text-[8px] text-slate-800">
            <span className="font-bold uppercase tracking-widest text-green-700">✓ Right</span>
            {"    "}When I arrived home, my brother <span className="font-bold">took</span> the levy money.
          </p>
          <p className="border-l-4 border-slate-400 bg-white px-2 py-1 text-[7.5px] text-slate-500">
            The when-clause fixes the past, so <em>takes</em> → <em>took</em>.
          </p>
        </div>

        {/* Self-check checklist */}
        <div className="mt-1.5 rounded-md border border-amber-200 bg-amber-50 p-2">
          <p className="text-[8.5px] font-bold text-slate-900">✅ Self-check checklist</p>
          <p className="mt-0.5 text-[8px] leading-snug text-slate-700">☐ Circle every verb, then ask: when did it happen?</p>
          <p className="mt-0.5 text-[8px] leading-snug text-slate-700">
            ☐ Check verbs after <em>when / after / while</em> — keep the same frame.
          </p>
        </div>

        {/* Try it */}
        <div className="mt-1.5 rounded-md border border-sky-200 border-l-4 border-l-sky-500 bg-sky-50 p-2">
          <p className="text-[8.5px] font-bold text-orange-700">
            ✏️ Try it <span className="ml-1 font-normal text-slate-400">· ~10 min</span>
          </p>
          <p className="mt-0.5 text-[8px] leading-snug text-slate-700">
            Swap your opening paragraph with a partner and circle any verb that jumps time frames; rewrite two together.
          </p>
        </div>

        <SheetPageBreak />

        {/* Exercises */}
        <SheetSectionTitle tone="text-orange-600">Exercises</SheetSectionTitle>
        <p className="mt-0.5 text-[7.5px] text-slate-500">10 questions, from easy to challenging. Write your answers in the spaces.</p>
        <div className="mt-1 rounded-md border border-slate-200 p-2">
          <p className="text-[7.5px]">
            <span className="mr-1 rounded-sm bg-slate-100 px-1.5 py-px font-semibold text-slate-700">1 of 10</span>
            <span className="rounded-sm border border-slate-300 px-1.5 py-px text-slate-500">Multiple choice</span>
          </p>
          <p className="mt-1 text-[9.5px] font-bold leading-relaxed text-slate-900">
            Every year, the government{" "}
            <span className="mx-0.5 inline-block w-14 border-b border-slate-500">&nbsp;</span> a levy on plastic bags.
          </p>
          {["charge", "charges"].map((o, i) => (
            <p key={o} className="mt-0.5 text-[8.5px] text-slate-700">
              <span className="mr-1.5 inline-flex h-4 w-4 items-center justify-center rounded-sm border border-slate-300 text-[7px] font-bold text-slate-600">
                {String.fromCharCode(65 + i)}
              </span>
              {o}
            </p>
          ))}
          <p className="mt-1 rounded-sm bg-amber-50 p-1 text-[7.5px] text-amber-900">
            <span className="font-bold">💡 Hint:</span> Who is doing the action every year?
          </p>
        </div>

        {/* Answer key — its own page */}
        <SheetPageBreak />
        <div className="rounded-md border border-green-200 border-l-4 border-l-green-600 bg-green-50 p-2">
          <p className="text-[10px] font-bold text-green-800">Teacher answer key</p>
          <p className="text-[7.5px] text-slate-500">Correct answers and the reason behind each one — printed on its own page.</p>
        </div>
        <SheetFooter />
      </div>
    </MockupFrame>
  );
}
