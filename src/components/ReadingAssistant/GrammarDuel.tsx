"use client";
import { useState, useEffect, useRef, useCallback } from "react";
import { useTranslation } from "react-i18next";
import Image from "next/image";
import { RefreshCw, LoaderCircle, Swords, Shield, Zap } from "lucide-react";
import { toast } from "sonner";
import { useReadingStore } from "@/store/reading";
import useReadingAssistant from "@/hooks/useReadingAssistant";
import { useHistoryStore } from "@/store/history";
import { cn } from "@/utils/style";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { GameBackButton, AnswerFeedback, useFeedbackAdvance, CORRECT_FEEDBACK_MS, type FeedbackPhase } from "./GrammarGames";
import {
  PointPopup,
  AnimatedScore,
  StreakFlame,
  MilestoneBanner,
  burstConfetti,
  STREAK_MILESTONES,
  GRAMMAR_FX,
  type PointBreakdown,
} from "./GameFx";
import { logActivity } from "@/utils/activityLogger";
import { playSfx } from "@/utils/sfx";
import GameResultScreen from "./GameResultScreen";
import { DuelScene } from "./grammarDuelScene";
import { canUseWebGL } from "./grammar3dShared";
import {
  CHARGE_MIN_STEP,
  CHARGE_TICK_MS,
  DUEL_DIFFICULTY,
  bossChargeProgress,
  bossTempo,
  type BossTier,
} from "./grammarDuelBoss";

// ── Types ─────────────────────────────────────────────────────────────────────

type Difficulty = BossTier;

const MAX_HP = 100;
const BASE_DAMAGE = 10;
const POWER_MOVE_THRESHOLD = 3;

/** Neon accent per answer (A–D) for the HTML chips — matches the 3D spell tablets. */
const ANSWER_STYLES = [
  { border: "border-cyan-400/70", dot: "bg-cyan-400" },
  { border: "border-fuchsia-400/70", dot: "bg-fuchsia-400" },
  { border: "border-amber-400/70", dot: "bg-amber-400" },
  { border: "border-lime-400/70", dot: "bg-lime-400" },
] as const;

/** Setup-screen swatch for the boss each difficulty fields. */
const BOSS_DOT: Record<Difficulty, string> = {
  easy: "bg-emerald-500 shadow-[0_0_16px_rgba(16,185,129,0.9)]",
  medium: "bg-lime-600 shadow-[0_0_16px_rgba(101,163,13,0.9)]",
  hard: "bg-red-600 shadow-[0_0_18px_rgba(220,38,38,0.95)]",
};

interface Props { onBack: () => void }

interface DamageFx { seq: number; target: "player" | "ai"; amount: number; power: boolean }

// ── Battle HUD (3D layout) ────────────────────────────────────────────────────

