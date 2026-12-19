"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  RefreshCw,
  LoaderCircle,
  Orbit,
  Rocket,
  ChevronLeft,
  ChevronRight,
  ScanSearch,
} from "lucide-react";
import { toast } from "sonner";
import { useReadingStore } from "@/store/reading";
import useReadingAssistant from "@/hooks/useReadingAssistant";
import { useHistoryStore } from "@/store/history";
import { cn } from "@/utils/style";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import {
  GameBackButton,
  GameModeSelector,
  AnswerFeedback,
  useFeedbackAdvance,
  type FeedbackPhase,
} from "./GrammarGames";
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
import { GalaxyScene } from "./grammarGalaxyScene";
import { computeGalaxyPoints, splitGalaxySentence, QUESTION_TIME } from "./grammarGalaxyScore";

interface Props {
  onBack: () => void;
}

/** Neon accent per answer lane (A–D) for the HTML control strip. */
const ANSWER_STYLES = [
  { border: "border-cyan-400/70", dot: "bg-cyan-400" },
  { border: "border-fuchsia-400/70", dot: "bg-fuchsia-400" },
  { border: "border-amber-400/70", dot: "bg-amber-400" },
  { border: "border-lime-400/70", dot: "bg-lime-400" },
] as const;

export default function GrammarGalaxy({ onBack }: Props) {
  const { t } = useTranslation();
  const {
    grammarTopics,
    grammarGalaxyChallenges,
    activeGenerations,
    grammarGalaxyHighScore,
    grammarGalaxyAccuracy,
    setGrammarGalaxyHighScore,
    setGrammarGameAccuracy,
    setGrammarResults,
    id,
    backup,
  } = useReadingStore();
  const { generateGrammarGalaxyContent } = useReadingAssistant();
  const { update, save } = useHistoryStore();

  const [gameStatus, setGameStatus] = useState<GrammarGameStatus>("setup");
  const [mode, setMode] = useState<GrammarGameMode>("practice");
  const [challenges, setChallenges] = useState<GrammarGalaxyChallenge[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [selectedLane, setSelectedLane] = useState(1);
  const [result, setResult] = useState<"pending" | "correct" | "incorrect">("pending");
  const [locked, setLocked] = useState(false);
  const [eliminated, setEliminated] = useState<number[]>([]);
  const [hintsThisRound, setHintsThisRound] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(QUESTION_TIME);
  const [sceneFailed, setSceneFailed] = useState(false);

  // Game-juice state (see GameFx.tsx).
  const [lastBreakdown, setLastBreakdown] = useState<(PointBreakdown & { seq: number }) | null>(null);
  const [milestone, setMilestone] = useState<{ streak: number; seq: number } | null>(null);
  const [bestBefore, setBestBefore] = useState(0);
  const [newBestSeq, setNewBestSeq] = useState(0);
  const newBestFiredRef = useRef(false);
  const fxSeqRef = useRef(0);

  // 3D scene
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<GalaxyScene | null>(null);
  const [sceneEpoch, setSceneEpoch] = useState(0);
  const gatePickRef = useRef<(index: number) => void>(() => {});

  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const lockedRef = useRef(false);
  // Per-round outcomes for the teacher drill-down (ReadingStore.grammarResults).
  // Keyed `${roundIndex}|${sentence}` so timeout writes from inside double-invoked
  // state updaters (StrictMode) stay idempotent.
  const resultsRef = useRef<Map<string, GrammarResultEntry>>(new Map());

  const isGenerating = !!activeGenerations["grammar-galaxy"];
  const isAutoGenerating = isGenerating && challenges.length === 0;

  const currentChallenge = challenges[roundIndex] ?? null;
  const topicName = grammarTopics.find((tp) => tp.id === currentChallenge?.topicId)?.name ?? "";

  // Render-synced mirrors — read by the timer / keyboard / 3D callbacks so they
  // never act on stale closures.
  const currentRef = useRef<GrammarGalaxyChallenge | null>(null);
  currentRef.current = currentChallenge;
  const selectedLaneRef = useRef(selectedLane);
  selectedLaneRef.current = selectedLane;
  const eliminatedRef = useRef(eliminated);
  eliminatedRef.current = eliminated;
  const timeLeftRef = useRef(timeLeft);
  timeLeftRef.current = timeLeft;
  const hintsRef = useRef(hintsThisRound);
  hintsRef.current = hintsThisRound;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const streakRef = useRef(streak);
  streakRef.current = streak;
  const bestBeforeRef = useRef(bestBefore);
  bestBeforeRef.current = bestBefore;

  // ── Sync store cache → local challenges ──────────────────────────────────
  useEffect(() => {
    if (grammarGalaxyChallenges.length > 0) {
      setChallenges(grammarGalaxyChallenges);
    }
  }, [grammarGalaxyChallenges]);

  // ── Auto-generate on first entry if cache is empty ───────────────────────
  useEffect(() => {
    if (grammarGalaxyChallenges.length === 0 && grammarTopics.length > 0 && !activeGenerations["grammar-galaxy"]) {
      const tid = toast.info(t("reading.grammar.games.generatingWait"), { duration: Infinity, position: "bottom-right" });
      generateGrammarGalaxyContent().finally(() => { toast.dismiss(tid); });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // ── 3D scene lifecycle (only while playing — unmounts on results) ────────
  useEffect(() => {
    if (gameStatus !== "playing") return;
    const el = containerRef.current;
    if (!el) return;
    let scene: GalaxyScene | null = null;
    try {
      scene = new GalaxyScene(el, {
        onGatePick: (index) => gatePickRef.current(index),
      });
    } catch (err) {
      console.error("Grammar Galaxy: WebGL initialisation failed", err);
      setSceneFailed(true);
      return;
    }
    setSceneFailed(false);
    sceneRef.current = scene;
    setSceneEpoch((n) => n + 1);
    return () => {
      sceneRef.current = null;
      scene?.dispose();
    };
  }, [gameStatus]);

  // New question → rebuild the four gates in the scene.
  useEffect(() => {
    if (gameStatus !== "playing") return;
    const scene = sceneRef.current;
    const challenge = challenges[roundIndex];
    if (!scene || !challenge) return;
    scene.setOptions(challenge.options);
    scene.setSelected(1);
  }, [gameStatus, roundIndex, challenges, sceneEpoch]);

  // Steering highlight
  useEffect(() => {
    sceneRef.current?.setSelected(selectedLane);
  }, [selectedLane, sceneEpoch]);

  // ── Round resolution (called when the ship crosses the gate) ─────────────
  const finalizeRound = useCallback((correct: boolean, challenge: GrammarGalaxyChallenge) => {
    if (correct) {
      const newStreak = streakRef.current + 1;
      const breakdown = computeGalaxyPoints({
        arcade: mode === "arcade",
        timeLeft: timeLeftRef.current,
        newStreak,
        hintsUsedThisRound: hintsRef.current,
      });
      fxSeqRef.current += 1;
      setLastBreakdown({
        ...breakdown,
        perfect: mode === "arcade" && breakdown.timeBonus >= 25 && hintsRef.current === 0,
        seq: fxSeqRef.current,
      });
      setScore((s) => s + breakdown.total);
      setStreak(newStreak);
      setMaxStreak((ms) => Math.max(ms, newStreak));
      setCorrectCount((c) => c + 1);

      playSfx("correct");
      if (STREAK_MILESTONES.includes(newStreak)) {
        playSfx("streak");
        setMilestone({ streak: newStreak, seq: fxSeqRef.current });
        burstConfetti({ count: 24, spread: 55 });
      }
      const best = bestBeforeRef.current;
      if (best > 0 && scoreRef.current + breakdown.total > best && !newBestFiredRef.current) {
        newBestFiredRef.current = true;
        setNewBestSeq(fxSeqRef.current);
        playSfx("newBest");
        burstConfetti({ count: 40, spread: 70 });
      }
    } else {
      setStreak(0);
      setLastBreakdown(null);
      // Wrong-answer SFX fires from the result effect below (also covers timeout).
    }

    setResult(correct ? "correct" : "incorrect");
    sceneRef.current?.showResult(correct, challenge.correctIndex);
  }, [mode]);

  // ── Lock in an answer → ship launches through that gate ──────────────────
  const handleLockIn = useCallback((lane: number) => {
    if (lockedRef.current || result !== "pending" || !currentChallenge) return;
    if (lane < 0 || lane > 3 || eliminatedRef.current.includes(lane)) return;
    lockedRef.current = true;
    if (timerRef.current) clearInterval(timerRef.current);
    setSelectedLane(lane);
    setLocked(true);

    const challenge = currentChallenge;
    const correct = lane === challenge.correctIndex;
    resultsRef.current.set(`${roundIndex}|${challenge.sentence}`, {
      game: "galaxy",
      question: challenge.sentence,
      userAnswer: challenge.options[lane] ?? "",
      correctAnswer: challenge.options[challenge.correctIndex] ?? "",
      correct,
    });

    const scene = sceneRef.current;
    if (scene) {
      scene.setSelected(lane);
      scene.launch(lane, () => finalizeRound(correct, challenge));
    } else {
      finalizeRound(correct, challenge);
    }
  }, [result, currentChallenge, roundIndex, finalizeRound]);

  // The 3D canvas reports gate clicks/taps through this ref.
  gatePickRef.current = (index: number) => handleLockIn(index);

  const handleSteer = useCallback((dir: -1 | 1) => {
    if (lockedRef.current || result !== "pending") return;
    setSelectedLane((prev) => {
      let next = prev + dir;
      while (next >= 0 && next < 4 && eliminatedRef.current.includes(next)) next += dir;
      if (next < 0 || next > 3) return prev;
      return next;
    });
  }, [result]);

  const handleScan = useCallback(() => {
    if (lockedRef.current || result !== "pending" || mode === "mastery" || !currentChallenge) return;
    const elim = eliminatedRef.current;
    if (elim.length >= 2) return;
    const candidates = [0, 1, 2, 3].filter(
      (i) => i !== currentChallenge.correctIndex && i !== selectedLaneRef.current && !elim.includes(i),
    );
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const next = [...elim, pick];
    setEliminated(next);
    setHintsThisRound((h) => h + 1);
    sceneRef.current?.setEliminated(next);
    playSfx("tick");
  }, [result, mode, currentChallenge]);

  // ── Arcade / Mastery countdown ───────────────────────────────────────────
  useEffect(() => {
    if (gameStatus !== "playing" || mode === "practice" || result !== "pending" || locked) {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          if (timerRef.current) clearInterval(timerRef.current);
          const c = currentRef.current;
          if (c) {
            resultsRef.current.set(`${roundIndex}|${c.sentence}`, {
              game: "galaxy",
              question: c.sentence,
              userAnswer: "",
              correctAnswer: c.options[c.correctIndex] ?? "",
              correct: false,
            });
            sceneRef.current?.showTimeout(c.correctIndex);
          }
          setStreak(0);
          lockedRef.current = true;
          setLocked(true);
          setResult("incorrect");
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameStatus, mode, result, locked, roundIndex]);

  // Wrong-answer SFX lives in an effect (not the timeout callback) because the
  // timeout path sets result from inside a state updater, which StrictMode
  // double-invokes — an effect fires exactly once per round.
  useEffect(() => {
    if (gameStatus === "playing" && result === "incorrect") {
      playSfx("wrong");
    }
  }, [gameStatus, result]);

  // Countdown tick for the final 3 seconds (arcade / mastery only).
  useEffect(() => {
    if (
      gameStatus === "playing" &&
      mode !== "practice" &&
      result === "pending" &&
      locked === false &&
      timeLeft > 0 &&
      timeLeft <= 3
    ) {
      playSfx("tick");
    }
  }, [timeLeft, gameStatus, mode, result, locked]);

  // ── Keyboard controls ────────────────────────────────────────────────────
  const keyHandlersRef = useRef({ steer: handleSteer, lock: handleLockIn });
  keyHandlersRef.current = { steer: handleSteer, lock: handleLockIn };

  useEffect(() => {
    if (gameStatus !== "playing") return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || target?.isContentEditable) return;
      if (e.key === "ArrowLeft" || e.key.toLowerCase() === "a") {
        e.preventDefault();
        keyHandlersRef.current.steer(-1);
      } else if (e.key === "ArrowRight" || e.key.toLowerCase() === "d") {
        e.preventDefault();
        keyHandlersRef.current.steer(1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        keyHandlersRef.current.lock(selectedLaneRef.current);
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        keyHandlersRef.current.lock(Number(e.key) - 1);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gameStatus]);

  // ── Game start / advance ─────────────────────────────────────────────────
  const startGame = useCallback(() => {
    if (challenges.length === 0) return;
    setRoundIndex(0);
    setSelectedLane(1);
    setResult("pending");
    lockedRef.current = false;
    setLocked(false);
    setEliminated([]);
    setHintsThisRound(0);
    setTimeLeft(QUESTION_TIME);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setLastBreakdown(null);
    setMilestone(null);
    // Snapshot via getState() — startGame's closure would otherwise capture a
    // stale best across consecutive games.
    setBestBefore(useReadingStore.getState().grammarGalaxyHighScore);
    setNewBestSeq(0);
    newBestFiredRef.current = false;
    resultsRef.current.clear();
    setGameStatus("playing");
  }, [challenges]);

  const advanceRound = useCallback(() => {
    const nextIndex = roundIndex + 1;
    if (nextIndex >= challenges.length) {
      setGameStatus("completed");
      return;
    }
    setRoundIndex(nextIndex);
    setSelectedLane(1);
    setResult("pending");
    lockedRef.current = false;
    setLocked(false);
    setEliminated([]);
    setHintsThisRound(0);
    setTimeLeft(QUESTION_TIME);
    setLastBreakdown(null);
  }, [roundIndex, challenges.length]);

  const feedbackPhase: FeedbackPhase = result === "pending" ? "hidden" : result;
  const { canContinue, continueNow } = useFeedbackAdvance(feedbackPhase, advanceRound);

  // ── Save on completion ───────────────────────────────────────────────────
  useEffect(() => {
    if (gameStatus === "completed" && challenges.length > 0) {
      const accuracy = challenges.length > 0 ? Math.round((correctCount / challenges.length) * 100) : 0;
      setGrammarGalaxyHighScore(score, accuracy);
      setGrammarGameAccuracy(accuracy);
      setGrammarResults(Array.from(resultsRef.current.values()));
      logActivity("grammar_galaxy_complete", { sessionId: id || undefined, score, accuracy });
      // Achievement-granular event (On Fire): 5+ streak in one game.
      if (maxStreak >= 5) {
        logActivity("grammar_hot_streak", {
          sessionId: id || undefined,
          score,
          accuracy,
          details: { mode, game: "galaxy", streak: maxStreak },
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
      await generateGrammarGalaxyContent();
    } finally {
      toast.dismiss(tid);
    }
  };

  // ── Render: Setup ─────────────────────────────────────────────────────────
  if (gameStatus === "setup") {
    return (
      <div className="space-y-5">
        <GameBackButton onBack={onBack} />
        <div className="space-y-1">
          <h3 className="font-bold text-base flex items-center gap-2">
            <Orbit className="h-4 w-4 text-indigo-500" />
            {t("reading.grammar.games.galaxy.name")}
          </h3>
          <p className="text-sm text-muted-foreground">{t("reading.grammar.games.galaxy.description")}</p>
        </div>

        {isAutoGenerating && (
          <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
            <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-center">{t("reading.grammar.games.galaxy.generating")}</p>
          </div>
        )}

        {!isAutoGenerating && <GameModeSelector mode={mode} onChange={setMode} />}

        {!isAutoGenerating && (
          <>
            <div className="flex items-center justify-between text-sm text-muted-foreground border rounded-lg px-4 py-3">
              <span>{t("reading.grammar.games.rounds", { count: challenges.length })}</span>
              {grammarGalaxyHighScore > 0 && (
                <span className="flex items-center gap-2">
                  <span className="flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                    🏆 {grammarGalaxyHighScore}
                  </span>
                  {grammarGalaxyAccuracy > 0 && (
                    <span className="flex items-center gap-1 font-medium text-green-600 dark:text-green-400">
                      🎯 {grammarGalaxyAccuracy}%
                    </span>
                  )}
                </span>
              )}
            </div>
            <div className="flex gap-2">
              <Button onClick={startGame} className="flex-1" disabled={challenges.length === 0 || isGenerating}>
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

  // ── Render: Completed ─────────────────────────────────────────────────────
  if (gameStatus === "completed") {
    const accuracy = challenges.length > 0 ? Math.round((correctCount / challenges.length) * 100) : 0;
    const isNewHigh = score > bestBefore;
    return (
      <GameResultScreen
        onBack={onBack}
        score={score}
        accuracy={accuracy}
        isNewHigh={isNewHigh}
        stats={[
          { label: t("reading.grammar.games.accuracy"), value: `${accuracy}%`, highlight: true },
          { label: t("reading.grammar.games.streak"), value: maxStreak },
          { label: t("reading.grammar.games.rounds", { count: challenges.length }), value: `${correctCount}/${challenges.length}` },
        ]}
        onPlayAgain={startGame}
        onGenerateNew={handleGenerateNew}
        isGenerating={isGenerating}
        showGenerateLabel
      />
    );
  }

  // ── Render: Playing ───────────────────────────────────────────────────────
  if (!currentChallenge) return null;
  const options = currentChallenge.options;
  const correctOption = options[currentChallenge.correctIndex] ?? "";
  const sentenceParts = splitGalaxySentence(currentChallenge.sentence);
  const canInteract = result === "pending" && !locked;
  const scannerLeft = 2 - eliminated.length;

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
          {mode !== "practice" && (
            <span
              className={cn(
                "text-lg font-bold tabular-nums",
                timeLeft <= 3
                  ? "text-red-500 animate-urgent-pulse"
                  : timeLeft <= 7
                    ? "text-red-500 animate-pulse"
                    : "text-muted-foreground",
              )}
            >
              {timeLeft}s
            </span>
          )}
          <StreakFlame streak={streak} fxPrefix={GRAMMAR_FX} />
          <span className="text-xs font-semibold text-muted-foreground">
            <AnimatedScore value={score} /> pts
          </span>
        </div>
      </div>

      <Progress value={(roundIndex / challenges.length) * 100} className="h-1.5" />
      <div className="flex items-center justify-between gap-2">
        <Badge variant="outline" className="text-xs">{topicName}</Badge>
        <span className="text-xs text-muted-foreground">{roundIndex + 1} / {challenges.length}</span>
      </div>

      {/* 3D viewport */}
      <div className="relative select-none overflow-hidden rounded-2xl border-2 border-indigo-500/50 bg-[#040114] shadow-[0_0_45px_-14px_rgba(99,102,241,0.9)]">
        <div
          ref={containerRef}
          className="h-[380px] w-full sm:h-[460px] lg:h-[500px]"
          role="img"
          aria-label={t("reading.grammar.games.galaxy.name")}
        />

        {sceneFailed && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center px-6 text-center text-sm text-slate-300">
            {t("reading.grammar.games.galaxy.webglUnavailable")}
          </div>
        )}

        {/* Timer bar */}
        {mode !== "practice" && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300 transition-[width] duration-1000 ease-linear"
              style={{ width: `${(timeLeft / QUESTION_TIME) * 100}%` }}
            />
          </div>
        )}

        {/* Question hologram */}
        <div className="pointer-events-none absolute inset-x-0 top-0 flex justify-center px-3 pt-3">
          <div className="max-w-[94%] rounded-2xl border border-cyan-300/40 bg-slate-950/70 px-4 py-2 text-center shadow-[0_0_28px_rgba(34,211,238,0.25)] backdrop-blur-md">
            <div className="text-[10px] font-semibold uppercase tracking-[0.2em] text-cyan-300/80">
              {t("reading.grammar.games.galaxy.prompt")}
            </div>
            <p className="mt-0.5 text-sm font-semibold leading-snug text-white sm:text-base">
              {sentenceParts.map((part, i) => (
                <span key={i}>
                  {part}
                  {i < sentenceParts.length - 1 && (
                    <span className="mx-1 inline-block min-w-[3rem] rounded-md border-b-2 border-cyan-300 bg-cyan-400/15 px-2 text-center text-cyan-200">
                      ?
                    </span>
                  )}
                </span>
              ))}
            </p>
          </div>
        </div>

        {result !== "pending" && lastBreakdown && (
          <PointPopup
            key={`pp-${lastBreakdown.seq}`}
            breakdown={lastBreakdown}
            fxPrefix={GRAMMAR_FX}
            className="right-3 top-28"
          />
        )}

        {/* Bottom HUD controls */}
        <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-3">
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => handleSteer(-1)}
              disabled={!canInteract}
              aria-label={t("reading.grammar.games.galaxy.left")}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-cyan-300/40 bg-slate-950/70 text-cyan-200 backdrop-blur transition hover:border-cyan-200 hover:bg-cyan-400/20 active:scale-95 disabled:opacity-40"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => handleSteer(1)}
              disabled={!canInteract}
              aria-label={t("reading.grammar.games.galaxy.right")}
              className="flex h-11 w-11 items-center justify-center rounded-full border border-cyan-300/40 bg-slate-950/70 text-cyan-200 backdrop-blur transition hover:border-cyan-200 hover:bg-cyan-400/20 active:scale-95 disabled:opacity-40"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
            {mode !== "mastery" && (
              <button
                type="button"
                onClick={handleScan}
                disabled={!canInteract || scannerLeft <= 0}
                title={t("reading.grammar.games.galaxy.scannerHint")}
                className="flex h-11 items-center gap-1.5 rounded-full border border-fuchsia-300/40 bg-slate-950/70 px-3 text-xs font-semibold text-fuchsia-200 backdrop-blur transition hover:border-fuchsia-200 hover:bg-fuchsia-400/20 active:scale-95 disabled:opacity-40"
              >
                <ScanSearch className="h-4 w-4" />
                <span className="hidden sm:inline">{t("reading.grammar.games.galaxy.scanner")}</span>
                <span className="rounded-full bg-fuchsia-400/20 px-1.5 text-[10px] tabular-nums">{scannerLeft}</span>
              </button>
            )}
          </div>
          <button
            type="button"
            onClick={() => handleLockIn(selectedLane)}
            disabled={!canInteract || eliminated.includes(selectedLane)}
            className="flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-amber-400 px-4 text-sm font-bold text-white shadow-[0_0_25px_rgba(217,70,239,0.55)] transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Rocket className="h-4 w-4" />
            {t("reading.grammar.games.galaxy.lockIn")}
          </button>
        </div>
      </div>

      {/* Answer control strip */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {options.map((opt, i) => {
          const isSelected = selectedLane === i;
          const isElim = eliminated.includes(i);
          const isCorrectReveal = result !== "pending" && i === currentChallenge.correctIndex;
          const isWrongReveal = result === "incorrect" && i === selectedLane && i !== currentChallenge.correctIndex;
          return (
            <button
              key={`${i}-${opt}`}
              type="button"
              onClick={() => handleLockIn(i)}
              disabled={isElim || locked || result !== "pending"}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 bg-slate-950/60 px-3 py-2 text-left text-sm font-semibold text-slate-100 transition-all",
                "hover:bg-slate-900/70 disabled:cursor-not-allowed",
                ANSWER_STYLES[i].border,
                isSelected && !isElim && "-translate-y-0.5 ring-2 ring-white/70 shadow-[0_0_18px_rgba(125,211,252,0.35)]",
                isElim && "border-slate-600 text-slate-500 opacity-35 line-through",
                isCorrectReveal && "border-emerald-400 bg-emerald-500/15 text-emerald-200",
                isWrongReveal && "border-red-500 bg-red-500/15 text-red-200",
              )}
            >
              <span
                className={cn(
                  "flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[11px] font-black text-slate-950",
                  ANSWER_STYLES[i].dot,
                  isElim && "opacity-50",
                )}
              >
                {String.fromCharCode(65 + i)}
              </span>
              <span className="flex-1 leading-tight">{opt}</span>
            </button>
          );
        })}
      </div>

      <p className="hidden text-center text-[11px] text-muted-foreground sm:block">
        {t("reading.grammar.games.galaxy.controls")}
      </p>

      {/* Feedback */}
      {result !== "pending" && (
        <AnswerFeedback
          isCorrect={result === "correct"}
          explanation={
            result === "correct"
              ? currentChallenge.explanation
              : `${t("reading.grammar.games.galaxy.correctAnswer")}: ${correctOption}. ${currentChallenge.explanation}`
          }
          canContinue={canContinue}
          onContinue={continueNow}
        />
      )}
    </div>
  );
}
