"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import dynamic from "next/dynamic";
import {
  Shuffle,
  Wrench,
  Stethoscope,
  CircleDot,
  Swords,
  Orbit,
  ArrowLeft,
  ChevronRight,
  Trophy,
  Star,
  Target,
  Gamepad2,
  LoaderCircle,
} from "lucide-react";
import { useReadingStore } from "@/store/reading";
import { cn } from "@/utils/style";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import GuideDialog from "@/components/Internal/GuideDialog";
import GrammarWordScramble from "./GrammarWordScramble";
import GrammarWorkshop from "./GrammarWorkshop";
import GrammarRoulette from "./GrammarRoulette";

// The three 3D games pull in Three.js — load them on demand so the hub (and
// the rest of the reading page) doesn't pay for the 3D engine until the
// student opens one.
const GameLoader = () => (
  <div className="flex flex-col items-center gap-3 py-12 text-muted-foreground">
    <LoaderCircle className="h-6 w-6 animate-spin text-primary" />
  </div>
);
const GrammarGalaxy = dynamic(() => import("./GrammarGalaxy"), { ssr: false, loading: GameLoader });
const GrammarDuel = dynamic(() => import("./GrammarDuel"), { ssr: false, loading: GameLoader });
const GrammarErrorSurgery = dynamic(() => import("./GrammarErrorSurgery"), { ssr: false, loading: GameLoader });

type ActiveGame = "scramble" | "workshop" | "surgery" | "roulette" | "duel" | "galaxy" | null;

const GAME_CONFIG = [
  {
    id: "roulette" as const,
    icon: CircleDot,
    color: "text-purple-500",
    cardBorder: "hover:border-purple-300 dark:hover:border-purple-700",
    iconBg: "bg-purple-100 dark:bg-purple-900/40",
    nameKey: "reading.grammar.games.roulette.name",
    nameZhKey: "reading.grammar.games.roulette.nameZh",
    descKey: "reading.grammar.games.roulette.description",
    scoreField: "grammarRouletteHighScore" as const,
    accuracyField: "grammarRouletteAccuracy" as const,
  },
  {
    id: "surgery" as const,
    icon: Stethoscope,
    color: "text-red-500",
    cardBorder: "hover:border-red-300 dark:hover:border-red-700",
    iconBg: "bg-red-100 dark:bg-red-900/40",
    nameKey: "reading.grammar.games.surgery.name",
    nameZhKey: "reading.grammar.games.surgery.nameZh",
    descKey: "reading.grammar.games.surgery.description",
    scoreField: "grammarSurgeryHighScore" as const,
    accuracyField: "grammarSurgeryAccuracy" as const,
    badge3d: "bg-gradient-to-r from-red-500 to-teal-500",
    // 3D featured-card treatment (same as Duel / Galaxy): a permanent tinted
    // border + a diagonal gradient in the game's palette (red theatre, teal hologram).
    cardBg: "border-red-400/50 bg-gradient-to-br from-red-500/10 via-rose-500/5 to-teal-400/10",
  },
  {
    id: "workshop" as const,
    icon: Wrench,
    color: "text-green-500",
    cardBorder: "hover:border-green-300 dark:hover:border-green-700",
    iconBg: "bg-green-100 dark:bg-green-900/40",
    nameKey: "reading.grammar.games.workshop.name",
    nameZhKey: "reading.grammar.games.workshop.nameZh",
    descKey: "reading.grammar.games.workshop.description",
    scoreField: "grammarWorkshopHighScore" as const,
    accuracyField: "grammarWorkshopAccuracy" as const,
  },
  {
    id: "duel" as const,
    icon: Swords,
    color: "text-orange-500",
    cardBorder: "hover:border-orange-300 dark:hover:border-orange-700",
    iconBg: "bg-orange-100 dark:bg-orange-900/40",
    nameKey: "reading.grammar.games.duel.name",
    nameZhKey: "reading.grammar.games.duel.nameZh",
    descKey: "reading.grammar.games.duel.description",
    scoreField: "grammarDuelHighScore" as const,
    accuracyField: "grammarDuelAccuracy" as const,
    badge3d: "bg-gradient-to-r from-orange-500 to-amber-500",
    // 3D featured-card treatment: a permanent tinted border + a diagonal
    // gradient in the game's own palette (fire, for the boss-battle arena).
    cardBg: "border-orange-400/50 bg-gradient-to-br from-orange-500/10 via-amber-500/5 to-red-400/10",
  },
  {
    id: "scramble" as const,
    icon: Shuffle,
    color: "text-blue-500",
    cardBorder: "hover:border-blue-300 dark:hover:border-blue-700",
    iconBg: "bg-blue-100 dark:bg-blue-900/40",
    nameKey: "reading.grammar.games.scramble.name",
    nameZhKey: "reading.grammar.games.scramble.nameZh",
    descKey: "reading.grammar.games.scramble.description",
    scoreField: "grammarScrambleHighScore" as const,
    accuracyField: "grammarScrambleAccuracy" as const,
  },
  {
    id: "galaxy" as const,
    icon: Orbit,
    color: "text-indigo-500",
    cardBorder: "hover:border-indigo-400 dark:hover:border-indigo-600",
    iconBg: "bg-indigo-100 dark:bg-indigo-900/40",
    nameKey: "reading.grammar.games.galaxy.name",
    nameZhKey: "reading.grammar.games.galaxy.nameZh",
    descKey: "reading.grammar.games.galaxy.description",
    scoreField: "grammarGalaxyHighScore" as const,
    accuracyField: "grammarGalaxyAccuracy" as const,
    badge3d: "bg-gradient-to-r from-indigo-500 to-fuchsia-500",
    cardBg: "border-indigo-400/50 bg-gradient-to-br from-indigo-500/10 via-fuchsia-500/5 to-cyan-400/10",
  },
] as const;

