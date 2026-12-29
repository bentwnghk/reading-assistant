"use client";

import { useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Award,
  BarChart3,
  BookMarked,
  BookOpen,
  Brain,
  CalendarDays,
  Camera,
  ClipboardCheck,
  ClipboardList,
  Compass,
  FileDown,
  FileText,
  Gamepad2,
  Gauge,
  GraduationCap,
  Highlighter,
  Image as ImageIcon,
  Layers,
  Library,
  ListPlus,
  Medal,
  Puzzle,
  MessageSquareText,
  PenLine,
  SlidersHorizontal,
  Sparkles,
  SpellCheck,
  Swords,
  Target,
  Trophy,
  Volume2,
  Wand2,
} from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { useTranslation } from "react-i18next";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ABOUT_FEATURES, type AboutFeatureKey } from "@/constants/aboutFeatures";
import {
  AchievementsMockup,
  CreateOwnListMockup,
  GrammarRouletteLiveMockup,
  GrammarErrorSurgeryLiveMockup,
  LeaderboardMockup,
  ReadingTestResultsMockup,
  SpellingBattleLobbyMockup,
  SpellingListenTypeMockup,
  SpellingSetupMockup,
  StudentDashboardChartsMockup,
  TargetedPracticeMockup,
  WordsTableMockup,
} from "./Mockups";

type ExplorerTab = "games" | "words" | "growth" | "all";

/* Vector companion to each canonical ABOUT_FEATURES entry. The card set and
   order always come from ABOUT_FEATURES; About dialog keeps its emoji set. */
const FEATURE_ICONS: Record<AboutFeatureKey, LucideIcon> = {
  ocr: Camera,
  aiTextGenerator: Sparkles,
  preReading: Compass,
  visual: Brain,
  visualization: ImageIcon,
  difficulty: Gauge,
  cefrHighlight: Highlighter,
  adaptation: SlidersHorizontal,
  tts: Volume2,
  tutor: Wand2,
  sentenceAnalysis: MessageSquareText,
  glossary: BookOpen,
  flashcard: Layers,
  spelling: SpellCheck,
  multiplayer: Swords,
  quiz: ClipboardCheck,
  test: FileText,
  grammar: BookMarked,
  grammarGames: Gamepad2,
  vocabularyPage: Library,
  ownWords: ListPlus,
  dailyWord: CalendarDays,
  assignments: ClipboardList,
  languageCheck: PenLine,
  classReport: BarChart3,
  achievements: Trophy,
  leaderboard: Award,
  wordExport: FileDown,
};

const FEATURE_TINTS = [
  "bg-[var(--lp-lime-soft)]",
  "bg-[var(--lp-yellow-soft)]",
  "bg-[var(--lp-paper-2)]",
  "bg-[var(--lp-coral-soft)]",
];

const tabTriggerClass =
  "lp-focus min-h-11 cursor-pointer rounded-xl border-2 border-transparent px-4 py-2.5 text-sm font-bold text-[var(--lp-ink-soft)] shadow-none transition-colors hover:bg-[var(--lp-surface)] hover:text-[var(--lp-ink)] data-[state=active]:border-[var(--lp-stroke)] data-[state=active]:bg-[var(--lp-lime)] data-[state=active]:text-[#15213b] data-[state=active]:shadow-[3px_3px_0_0_var(--lp-shadow)]";

function ViewButtons({
  items,
  index,
  onChange,
  label,
}: {
  items: Array<{ key: string; label: string }>;
  index: number;
  onChange: (index: number) => void;
  label: string;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {items.map((item, i) => (
        <button
          key={item.key}
          type="button"
          aria-pressed={i === index}
          onClick={() => onChange(i)}
          className={`lp-focus min-h-11 cursor-pointer rounded-xl border-2 px-3.5 py-2 text-xs font-bold transition-colors sm:text-sm ${
            i === index
              ? "border-[var(--lp-stroke)] bg-[var(--lp-cta)] text-white shadow-[3px_3px_0_0_var(--lp-shadow)]"
              : "border-[var(--lp-rule)] bg-[var(--lp-surface)] text-[var(--lp-ink-soft)] hover:border-[var(--lp-stroke)] hover:text-[var(--lp-ink)]"
          }`}
        >
          {item.label}
        </button>
      ))}
    </div>
  );
}

