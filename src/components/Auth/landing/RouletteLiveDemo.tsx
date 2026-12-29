"use client";

/**
 * Grammar Roulette — the REAL game loop on the landing page (pure SVG + CSS,
 * no Three.js, so it mounts directly inside the playground panel).
 *
 * Like `SurgeryLiveTheatre`, it runs a scripted autoplay loop you can also tap
 * into: a full 10-round arcade game — the wheel spins with the game's exact
 * 3s cubic-bezier and slice-alignment math, the autoplay "player" answers each
 * question (deliberately missing round 4 so visitors see the wrong-answer
 * reveal), Hot Topic ×2 multipliers build on repeated topics, and the run ends
 * on the real result screen before looping. Everything the visitor sees is
 * computed by the game's actual rules (`computeRoulettePoints` + the
 * hot-topic streak logic mirrored from `GrammarRoulette.tsx`), never canned
 * numbers.
 *
 * The autoplay politely steps aside: tapping Spin, an answer, or Continue
 * simply fires that step early — the script and the score keep following the
 * real rules. All motion (spin, pop-ins, timer pulse) is disabled under
 * `prefers-reduced-motion`.
 */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "motion/react";
import {
  ArrowLeft,
  Coins,
  Crown,
  Flame,
  Heart,
  RefreshCw,
  Star,
  Timer,
  Trophy,
  Zap,
  ChevronRight,
} from "lucide-react";
import { cn } from "@/utils/style";
import {
  AnimatedScore,
  PointPopup,
  StreakFlame,
  GRAMMAR_FX,
  type PointBreakdown,
} from "@/components/ReadingAssistant/GameFx";

/* ── Wheel — same 8-colour cycle + slice order as the real game ─────────── */
const WHEEL_COLORS = ["#3b82f6", "#10b981", "#f59e0b", "#ef4444", "#8b5cf6", "#ec4899", "#14b8a6", "#f97316"];
const WHEEL_TOPICS = [
  "Pres. Perfect",
  "Conditionals",
  "Passive",
  "Modals",
  "Articles",
  "Prepositions",
  "Comparatives",
  "Conjunctions",
];
const SLICE_DEG = 360 / WHEEL_COLORS.length;

/* ── One scripted round: where the wheel lands, the question, what the
      autoplay player taps, and how fast (timeLeft seconds) ───────────────── */
interface DemoRound {
  topic: number;
  question: string;
  options: string[];
  correct: number;
  pick: number;
  answerAt: number;
  explanation: string;
}

