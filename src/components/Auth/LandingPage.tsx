"use client";

import { useState } from "react";
import Image from "next/image";
import { signIn } from "next-auth/react";
import { useTheme } from "next-themes";
import { useTranslation } from "react-i18next";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import {
  ArrowDown,
  ArrowRight,
  BarChart3,
  BookOpen,
  Bot,
  Brain,
  Camera,
  Check,
  CheckCircle2,
  ClipboardList,
  FileDown,
  FileText,
  Gamepad2,
  Globe,
  GraduationCap,
  Highlighter,
  Languages,
  Layers,
  Minus,
  Moon,
  PenLine,
  Plus,
  School,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Target,
  Trophy,
  Zap,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { useSettingStore } from "@/store/setting";
import locales from "@/constants/locales";
import { resolveLanguagePreference } from "@/utils/i18n";
import { Footer } from "@/components/Internal/Footer";
import {
  AITutorMockup,
  AssignmentDetailMockup,
  AssignmentsListMockup,
  CaptureComprehendMockup,
  LanguageCheckAssessmentMockup,
  LanguageCheckClassReportMockup,
  LanguageCheckEnhancedMockup,
  LanguageCheckFollowUpMockup,
  LanguageCheckPriorityHandoutMockup,
  LanguageCheckResultsMockup,
  LanguageCheckTranscribeMockup,
  LearnLessonMockup,
  ReadingTestResultsMockup,
  TeacherDashboardActivityMockup,
  TeacherDashboardQuizScoresMockup,
  UnderstandAdaptedMockup,
  UnderstandMindMapMockup,
  WordsSentencesDemoMockup,
} from "./landing/Mockups";
import { FeaturesShowcase } from "./landing/FeaturesShowcase";

function GoogleIcon() {
  return (
    <svg className="h-5 w-5 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="currentColor" d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z" />
      <path fill="currentColor" d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z" />
      <path fill="currentColor" d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l3.66-2.84z" />
      <path fill="currentColor" d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z" />
    </svg>
  );
}

function SpinnerIcon() {
  return (
    <svg className="h-5 w-5 shrink-0 animate-spin" viewBox="0 0 24 24" fill="none" aria-hidden="true">
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8v8H4z" />
    </svg>
  );
}

function asArray<T>(value: unknown): T[] {
  return Array.isArray(value) ? (value as T[]) : [];
}

type StudioCopy = {
  tab: string;
  title: string;
  lede: string;
  bullets: string[];
  /* Optional second right pane, rendered below the main one — used by the
     Words & sentences in context view to describe Sentence Analysis. */
  sentencePane?: {
    title: string;
    lede: string;
    bullets: string[];
  };
};

const READING_META: Array<{ icon: LucideIcon; node: React.ReactNode }> = [
  { icon: Layers, node: <UnderstandMindMapMockup /> },
  { icon: SlidersHorizontal, node: <UnderstandAdaptedMockup /> },
  { icon: Highlighter, node: <WordsSentencesDemoMockup /> },
  { icon: Bot, node: <AITutorMockup /> },
  { icon: FileText, node: <ReadingTestResultsMockup /> },
];

const WRITING_META: Array<{ icon: LucideIcon; node: React.ReactNode }> = [
  { icon: Camera, node: <LanguageCheckTranscribeMockup /> },
  { icon: PenLine, node: <LanguageCheckResultsMockup /> },
  { icon: GraduationCap, node: <LanguageCheckAssessmentMockup /> },
  { icon: Sparkles, node: <LanguageCheckEnhancedMockup /> },
  { icon: BookOpen, node: <LearnLessonMockup /> },
];

/* One right-pane card: icon tile, heading, lede and check bullets. The
   Words & sentences in context view stacks two of these (words, then
   Sentence Analysis). */
function StudioPaneCard({
  icon: Icon,
  accentClass,
  title,
  lede,
  bullets,
}: {
  icon: LucideIcon;
  accentClass: string;
  title?: string;
  lede?: string;
  bullets?: string[];
}) {
  return (
    <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-paper)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-7">
      <div className={`flex h-12 w-12 items-center justify-center rounded-2xl border-2 border-[#15213b] text-[#15213b] ${accentClass}`}>
        <Icon className="h-6 w-6" aria-hidden="true" />
      </div>
      <h3 className="mt-5 text-balance font-display text-2xl font-bold leading-tight tracking-tight sm:text-3xl">
        {title}
      </h3>
      <p className="mt-3 text-base leading-relaxed text-[var(--lp-ink-soft)]">
        {lede}
      </p>
      <ul className="mt-6 space-y-3">
        {asArray<string>(bullets).map((bullet) => (
          <li key={bullet} className="flex items-start gap-3 text-sm font-medium leading-snug text-[var(--lp-ink)] sm:text-base">
            <span className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border border-[#15213b] text-[#15213b] ${accentClass}`}>
              <Check className="h-3.5 w-3.5" aria-hidden="true" />
            </span>
            <span>{bullet}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function StudioPanel({ track }: { track: "reading" | "writing" }) {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [activeIndex, setActiveIndex] = useState(0);
  const meta = track === "reading" ? READING_META : WRITING_META;
  const copy = asArray<StudioCopy>(t(`landing.v2.workbench.${track}.views`, { returnObjects: true }));
  const index = Math.min(activeIndex, meta.length - 1);
  const activeCopy = copy[index];
  const sentencePane = activeCopy?.sentencePane;
  const ActiveIcon = meta[index].icon;
  const accentClass = track === "reading" ? "bg-[var(--lp-yellow)]" : "bg-[var(--lp-lime)]";

  return (
    <div className="p-4 sm:p-6 lg:p-8">
      <div
        className="grid grid-cols-2 gap-2.5 sm:flex sm:flex-wrap"
        role="group"
        aria-label={t("landing.v2.workbench.viewsLabel")}
      >
        {meta.map((item, i) => {
          const ItemIcon = item.icon;
          const selected = i === index;
          return (
            <button
              key={i}
              type="button"
              aria-pressed={selected}
              onClick={() => setActiveIndex(i)}
              className={`lp-focus min-h-11 w-full cursor-pointer rounded-xl border-2 px-3 py-2.5 text-left text-xs font-bold transition-colors sm:w-auto sm:px-3.5 sm:text-sm ${
                selected
                  ? `border-[var(--lp-stroke)] ${accentClass} text-[#15213b] shadow-[3px_3px_0_0_var(--lp-shadow)]`
                  : "border-[var(--lp-rule)] bg-[var(--lp-surface)] text-[var(--lp-ink-soft)] hover:border-[var(--lp-stroke)] hover:text-[var(--lp-ink)]"
              }`}
            >
              <span className="inline-flex items-center gap-2">
                <ItemIcon className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{copy[i]?.tab}</span>
              </span>
            </button>
          );
        })}
      </div>

      {/* Views with a second copy pane stretch the grid so the mockup can grow
          to match the panes' combined height (the demo opts in via fillHeight);
          every other slide keeps its natural, top-aligned height. */}
      <div className={`mt-7 grid grid-cols-1 gap-7 lg:grid-cols-12 lg:gap-8 ${sentencePane ? "" : "items-start"}`}>
        <div className="flex min-w-0 flex-col lg:col-span-7 xl:col-span-8">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${track}-${index}`}
              className="flex min-h-0 flex-1 flex-col"
              initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.14 } }}
              transition={{ duration: reduceMotion ? 0 : 0.2, ease: "easeOut" }}
            >
              {meta[index].node}
            </motion.div>
          </AnimatePresence>
        </div>

        <div className="space-y-5 lg:col-span-5 xl:col-span-4">
          <StudioPaneCard
            icon={ActiveIcon}
            accentClass={accentClass}
            title={activeCopy?.title}
            lede={activeCopy?.lede}
            bullets={activeCopy?.bullets}
          />
          {sentencePane && (
            <StudioPaneCard
              icon={Brain}
              accentClass={accentClass}
              title={sentencePane.title}
              lede={sentencePane.lede}
              bullets={sentencePane.bullets}
            />
          )}
        </div>
      </div>
    </div>
  );
}

function PreviewSwitcher({
  items,
  ariaLabel,
}: {
  items: Array<{ label: string; node: React.ReactNode }>;
  ariaLabel: string;
}) {
  const reduceMotion = useReducedMotion();
  const [index, setIndex] = useState(0);
  const current = items[Math.min(index, items.length - 1)];

  return (
    <div>
      <div className="flex flex-wrap gap-2" role="group" aria-label={ariaLabel}>
        {items.map((item, i) => (
          <button
            key={item.label}
            type="button"
            aria-pressed={i === index}
            onClick={() => setIndex(i)}
            className={`lp-focus min-h-11 cursor-pointer rounded-xl border-2 px-3 py-2 text-xs font-bold transition-colors ${
              i === index
                ? "border-[var(--lp-stroke)] bg-[var(--lp-cta)] text-white"
                : "border-[var(--lp-rule)] bg-[var(--lp-surface)] text-[var(--lp-ink-soft)] hover:border-[var(--lp-stroke)] hover:text-[var(--lp-ink)]"
            }`}
          >
            {item.label}
          </button>
        ))}
      </div>
      <div className="mt-4">
        <AnimatePresence mode="wait" initial={false}>
          <motion.div
            key={index}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0, transition: { duration: reduceMotion ? 0 : 0.12 } }}
            transition={{ duration: reduceMotion ? 0 : 0.18 }}
          >
            {current.node}
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}

const FAQ_INITIAL_IDS = [1, 13, 5, 7, 12, 10] as const;

export function LandingPage() {
  const { t, i18n } = useTranslation();
  const { language, update } = useSettingStore();
  const { resolvedTheme, setTheme } = useTheme();
  const reduceMotion = useReducedMotion();
  const [loading, setLoading] = useState(false);
  const [heroMode, setHeroMode] = useState("reading");
  const [heroView, setHeroView] = useState<"capture" | "result">("result");
  const [faqExpanded, setFaqExpanded] = useState(false);

  const manualUrl = i18n.language === "zh-HK" ? "/docs/user-manual-zh-hk.html" : "/docs/user-manual-en.html";

  const handleSignIn = async () => {
    setLoading(true);
    try {
      await signIn("google");
    } finally {
      setLoading(false);
    }
  };

  const handleLocaleChange = (locale: string) => {
    update({ language: locale });
    localStorage.setItem("language", locale);
    const resolvedLanguage = resolveLanguagePreference(locale);
    i18n.changeLanguage(resolvedLanguage);
    document.documentElement.setAttribute("lang", resolvedLanguage);
  };

  const handleThemeToggle = () => {
    const nextTheme = resolvedTheme === "dark" ? "light" : "dark";
    setTheme(nextTheme);
    update({ theme: nextTheme });
  };

  const faqIds = faqExpanded
    ? Array.from({ length: 14 }, (_, i) => i + 1)
    : [...FAQ_INITIAL_IDS];

  const heroProof = asArray<string>(t("landing.v2.hero.proof", { returnObjects: true }));
  const ribbonItems = [
    { icon: Camera, label: asArray<string>(t("landing.v2.ribbon", { returnObjects: true }))[0] },
    { icon: Languages, label: asArray<string>(t("landing.v2.ribbon", { returnObjects: true }))[1] },
    { icon: GraduationCap, label: asArray<string>(t("landing.v2.ribbon", { returnObjects: true }))[2] },
    { icon: Gamepad2, label: asArray<string>(t("landing.v2.ribbon", { returnObjects: true }))[3] },
    { icon: Trophy, label: asArray<string>(t("landing.v2.ribbon", { returnObjects: true }))[4] },
  ];
  const loopSteps = asArray<{ title: string; desc: string; tags: string[] }>(
    t("landing.v2.loop.steps", { returnObjects: true }),
  );
  const classroomBullets = asArray<string>(t("landing.classrooms.bullets", { returnObjects: true }));
  const wordChecklist = asArray<string>(t("landing.v2.classrooms.wordChecklist", { returnObjects: true }));
  const stepStyles = [
    { bg: "bg-[var(--lp-lime)]", icon: Camera },
    { bg: "bg-[var(--lp-yellow)]", icon: Bot },
    { bg: "bg-[var(--lp-coral)]", icon: Target },
  ];

  const heroTabClass =
    "lp-focus min-h-11 cursor-pointer rounded-xl border-2 border-transparent px-4 py-2.5 text-sm font-bold text-white shadow-none hover:bg-white/10 data-[state=active]:border-[#15213b] data-[state=active]:bg-[var(--lp-lime)] data-[state=active]:text-[#15213b] data-[state=active]:shadow-[3px_3px_0_0_#15213b]";

  return (
    <div className="min-h-screen overflow-x-clip bg-[var(--lp-paper)] font-sans text-[var(--lp-ink)] selection:bg-[var(--lp-lime)] selection:text-[#15213b]">
      <a
        href="#landing-main"
        className="sr-only focus:not-sr-only focus:fixed focus:left-4 focus:top-4 focus:z-[100] focus:rounded-xl focus:border-2 focus:border-[#15213b] focus:bg-[var(--lp-lime)] focus:px-4 focus:py-3 focus:text-sm focus:font-bold focus:text-[#15213b]"
      >
        {t("landing.v2.skipToContent")}
      </a>

      {/* ── Top bar ── */}
      <header className="sticky top-0 z-40 border-b-2 border-[var(--lp-stroke)] bg-[var(--lp-paper)]">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
          <a href="#top" className="lp-focus flex min-h-11 shrink-0 items-center gap-2.5 rounded-xl font-display text-base font-bold tracking-tight sm:text-xl">
            <span className="flex h-10 w-10 items-center justify-center overflow-hidden rounded-xl border-2 border-[var(--lp-stroke)] bg-white shadow-[2px_2px_0_0_var(--lp-shadow)]">
              <Image src="/logo.png" alt="" width={34} height={34} priority />
            </span>
            <span className="whitespace-nowrap">
              Mr.<span className="text-xl sm:text-2xl">🆖</span>{" "}
              <span className="hidden min-[380px]:inline text-[var(--lp-ink-soft)]">ProReader</span>
            </span>
          </a>

          <nav className="hidden items-center gap-1 lg:flex" aria-label={t("landing.v2.nav.label")}>
            <a href="#workbench" className="lp-focus flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[var(--lp-ink-soft)] transition-colors hover:bg-[var(--lp-paper-2)] hover:text-[var(--lp-ink)]">
              {t("landing.v2.nav.workbench")}
            </a>
            <a href="#playground" className="lp-focus flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[var(--lp-ink-soft)] transition-colors hover:bg-[var(--lp-paper-2)] hover:text-[var(--lp-ink)]">
              {t("landing.v2.nav.playground")}
            </a>
            <a href="#classrooms" className="lp-focus flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[var(--lp-ink-soft)] transition-colors hover:bg-[var(--lp-paper-2)] hover:text-[var(--lp-ink)]">
              {t("landing.v2.nav.classrooms")}
            </a>
            <a href="#faq" className="lp-focus flex min-h-11 items-center rounded-lg px-3 text-sm font-semibold text-[var(--lp-ink-soft)] transition-colors hover:bg-[var(--lp-paper-2)] hover:text-[var(--lp-ink)]">
              {t("landing.v2.nav.faq")}
            </a>
          </nav>

          <div className="flex items-center gap-1.5 sm:gap-2">
            <a
              href={manualUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="lp-focus hidden min-h-11 items-center gap-1.5 rounded-lg px-3 text-sm font-semibold text-[var(--lp-ink-soft)] transition-colors hover:bg-[var(--lp-paper-2)] hover:text-[var(--lp-ink)] xl:inline-flex"
            >
              <BookOpen className="h-4 w-4" aria-hidden="true" />
              {t("userManual")}
            </a>
            <button
              type="button"
              onClick={handleThemeToggle}
              aria-label={resolvedTheme === "dark" ? t("landing.v2.theme.toLight") : t("landing.v2.theme.toDark")}
              title={resolvedTheme === "dark" ? t("landing.v2.theme.toLight") : t("landing.v2.theme.toDark")}
              className="lp-focus hidden h-11 w-11 cursor-pointer items-center justify-center rounded-xl text-[var(--lp-ink)] transition-colors hover:bg-[var(--lp-paper-2)] sm:inline-flex"
            >
              {resolvedTheme === "dark" ? <Sun className="h-5 w-5" aria-hidden="true" /> : <Moon className="h-5 w-5" aria-hidden="true" />}
            </button>
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="lp-focus h-11 w-11 rounded-xl text-[var(--lp-ink)] hover:bg-[var(--lp-paper-2)]">
                  <Globe className="h-5 w-5" aria-hidden="true" />
                  <span className="sr-only">{t("settings.language")}</span>
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                {Object.entries(locales).map(([code, name]) => (
                  <DropdownMenuItem
                    key={code}
                    onClick={() => handleLocaleChange(code)}
                    className="flex cursor-pointer items-center justify-between gap-4"
                  >
                    <span>{name}</span>
                    {(language === code || (language === "system" && i18n.language === code)) && (
                      <Check className="h-4 w-4 text-[var(--lp-accent)]" />
                    )}
                  </DropdownMenuItem>
                ))}
              </DropdownMenuContent>
            </DropdownMenu>
            <button
              type="button"
              onClick={handleSignIn}
              disabled={loading}
              className="lp-press inline-flex min-h-11 cursor-pointer items-center justify-center rounded-xl bg-[var(--lp-cta)] px-3.5 py-2 text-xs font-bold text-white hover:bg-[var(--lp-cta-hover)] disabled:cursor-not-allowed disabled:opacity-70 sm:px-4 sm:text-sm"
            >
              {t("landing.v2.nav.signIn")}
            </button>
          </div>
        </div>
      </header>

      <main id="landing-main">
        {/* ── Hero: Tactile Ink & Play workbench ── */}
        <section id="top" className="lp-grid-bg relative overflow-hidden border-b-2 border-[var(--lp-stroke)]">
          <div className="mx-auto grid max-w-6xl grid-cols-1 items-center gap-12 px-4 py-12 sm:px-6 sm:py-16 lg:grid-cols-[0.9fr_1.1fr] lg:gap-10 lg:py-20">
            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 16 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.45, ease: "easeOut" }}
            >
              <div className="inline-flex max-w-full items-center gap-2 rounded-full border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-3.5 py-2 text-xs font-bold text-[var(--lp-ink)] shadow-[3px_3px_0_0_var(--lp-shadow)] sm:text-sm">
                <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[var(--lp-lime)] text-[#15213b]">
                  <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                </span>
                <span>{t("landing.v2.hero.badge")}</span>
              </div>

              <h1 className="mt-7 text-balance font-display text-[2.75rem] font-bold leading-[1.02] tracking-tight sm:text-6xl xl:text-[4.5rem]">
                <span className="block">{t("landing.v2.hero.title")}</span>
                <span className="mt-3 inline-block rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-lime)] px-3.5 py-1 text-[#15213b] shadow-[5px_5px_0_0_var(--lp-shadow)] sm:-rotate-1 sm:px-4">
                  {t("landing.v2.hero.titleHighlight")}
                </span>
              </h1>

              <p className="mt-7 max-w-lg text-base leading-relaxed text-[var(--lp-ink-soft)] sm:text-lg">
                {t("landing.v2.hero.description")}
              </p>

              <div className="mt-9 flex flex-col gap-3.5 min-[420px]:flex-row min-[420px]:flex-wrap">
                <button
                  type="button"
                  onClick={handleSignIn}
                  disabled={loading}
                  className="lp-press group inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[var(--lp-cta)] px-6 py-3.5 text-base font-bold text-white hover:bg-[var(--lp-cta-hover)] disabled:cursor-not-allowed disabled:opacity-70"
                >
                  {loading ? <SpinnerIcon /> : <GoogleIcon />}
                  <span>{t("header.auth.signIn")}</span>
                  <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" aria-hidden="true" />
                </button>
                <a
                  href="#workbench"
                  className="lp-press inline-flex min-h-[54px] items-center justify-center gap-2 rounded-2xl bg-[var(--lp-surface)] px-5 py-3.5 text-base font-bold text-[var(--lp-ink)] hover:bg-[var(--lp-paper-2)]"
                >
                  {t("landing.v2.hero.secondaryCta")}
                  <ArrowDown className="h-4 w-4" aria-hidden="true" />
                </a>
              </div>

              <ul className="mt-8 flex flex-wrap gap-x-5 gap-y-3">
                {heroProof.map((item) => (
                  <li key={item} className="flex items-center gap-1.5 text-xs font-bold text-[var(--lp-ink)] sm:text-sm">
                    <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--lp-accent)]" aria-hidden="true" />
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </motion.div>

            <motion.div
              initial={reduceMotion ? false : { opacity: 0, y: 22 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: reduceMotion ? 0 : 0.5, delay: reduceMotion ? 0 : 0.12, ease: "easeOut" }}
              className="min-w-0"
            >
              <div className="rounded-[28px] border-2 border-[var(--lp-stroke)] bg-[var(--lp-cta)] p-3 shadow-[8px_8px_0_0_var(--lp-shadow)] sm:p-5">
                <Tabs
                  value={heroMode}
                  onValueChange={(value) => {
                    setHeroMode(value);
                    setHeroView("result");
                  }}
                >
                  <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                    <TabsList className="grid h-auto w-full grid-cols-2 gap-2 rounded-none bg-transparent p-0 sm:flex sm:w-auto sm:flex-wrap">
                      <TabsTrigger value="reading" className={heroTabClass}>
                        <BookOpen className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t("landing.v2.hero.readingTab")}
                      </TabsTrigger>
                      <TabsTrigger value="writing" className={heroTabClass}>
                        <PenLine className="mr-2 h-4 w-4" aria-hidden="true" />
                        {t("landing.v2.hero.writingTab")}
                      </TabsTrigger>
                    </TabsList>
                    <button
                      type="button"
                      onClick={() => setHeroView((v) => (v === "result" ? "capture" : "result"))}
                      className="lp-focus inline-flex min-h-11 w-fit cursor-pointer items-center gap-2 rounded-xl border-2 border-[#15213b] bg-[var(--lp-yellow)] px-3 py-2 text-xs font-bold text-[#15213b] shadow-[3px_3px_0_0_#15213b] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none"
                    >
                      {heroView === "result" ? <Camera className="h-4 w-4" aria-hidden="true" /> : <Sparkles className="h-4 w-4" aria-hidden="true" />}
                      {heroView === "result" ? t("landing.v2.hero.replayCapture") : t("landing.v2.hero.showResult")}
                    </button>
                  </div>

                  <TabsContent value="reading" className="mt-4 focus-visible:outline-none">
                    <CaptureComprehendMockup
                      mode="reading"
                      view={heroView}
                      label={t("landing.v2.hero.readingStageLabel")}
                    />
                  </TabsContent>
                  <TabsContent value="writing" className="mt-4 focus-visible:outline-none">
                    <CaptureComprehendMockup
                      mode="writing"
                      view={heroView}
                      label={t("landing.v2.hero.writingStageLabel")}
                    />
                  </TabsContent>
                </Tabs>

                <p className="mt-4 px-1 text-xs font-semibold leading-relaxed text-white sm:text-sm">
                  {t("landing.v2.hero.stageHint")}
                </p>
              </div>

              <div className="mt-5 grid gap-3 sm:grid-cols-2">
                <div className="flex items-center gap-3 rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-lime)] px-4 py-3 text-sm font-bold text-[#15213b] shadow-[4px_4px_0_0_var(--lp-shadow)] sm:-rotate-1">
                  <Zap className="h-5 w-5 shrink-0" aria-hidden="true" />
                  <span>{t("landing.v2.hero.stickerTop")}</span>
                </div>
                <div className="flex items-center gap-3 rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-4 py-3 text-sm font-bold text-[var(--lp-ink)] shadow-[4px_4px_0_0_var(--lp-shadow)] sm:rotate-1">
                  <Languages className="h-5 w-5 shrink-0 text-[var(--lp-accent)]" aria-hidden="true" />
                  <span>{t("landing.v2.hero.stickerBottom")}</span>
                </div>
              </div>
            </motion.div>
          </div>
        </section>

        {/* ── Static capability ribbon (no auto-scroll) ── */}
        <div className="border-b-2 border-[var(--lp-stroke)] bg-[var(--lp-lime)] text-[#15213b]">
          <ul className="mx-auto flex max-w-6xl flex-wrap items-center justify-center gap-x-7 gap-y-3 px-4 py-4 sm:px-6 lg:justify-between">
            {ribbonItems.map((item, index) => {
              const Icon = item.icon;
              return (
                <li key={index} className="flex items-center gap-2 text-xs font-bold sm:text-sm">
                  <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                  <span>{item.label}</span>
                </li>
              );
            })}
          </ul>
        </div>

        {/* ── Interactive reading / writing studio ── */}
        <section id="workbench" className="scroll-mt-24 bg-[var(--lp-paper)] px-4 py-20 sm:px-6 sm:py-28">
          <div className="mx-auto max-w-6xl">
            <div className="grid items-end gap-5 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-3.5 py-1.5 text-xs font-bold text-[var(--lp-ink)] shadow-[3px_3px_0_0_var(--lp-shadow)]">
                  <BookOpen className="h-4 w-4 text-[var(--lp-accent)]" aria-hidden="true" />
                  {t("landing.v2.workbench.badge")}
                </span>
                <h2 className="mt-5 text-balance font-display text-3xl font-bold leading-[1.06] tracking-tight sm:text-5xl">
                  {t("landing.v2.workbench.title")}
                </h2>
              </div>
              <p className="max-w-xl text-base leading-relaxed text-[var(--lp-ink-soft)] sm:text-lg lg:justify-self-end">
                {t("landing.v2.workbench.intro")}
              </p>
            </div>

            <Tabs defaultValue="reading" className="mt-10 overflow-hidden rounded-[28px] border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] shadow-[8px_8px_0_0_var(--lp-shadow)]">
              <div className="border-b-2 border-[var(--lp-stroke)] bg-[var(--lp-paper-2)] p-4 sm:p-5">
                <TabsList className="grid h-auto w-full grid-cols-2 justify-start gap-2.5 rounded-none bg-transparent p-0 sm:flex sm:w-auto sm:flex-wrap sm:gap-3">
                  <TabsTrigger
                    value="reading"
                    className="lp-focus min-h-12 w-full cursor-pointer whitespace-nowrap rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-3 py-3 text-sm font-bold text-[var(--lp-ink)] shadow-none data-[state=active]:bg-[var(--lp-cta)] data-[state=active]:text-white data-[state=active]:shadow-[4px_4px_0_0_var(--lp-shadow)] sm:w-auto sm:px-5 sm:text-base"
                  >
                    <BookOpen className="mr-2 h-5 w-5" aria-hidden="true" />
                    {t("landing.v2.workbench.reading.tab")}
                  </TabsTrigger>
                  <TabsTrigger
                    value="writing"
                    className="lp-focus min-h-12 w-full cursor-pointer whitespace-nowrap rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-3 py-3 text-sm font-bold text-[var(--lp-ink)] shadow-none data-[state=active]:bg-[var(--lp-cta)] data-[state=active]:text-white data-[state=active]:shadow-[4px_4px_0_0_var(--lp-shadow)] sm:w-auto sm:px-5 sm:text-base"
                  >
                    <PenLine className="mr-2 h-5 w-5" aria-hidden="true" />
                    {t("landing.v2.workbench.writing.tab")}
                  </TabsTrigger>
                </TabsList>
              </div>
              <TabsContent value="reading" className="mt-0 focus-visible:outline-none">
                <StudioPanel track="reading" />
              </TabsContent>
              <TabsContent value="writing" className="mt-0 focus-visible:outline-none">
                <StudioPanel track="writing" />
              </TabsContent>
            </Tabs>
          </div>
        </section>

        {/* ── Three-step learning loop ── */}
        <section className="border-y-2 border-[var(--lp-stroke)] bg-[var(--lp-band)] text-[var(--lp-band-ink)]">
          <div className="mx-auto max-w-6xl px-4 py-16 sm:px-6 sm:py-24">
            <div className="grid items-end gap-6 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
              <h2 className="text-balance font-display text-3xl font-bold leading-[1.06] tracking-tight sm:text-5xl">
                {t("landing.v2.loop.title")}
              </h2>
              <p className="max-w-xl text-base leading-relaxed text-[var(--lp-band-soft)] sm:text-lg lg:justify-self-end">
                {t("landing.v2.loop.intro")}
              </p>
            </div>

            <ol className="mt-12 grid gap-7 lg:grid-cols-3 lg:gap-6">
              {loopSteps.slice(0, 3).map((step, index) => {
                const style = stepStyles[index];
                const StepIcon = style.icon;
                return (
                  <li
                    key={step.title}
                    className="rounded-3xl border-2 border-[#15213b] bg-[var(--lp-band-card)] p-6 text-[var(--lp-band-card-ink)] shadow-[7px_7px_0_0_var(--lp-board-shadow)] sm:p-7"
                  >
                    <div className="flex items-center justify-between">
                      <span className={`flex h-12 min-w-12 items-center justify-center rounded-xl border-2 border-[#15213b] px-3 font-display text-xl font-bold text-[#15213b] ${style.bg}`}>
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <StepIcon className="h-7 w-7 text-[var(--lp-band-card-ink)]" aria-hidden="true" />
                    </div>
                    <h3 className="mt-6 font-display text-2xl font-bold leading-tight sm:text-3xl">
                      {step.title}
                    </h3>
                    <p className="mt-3 text-base leading-relaxed text-[var(--lp-band-card-soft)]">
                      {step.desc}
                    </p>
                    <ul className="mt-6 flex flex-wrap gap-2">
                      {asArray<string>(step.tags).map((tag) => (
                        <li key={tag} className="rounded-lg border-2 border-[var(--lp-rule)] bg-[var(--lp-paper)] px-2.5 py-1 text-xs font-bold">
                          {tag}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* ── Playground, vocabulary & all 28 canonical features ── */}
        <FeaturesShowcase />

        {/* ── For classrooms & teachers ── */}
        <section id="classrooms" className="scroll-mt-24 border-y-2 border-[var(--lp-stroke)] bg-[var(--lp-band)] text-[var(--lp-band-ink)]">
          <div className="mx-auto max-w-6xl px-4 py-20 sm:px-6 sm:py-28">
            <div className="grid items-end gap-8 lg:grid-cols-[1.15fr_1fr] lg:gap-12">
              <div>
                <span className="inline-flex items-center gap-2 rounded-full border-2 border-[#c8f560] bg-[var(--lp-lime)] px-3.5 py-1.5 text-xs font-bold text-[#15213b] shadow-[3px_3px_0_0_#050b16]">
                  <School className="h-4 w-4" aria-hidden="true" />
                  {t("landing.v2.classrooms.badge")}
                </span>
                <h2 className="mt-5 text-balance font-display text-3xl font-bold leading-[1.06] tracking-tight sm:text-5xl">
                  {t("landing.classrooms.title")}
                </h2>
              </div>
              <div>
                <p className="text-base leading-relaxed text-[var(--lp-band-soft)] sm:text-lg">
                  {t("landing.classrooms.intro")}
                </p>
                <ul className="mt-5 grid gap-2.5 sm:grid-cols-2">
                  {classroomBullets.map((bullet) => (
                    <li key={bullet} className="flex items-start gap-2 text-xs font-medium text-[var(--lp-band-ink)] sm:text-sm">
                      <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lp-lime)]" aria-hidden="true" />
                      <span>{bullet}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="mt-12 rounded-[32px] border-2 border-[#15213b] bg-[var(--lp-paper)] p-4 text-[var(--lp-ink)] shadow-[8px_8px_0_0_var(--lp-board-shadow)] sm:p-6 lg:p-8">
              {/* ── Word export hero: every teaching material downloads as .docx ── */}
              <div className="overflow-hidden rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] p-4 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-5 lg:p-6">
                <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] lg:gap-8">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-3">
                      <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-lime)] text-[#15213b]">
                        <FileDown className="h-5 w-5" aria-hidden="true" />
                      </span>
                      <span className="inline-flex items-center gap-1.5 rounded-full border-2 border-[#15213b] bg-[var(--lp-yellow)] px-2.5 py-1 text-[10px] font-bold uppercase tracking-widest text-[#15213b]">
                        <FileText className="h-3 w-3" aria-hidden="true" />
                        {t("landing.v2.classrooms.wordBadge")}
                      </span>
                    </div>
                    <h3 className="mt-4 text-balance font-display text-xl font-bold leading-tight tracking-tight sm:text-2xl">
                      {t("landing.v2.classrooms.wordTitle")}
                    </h3>
                    <p className="mt-2.5 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                      {t("landing.v2.classrooms.wordLede")}
                    </p>
                    <ul className="mt-4 space-y-2">
                      {wordChecklist.map((item) => (
                        <li
                          key={item}
                          className="flex items-start gap-2 text-xs font-medium leading-snug text-[var(--lp-ink)] sm:text-sm"
                        >
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lp-accent)]" aria-hidden="true" />
                          <span>{item}</span>
                        </li>
                      ))}
                    </ul>
                    <p className="mt-4 flex items-start gap-2 text-xs font-semibold leading-snug text-[var(--lp-ink-soft)]">
                      <FileDown className="mt-0.5 h-4 w-4 shrink-0 text-[var(--lp-accent)]" aria-hidden="true" />
                      {t("landing.v2.classrooms.wordFootnote")}
                    </p>
                  </div>
                  <div className="min-w-0">
                    <PreviewSwitcher
                      ariaLabel={t("landing.v2.classrooms.wordLabel")}
                      items={[
                        { label: t("landing.v2.classrooms.wordReportTab"), node: <LanguageCheckClassReportMockup /> },
                        { label: t("landing.v2.classrooms.wordWorksheetTab"), node: <LanguageCheckFollowUpMockup /> },
                        { label: t("landing.v2.classrooms.wordHandoutTab"), node: <LanguageCheckPriorityHandoutMockup /> },
                      ]}
                    />
                  </div>
                </div>
              </div>

              <div className="mt-6 grid items-start gap-6 lg:grid-cols-2">
                <div className="min-w-0 rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] p-4 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-5">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-lime)] text-[#15213b]">
                      <ClipboardList className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-xl font-bold sm:text-2xl">
                      {t("landing.classrooms.assignments.title")}
                    </h3>
                  </div>
                  <p className="mb-5 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.classrooms.assignmentsCaption")}
                  </p>
                  <PreviewSwitcher
                    ariaLabel={t("landing.v2.classrooms.assignmentsLabel")}
                    items={[
                      { label: t("landing.v2.classrooms.listTab"), node: <AssignmentsListMockup /> },
                      { label: t("landing.v2.classrooms.detailTab"), node: <AssignmentDetailMockup /> },
                    ]}
                  />
                </div>

                <div className="min-w-0 rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] p-4 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-5">
                  <div className="mb-4 flex items-center gap-3">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-yellow)] text-[#15213b]">
                      <BarChart3 className="h-5 w-5" aria-hidden="true" />
                    </span>
                    <h3 className="font-display text-xl font-bold sm:text-2xl">
                      {t("landing.classrooms.insights.title")}
                    </h3>
                  </div>
                  <p className="mb-5 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.classrooms.insightsCaption")}
                  </p>
                  <PreviewSwitcher
                    ariaLabel={t("landing.v2.classrooms.insightsLabel")}
                    items={[
                      { label: t("landing.v2.classrooms.activityTab"), node: <TeacherDashboardActivityMockup /> },
                      { label: t("landing.v2.classrooms.scoresTab"), node: <TeacherDashboardQuizScoresMockup /> },
                    ]}
                  />
                </div>
              </div>
            </div>

            <div className="mt-9 flex flex-wrap items-center justify-center gap-4 sm:justify-start">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={loading}
                className="lp-focus inline-flex min-h-[52px] cursor-pointer items-center gap-3 rounded-2xl border-2 border-[#c8f560] bg-[var(--lp-lime)] px-6 py-3 text-sm font-bold text-[#15213b] shadow-[4px_4px_0_0_#050b16] transition-transform active:translate-x-[2px] active:translate-y-[2px] active:shadow-none disabled:opacity-70 sm:text-base"
              >
                {loading ? <SpinnerIcon /> : <School className="h-5 w-5" aria-hidden="true" />}
                {t("landing.v2.classrooms.cta")}
              </button>
              <a
                href={manualUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="lp-focus inline-flex min-h-11 items-center rounded-lg px-3 text-sm font-bold text-[var(--lp-band-ink)] underline decoration-[var(--lp-lime)] decoration-2 underline-offset-4 hover:decoration-4"
              >
                {t("userManual")}
              </a>
            </div>
          </div>
        </section>

        {/* ── Concise bilingual FAQ ── */}
        <section id="faq" className="scroll-mt-24 bg-[var(--lp-paper)] px-4 py-20 sm:px-6 sm:py-28">
          <div className="mx-auto max-w-4xl">
            <div className="flex flex-wrap items-end justify-between gap-5">
              <div className="max-w-xl">
                <h2 className="text-balance font-display text-3xl font-bold leading-tight tracking-tight sm:text-5xl">
                  {t("header.about.faqs.title")}
                </h2>
                <p className="mt-4 text-base leading-relaxed text-[var(--lp-ink-soft)] sm:text-lg">
                  {t("landing.v2.faq.intro")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setFaqExpanded((value) => !value)}
                aria-expanded={faqExpanded}
                className="lp-press inline-flex min-h-11 cursor-pointer items-center gap-2 rounded-xl bg-[var(--lp-surface)] px-4 py-2.5 text-sm font-bold text-[var(--lp-ink)] hover:bg-[var(--lp-paper-2)]"
              >
                {faqExpanded ? <Minus className="h-4 w-4" aria-hidden="true" /> : <Plus className="h-4 w-4" aria-hidden="true" />}
                {faqExpanded ? t("landing.faq.fewer") : t("landing.faq.more")}
              </button>
            </div>

            <Accordion type="single" collapsible className="mt-9 space-y-3">
              {faqIds.map((n) => (
                <div key={n} className="overflow-hidden rounded-2xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)]">
                  <AccordionItem value={`faq-${n}`} className="border-b-0">
                    <AccordionTrigger className="min-h-14 cursor-pointer px-5 py-4 text-left text-sm font-bold text-[var(--lp-ink)] hover:bg-[var(--lp-paper-2)] hover:no-underline data-[state=open]:bg-[var(--lp-paper-2)] sm:px-6 sm:text-base [&>svg]:text-[var(--lp-accent)]">
                      {t(`header.about.faqs.q${n}.q`)}
                    </AccordionTrigger>
                    <AccordionContent className="px-5 pb-5 pt-1 sm:px-6">
                      <div
                        className="prose prose-sm dark:prose-invert max-w-none leading-relaxed text-[var(--lp-ink-soft)] [&_a]:text-[var(--lp-accent)] [&_strong]:text-[var(--lp-ink)] [&_table]:text-xs [&_td]:align-top [&_th]:text-left"
                        dangerouslySetInnerHTML={{ __html: t(`header.about.faqs.q${n}.a`) }}
                      />
                    </AccordionContent>
                  </AccordionItem>
                </div>
              ))}
            </Accordion>
          </div>
        </section>

        {/* ── Final CTA ── */}
        <section className="bg-[var(--lp-paper)] px-4 pb-20 pt-2 sm:px-6 sm:pb-24">
          <div className="mx-auto grid max-w-5xl items-center gap-8 rounded-[32px] border-2 border-[var(--lp-stroke)] bg-[var(--lp-lime)] p-7 text-[#15213b] shadow-[8px_8px_0_0_var(--lp-shadow)] sm:p-12 lg:grid-cols-[1.35fr_auto]">
            <div>
              <h2 className="text-balance font-display text-3xl font-bold leading-[1.05] tracking-tight sm:text-5xl">
                {t("landing.v2.finalCta.title")}
              </h2>
              <p className="mt-4 max-w-xl text-base font-medium leading-relaxed text-[#15213b] sm:text-lg">
                {t("landing.v2.finalCta.description")}
              </p>
            </div>
            <div className="flex flex-col items-start gap-4 lg:items-end">
              <button
                type="button"
                onClick={handleSignIn}
                disabled={loading}
                className="lp-press inline-flex min-h-[54px] cursor-pointer items-center justify-center gap-3 rounded-2xl bg-[var(--lp-cta)] px-6 py-3.5 text-base font-bold text-white hover:bg-[var(--lp-cta-hover)] disabled:cursor-not-allowed disabled:opacity-70"
              >
                {loading ? <SpinnerIcon /> : <GoogleIcon />}
                <span>{t("header.auth.signIn")}</span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>
              <a
                href={manualUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="lp-focus inline-flex min-h-11 items-center gap-2 rounded-lg px-2 text-sm font-bold text-[#15213b] underline decoration-2 underline-offset-4"
              >
                <BookOpen className="h-4 w-4" aria-hidden="true" />
                {t("userManual")}
              </a>
            </div>
          </div>
        </section>
      </main>

      <Footer />
    </div>
  );
}