interface GrammarGamesProps {
  /** Called when a game sets activeTab back */
  onBack?: () => void;
}

export default function GrammarGames({ onBack: _onBack }: GrammarGamesProps) {
  const { t } = useTranslation();
  const [activeGame, setActiveGame] = useState<ActiveGame>(null);
  const store = useReadingStore();

  const handleBack = () => setActiveGame(null);

  if (activeGame === "scramble") return <GrammarWordScramble onBack={handleBack} />;
  if (activeGame === "workshop") return <GrammarWorkshop onBack={handleBack} />;
  if (activeGame === "surgery") return <GrammarErrorSurgery onBack={handleBack} />;
  if (activeGame === "roulette") return <GrammarRoulette onBack={handleBack} />;
  if (activeGame === "duel") return <GrammarDuel onBack={handleBack} />;
  if (activeGame === "galaxy") return <GrammarGalaxy onBack={handleBack} />;

  return (
    <div className="space-y-4">
      <div className="flex items-center gap-2 mb-1">
        <h3 className="font-semibold text-lg flex items-center gap-2">
          <Gamepad2 className="h-5 w-5 text-muted-foreground" />
          {t("reading.grammar.games.title")}
        </h3>
        <GuideDialog
          titleKey="reading.grammar.games.aboutTitle"
          introKey="reading.grammar.games.aboutDesc"
          itemsBaseKey="reading.grammar.games.help.items"
          items={[
            { key: "roulette", icon: CircleDot, bgClass: "bg-purple-100 dark:bg-purple-900/40", iconClass: "text-purple-500" },
            { key: "surgery", icon: Stethoscope, bgClass: "bg-red-100 dark:bg-red-900/40", iconClass: "text-red-500" },
            { key: "workshop", icon: Wrench, bgClass: "bg-green-100 dark:bg-green-900/40", iconClass: "text-green-500" },
            { key: "duel", icon: Swords, bgClass: "bg-orange-100 dark:bg-orange-900/40", iconClass: "text-orange-500" },
            { key: "scramble", icon: Shuffle, bgClass: "bg-blue-100 dark:bg-blue-900/40", iconClass: "text-blue-500" },
            { key: "galaxy", icon: Orbit, bgClass: "bg-indigo-100 dark:bg-indigo-900/40", iconClass: "text-indigo-500" },
          ]}
          tipContentKey="reading.grammar.games.help.tip"
        />
      </div>

      <p className="text-sm text-muted-foreground">
        {t("reading.grammar.games.description")}
      </p>

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {GAME_CONFIG.map((game) => {
          const Icon = game.icon;
          const highScore = store[game.scoreField] as number;
          const avgAccuracy = store[game.accuracyField] as number;

          return (
            <div
              key={game.id}
              className={cn(
                "relative flex flex-col gap-3 border rounded-xl p-4 cursor-pointer",
                "transition-all duration-200 hover:shadow-md",
                game.cardBorder,
                "cardBg" in game && game.cardBg ? game.cardBg : "bg-card"
              )}
              onClick={() => setActiveGame(game.id)}
            >
              <div className="flex items-start gap-3">
                <div className={cn("p-2 rounded-lg shrink-0", game.iconBg)}>
                  <Icon className={cn("h-5 w-5", game.color)} />
                </div>
                <div className="flex-1 min-w-0">
                  <h4 className="font-semibold text-sm leading-tight flex items-center gap-1.5">
                    {t(game.nameKey)}
                    {"badge3d" in game && game.badge3d && (
                      <Badge className={cn("text-white text-[9px] px-1.5 py-0 leading-4", game.badge3d)}>
                        3D
                      </Badge>
                    )}
                  </h4>
                  <p className="text-xs text-muted-foreground font-noto-sans-tc">
                    {t(game.nameZhKey)}
                  </p>
                </div>
                {highScore > 0 && (
                  <div className="flex flex-col items-end gap-0.5 shrink-0">
                    <div className="flex items-center gap-1">
                      <Trophy className="h-3 w-3 text-amber-500" />
                      <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                        {highScore}
                      </span>
                    </div>
                    {avgAccuracy > 0 && (
                      <div className="flex items-center gap-1">
                        <Target className="h-3 w-3 text-green-500" />
                        <span className="text-xs font-medium text-green-600 dark:text-green-400">
                          {avgAccuracy}%
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <p className="text-xs text-muted-foreground leading-relaxed">
                {t(game.descKey)}
              </p>

              <Button size="sm" className="w-full mt-auto" variant="outline">
                <Star className="h-3.5 w-3.5 mr-1.5" />
                {t("reading.grammar.games.play")}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
}

/** Reusable back button used inside every game component */
export function GameBackButton({ onBack }: { onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <Button variant="ghost" size="sm" onClick={onBack} className="mb-3 -ml-1">
      <ArrowLeft className="h-4 w-4 mr-1" />
      {t("reading.grammar.games.backToGames")}
    </Button>
  );
}

/** Reusable mode selector used on every game setup screen.
 *  `descriptions` lets a game say what a mode means for it (Error Surgery's
 *  Mastery is a "critical patient") instead of the shared one-liner. */
export function GameModeSelector({
  mode,
  onChange,
  descriptions,
}: {
  mode: GrammarGameMode;
  onChange: (m: GrammarGameMode) => void;
  descriptions?: Partial<Record<GrammarGameMode, string>>;
}) {
  const { t } = useTranslation();

  const modes: { key: GrammarGameMode; label: string; desc: string }[] = [
    { key: "practice", label: t("reading.grammar.games.practice"), desc: descriptions?.practice ?? t("reading.grammar.games.practiceDesc") },
    { key: "arcade",   label: t("reading.grammar.games.arcade"),   desc: descriptions?.arcade ?? t("reading.grammar.games.arcadeDesc") },
    { key: "mastery",  label: t("reading.grammar.games.mastery"),  desc: descriptions?.mastery ?? t("reading.grammar.games.masteryDesc") },
  ];

  return (
    <div className="grid grid-cols-3 gap-2">
      {modes.map((m) => (
        <button
          key={m.key}
          onClick={() => onChange(m.key)}
          className={cn(
            "flex flex-col items-center gap-1 rounded-lg border p-2.5 text-center transition-all",
            mode === m.key
              ? "border-primary bg-primary/5 text-primary"
              : "border-border text-muted-foreground hover:border-primary/40 hover:text-foreground"
          )}
        >
          <span className="text-xs font-semibold">{m.label}</span>
          <span className="text-[10px] leading-tight opacity-70">{m.desc}</span>
        </button>
      ))}
    </div>
  );
}

/** ── Feedback pacing ───────────────────────────────────────────────────────
 * Correct answers only confirm what the student just produced, so they get
 * a shorter window than wrong answers; wrong answers reveal new material
 * (the rule explanation), so they linger long before the fallback
 * auto-advance. Both are safety nets — the Continue button lets anyone who
 * finishes reading early move on immediately. */
export const CORRECT_FEEDBACK_MS = 4000;
export const WRONG_FEEDBACK_MS = 8000;
export const CORRECT_CONTINUE_MS = 1200;
export const WRONG_CONTINUE_MS = 1500;

export type FeedbackPhase = "hidden" | "correct" | "incorrect";

/**
 * Shared answer-feedback flow: auto-advances after a correct/incorrect
 * duration and exposes `canContinue`/`continueNow` so the Continue button
 * can skip the wait early. Keyed on the `phase` primitive only — `advance`
 * and `opts` are read through refs so their changing identities never
 * restart the timers (AGENTS.md §N).
 */
export function useFeedbackAdvance(
  phase: FeedbackPhase,
  advance: () => void,
  opts?: { correctMs?: number; wrongMs?: number }
) {
  const [canContinue, setCanContinue] = useState(false);
  const advanceRef = useRef(advance);
  advanceRef.current = advance;
  const optsRef = useRef(opts);
  optsRef.current = opts;
  const autoTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const clearAutoTimer = () => {
    if (autoTimerRef.current) {
      clearTimeout(autoTimerRef.current);
      autoTimerRef.current = null;
    }
  };

  useEffect(() => {
    if (phase === "hidden") {
      setCanContinue(false);
      clearAutoTimer();
      return;
    }
    const isCorrect = phase === "correct";
    setCanContinue(false);
    const continueTimer = setTimeout(
      () => setCanContinue(true),
      isCorrect ? CORRECT_CONTINUE_MS : WRONG_CONTINUE_MS
    );
    autoTimerRef.current = setTimeout(
      () => {
        autoTimerRef.current = null;
        advanceRef.current();
      },
      isCorrect ? optsRef.current?.correctMs ?? CORRECT_FEEDBACK_MS : optsRef.current?.wrongMs ?? WRONG_FEEDBACK_MS
    );
    return () => {
      clearTimeout(continueTimer);
      clearAutoTimer();
    };
  }, [phase]);

  const continueNow = useCallback(() => {
    if (!canContinue) return;
    clearAutoTimer();
    advanceRef.current();
  }, [canContinue]);

  return { canContinue, continueNow };
}

/** Shared feedback overlay shown after each answer. When wired to
 * `useFeedbackAdvance`, a Continue button appears after the minimum reading
 * time so faster students can skip the auto-advance wait. */
export function AnswerFeedback({
  isCorrect,
  explanation,
  points,
  canContinue,
  onContinue,
}: {
  isCorrect: boolean;
  explanation: string;
  points?: number;
  canContinue?: boolean;
  onContinue?: () => void;
}) {
  const { t } = useTranslation();
  return (
    <div
      className={cn(
        "w-full rounded-xl border-2 p-4 space-y-1.5 animate-in fade-in slide-in-from-bottom-2 duration-200",
        isCorrect
          ? "border-green-500 bg-green-50 dark:bg-green-900/20"
          : "border-red-400 bg-red-50 dark:bg-red-900/20 animate-shake-x"
      )}
    >
      <div className="flex items-center justify-between">
        <span
          className={cn(
            "font-bold text-sm",
            isCorrect ? "text-green-700 dark:text-green-300" : "text-red-600 dark:text-red-400"
          )}
        >
          {isCorrect ? t("reading.grammar.games.correct") : t("reading.grammar.games.incorrect")}
        </span>
        {points !== undefined && isCorrect && (
          <Badge variant="secondary" className="text-xs font-bold">
            +{points}
          </Badge>
        )}
      </div>
      <p className="text-xs text-muted-foreground leading-relaxed">{explanation}</p>
      {canContinue && onContinue && (
        <Button size="sm" variant="outline" onClick={onContinue} className="mt-1 w-full">
          {t("reading.grammar.games.continue")}
          <ChevronRight className="ml-1 h-4 w-4" />
        </Button>
      )}
    </div>
  );
}

/** Score/streak stat row used on completion screens */
export function GameStatRow({
  label,
  value,
  highlight,
}: {
  label: string;
  value: string | number;
  highlight?: boolean;
}) {
  return (
    <div className="flex items-center justify-between py-1.5 border-b last:border-0">
      <span className="text-sm text-muted-foreground">{label}</span>
      <span className={cn("text-sm font-bold", highlight && "text-primary")}>{value}</span>
    </div>
  );
}