const DEMO_ROUNDS: DemoRound[] = [
  {
    topic: 0,
    question: "Which sentence is correct?",
    options: ["They has eaten dinner.", "They have eaten dinner.", "They have eat dinner.", "They having eaten dinner."],
    correct: 1,
    pick: 1,
    answerAt: 24,
    explanation: "Use have / has + past participle — “They have eaten dinner.”",
  },
  {
    topic: 0,
    question: "Choose the correct sentence:",
    options: ["She have lived here since 2019.", "She has live here since 2019.", "She has lived here since 2019.", "She has living here since 2019."],
    correct: 2,
    pick: 2,
    answerAt: 26,
    explanation: "“has lived” is the present perfect; “since” marks the starting point.",
  },
  {
    topic: 1,
    question: "Complete the sentence: If it rains tomorrow, we ___ the picnic.",
    options: ["will cancel", "would cancel", "cancelled", "will cancelling"],
    correct: 0,
    pick: 0,
    answerAt: 21,
    explanation: "First conditional: if + present simple, then will + base verb.",
  },
  {
    topic: 2,
    question: "Which sentence uses the passive voice?",
    options: ["The storm broke the window.", "The window was broken by the storm.", "The window is breaking.", "The storm has broken."],
    correct: 1,
    // The demo's deliberate miss: the player picks the active-voice twin, so
    // visitors see the red reveal + the correct answer light up green.
    pick: 0,
    answerAt: 14,
    explanation: "Passive = be + past participle; the receiver comes first: “The window was broken.”",
  },
  {
    topic: 3,
    question: "Which sentence is correct?",
    options: ["You don't must use your phone here.", "You must not to use your phone here.", "You mustn't use your phone here.", "You mustn't to use your phone here."],
    correct: 2,
    pick: 2,
    answerAt: 22,
    explanation: "“mustn't” = prohibition — no “to” after modal verbs.",
  },
  {
    topic: 4,
    question: "I saw ___ elephant at the zoo.",
    options: ["a", "an", "the", "some"],
    correct: 1,
    pick: 1,
    answerAt: 25,
    explanation: "“Elephant” begins with a vowel sound, so we use “an”.",
  },
  {
    topic: 5,
    question: "Which is correct?",
    options: ["We arrived to the airport at 6 a.m.", "We arrived at the airport at 6 a.m.", "We arrived at the airport in 6 a.m.", "We arrived in the airport at 6 a.m."],
    correct: 1,
    pick: 1,
    answerAt: 19,
    explanation: "“Arrive at” + a place, and “at” + a clock time.",
  },
  {
    topic: 6,
    question: "Which sentence is correct?",
    options: ["This exercise is more easy than the last one.", "This exercise is easier as the last one.", "This exercise is more easier than the last one.", "This exercise is easier than the last one."],
    correct: 3,
    pick: 3,
    answerAt: 23,
    explanation: "Short adjectives take “-er … than”: “easier than”.",
  },
  {
    topic: 0,
    question: "Choose the correct sentence:",
    options: ["I have already finished my homework.", "I have finished already my homework.", "I have already finish my homework.", "I already have finished homework."],
    correct: 0,
    pick: 0,
    answerAt: 20,
    explanation: "“Already” sits between “have” and the past participle.",
  },
  {
    topic: 0,
    question: "Which question is correct?",
    options: ["Did the bus arrived yet?", "Has the bus arrived yet?", "Has the bus arrived still?", "Has the bus yet arrived?"],
    correct: 1,
    pick: 1,
    answerAt: 18,
    explanation: "“Yet” comes at the end of questions, and “has arrived” is the present perfect.",
  },
];
const TOTAL_ROUNDS = DEMO_ROUNDS.length;
const ROUND_SECONDS = 30;

/* Autoplay pacing (mirrors the real game: 3s spin, feedback hold, etc.) */
const IDLE_HOLD_MS = 1700;
const SPIN_MS = 3000;
const SPIN_MS_REDUCED = 450;
const CONTINUE_AT_MS = 1200;
const HOLD_CORRECT_MS = 2500;
const HOLD_WRONG_MS = 3900;
const RESULT_HOLD_MS = 9500;

/* Roulette scoring — verbatim from `computeRoulettePoints` in
   GrammarRoulette.tsx (arcade: base 100 + hot-topic bonus + time bonus). */
function computeRoulettePoints(timeLeft: number, multiplier: number): PointBreakdown {
  const base = 100;
  const streakBonus = base * multiplier - base;
  const timeBonus = Math.round((timeLeft / ROUND_SECONDS) * 50);
  return { base, timeBonus, streakBonus, hintPenalty: 0, total: base + streakBonus + timeBonus };
}

/* Result-screen tiers — same cut-offs + visuals as GameResultScreen. */
type Tier = "master" | "great" | "good" | "keepGoing";
const getTier = (accuracy: number): Tier =>
  accuracy >= 90 ? "master" : accuracy >= 70 ? "great" : accuracy >= 50 ? "good" : "keepGoing";