function TagList({ items }: { items: string[] }) {
  return (
    <ul className="mt-4 flex flex-wrap gap-1.5">
      {items.map((item) => (
        <li
          key={item}
          className="rounded-lg border border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-2.5 py-1 text-xs font-semibold text-[var(--lp-ink)]"
        >
          {item}
        </li>
      ))}
    </ul>
  );
}

export function FeaturesShowcase() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion();
  const [tab, setTab] = useState<ExplorerTab>("games");
  const [gameView, setGameView] = useState(0);
  const [wordView, setWordView] = useState(0);
  const [growthView, setGrowthView] = useState(0);

  const gameViews = [
    { key: "spelling", label: t("landing.v2.playground.panels.games.views.spelling"), node: <SpellingListenTypeMockup /> },
    { key: "roulette", label: t("landing.v2.playground.panels.games.views.roulette"), node: <GrammarRouletteLiveMockup /> },
    { key: "surgery", label: t("landing.v2.playground.panels.games.views.surgery"), node: <GrammarErrorSurgeryLiveMockup /> },
    { key: "battle", label: t("landing.v2.playground.panels.games.views.battle"), node: <SpellingBattleLobbyMockup /> },
  ];

  const wordViews = [
    { key: "bank", label: t("landing.v2.playground.panels.words.views.bank"), node: <WordsTableMockup /> },
    { key: "custom", label: t("landing.v2.playground.panels.words.views.custom"), node: <CreateOwnListMockup /> },
    { key: "setup", label: t("landing.v2.playground.panels.words.views.setup"), node: <SpellingSetupMockup /> },
  ];

  const growthViews = [
    { key: "test", label: t("landing.v2.playground.panels.growth.views.test"), node: <ReadingTestResultsMockup /> },
    { key: "targeted", label: t("landing.v2.playground.panels.growth.views.targeted"), node: <TargetedPracticeMockup /> },
    { key: "achievements", label: t("landing.v2.playground.panels.growth.views.achievements"), node: <AchievementsMockup /> },
    { key: "leaderboard", label: t("landing.v2.playground.panels.growth.views.leaderboard"), node: <LeaderboardMockup /> },
    { key: "journey", label: t("landing.v2.playground.panels.growth.views.journey"), node: <StudentDashboardChartsMockup /> },
  ];

  const srsDays: Array<number | string> = ["now", 1, 3, 7, 14, 30];
  const cardTransition = {
    duration: reduceMotion ? 0 : 0.2,
    ease: "easeOut" as const,
  };

  return (
    <section id="playground" className="scroll-mt-24 px-4 py-20 sm:px-6 sm:py-28">
      <div className="mx-auto max-w-6xl">
        <div className="grid items-end gap-5 lg:grid-cols-[1.2fr_1fr] lg:gap-12">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border-2 border-[var(--lp-stroke)] bg-[var(--lp-yellow)] px-3.5 py-1.5 text-xs font-bold text-[#15213b] shadow-[3px_3px_0_0_var(--lp-shadow)]">
              <Gamepad2 className="h-4 w-4" aria-hidden="true" />
              {t("landing.v2.playground.badge")}
            </span>
            <h2 className="mt-5 text-balance font-display text-3xl font-bold leading-[1.06] tracking-tight sm:text-5xl">
              {t("landing.v2.playground.title")}
            </h2>
          </div>
          <p className="max-w-xl text-base leading-relaxed text-[var(--lp-ink-soft)] sm:text-lg lg:justify-self-end">
            {t("landing.v2.playground.intro")}
          </p>
        </div>

        <Tabs
          value={tab}
          onValueChange={(value) => setTab(value as ExplorerTab)}
          className="mt-10"
        >
          <TabsList className="flex h-auto flex-wrap justify-start gap-2.5 rounded-none bg-transparent p-0">
            <TabsTrigger value="games" className={tabTriggerClass}>
              <Gamepad2 className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("landing.v2.playground.tabs.games")}
            </TabsTrigger>
            <TabsTrigger value="words" className={tabTriggerClass}>
              <BookOpen className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("landing.v2.playground.tabs.words")}
            </TabsTrigger>
            <TabsTrigger value="growth" className={tabTriggerClass}>
              <Target className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("landing.v2.playground.tabs.growth")}
            </TabsTrigger>
            <TabsTrigger value="all" className={tabTriggerClass}>
              <Sparkles className="mr-2 h-4 w-4" aria-hidden="true" />
              {t("landing.v2.playground.tabs.all", { count: ABOUT_FEATURES.length })}
            </TabsTrigger>
          </TabsList>

          {/* ── Games & grammar ── */}
          <TabsContent value="games" className="mt-7 focus-visible:outline-none">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-paper-2)] p-4 shadow-[6px_6px_0_0_var(--lp-shadow)] sm:p-6 lg:col-span-8 min-w-0">
                <ViewButtons
                  items={gameViews}
                  index={gameView}
                  onChange={setGameView}
                  label={t("landing.v2.playground.switcherLabel")}
                />
                <div className="mt-5 min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={gameViews[gameView].key}
                      initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={cardTransition}
                    >
                      {gameViews[gameView].node}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
                <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-lime-soft)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-lime)] text-[#15213b]">
                    <Puzzle className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold leading-tight sm:text-2xl">
                    {t("landing.v2.playground.panels.games.grammarTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.playground.panels.games.grammarDesc")}
                  </p>
                  <TagList items={t("landing.v2.playground.panels.games.grammarTags", { returnObjects: true }) as string[]} />
                </div>
                <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-yellow-soft)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-yellow)] text-[#15213b]">
                    <Swords className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold leading-tight sm:text-2xl">
                    {t("landing.v2.playground.panels.games.modesTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.playground.panels.games.modesDesc")}
                  </p>
                  <TagList items={t("landing.v2.playground.panels.games.modeTags", { returnObjects: true }) as string[]} />
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ── Vocabulary & memory ── */}
          <TabsContent value="words" className="mt-7 focus-visible:outline-none">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-paper-2)] p-4 shadow-[6px_6px_0_0_var(--lp-shadow)] sm:p-6 lg:col-span-8 min-w-0">
                <ViewButtons
                  items={wordViews}
                  index={wordView}
                  onChange={setWordView}
                  label={t("landing.v2.playground.switcherLabel")}
                />
                <div className="mt-5 min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={wordViews[wordView].key}
                      initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={cardTransition}
                    >
                      {wordViews[wordView].node}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
                <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-coral-soft)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-6">
                  <h3 className="font-display text-xl font-bold leading-tight sm:text-2xl">
                    {t("landing.v2.playground.panels.words.srsTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.playground.panels.words.srsDesc")}
                  </p>
                  <ol className="mt-5 grid grid-cols-6 gap-1.5" aria-label={t("landing.v2.playground.panels.words.srsTitle")}>
                    {srsDays.map((day) => (
                      <li
                        key={String(day)}
                        className="flex min-h-14 flex-col items-center justify-center rounded-lg border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-1 py-1.5 text-center"
                      >
                        <span className="font-display text-base font-bold leading-none">
                          {day === "now" ? t("landing.v2.playground.panels.words.nowLabel") : String(day)}
                        </span>
                        <span className="mt-1 text-[10px] font-medium text-[var(--lp-ink-soft)]">
                          {day === "now" ? t("landing.v2.playground.panels.words.boxLabel") : t("landing.v2.playground.panels.words.daysUnit")}
                        </span>
                      </li>
                    ))}
                  </ol>
                </div>
                <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-lime)] text-[#15213b]">
                    <GraduationCap className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold leading-tight sm:text-2xl">
                    {t("landing.v2.playground.panels.words.customTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.playground.panels.words.customDesc")}
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ── Exam skills & progress ── */}
          <TabsContent value="growth" className="mt-7 focus-visible:outline-none">
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
              <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-paper-2)] p-4 shadow-[6px_6px_0_0_var(--lp-shadow)] sm:p-6 lg:col-span-8 min-w-0">
                <ViewButtons
                  items={growthViews}
                  index={growthView}
                  onChange={setGrowthView}
                  label={t("landing.v2.playground.switcherLabel")}
                />
                <div className="mt-5 min-w-0">
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={growthViews[growthView].key}
                      initial={{ opacity: 0, y: reduceMotion ? 0 : 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0 }}
                      transition={cardTransition}
                    >
                      {growthViews[growthView].node}
                    </motion.div>
                  </AnimatePresence>
                </div>
              </div>
              <div className="grid min-w-0 grid-cols-1 gap-5 sm:grid-cols-2 lg:col-span-4 lg:grid-cols-1">
                <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-yellow-soft)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-yellow)] text-[#15213b]">
                    <Target className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold leading-tight sm:text-2xl">
                    {t("landing.v2.playground.panels.growth.skillsTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.playground.panels.growth.skillsDesc")}
                  </p>
                  <TagList items={t("landing.v2.playground.panels.growth.skillTags", { returnObjects: true }) as string[]} />
                </div>
                <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] p-5 shadow-[5px_5px_0_0_var(--lp-shadow)] sm:p-6">
                  <div className="flex h-11 w-11 items-center justify-center rounded-xl border-2 border-[#15213b] bg-[var(--lp-lime)] text-[#15213b]">
                    <Medal className="h-5 w-5" aria-hidden="true" />
                  </div>
                  <h3 className="mt-4 font-display text-xl font-bold leading-tight sm:text-2xl">
                    {t("landing.v2.playground.panels.growth.rewardTitle")}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[var(--lp-ink-soft)]">
                    {t("landing.v2.playground.panels.growth.rewardDesc")}
                  </p>
                </div>
              </div>
            </div>
          </TabsContent>

          {/* ── Canonical all-tools matrix — same source as About dialog ── */}
          <TabsContent value="all" forceMount className="mt-7 focus-visible:outline-none">
            <div className="rounded-3xl border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] p-5 shadow-[6px_6px_0_0_var(--lp-shadow)] sm:p-8">
              <div className="flex flex-wrap items-end justify-between gap-3 border-b-2 border-[var(--lp-rule)] pb-5">
                <h3 className="font-display text-2xl font-bold tracking-tight sm:text-3xl">
                  {t("landing.v2.playground.allTitle")}
                </h3>
                <p className="text-sm text-[var(--lp-ink-soft)]">
                  {t("landing.v2.playground.allDesc", { count: ABOUT_FEATURES.length })}
                </p>
              </div>
              <div className="mt-6 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                {ABOUT_FEATURES.map((feature, index) => {
                  const Icon = FEATURE_ICONS[feature.key];
                  return (
                    <div
                      key={feature.key}
                      title={t(`header.about.features.${feature.key}.desc`)}
                      className="rounded-2xl border-2 border-[var(--lp-rule)] bg-[var(--lp-paper)] p-4 transition-colors hover:border-[var(--lp-stroke)]"
                    >
                      <div className="flex items-center gap-2.5">
                        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border-2 border-[var(--lp-stroke)] ${FEATURE_TINTS[index % FEATURE_TINTS.length]} text-[var(--lp-ink)]`}>
                          <Icon className="h-4 w-4" aria-hidden="true" />
                        </span>
                        <h4 className="text-sm font-bold leading-snug text-[var(--lp-ink)]">
                          {t(`header.about.features.${feature.key}.title`)}
                        </h4>
                      </div>
                      <p className="mt-3 line-clamp-3 text-xs leading-relaxed text-[var(--lp-ink-soft)]">
                        {t(`header.about.features.${feature.key}.desc`)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>
          </TabsContent>
        </Tabs>

      </div>
    </section>
  );
}