/** One compact HP plate overlaid on the arena — the hero's bottom-left style, the boss's top-right. */
function BattleHud({
  accent,
  label,
  hp,
  hit,
  damage,
  children,
}: {
  accent: "hero" | "boss";
  label: string;
  hp: number;
  hit: boolean;
  damage: DamageFx | null;
  children?: React.ReactNode;
}) {
  const isHero = accent === "hero";
  const barColor = isHero
    ? hp > 40 ? "bg-blue-500" : hp > 20 ? "bg-amber-500" : "bg-red-500"
    : hp > 40 ? "bg-red-500" : hp > 20 ? "bg-red-600" : "bg-red-700";
  const border = hit
    ? isHero ? "border-red-400" : "border-emerald-400"
    : isHero ? "border-blue-400/70" : "border-red-400/70";
  return (
    <div
      className={cn(
        "relative w-[47%] rounded-xl border-2 bg-slate-950/75 px-2.5 py-1.5 backdrop-blur-md transition-colors",
        border,
        hit && "animate-pulse",
      )}
    >
      {damage && (
        <span
          key={`dmg-${damage.seq}`}
          className={cn(
            "pointer-events-none absolute inset-x-0 top-5 z-10 text-center font-black drop-shadow animate-damage-float",
            damage.power ? "text-2xl text-amber-400" : "text-xl text-red-400",
          )}
        >
          -{damage.amount}
        </span>
      )}
      <div className="flex items-baseline justify-between gap-2">
        <span className={cn("truncate text-[11px] font-bold", isHero ? "text-blue-200" : "text-red-200")}>{label}</span>
        <span className="text-[11px] font-semibold tabular-nums text-slate-300">{hp}/{MAX_HP}</span>
      </div>
      <div className={cn("mt-1 h-2 overflow-hidden rounded-full bg-white/10", hp <= 20 && "animate-pulse")}>
        <div
          className={cn("h-full rounded-full transition-[width] duration-500", barColor)}
          style={{ width: `${(hp / MAX_HP) * 100}%` }}
        />
      </div>
      {children}
    </div>
  );
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function GrammarDuel({ onBack }: Props) {
  const { t } = useTranslation();
  const {
    grammarTopics,
    grammarGameQuestions,
    activeGenerations,
    grammarDuelHighScore,
    grammarDuelAccuracy,
    setGrammarDuelHighScore,
    setGrammarGameAccuracy,
    setGrammarResults,
    id, backup,
  } = useReadingStore();
  const { generateGrammarQuestions } = useReadingAssistant();
  const { update, save } = useHistoryStore();

  const [gameStatus, setGameStatus] = useState<GrammarGameStatus>("setup");
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [questions, setQuestions] = useState<GrammarGameQuestion[]>([]);
  const [queueIndex, setQueueIndex] = useState(0);

  const [playerHp, setPlayerHp] = useState(MAX_HP);
  const [aiHp, setAiHp] = useState(MAX_HP);
  const [playerStreak, setPlayerStreak] = useState(0);
  const [maxPlayerStreak, setMaxPlayerStreak] = useState(0);
  const [score, setScore] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [totalAnswered, setTotalAnswered] = useState(0);

  const [selectedOption, setSelectedOption] = useState<number | null>(null);
  const [isAnswered, setIsAnswered] = useState(false);
  const [isAiThinking, setIsAiThinking] = useState(false);
  const [hitAnimation, setHitAnimation] = useState<"player" | "ai" | null>(null);
  const [roundResult, setRoundResult] = useState<"player-wins" | "ai-wins" | "draw" | null>(null);

  // Hit juice: floating damage number (keyed by seq so the one-shot animation
  // replays per hit) + screen-shake state. Consecutive shakes alternate two
  // identical keyframe names (duel-shake-a/b) because re-adding the same
  // animation class does not restart a CSS animation. In the 3D arena the
  // camera shakes in the scene, so the CSS shake is only applied to the 2D duel.
  const [damageFx, setDamageFx] = useState<DamageFx | null>(null);
  const [hitSeq, setHitSeq] = useState(0);
  const [shakeParity, setShakeParity] = useState(false);
  const damageFxTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const isGenerating = !!activeGenerations["grammar-questions"];
  const isAutoGenerating = isGenerating && questions.length === 0;

  // 3D boss arena. `use3D` is decided when a game starts (WebGL probe) and
  // drops to false if the scene cannot be created — the 2D duel below is a
  // complete fallback, so play is never blocked by a missing GPU.
  const [use3D, setUse3D] = useState(false);
  const [chargeProgress, setChargeProgress] = useState(0);
  // One-shot Power Move slam inside the arena (0 = hidden; bumped per power round).
  const [powerFxSeq, setPowerFxSeq] = useState(0);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<DuelScene | null>(null);
  const [sceneEpoch, setSceneEpoch] = useState(0);
  const chargeTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const chargeShownRef = useRef(0);
  const chargeStartedAtRef = useRef(0);
  const difficultyRef = useRef(difficulty);
  difficultyRef.current = difficulty;
  // Scene callbacks → latest handlers (assigned every render).
  const answerHandlerRef = useRef<(optIdx: number) => void>(() => {});
  // queueIndex the scene's spell tablets were spawned for (-1 = none yet).
  const runesSpawnedForRef = useRef(-1);

  const aiTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const usedQIndices = useRef<Set<number>>(new Set());
  // Per-round outcomes for the teacher drill-down (ReadingStore.grammarResults).
  // Plain array (not a keyed Map): Duel's questions can repeat within a game,
  // and both record sites (handleAnswer + the AI think-timer callback) run
  // exactly once per resolved round — never from a state updater. The 3D scene
  // is told the outcome at the same two sites, for the same reason.
  const resultsRef = useRef<GrammarResultEntry[]>([]);

  // Game-juice state (see GameFx.tsx). `seq` keys each event so the popup /
  // banner components remount (replaying their one-shot animations) per answer.
  const [lastBreakdown, setLastBreakdown] = useState<(PointBreakdown & { seq: number }) | null>(null);
  const [milestone, setMilestone] = useState<{ streak: number; seq: number } | null>(null);
  // `bestBefore` snapshots the store best at game start (the store only keeps
  // a max); the ref makes the in-game banner a one-shot per game, and the
  // snapshot freezes `isNewHigh` for the result screen (recomputing it from
  // the store would self-cancel once the completion effect raises the best).
  const [bestBefore, setBestBefore] = useState(0);
  const [newBestSeq, setNewBestSeq] = useState(0);
  const newBestFiredRef = useRef(false);
  const fxSeqRef = useRef(0);

  // ── Sync store cache → local questions ───────────────────────────────────
  useEffect(() => {
    if (grammarGameQuestions.length > 0) {
      setQuestions(grammarGameQuestions);
    }
  }, [grammarGameQuestions]);

  // ── Auto-generate on first entry if cache is empty ───────────────────────
  useEffect(() => {
    if (grammarGameQuestions.length === 0 && grammarTopics.length > 0 && !activeGenerations["grammar-questions"]) {
      const tid = toast.info(t("reading.grammar.games.generatingWait"), { duration: Infinity, position: "bottom-right" });
      generateGrammarQuestions().finally(() => { toast.dismiss(tid); });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── Clear pending timers on unmount ──────────────────────────────────────
  useEffect(() => {
    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
      if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);
      if (damageFxTimerRef.current) clearTimeout(damageFxTimerRef.current);
    };
  }, []);

  const currentQuestion = questions[queueIndex] ?? null;
  const currentTopic = grammarTopics.find((t) => t.id === currentQuestion?.topicId);

  const getNextQueueIndex = useCallback((current: number, total: number): number => {
    if (usedQIndices.current.size >= total) {
      usedQIndices.current.clear();
    }
    let next = (current + 1) % total;
    let tries = 0;
    while (usedQIndices.current.has(next) && tries < total) {
      next = (next + 1) % total;
      tries++;
    }
    return next;
  }, []);

  const applyDamage = useCallback((target: "player" | "ai", dmg: number, power = false) => {
    fxSeqRef.current += 1;
    setDamageFx({ seq: fxSeqRef.current, target, amount: dmg, power });
    // Bound the floating number's lifetime (also covers reduced-motion, where
    // the CSS animation that normally fades it out is disabled).
    if (damageFxTimerRef.current) clearTimeout(damageFxTimerRef.current);
    damageFxTimerRef.current = setTimeout(() => setDamageFx(null), 1200);
    setHitSeq((n) => n + 1);
    setShakeParity((p) => !p);
    setHitAnimation(target);
    setTimeout(() => setHitAnimation(null), 600);
    if (target === "player") setPlayerHp((hp) => Math.max(0, hp - dmg));
    else setAiHp((hp) => Math.max(0, hp - dmg));
  }, []);

  const handleAnswer = useCallback((optIdx: number) => {
    if (isAnswered || !currentQuestion) return;
    if (aiTimerRef.current) clearTimeout(aiTimerRef.current);

    setSelectedOption(optIdx);
    setIsAnswered(true);
    setIsAiThinking(false);

    const isCorrect = optIdx === currentQuestion.correctIndex;
    setTotalAnswered((n) => n + 1);

    resultsRef.current.push({
      game: "duel",
      question: currentQuestion.question,
      userAnswer: currentQuestion.options[optIdx] ?? "",
      correctAnswer: currentQuestion.options[currentQuestion.correctIndex] ?? "",
      correct: isCorrect,
    });

    if (isCorrect) {
      const newStreak = playerStreak + 1;
      setPlayerStreak(newStreak);
      setMaxPlayerStreak((ms) => Math.max(ms, newStreak));
      setCorrectCount((c) => c + 1);

      const isPower = newStreak >= POWER_MOVE_THRESHOLD && newStreak % POWER_MOVE_THRESHOLD === 0;
      const dmg = isPower ? BASE_DAMAGE * 2 : BASE_DAMAGE;

      applyDamage("ai", dmg, isPower);
      sceneRef.current?.resolveRound(
        isPower ? "hero-power" : "hero-hit",
        currentQuestion.correctIndex,
        optIdx,
        aiHp - dmg <= 0,
      );
      // Power Move extra rides in the streakBonus slot (base 100 → 200).
      const awarded = isPower ? 200 : 100;
      const breakdown: PointBreakdown = {
        base: 100,
        timeBonus: 0,
        streakBonus: isPower ? 100 : 0,
        hintPenalty: 0,
        total: awarded,
      };
      fxSeqRef.current += 1;
      setLastBreakdown({ ...breakdown, seq: fxSeqRef.current });
      setScore((s) => s + awarded);
      setRoundResult("player-wins");

      playSfx("correct");
      // Milestone fanfare takes precedence when streak 3 is BOTH a milestone
      // and a Power Move — one fanfare per answer. Power Moves celebrate
      // bigger (double confetti) either way.
      if (STREAK_MILESTONES.includes(newStreak)) {
        playSfx("streak");
        setMilestone({ streak: newStreak, seq: fxSeqRef.current });
        burstConfetti({ count: isPower ? 40 : 24, spread: isPower ? 70 : 55 });
      } else if (isPower) {
        playSfx("streak");
        burstConfetti({ count: 40, spread: 70 });
      }
      // First time this game's running total passes the previous best score.
      if (bestBefore > 0 && score + awarded > bestBefore && !newBestFiredRef.current) {
        newBestFiredRef.current = true;
        setNewBestSeq(fxSeqRef.current);
        playSfx("newBest");
        burstConfetti({ count: 40, spread: 70 });
      }

      // Auto-advance (correct base, +500ms after a Power Move) + Continue
      // button handled by useFeedbackAdvance.
    } else {
      setPlayerStreak(0);
      setLastBreakdown(null);
      // Wrong/overtaken SFX fires from the round-result effect below.
      applyDamage("player", BASE_DAMAGE);
      sceneRef.current?.resolveRound("boss-hit", currentQuestion.correctIndex, optIdx, playerHp - BASE_DAMAGE <= 0);
      setRoundResult("ai-wins");
    }
  }, [isAnswered, currentQuestion, playerStreak, score, bestBefore, aiHp, playerHp, applyDamage]);

  // Keyboard: 1–4 answer with that option (both layouts).
  answerHandlerRef.current = (optIdx: number) => {
    if (!isAnswered && currentQuestion) handleAnswer(optIdx);
  };

  const advanceRound = useCallback(() => {
    // Defeat checks — HP state already reflects this round's damage by the
    // time the feedback flow calls this.
    if (aiHp <= 0 || playerHp <= 0) { setGameStatus("completed"); return; }
    setSelectedOption(null);
    setIsAnswered(false);
    setRoundResult(null);
    const next = getNextQueueIndex(queueIndex, questions.length);
    usedQIndices.current.add(next);
    setQueueIndex(next);
  }, [aiHp, playerHp, queueIndex, questions.length, getNextQueueIndex]);

  // Power-Move rounds get the base correct window +500ms so the doubled
  // damage animation has room to land.
  const isPowerRound =
    roundResult === "player-wins" &&
    playerStreak >= POWER_MOVE_THRESHOLD &&
    playerStreak % POWER_MOVE_THRESHOLD === 0;
  const feedbackPhase: FeedbackPhase =
    selectedOption !== null
      ? roundResult === "player-wins" ? "correct" : "incorrect"
      : "hidden";
  const { canContinue, continueNow } = useFeedbackAdvance(feedbackPhase, advanceRound, {
    correctMs: isPowerRound ? CORRECT_FEEDBACK_MS + 500 : undefined,
  });

  // In the 3D arena the Power Move slam is a one-shot inside the viewport (the
  // scene plays the ultimate itself); it clears once the animation has landed.
  useEffect(() => {
    if (!isPowerRound || !use3D) return;
    setPowerFxSeq((n) => n + 1);
    const tm = setTimeout(() => setPowerFxSeq(0), 1300);
    return () => clearTimeout(tm);
  }, [isPowerRound, use3D]);

  // ── Keyboard 1–4 ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (gameStatus !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        answerHandlerRef.current(Number(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gameStatus]);

  // AI think timer — starts each new question. The boss's charge bar is paced
  // by the difficulty's LATEST strike time (see bossChargeProgress): a deadline
  // it never outlasts, without revealing the drawn moment.
  useEffect(() => {
    if (gameStatus !== "playing" || isAnswered || questions.length === 0) return;
    const cfg = DUEL_DIFFICULTY[difficulty];
    const thinkTime = cfg.aiThinkTime[0] + Math.random() * (cfg.aiThinkTime[1] - cfg.aiThinkTime[0]);
    setIsAiThinking(true);
    chargeStartedAtRef.current = performance.now();
    chargeShownRef.current = 0;
    setChargeProgress(0);
    chargeTimerRef.current = setInterval(() => {
      const p = bossChargeProgress(difficulty, performance.now() - chargeStartedAtRef.current);
      if (p - chargeShownRef.current >= CHARGE_MIN_STEP || p === 1) {
        chargeShownRef.current = p;
        setChargeProgress(p);
      }
    }, CHARGE_TICK_MS);
    aiTimerRef.current = setTimeout(() => {
      if (isAnswered) return; // player already answered
      const aiCorrect = Math.random() < cfg.aiCorrectRate;
      setIsAiThinking(false);
      setIsAnswered(true);
      setTotalAnswered((n) => n + 1);

      // The AI struck first — the player never answered this round. Recorded
      // as not-answered so the drill-down matches the accuracy denominator
      // (totalAnswered includes AI-first rounds).
      if (currentQuestion) {
        resultsRef.current.push({
          game: "duel",
          question: currentQuestion.question,
          userAnswer: "",
          correctAnswer: currentQuestion.options[currentQuestion.correctIndex] ?? "",
          correct: false,
        });
        sceneRef.current?.resolveRound(
          aiCorrect ? "boss-overtake" : "boss-miss",
          currentQuestion.correctIndex,
          null,
          (aiCorrect ? playerHp - BASE_DAMAGE : aiHp - BASE_DAMAGE) <= 0,
        );
      }

      if (aiCorrect) {
        applyDamage("player", BASE_DAMAGE);
        setPlayerStreak(0);
        setRoundResult("ai-wins");
      } else {
        applyDamage("ai", BASE_DAMAGE);
        setRoundResult("draw"); // AI answered wrong, no one gets score
      }

      setTimeout(() => {
        if (playerHp - (aiCorrect ? BASE_DAMAGE : 0) <= 0) { setGameStatus("completed"); return; }
        if (aiHp - (!aiCorrect ? BASE_DAMAGE : 0) <= 0) { setGameStatus("completed"); return; }
        advanceRound();
      }, 3000);
    }, thinkTime);

    return () => {
      if (aiTimerRef.current) clearTimeout(aiTimerRef.current);
      if (chargeTimerRef.current) clearInterval(chargeTimerRef.current);
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [queueIndex, gameStatus, isAnswered, questions.length]);

  // ── 3D scene lifecycle (only while playing in 3D — disposed on results) ──
  useEffect(() => {
    if (gameStatus !== "playing" || !use3D) return;
    const el = containerRef.current;
    if (!el) return;
    let scene: DuelScene | null = null;
    try {
      scene = new DuelScene(el, { onRunePick: (index) => answerHandlerRef.current(index) });
      scene.setBossTier(difficultyRef.current);
    } catch (err) {
      console.error("Grammar Duel: WebGL initialisation failed", err);
      scene?.dispose();
      setUse3D(false);
      return;
    }
    sceneRef.current = scene;
    runesSpawnedForRef.current = -1;
    setSceneEpoch((n) => n + 1);
    return () => {
      sceneRef.current = null;
      runesSpawnedForRef.current = -1;
      scene?.dispose();
    };
  }, [gameStatus, use3D]);

  // Spawn the round's spell tablets once per question (also after a scene
  // re-creation, via sceneEpoch).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || gameStatus !== "playing" || !currentQuestion) return;
    if (runesSpawnedForRef.current === queueIndex) return;
    runesSpawnedForRef.current = queueIndex;
    scene.showRunes(currentQuestion.options);
  }, [queueIndex, gameStatus, currentQuestion, sceneEpoch]);

  // Mirror the boss charge into the scene (null = hide) whenever it changes.
  const charging = isAiThinking && !isAnswered;
  useEffect(() => {
    sceneRef.current?.setCharge(charging ? chargeProgress : null);
  }, [charging, chargeProgress, sceneEpoch]);

  const startGame = useCallback(() => {
    if (questions.length === 0) return;
    setUse3D(canUseWebGL());
    setQueueIndex(0);
    usedQIndices.current = new Set([0]);
    setPlayerHp(MAX_HP);
    setAiHp(MAX_HP);
    setPlayerStreak(0);
    setMaxPlayerStreak(0);
    setScore(0);
    setCorrectCount(0);
    setTotalAnswered(0);
    setSelectedOption(null);
    setIsAnswered(false);
    setIsAiThinking(false);
    setRoundResult(null);
    setHitAnimation(null);
    setDamageFx(null);
    setHitSeq(0);
    setShakeParity(false);
    setLastBreakdown(null);
    setMilestone(null);
    setChargeProgress(0);
    setPowerFxSeq(0);
    // Snapshot via getState() — startGame's closure would otherwise capture a
    // stale best across consecutive games.
    setBestBefore(useReadingStore.getState().grammarDuelHighScore);
    setNewBestSeq(0);
    newBestFiredRef.current = false;
    resultsRef.current = [];
    setGameStatus("playing");
  }, [questions]);

  // Round-result SFX lives in an effect (not the AI-timer callback) because
  // the timer path sets the result from inside a state updater, which
  // StrictMode double-invokes — an effect fires exactly once per round. A
  // wrong PLAYER answer thuds; the AI answering first correctly whooshes
  // ("overtaken") — the player never got to answer.
  useEffect(() => {
    if (gameStatus !== "playing" || !isAnswered || roundResult !== "ai-wins") return;
    playSfx(selectedOption !== null ? "wrong" : "overtaken");
  }, [gameStatus, isAnswered, roundResult, selectedOption]);

  useEffect(() => {
    if (gameStatus === "completed") {
      const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
      setGrammarDuelHighScore(score, accuracy);
      setGrammarGameAccuracy(accuracy);
      setGrammarResults([...resultsRef.current]);
      logActivity("grammar_duel_complete", { sessionId: id || undefined, score, accuracy });
      // Achievement-granular event (On Fire): 5+ streak in one game. Separate
      // activity type — doesn't disturb the duel completion counter.
      if (maxPlayerStreak >= 5) {
        logActivity("grammar_hot_streak", {
          sessionId: id || undefined,
          score,
          accuracy,
          details: { mode: difficulty, game: "duel", streak: maxPlayerStreak },
        });
      }
      const session = backup();
      const updated = update(id, session);
      if (!updated) save(session);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus]);

  const handleGenerateNew = async () => {
    const tid = toast.info(t("reading.grammar.games.generatingWait"), { duration: Infinity, position: "bottom-right" });
    try {
      await generateGrammarQuestions();
    } finally {
      toast.dismiss(tid);
    }
  };

  // ── Setup ─────────────────────────────────────────────────────────────────
  if (gameStatus === "setup") {
    const tempo = bossTempo(difficulty);
    return (
      <div className="space-y-5">
        <GameBackButton onBack={onBack} />
        <div className="space-y-1">
          <h3 className="font-bold text-base">{t("reading.grammar.games.duel.name")}</h3>
          <p className="text-sm text-muted-foreground">{t("reading.grammar.games.duel.description")}</p>
        </div>
        {isAutoGenerating ? (
          <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
            <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-center">{t("reading.grammar.games.generating")}</p>
          </div>
        ) : (
          <>
            {/* Difficulty selector */}
            <div className="space-y-1.5">
              <p className="text-xs font-medium text-muted-foreground">{t("reading.grammar.games.duel.opponentLevel")}</p>
              <div className="grid grid-cols-3 gap-2">
                {(["easy", "medium", "hard"] as Difficulty[]).map((d) => (
                  <button
                    key={d}
                    onClick={() => setDifficulty(d)}
                    className={cn(
                      "rounded-lg border py-2 text-sm font-medium transition-all",
                      difficulty === d
                        ? "border-primary bg-primary/10 text-primary"
                        : "border-border text-muted-foreground hover:border-primary/40"
                    )}
                  >
                    {t(`reading.grammar.games.duel.${d}`)}
                  </button>
                ))}
              </div>
              {/* The boss this difficulty fields, and how fast it strikes */}
              <div className="flex items-center gap-3 rounded-lg border border-border bg-muted/40 px-4 py-3">
                <span className={cn("h-9 w-9 shrink-0 rounded-full", BOSS_DOT[difficulty])} aria-hidden />
                <div className="min-w-0">
                  <p className="text-sm font-semibold">{t(`reading.grammar.games.duel.boss.${difficulty}`)}</p>
                  <p className="text-xs text-muted-foreground">{t(`reading.grammar.games.duel.boss.${difficulty}Desc`)}</p>
                  <p className="mt-0.5 text-[11px] text-muted-foreground">
                    {t("reading.grammar.games.duel.boss.stats", tempo)}
                  </p>
                </div>
              </div>
            </div>

            <div className="flex items-center justify-between text-sm text-muted-foreground border rounded-lg px-4 py-3">
              <span>{questions.length} {t("reading.grammar.games.questionsAvailable")}</span>
              {grammarDuelHighScore > 0 && (
                <span className="flex items-center gap-2">
                  <span className="flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                    🏆 {grammarDuelHighScore}
                  </span>
                  {grammarDuelAccuracy > 0 && (
                    <span className="flex items-center gap-1 font-medium text-green-600 dark:text-green-400">
                      🎯 {grammarDuelAccuracy}%
                    </span>
                  )}
                </span>
              )}
            </div>

            <div className="flex gap-2">
              <Button onClick={startGame} className="flex-1" disabled={questions.length === 0 || isGenerating}>
                {t("reading.grammar.games.start")}
              </Button>
              <Button variant="outline" onClick={handleGenerateNew} disabled={isGenerating}>
                {isGenerating ? <LoaderCircle className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
              </Button>
            </div>
          </>
        )}
      </div>
    );
  }

  // ── Completed ─────────────────────────────────────────────────────────────
  if (gameStatus === "completed") {
    const playerWon = aiHp <= 0 || (playerHp > aiHp);
    const accuracy = totalAnswered > 0 ? Math.round((correctCount / totalAnswered) * 100) : 0;
    // Frozen against the start-of-game snapshot — the completion effect has
    // already raised the store best by the time this renders.
    const isNewHigh = score > bestBefore;
    return (
      <GameResultScreen
        onBack={onBack}
        score={score}
        scoreLabel={`${score} pts`}
        scorePrefix={
          <>
            <div className="text-4xl">{playerWon ? "🏆" : "💀"}</div>
            <h3 className={cn("text-2xl font-black", playerWon ? "text-green-600 dark:text-green-400" : "text-red-500")}>
              {playerWon ? t("reading.grammar.games.duel.victory") : t("reading.grammar.games.duel.defeat")}
            </h3>
          </>
        }
        accuracy={accuracy}
        isNewHigh={isNewHigh}
        stats={[
          { label: t("reading.grammar.games.accuracy"), value: `${accuracy}%`, highlight: true },
          { label: t("reading.grammar.games.duel.playerHp"), value: `${playerHp}/${MAX_HP}` },
          { label: t("reading.grammar.games.duel.opponentHp"), value: `${aiHp}/${MAX_HP}` },
        ]}
        onPlayAgain={startGame}
        onGenerateNew={handleGenerateNew}
        isGenerating={isGenerating}
        showGenerateLabel
      />
    );
  }

  // ── Playing ───────────────────────────────────────────────────────────────
  if (!currentQuestion) return null;

  // When the boss struck first, say so above the explanation (the old
  // `!isAnswered` test could never be true inside this already-answered branch).
  const explanation =
    roundResult === "ai-wins" && selectedOption === null
      ? `${t("reading.grammar.games.duel.aiAnswered")} ${currentQuestion.explanation}`
      : currentQuestion.explanation;
  const points = roundResult === "player-wins" ? (isPowerRound ? 200 : 100) : undefined;

  const feedback = isAnswered && roundResult && currentQuestion ? (
    <AnswerFeedback
      isCorrect={roundResult === "player-wins"}
      explanation={explanation}
      points={points}
      canContinue={canContinue}
      onContinue={continueNow}
    />
  ) : null;

  // ── Playing: 3D boss battle ───────────────────────────────────────────────
  if (use3D) {
    const bossName = t(`reading.grammar.games.duel.boss.${difficulty}`);
    const options = currentQuestion.options;
    const chargePercent = Math.round(chargeProgress * 100);
    return (
      <div className="relative space-y-3">
        {milestone && (
          <MilestoneBanner
            key={`mb-${milestone.seq}`}
            message={t("reading.grammar.games.fx.milestone", { count: milestone.streak })}
          />
        )}
        {newBestSeq > 0 && (
          <MilestoneBanner
            key={`nb-${newBestSeq}`}
            message={t("reading.grammar.games.fx.newBest")}
            className="top-12"
          />
        )}
        <div className="flex items-center justify-between">
          <GameBackButton onBack={onBack} />
          <div className="flex items-center gap-3">
            <StreakFlame streak={playerStreak} fxPrefix={GRAMMAR_FX} />
            <span className="text-xs font-semibold text-muted-foreground">
              <AnimatedScore value={score} /> pts
            </span>
          </div>
        </div>

        {/* The question — a scroll above the arena */}
        <div className="rounded-xl border-2 border-orange-500/40 bg-gradient-to-r from-amber-500/15 via-orange-500/10 to-amber-500/15 px-4 py-2.5">
          <div className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.18em] text-orange-600 dark:text-orange-300">
            {currentTopic && <Badge variant="outline" className="h-4 border-orange-400/60 px-1.5 text-[10px] font-semibold normal-case tracking-normal text-orange-700 dark:text-orange-300">{currentTopic.name}</Badge>}
            {t("reading.grammar.games.duel.questionBanner")}
          </div>
          <p className="mt-0.5 text-sm font-semibold leading-snug sm:text-base">{currentQuestion.question}</p>
        </div>

        {/* Arena */}
        <div className="relative select-none overflow-hidden rounded-2xl border-2 border-orange-500/40 bg-[#05030a] shadow-[0_0_45px_-14px_rgba(249,115,22,0.9)]">
          <div
            ref={containerRef}
            className="h-[380px] w-full sm:h-[440px] lg:h-[480px]"
            role="img"
            aria-label={t("reading.grammar.games.duel.arena")}
          />

          {/* HUD: hero plate left, boss plate + charge bar right */}
          <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-2 p-2">
            <BattleHud
              accent="hero"
              label={t("reading.grammar.games.duel.you")}
              hp={playerHp}
              hit={hitAnimation === "player"}
              damage={damageFx?.target === "player" ? damageFx : null}
            />
            <BattleHud
              accent="boss"
              label={bossName}
              hp={aiHp}
              hit={hitAnimation === "ai"}
              damage={damageFx?.target === "ai" ? damageFx : null}
            >
              {charging && (
                <div
                  className="mt-1"
                  role="progressbar"
                  aria-label={t("reading.grammar.games.duel.chargingAria", { percent: chargePercent })}
                  aria-valuemin={0}
                  aria-valuemax={100}
                  aria-valuenow={chargePercent}
                >
                  <div className="flex items-center justify-between text-[10px] font-semibold text-amber-300">
                    <span>{t("reading.grammar.games.duel.charging")}</span>
                    <span className="flex items-center gap-0.5" aria-hidden>
                      {[0, 1, 2].map((i) => (
                        <span
                          key={i}
                          className="h-1.5 w-1.5 rounded-full bg-amber-300 animate-dot-bounce"
                          style={{ animationDelay: `${i * 150}ms` }}
                        />
                      ))}
                    </span>
                  </div>
                  <div className="h-1.5 overflow-hidden rounded-full bg-white/10">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-amber-400 to-red-500 transition-[width] duration-150 ease-linear"
                      style={{ width: `${chargePercent}%` }}
                    />
                  </div>
                </div>
              )}
            </BattleHud>
          </div>

          {/* Hurt flash — red vignette when the hero takes damage */}
          {hitAnimation === "player" && (
            <div
              key={`hurt-${hitSeq}`}
              className="pointer-events-none absolute inset-0 z-30 animate-hurt-flash bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(239,68,68,0.5)_100%)]"
            />
          )}

          {/* Power Move slam — one-shot per power round; the scene plays the spell */}
          {powerFxSeq > 0 && (
            <div className="pointer-events-none absolute inset-0 z-40 flex items-center justify-center">
              <div key={`pmf-${powerFxSeq}`} className="absolute inset-0 bg-white animate-power-flash" />
              <div key={`pms-${powerFxSeq}`} className="text-center animate-power-slam">
                <Zap className="h-16 w-16 text-yellow-400 mx-auto drop-shadow-lg" fill="currentColor" />
                <p className="text-3xl font-black text-yellow-300 drop-shadow-lg">
                  {t("reading.grammar.games.duel.powerMove")}
                </p>
              </div>
            </div>
          )}

          {lastBreakdown && (
            <PointPopup
              key={`pp-${lastBreakdown.seq}`}
              breakdown={lastBreakdown}
              fxPrefix={GRAMMAR_FX}
              className="right-3 top-24"
            />
          )}
        </div>

        {/* Answers — tap a chip (or a spell tablet in the arena, or press 1–4) */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
          {options.map((opt, i) => {
            const isSelected = selectedOption === i;
            const isCorrect = i === currentQuestion.correctIndex;
            return (
              <button
                key={`${i}-${opt}`}
                type="button"
                onClick={() => !isAnswered && handleAnswer(i)}
                disabled={isAnswered}
                className={cn(
                  "flex items-center gap-2 rounded-xl border-2 bg-slate-950/60 px-3 py-2 text-left text-sm font-semibold text-slate-100 transition-all",
                  "hover:bg-slate-900/70 disabled:cursor-not-allowed",
                  ANSWER_STYLES[i].border,
                  isAnswered
                    ? isCorrect
                      ? "border-emerald-400 bg-emerald-500/20 text-emerald-100"
                      : isSelected
                        ? "border-red-400 bg-red-500/20 text-red-200"
                        : "border-slate-700 text-slate-500 opacity-60"
                    : "active:scale-[0.98]",
                )}
              >
                <span
                  className={cn(
                    "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-slate-950",
                    ANSWER_STYLES[i].dot,
                    isAnswered && !isSelected && !isCorrect && "opacity-50",
                  )}
                >
                  {String.fromCharCode(65 + i)}
                </span>
                <span className="flex-1 leading-tight">{opt}</span>
              </button>
            );
          })}
        </div>

        {feedback}
        <p className="text-center text-[11px] text-muted-foreground sm:hidden">
          {t("reading.grammar.games.duel.touchControls")}
        </p>
        <p className="hidden text-center text-[11px] text-muted-foreground sm:block">
          {t("reading.grammar.games.duel.controls")}
        </p>
      </div>
    );
  }

  // ── Playing: 2D duel (WebGL unavailable) ──────────────────────────────────
  return (
    <div
      className={cn(
        "relative space-y-4",
        hitAnimation === "player" && (shakeParity ? "animate-duel-shake-a" : "animate-duel-shake-b")
      )}
    >
      {milestone && (
        <MilestoneBanner
          key={`mb-${milestone.seq}`}
          message={t("reading.grammar.games.fx.milestone", { count: milestone.streak })}
        />
      )}
      {newBestSeq > 0 && (
        <MilestoneBanner
          key={`nb-${newBestSeq}`}
          message={t("reading.grammar.games.fx.newBest")}
          className="top-12"
        />
      )}
      <GameBackButton onBack={onBack} />

      {/* Hurt flash — red vignette when the player takes damage. Keyed per
          hit so the one-shot fade replays. */}
      {hitAnimation === "player" && (
        <div
          key={`hurt-${hitSeq}`}
          className="fixed inset-0 z-40 pointer-events-none animate-hurt-flash bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(239,68,68,0.5)_100%)]"
        />
      )}

      {/* Power Move slam — one-shot per power round (streak 3, 6, 9…), gone
          once the round advances. The old persistent overlay bounced over the
          game for the rest of the match. */}
      {isPowerRound && (
        <div className="fixed inset-0 z-50 pointer-events-none flex items-center justify-center">
          <div key={`pm-${playerStreak}`} className="absolute inset-0 bg-white animate-power-flash" />
          <div className="text-center animate-power-slam">
            <Zap className="h-16 w-16 text-yellow-500 mx-auto drop-shadow-lg" fill="currentColor" />
            <p className="text-3xl font-black text-yellow-500 drop-shadow-lg">
              {t("reading.grammar.games.duel.powerMove")}
            </p>
          </div>
        </div>
      )}

      {/* HP Bars */}
      <div className="grid grid-cols-2 gap-3">
        {/* Player */}
        <div className={cn("relative rounded-xl border-2 p-3 space-y-1.5 transition-all",
          hitAnimation === "player" ? "border-red-500 bg-red-50 dark:bg-red-900/20 animate-pulse" : "border-blue-400 dark:border-blue-600")}>
          {/* Floating damage number (cleared by applyDamage after 1.2s). */}
          {damageFx?.target === "player" && (
            <span
              key={`dmg-${damageFx.seq}`}
              className="pointer-events-none absolute inset-x-0 top-5 z-10 text-center text-2xl font-black text-red-500 drop-shadow animate-damage-float"
            >
              -{damageFx.amount}
            </span>
          )}
          <div className="flex justify-center">
            <Image src="/duel-player.svg" alt="Player" width={48} height={48} priority />
          </div>
          <div className="flex items-center gap-1.5">
            <Shield className="h-4 w-4 text-blue-500" />
            <span className="text-xs font-bold text-blue-600 dark:text-blue-400">{t("reading.grammar.games.duel.you")}</span>
            {playerStreak >= 2 && (
              <span className="ml-auto">
                <StreakFlame streak={playerStreak} fxPrefix={GRAMMAR_FX} />
              </span>
            )}
          </div>
          {/* Bar color follows HP (blue → amber → red); the indicator's
              built-in transition-all animates both width and color. Pulses
              when critically low. (The old --progress-color style was dead —
              the indicator hardcodes its own background.) */}
          <Progress
            value={(playerHp / MAX_HP) * 100}
            className={cn(
              "h-3",
              playerHp > 40 ? "[&>div]:bg-blue-500" : playerHp > 20 ? "[&>div]:bg-amber-500" : "[&>div]:bg-red-500",
              playerHp <= 20 && "animate-pulse"
            )}
          />
          <p className={cn("text-xs font-semibold text-right",
            playerHp > 40 ? "text-blue-600 dark:text-blue-400" : playerHp > 20 ? "text-amber-500" : "text-red-500"
          )}>
            {playerHp}/{MAX_HP}
          </p>
        </div>

        {/* AI Opponent */}
        <div className={cn("relative rounded-xl border-2 p-3 space-y-1.5 transition-all",
          hitAnimation === "ai" ? "border-green-500 bg-green-50 dark:bg-green-900/20 animate-pulse"
            : isAiThinking ? "border-amber-400 dark:border-amber-600"
            : "border-red-400 dark:border-red-600")}>
          {damageFx?.target === "ai" && (
            <span
              key={`dmg-${damageFx.seq}`}
              className={cn(
                "pointer-events-none absolute inset-x-0 top-5 z-10 text-center font-black drop-shadow animate-damage-float",
                damageFx.power ? "text-3xl text-amber-500" : "text-2xl text-red-500"
              )}
            >
              -{damageFx.amount}
            </span>
          )}
          <div className={cn("flex justify-center", isAiThinking && "animate-pulse")}>
            <Image src="/duel-opponent.svg" alt="AI Opponent" width={48} height={48} priority />
          </div>
          <div className="flex items-center gap-1.5">
            <Swords className="h-4 w-4 text-red-500" />
            <span className="text-xs font-bold text-red-600 dark:text-red-400">{t("reading.grammar.games.duel.opponent")}</span>
            {isAiThinking && (
              <span className="ml-auto flex items-center gap-0.5" aria-hidden>
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 rounded-full bg-red-400 animate-dot-bounce"
                    style={{ animationDelay: `${i * 150}ms` }}
                  />
                ))}
              </span>
            )}
          </div>
          <Progress
            value={(aiHp / MAX_HP) * 100}
            className={cn(
              "h-3",
              aiHp > 40 ? "[&>div]:bg-red-500" : aiHp > 20 ? "[&>div]:bg-red-600" : "[&>div]:bg-red-700",
              aiHp <= 20 && "animate-pulse"
            )}
          />
          <p className={cn("text-xs font-semibold text-right",
            aiHp > 40 ? "text-red-500" : aiHp > 20 ? "text-amber-500" : "text-red-600"
          )}>
            {aiHp}/{MAX_HP}
          </p>
        </div>
      </div>

      {/* Score */}
      <div className="flex items-center justify-between text-xs text-muted-foreground">
        <span>{t("reading.grammar.games.score")}: <strong className="text-foreground"><AnimatedScore value={score} /></strong></span>
        {currentTopic && <Badge variant="outline" className="text-xs">{currentTopic.name}</Badge>}
      </div>

      {/* Question */}
      <div className="relative border rounded-xl p-4 space-y-3">
        {isAnswered && roundResult === "player-wins" && lastBreakdown && (
          <PointPopup key={`pp-${lastBreakdown.seq}`} breakdown={lastBreakdown} fxPrefix={GRAMMAR_FX} />
        )}
        <p className="text-sm font-semibold">{currentQuestion.question}</p>
        <div className="space-y-2">
          {currentQuestion.options.map((opt, i) => {
            const isSelected = selectedOption === i;
            const isCorrect = i === currentQuestion.correctIndex;
            return (
              <button
                key={i}
                onClick={() => !isAnswered && handleAnswer(i)}
                disabled={isAnswered}
                className={cn(
                  "w-full text-left px-4 py-2.5 rounded-lg border text-sm transition-all",
                  isAnswered
                    ? isCorrect
                      ? "border-green-500 bg-green-50 dark:bg-green-900/20 text-green-800 dark:text-green-200 font-medium"
                      : isSelected
                      ? "border-red-400 bg-red-50 dark:bg-red-900/20 text-red-700 dark:text-red-300"
                      : "opacity-50 cursor-not-allowed border-border"
                    : "border-border hover:border-primary/50 hover:bg-muted/50 cursor-pointer active:bg-primary/10"
                )}
              >
                {opt}
              </button>
            );
          })}
        </div>
      </div>

      {/* Round result feedback */}
      {feedback}
    </div>
  );
}