const TIER_EMOJI: Record<Tier, string> = { master: "👑", great: "🌟", good: "💪", keepGoing: "❤️" };
const TIER_ICON: Record<Tier, typeof Crown> = { master: Crown, great: Star, good: Zap, keepGoing: Heart };
const TIER_MESSAGE_KEY: Record<Tier, string> = {
  master: "reading.grammar.games.result.master",
  great: "reading.grammar.games.result.great",
  good: "reading.grammar.games.result.good",
  keepGoing: "reading.grammar.games.result.keepGoing",
};
const TIER_RING: Record<Tier, string> = {
  master: "ring-4 ring-amber-400/60",
  great: "ring-4 ring-emerald-400/50",
  good: "ring-4 ring-blue-400/40",
  keepGoing: "ring-4 ring-rose-400/30",
};
const TIER_GRADIENT: Record<Tier, string> = {
  master: "linear-gradient(135deg, rgba(255,237,160,0.15) 0%, rgba(251,191,36,0.08) 50%, rgba(255,237,160,0.15) 100%)",
  great: "linear-gradient(135deg, rgba(167,243,208,0.15) 0%, rgba(52,211,153,0.08) 50%, rgba(167,243,208,0.15) 100%)",
  good: "linear-gradient(135deg, rgba(191,219,254,0.15) 0%, rgba(96,165,250,0.08) 50%, rgba(191,219,254,0.15) 100%)",
  keepGoing: "linear-gradient(135deg, rgba(254,205,211,0.15) 0%, rgba(251,113,133,0.08) 50%, rgba(254,205,211,0.15) 100%)",
};

type Phase = "idle" | "spinning" | "question" | "result";
/** How the open round ended — `picked` is null on a timeout. */
interface Resolution {
  picked: number | null;
  correct: boolean;
}

export default function RouletteLiveDemo() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion() ?? false;

  const [phase, setPhase] = useState<Phase>("idle");
  const [roundNo, setRoundNo] = useState(0);
  const [rotation, setRotation] = useState(0);
  const [landed, setLanded] = useState<number | null>(null);
  const [resolution, setResolution] = useState<Resolution | null>(null);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS);
  const [coins, setCoins] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  /** Hot-topic tracker — same shape as the real game's hotTopicId/streak. */
  const [hot, setHot] = useState<{ topic: number; count: number } | null>(null);
  const [breakdown, setBreakdown] = useState<(PointBreakdown & { seq: number }) | null>(null);
  const [canContinue, setCanContinue] = useState(false);

  // Timer callbacks read live values through refs (no state updaters) — the
  // same pattern as the real game's currentRoundRef. `resolvedRef` is managed
  // explicitly (not render-synced) so two timers firing in the same tick can
  // never both pass the guard.
  const timeLeftRef = useRef(ROUND_SECONDS);
  const resolvedRef = useRef(false);
  const rotationRef = useRef(0);
  const fxSeqRef = useRef(0);
  timeLeftRef.current = timeLeft;

  const script = DEMO_ROUNDS[roundNo];

  /* ── Spin — exact alignment math from GrammarRoulette.spinWheel ───────── */
  const spin = () => {
    const targetIndex = script.topic;
    const desiredMod = (720 - targetIndex * SLICE_DEG - SLICE_DEG / 2) % 360;
    const currentMod = ((rotationRef.current % 360) + 360) % 360;
    let delta = (desiredMod - currentMod + 360) % 360;
    if (delta === 0) delta = 360; // always rotate forward at least one full turn
    const extraSpins = 5 + Math.floor(Math.random() * 6); // 5–10 extra full rotations
    rotationRef.current += extraSpins * 360 + delta;
    setRotation(rotationRef.current);
    setLanded(targetIndex);
    setTimeLeft(ROUND_SECONDS);
    timeLeftRef.current = ROUND_SECONDS;
    setPhase("spinning");
  };

  /* ── Resolve the open round by the game's real rules ──────────────────── */
  const resolve = (picked: number | null) => {
    if (resolvedRef.current) return; // interval + autoplay timeout can race
    resolvedRef.current = true;
    const isCorrect = picked === script.correct;
    setResolution({ picked, correct: isCorrect });
    if (isCorrect) {
      // Hot Topic: consecutive correct answers on the SAME topic build ×2/×3.
      const newHotCount = hot?.topic === script.topic ? hot.count + 1 : 1;
      setHot({ topic: script.topic, count: newHotCount });
      const multiplier = newHotCount >= 3 ? 3 : newHotCount >= 2 ? 2 : 1;
      const points = computeRoulettePoints(timeLeftRef.current, multiplier);
      fxSeqRef.current += 1;
      setBreakdown({
        ...points,
        perfect: points.timeBonus >= 25,
        seq: fxSeqRef.current,
      });
      setCoins((c) => c + points.total);
      const newStreak = streak + 1;
      setStreak(newStreak);
      setMaxStreak((ms) => Math.max(ms, newStreak));
      setCorrectCount((c) => c + 1);
    } else {
      setStreak(0);
      setHot(null);
      setBreakdown(null);
    }
  };

  const advance = () => {
    resolvedRef.current = false;
    setResolution(null);
    setBreakdown(null);
    setCanContinue(false);
    if (roundNo + 1 >= TOTAL_ROUNDS) {
      setPhase("result");
    } else {
      setRoundNo(roundNo + 1);
      setPhase("idle");
      // `landed` intentionally stays — the real game keeps the last highlight
      // until the next spin moves the pointer.
    }
  };

  const newGame = () => {
    resolvedRef.current = false;
    setRoundNo(0);
    setCoins(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setHot(null);
    setLanded(null);
    setResolution(null);
    setBreakdown(null);
    setCanContinue(false);
    setRotation(0);
    rotationRef.current = 0;
    setTimeLeft(ROUND_SECONDS);
    timeLeftRef.current = ROUND_SECONDS;
    setPhase("idle");
  };

  /* ── Phase driver — every scheduled step is this effect's cleanup ──────── */
  useEffect(() => {
    if (phase === "idle") {
      const tm = setTimeout(spin, reduceMotion ? 900 : IDLE_HOLD_MS);
      return () => clearTimeout(tm);
    }
    if (phase === "spinning") {
      const tm = setTimeout(() => setPhase("question"), reduceMotion ? SPIN_MS_REDUCED : SPIN_MS);
      return () => clearTimeout(tm);
    }
    if (phase === "question" && resolution === null) {
      // Countdown (arcade) + the autoplay answer at the scripted moment.
      const tick = setInterval(() => {
        const next = timeLeftRef.current - 1;
        timeLeftRef.current = Math.max(0, next);
        setTimeLeft(timeLeftRef.current);
        if (next <= 0) resolve(null); // timeout — real game marks it incorrect
      }, 1000);
      const auto = setTimeout(() => resolve(script.pick), (ROUND_SECONDS - script.answerAt) * 1000);
      return () => {
        clearInterval(tick);
        clearTimeout(auto);
      };
    }
    if (phase === "question" && resolution !== null) {
      const tmContinue = setTimeout(() => setCanContinue(true), CONTINUE_AT_MS);
      const tmAdvance = setTimeout(advance, resolution.correct ? HOLD_CORRECT_MS : HOLD_WRONG_MS);
      return () => {
        clearTimeout(tmContinue);
        clearTimeout(tmAdvance);
      };
    }
    if (phase === "result") {
      const tm = setTimeout(newGame, RESULT_HOLD_MS);
      return () => clearTimeout(tm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, resolution, roundNo, reduceMotion]);

  /* ── Derived state ────────────────────────────────────────────────────── */
  const answered = resolution !== null;
  const hotMultiplier = hot && hot.count >= 3 ? 3 : hot && hot.count >= 2 ? 2 : 1;
  const accuracy = Math.round((correctCount / TOTAL_ROUNDS) * 100);
  const tier = getTier(accuracy);
  const TierIcon = TIER_ICON[tier];
  const timerCls =
    timeLeft <= 3
      ? "text-red-500 animate-urgent-pulse"
      : timeLeft <= 10
        ? "text-red-500 animate-pulse"
        : "text-[var(--lp-ink-soft)]";

  return (
    <div>
      {/* header — back | streak | hot-topic | coins (real playing-state layout) */}
      <div className="flex items-center justify-between">
        <span className="inline-flex items-center gap-1 text-[10px] text-[var(--lp-ink-soft)]">
          <ArrowLeft className="h-3 w-3" /> Back to Games
        </span>
        <div className="flex items-center gap-2">
          <StreakFlame streak={streak} fxPrefix={GRAMMAR_FX} />
          {hot && hot.count >= 2 && (
            <span className="inline-flex items-center gap-0.5 rounded-full bg-orange-500 px-2 py-0.5 text-[10px] font-bold text-white">
              🔥 {t("reading.grammar.games.roulette.streakBonus", { multiplier: hotMultiplier })}
            </span>
          )}
          <span className="flex items-center gap-1 text-xs font-bold text-amber-600 dark:text-amber-400">
            <Coins className="h-3.5 w-3.5" />
            <AnimatedScore value={coins} />
          </span>
        </div>
      </div>

      {/* rounds + countdown (arcade) — real format and real urgency classes */}
      {phase !== "result" && (
        <div className="mb-1.5 mt-1 flex items-center justify-between text-[9px] text-[var(--lp-ink-soft)]">
          <span>
            {t("reading.grammar.games.rounds", { count: TOTAL_ROUNDS })} {roundNo + 1}/{TOTAL_ROUNDS}
          </span>
          {phase === "question" && !answered && (
            <span className={cn("inline-flex items-center gap-0.5 font-bold tabular-nums", timerCls)}>
              <Timer className="h-3 w-3" />
              {timeLeft}s
            </span>
          )}
        </div>
      )}

      {phase === "result" ? (
        /* ── Result screen — compact GameResultScreen with the same tiers ── */
        <div className="mt-2">
          <div
            className={cn(
              "relative overflow-hidden rounded-2xl border-2 border-[var(--lp-rule)] p-4 text-center",
              reduceMotion ? "" : "animate-pop-in",
              TIER_RING[tier],
            )}
            style={{ background: TIER_GRADIENT[tier] }}
          >
            {tier === "master" && (
              <span
                className="pointer-events-none absolute inset-0"
                style={{
                  background: "linear-gradient(90deg, transparent 0%, rgba(255,215,0,0.15) 50%, transparent 100%)",
                  backgroundSize: "200% 100%",
                  animation: reduceMotion ? "none" : "shimmer 3s linear infinite",
                }}
              />
            )}
            <div className="text-4xl">{TIER_EMOJI[tier]}</div>
            <div className="mt-1 flex items-center justify-center gap-1.5 text-3xl font-black text-amber-600 dark:text-amber-400">
              <Coins className="h-6 w-6" />
              <AnimatedScore value={coins} />
            </div>
            <div className="mt-0.5 text-[10px] text-[var(--lp-ink-soft)]">
              {t("reading.grammar.games.roulette.coins", { count: coins })}
            </div>
            <div className="mt-2 flex justify-center">
              <span className="inline-flex items-center gap-1 rounded-full bg-amber-500 px-2.5 py-0.5 text-[10px] font-bold text-white">
                <Trophy className="h-3 w-3" />
                {t("reading.grammar.games.newBest")}
              </span>
            </div>
            <div className="mt-2 flex justify-center">
              <span
                className={cn(
                  "inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-semibold",
                  tier === "master" && "bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300",
                  tier === "great" && "bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300",
                  tier === "good" && "bg-blue-100 text-blue-700 dark:bg-blue-900/40 dark:text-blue-300",
                  tier === "keepGoing" && "bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300",
                )}
              >
                <TierIcon className="h-3 w-3" />
                {t(TIER_MESSAGE_KEY[tier])}
              </span>
            </div>
            <div className="mt-3 divide-y divide-[var(--lp-rule)] rounded-lg border border-[var(--lp-rule)] text-left">
              {[
                { label: t("reading.grammar.games.accuracy"), value: `${accuracy}%`, highlight: true },
                { label: t("reading.grammar.games.streak"), value: maxStreak },
                {
                  label: t("reading.grammar.games.rounds", { count: TOTAL_ROUNDS }),
                  value: `${correctCount}/${TOTAL_ROUNDS}`,
                },
              ].map((s) => (
                <div key={s.label} className="flex items-center justify-between px-3 py-1.5 text-[11px]">
                  <span className="text-[var(--lp-ink-soft)]">{s.label}</span>
                  <span className={cn("font-bold", s.highlight ? "text-[var(--lp-accent)]" : "text-[var(--lp-ink)]")}>
                    {s.value}
                  </span>
                </div>
              ))}
            </div>
          </div>
          <div className="mt-2.5 flex gap-2">
            <button
              type="button"
              onClick={newGame}
              className="lp-focus lp-press inline-flex flex-1 cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--lp-accent)] px-3 py-2 text-xs font-semibold text-white"
            >
              <Flame className="h-3.5 w-3.5" />
              {t("reading.grammar.games.playAgain")}
            </button>
            <button
              type="button"
              onClick={newGame}
              className="lp-focus lp-press inline-flex cursor-pointer items-center justify-center gap-1.5 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-3 py-2 text-xs font-medium text-[var(--lp-ink-soft)]"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{t("reading.grammar.games.generateChallenges")}</span>
            </button>
          </div>
        </div>
      ) : (
        <>
          {/* ── The wheel — real geometry, real spin easing, real pointer ── */}
          <div className="relative mx-auto h-[180px] w-[180px] sm:h-[200px] sm:w-[200px]">
            <div
              className="absolute left-1/2 top-0 z-10 h-0 w-0 -translate-x-1/2"
              style={{
                borderLeft: "8px solid transparent",
                borderRight: "8px solid transparent",
                borderTop: "20px solid var(--lp-accent)",
              }}
              aria-hidden="true"
            />
            <svg
              viewBox="0 0 220 220"
              className="h-full w-full"
              role="img"
              aria-label="Grammar roulette wheel"
              style={{
                transform: `rotate(${rotation}deg)`,
                transition:
                  phase === "spinning" && !reduceMotion
                    ? "transform 3s cubic-bezier(0.25, 0.1, 0.25, 1)"
                    : "none",
              }}
            >
              {WHEEL_COLORS.map((color, i) => {
                const startAngle = (i * SLICE_DEG - 90) * (Math.PI / 180);
                const endAngle = ((i + 1) * SLICE_DEG - 90) * (Math.PI / 180);
                const x1 = 110 + 100 * Math.cos(startAngle);
                const y1 = 110 + 100 * Math.sin(startAngle);
                const x2 = 110 + 100 * Math.cos(endAngle);
                const y2 = 110 + 100 * Math.sin(endAngle);
                const midAngle = ((i + 0.5) * SLICE_DEG - 90) * (Math.PI / 180);
                const tx = 110 + 65 * Math.cos(midAngle);
                const ty = 110 + 65 * Math.sin(midAngle);
                const isLanded = landed === i;
                return (
                  <g key={i}>
                    <path
                      d={`M 110 110 L ${x1} ${y1} A 100 100 0 0 1 ${x2} ${y2} Z`}
                      fill={color}
                      stroke="white"
                      strokeWidth="2"
                      opacity={isLanded && phase !== "spinning" ? 1 : 0.85}
                    />
                    <text
                      x={tx}
                      y={ty}
                      textAnchor="middle"
                      dominantBaseline="middle"
                      fill="white"
                      fontSize="7"
                      fontWeight="600"
                      style={{ pointerEvents: "none" }}
                    >
                      {WHEEL_TOPICS[i]}
                    </text>
                  </g>
                );
              })}
              <circle cx="110" cy="110" r="14" fill="white" stroke="var(--lp-stroke)" strokeWidth="2" />
            </svg>
          </div>

          {/* spin button / spinning note — real states */}
          {phase === "idle" && (
            <div className="mt-2">
              <button
                type="button"
                onClick={spin}
                className="lp-focus lp-press w-full cursor-pointer rounded-lg bg-[var(--lp-accent)] px-4 py-2 text-center text-xs font-semibold text-white"
              >
                {t("reading.grammar.games.roulette.spin")}
              </button>
              <p className="mt-1.5 text-center font-mono text-[8px] uppercase tracking-[0.15em] text-[var(--lp-ink-soft)]">
                Live demo · tap Spin! to try it yourself
              </p>
            </div>
          )}
          {phase === "spinning" && (
            <p className="mt-2 animate-pulse text-center text-xs text-[var(--lp-ink-soft)]">
              {t("reading.grammar.games.roulette.spinning")}
            </p>
          )}

          {/* ── Landed topic + question — the real answering flow ─────────── */}
          {phase === "question" && (
            <div
              className={cn(
                "mt-2 space-y-2",
                !reduceMotion && "animate-in fade-in slide-in-from-bottom-2 duration-200",
              )}
            >
              <div
                className="rounded-full px-3 py-1 text-center text-[10px] font-semibold text-white"
                style={{ background: WHEEL_COLORS[script.topic % WHEEL_COLORS.length] }}
              >
                {WHEEL_TOPICS[script.topic]}
                {hot && hot.topic === script.topic && hot.count >= 2 && (
                  <span className="ml-2">🔥 {t("reading.grammar.games.roulette.hotTopic")}</span>
                )}
              </div>

              <div className="relative rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-3 sm:p-3.5">
                {breakdown && <PointPopup key={`pp-${breakdown.seq}`} breakdown={breakdown} fxPrefix={GRAMMAR_FX} />}
                <p className="mb-2 text-[11px] font-medium text-[var(--lp-ink)] sm:text-xs">{script.question}</p>
                <div className="space-y-1.5">
                  {script.options.map((opt, i) => {
                    const isCorrect = i === script.correct;
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => !answered && resolve(i)}
                        aria-disabled={answered}
                        className={cn(
                          "w-full rounded-lg border px-3 py-1.5 text-left text-[11px] transition-colors sm:text-xs",
                          answered
                            ? isCorrect
                              ? "border-green-500 bg-green-50 font-medium text-green-800 dark:bg-green-900/20 dark:text-green-200"
                              : resolution?.picked === i
                                ? "border-red-400 bg-red-50 text-red-700 dark:bg-red-900/20 dark:text-red-300"
                                : "border-[var(--lp-rule)] text-[var(--lp-ink-soft)] opacity-50"
                            : "cursor-pointer border-[var(--lp-rule)] bg-[var(--lp-surface)] text-[var(--lp-ink)] hover:border-[var(--lp-accent)]/50 hover:bg-[var(--lp-accent)]/5",
                        )}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* feedback — compact mirror of AnswerFeedback */}
              {resolution && (
                <div
                  className={cn(
                    "w-full space-y-1.5 rounded-xl border-2 p-3",
                    !reduceMotion && "animate-in fade-in slide-in-from-bottom-2 duration-200",
                    resolution.correct
                      ? "border-green-500 bg-green-50 dark:bg-green-900/20"
                      : "border-red-400 bg-red-50 animate-shake-x dark:bg-red-900/20",
                  )}
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={cn(
                        "text-xs font-bold",
                        resolution.correct
                          ? "text-green-700 dark:text-green-300"
                          : "text-red-600 dark:text-red-400",
                      )}
                    >
                      {resolution.correct
                        ? t("reading.grammar.games.correct")
                        : t("reading.grammar.games.incorrect")}
                    </span>
                    {resolution.correct && (
                      <span className="rounded bg-[var(--lp-paper-2)] px-2 py-0.5 text-[10px] font-bold text-[var(--lp-ink)]">
                        +{hotMultiplier > 1 ? 100 * hotMultiplier : 100}
                      </span>
                    )}
                  </div>
                  <p className="text-[10px] leading-relaxed text-[var(--lp-ink-soft)]">{script.explanation}</p>
                  {canContinue && (
                    <button
                      type="button"
                      onClick={advance}
                      className="lp-focus lp-press mt-1 flex w-full cursor-pointer items-center justify-center gap-1 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-3 py-1.5 text-[11px] font-medium text-[var(--lp-ink)]"
                    >
                      {t("reading.grammar.games.continue")}
                      <ChevronRight className="h-3 w-3" />
                    </button>
                  )}
                </div>
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
