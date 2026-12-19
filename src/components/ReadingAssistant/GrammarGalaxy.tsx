"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import {
  RefreshCw,
  LoaderCircle,
  Orbit,
  ChevronLeft,
  ChevronRight,
  ScanSearch,
  Rocket,
} from "lucide-react";
import { toast } from "sonner";
import { useReadingStore } from "@/store/reading";
import useReadingAssistant from "@/hooks/useReadingAssistant";
import { useHistoryStore } from "@/store/history";
import { cn } from "@/utils/style";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { GameBackButton, GameModeSelector } from "./GrammarGames";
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
import {
  computeGalaxyPoints,
  splitGalaxySentence,
  galaxySpeedMultiplier,
  galaxyWallSpeed,
  GALAXY_APPROACH_SECONDS,
  GALAXY_APPROACH_DISTANCE,
} from "./grammarGalaxyScore";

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

/** How long the "correct / incorrect" result toast lingers after a wall passes. */
const RESULT_TOAST_MS = 4500;
/** Pause between the last wall passing and the result screen. */
const RUN_END_LINGER_MS = 1500;

interface PassResult {
  seq: number;
  correct: boolean;
  correctAnswer: string;
  explanation: string;
}

/**
 * Grammar Galaxy 3D — a continuous space-runner grammar game.
 *
 * Gate walls (4 holographic answer gates each) stream toward the ship
 * non-stop. Steer the ship into a lane (← →, 1–4, tap a gate, or tap an answer
 * chip) and the lane the ship is in when the wall reaches it is the answer.
 * There is no launch button and no "Continue": the next question's gates are
 * already on their way while the result of the last one flashes past.
 */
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
  const [activeIndex, setActiveIndex] = useState(0);
  const [approachProgress, setApproachProgress] = useState(0);
  const [speedMult, setSpeedMult] = useState(1);
  const [selectedLane, setSelectedLane] = useState(1);
  const [eliminated, setEliminated] = useState<number[]>([]);
  const [hintsThisRound, setHintsThisRound] = useState(0);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [lastResult, setLastResult] = useState<PassResult | null>(null);
  const [launched, setLaunched] = useState(false);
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

  // Wall ids → challenge index (a wall carries the question it was spawned for).
  const wallToChallengeRef = useRef<Map<number, number>>(new Map());
  const nextWallIdRef = useRef(1);

  // Scene callbacks → latest handlers (assigned every render).
  const passHandlerRef = useRef<(wallId: number, lane: number) => void>(() => {});
  const approachHandlerRef = useRef<(progress: number) => void>(() => {});
  const pickHandlerRef = useRef<(wallId: number, index: number) => void>(() => {});

  // Timers
  const resultClearTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const completeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Per-round outcomes for the teacher drill-down (ReadingStore.grammarResults).
  // Keyed `${index}|${sentence}` so writes stay idempotent.
  const resultsRef = useRef<Map<string, GrammarResultEntry>>(new Map());

  const isGenerating = !!activeGenerations["grammar-galaxy"];
  const isAutoGenerating = isGenerating && challenges.length === 0;

  // ── Render-synced mirrors ────────────────────────────────────────────────
  // Read by the Three.js callbacks / keyboard handlers so they never act on
  // stale closures.
  const challengesRef = useRef(challenges);
  challengesRef.current = challenges;
  const modeRef = useRef(mode);
  modeRef.current = mode;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const selectedLaneRef = useRef(selectedLane);
  selectedLaneRef.current = selectedLane;
  const eliminatedRef = useRef(eliminated);
  eliminatedRef.current = eliminated;
  const hintsRef = useRef(hintsThisRound);
  hintsRef.current = hintsThisRound;
  const scoreRef = useRef(score);
  scoreRef.current = score;
  const streakRef = useRef(streak);
  streakRef.current = streak;
  const speedMultRef = useRef(speedMult);
  speedMultRef.current = speedMult;
  const bestBeforeRef = useRef(bestBefore);
  bestBeforeRef.current = bestBefore;
  const approachProgressRef = useRef(approachProgress);
  approachProgressRef.current = approachProgress;
  // Launch! is one-shot per wall — these track whether the current wall was launched
  // through (and at what approach progress, which sets the speed bonus).
  const launchedRef = useRef(false);
  const launchedWallIdRef = useRef<number | null>(null);
  const launchProgressRef = useRef<number | null>(null);

  const displayIndex = Math.min(activeIndex, Math.max(0, challenges.length - 1));
  const currentChallenge = challenges[displayIndex] ?? null;
  const topicName = grammarTopics.find((tp) => tp.id === currentChallenge?.topicId)?.name ?? "";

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

  // ── Clear pending timers on unmount ──────────────────────────────────────
  useEffect(() => {
    return () => {
      if (resultClearTimerRef.current) clearTimeout(resultClearTimerRef.current);
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
    };
  }, []);

  /** Spawn the gate wall for challenge `idx`, `offset` units behind the spawn line. */
  const spawnWallForIndex = useCallback((idx: number, offset: number) => {
    const scene = sceneRef.current;
    const ch = challengesRef.current[idx];
    if (!scene || !ch) return;
    const wallId = nextWallIdRef.current++;
    wallToChallengeRef.current.set(wallId, idx);
    scene.spawnWall(wallId, ch.options, offset);
  }, []);

  // ── 3D scene lifecycle (only while playing — unmounts on results) ────────
  // Each new scene instance gets the stream started right here (once per
  // creation) so a wall can never be spawned twice into the same scene.
  useEffect(() => {
    if (gameStatus !== "playing") return;
    const el = containerRef.current;
    if (!el) return;
    let scene: GalaxyScene | null = null;
    try {
      scene = new GalaxyScene(el, {
        onWallPass: (wallId, lane) => passHandlerRef.current(wallId, lane),
        onApproach: (_wallId, progress) => approachHandlerRef.current(progress),
        onGatePick: (wallId, index) => pickHandlerRef.current(wallId, index),
      });
    } catch (err) {
      console.error("Grammar Galaxy: WebGL initialisation failed", err);
      setSceneFailed(true);
      return;
    }
    setSceneFailed(false);
    sceneRef.current = scene;

    // Start the stream: the active wall + the next one queued behind it.
    wallToChallengeRef.current.clear();
    nextWallIdRef.current = 1;
    scene.setSelectedLane(selectedLaneRef.current);
    scene.setSpeed(galaxyWallSpeed(modeRef.current, streakRef.current));
    const idx = activeIndexRef.current;
    spawnWallForIndex(idx, 0);
    if (challengesRef.current[idx + 1]) {
      spawnWallForIndex(idx + 1, GALAXY_APPROACH_DISTANCE);
    }

    setSceneEpoch((n) => n + 1);
    return () => {
      sceneRef.current = null;
      scene?.dispose();
    };
  }, [gameStatus, spawnWallForIndex]);

  // Steering highlight (also re-applies after a scene (re)creation).
  useEffect(() => {
    sceneRef.current?.setSelectedLane(selectedLane);
  }, [selectedLane, sceneEpoch]);

  // ── A wall reached the ship plane → the ship's lane is the answer ────────
  const handlePass = useCallback((wallId: number, lane: number) => {
    const idx = wallToChallengeRef.current.get(wallId);
    if (idx == null) return;
    wallToChallengeRef.current.delete(wallId);
    const ch = challengesRef.current[idx];
    const scene = sceneRef.current;
    if (!ch) return;

    const correct = lane === ch.correctIndex;
    resultsRef.current.set(`${idx}|${ch.sentence}`, {
      game: "galaxy",
      question: ch.sentence,
      userAnswer: ch.options[lane] ?? "",
      correctAnswer: ch.options[ch.correctIndex] ?? "",
      correct,
    });

    // Burst / beacon / shake on the wall that just passed.
    scene?.resolveWall(wallId, correct, ch.correctIndex);

    // Did the player Launch through this wall? Then the launch progress sets
    // the speed bonus (earlier launch → bigger bonus, Arcade only).
    const launchProgress = launchedWallIdRef.current === wallId ? launchProgressRef.current : null;

    fxSeqRef.current += 1;
    const currentMode = modeRef.current;

    if (correct) {
      const newStreak = streakRef.current + 1;
      const breakdown = computeGalaxyPoints({
        arcade: currentMode === "arcade",
        launchProgress,
        newStreak,
        hintsUsedThisRound: hintsRef.current,
      });
      const newScore = scoreRef.current + breakdown.total;
      scoreRef.current = newScore;
      streakRef.current = newStreak;
      setScore(newScore);
      setStreak(newStreak);
      setMaxStreak((ms) => Math.max(ms, newStreak));
      setCorrectCount((c) => c + 1);
      setLastBreakdown({
        ...breakdown,
        perfect: currentMode === "arcade" && breakdown.timeBonus >= 25 && hintsRef.current === 0,
        seq: fxSeqRef.current,
      });

      playSfx("correct");
      if (STREAK_MILESTONES.includes(newStreak)) {
        playSfx("streak");
        setMilestone({ streak: newStreak, seq: fxSeqRef.current });
        burstConfetti({ count: 24, spread: 55 });
      }
      const best = bestBeforeRef.current;
      if (best > 0 && newScore > best && !newBestFiredRef.current) {
        newBestFiredRef.current = true;
        setNewBestSeq(fxSeqRef.current);
        playSfx("newBest");
        burstConfetti({ count: 40, spread: 70 });
      }

      // A hotter run makes the next gates arrive faster (Arcade / Mastery only).
      const nextMult = galaxySpeedMultiplier(currentMode, newStreak);
      speedMultRef.current = nextMult;
      setSpeedMult(nextMult);
      scene?.setSpeed(galaxyWallSpeed(currentMode, newStreak));
    } else {
      streakRef.current = 0;
      setStreak(0);
      setLastBreakdown(null);
      playSfx("wrong");
      // A miss lets the player catch their breath — back to base speed.
      const resetMult = galaxySpeedMultiplier(currentMode, 0);
      speedMultRef.current = resetMult;
      setSpeedMult(resetMult);
      scene?.setSpeed(galaxyWallSpeed(currentMode, 0));
    }

    setLastResult({
      seq: fxSeqRef.current,
      correct,
      correctAnswer: ch.options[ch.correctIndex] ?? "",
      explanation: ch.explanation,
    });
    if (resultClearTimerRef.current) clearTimeout(resultClearTimerRef.current);
    resultClearTimerRef.current = setTimeout(() => {
      resultClearTimerRef.current = null;
      setLastResult(null);
    }, RESULT_TOAST_MS);

    // Launch is a one-shot per wall — re-arm it for the next wall.
    launchedRef.current = false;
    launchedWallIdRef.current = null;
    launchProgressRef.current = null;
    setLaunched(false);

    const nextIndex = idx + 1;
    if (nextIndex >= challengesRef.current.length) {
      // Run over — let the burst / toast land, then show the result screen.
      activeIndexRef.current = nextIndex;
      setActiveIndex(nextIndex);
      setApproachProgress(1);
      if (completeTimerRef.current) clearTimeout(completeTimerRef.current);
      completeTimerRef.current = setTimeout(() => {
        completeTimerRef.current = null;
        setGameStatus("completed");
      }, RUN_END_LINGER_MS);
      return;
    }

    // Next question is already flying in — just adopt it as the active one.
    activeIndexRef.current = nextIndex;
    setActiveIndex(nextIndex);
    eliminatedRef.current = [];
    setEliminated([]);
    hintsRef.current = 0;
    setHintsThisRound(0);

    // Keep two walls in the pipeline so the stream never runs dry.
    const ahead = nextIndex + 1;
    if (ahead < challengesRef.current.length) {
      spawnWallForIndex(ahead, GALAXY_APPROACH_DISTANCE);
    }
  }, [spawnWallForIndex]);

  passHandlerRef.current = handlePass;
  approachHandlerRef.current = (progress: number) => {
    if (gameStatus === "playing") setApproachProgress(progress);
  };

  // ── Steering ─────────────────────────────────────────────────────────────
  const selectLane = useCallback((index: number) => {
    if (index < 0 || index > 3) return;
    if (eliminatedRef.current.includes(index)) return;
    if (selectedLaneRef.current === index) return;
    selectedLaneRef.current = index;
    setSelectedLane(index);
    sceneRef.current?.setSelectedLane(index);
    playSfx("tick");
  }, []);

  const handleSteer = useCallback((dir: -1 | 1) => {
    const prev = selectedLaneRef.current;
    let next = prev + dir;
    while (next >= 0 && next < 4 && eliminatedRef.current.includes(next)) next += dir;
    if (next < 0 || next > 3 || next === prev) return;
    selectedLaneRef.current = next;
    setSelectedLane(next);
    sceneRef.current?.setSelectedLane(next);
    playSfx("tick");
  }, []);

  // Clicking / tapping a 3D gate steers the ship into that lane.
  pickHandlerRef.current = (wallId: number, index: number) => {
    const idx = wallToChallengeRef.current.get(wallId);
    if (idx == null || idx !== activeIndexRef.current) return;
    if (eliminatedRef.current.includes(index)) return;
    selectLane(index);
  };

  const handleScan = useCallback(() => {
    if (modeRef.current === "mastery") return;
    const idx = activeIndexRef.current;
    const ch = challengesRef.current[idx];
    if (!ch) return;
    const elim = eliminatedRef.current;
    if (elim.length >= 2) return;
    const candidates = [0, 1, 2, 3].filter(
      (i) => i !== ch.correctIndex && i !== selectedLaneRef.current && !elim.includes(i),
    );
    if (candidates.length === 0) return;
    const pick = candidates[Math.floor(Math.random() * candidates.length)];
    const next = [...elim, pick];
    eliminatedRef.current = next;
    setEliminated(next);
    hintsRef.current += 1;
    setHintsThisRound(hintsRef.current);
    let wallId: number | null = null;
    for (const [wid, ci] of wallToChallengeRef.current.entries()) {
      if (ci === idx) wallId = wid;
    }
    if (wallId != null) sceneRef.current?.eliminateGate(wallId, pick);
    playSfx("tick");
  }, []);

  // ── Launch! — warp through the approaching gate for a speed bonus ────────
  const handleLaunch = useCallback(() => {
    if (launchedRef.current) return;
    const idx = activeIndexRef.current;
    if (idx >= challengesRef.current.length) return;
    let wallId: number | null = null;
    for (const [wid, ci] of wallToChallengeRef.current.entries()) {
      if (ci === idx) wallId = wid;
    }
    if (wallId == null) return;
    const scene = sceneRef.current;
    if (!scene || !scene.launchWall(wallId)) return;
    launchedRef.current = true;
    launchedWallIdRef.current = wallId;
    launchProgressRef.current = approachProgressRef.current;
    setLaunched(true);
    playSfx("tick");
  }, []);

  // ── Keyboard controls ────────────────────────────────────────────────────
  const keyHandlersRef = useRef({ steer: handleSteer, select: selectLane, scan: handleScan, launch: handleLaunch });
  keyHandlersRef.current = { steer: handleSteer, select: selectLane, scan: handleScan, launch: handleLaunch };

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
        keyHandlersRef.current.launch();
      } else if (["1", "2", "3", "4"].includes(e.key)) {
        e.preventDefault();
        keyHandlersRef.current.select(Number(e.key) - 1);
      } else if (e.key.toLowerCase() === "s") {
        e.preventDefault();
        keyHandlersRef.current.scan();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gameStatus]);

  // ── Game start ───────────────────────────────────────────────────────────
  const startGame = useCallback(() => {
    if (challengesRef.current.length === 0) return;
    if (resultClearTimerRef.current) {
      clearTimeout(resultClearTimerRef.current);
      resultClearTimerRef.current = null;
    }
    if (completeTimerRef.current) {
      clearTimeout(completeTimerRef.current);
      completeTimerRef.current = null;
    }
    wallToChallengeRef.current.clear();
    nextWallIdRef.current = 1;

    activeIndexRef.current = 0;
    setActiveIndex(0);
    setApproachProgress(0);
    const baseMult = galaxySpeedMultiplier(modeRef.current, 0);
    speedMultRef.current = baseMult;
    setSpeedMult(baseMult);
    selectedLaneRef.current = 1;
    setSelectedLane(1);
    eliminatedRef.current = [];
    setEliminated([]);
    hintsRef.current = 0;
    setHintsThisRound(0);
    launchedRef.current = false;
    launchedWallIdRef.current = null;
    launchProgressRef.current = null;
    setLaunched(false);
    scoreRef.current = 0;
    setScore(0);
    streakRef.current = 0;
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setLastBreakdown(null);
    setLastResult(null);
    setMilestone(null);
    // Snapshot via getState() — startGame's closure would otherwise capture a
    // stale best across consecutive games.
    setBestBefore(useReadingStore.getState().grammarGalaxyHighScore);
    setNewBestSeq(0);
    newBestFiredRef.current = false;
    resultsRef.current.clear();
    setGameStatus("playing");
  }, []);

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
  const runFinished = activeIndex >= challenges.length;
  const options = currentChallenge.options;
  const sentenceParts = splitGalaxySentence(currentChallenge.sentence);
  const scannerLeft = 2 - eliminated.length;
  const canInteract = !runFinished && !sceneFailed;
  const approachSeconds = mode === "practice" ? 0 : GALAXY_APPROACH_SECONDS[mode];
  const secondsLeft =
    approachSeconds > 0
      ? Math.max(0, Math.ceil(((1 - approachProgress) * approachSeconds) / Math.max(speedMult, 0.5)))
      : 0;
  const overallProgress =
    ((Math.min(activeIndex, challenges.length) + (runFinished ? 0 : approachProgress)) / challenges.length) * 100;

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
                secondsLeft <= 2
                  ? "text-red-500 animate-urgent-pulse"
                  : secondsLeft <= 4
                    ? "text-red-500 animate-pulse"
                    : "text-muted-foreground",
              )}
            >
              {secondsLeft}s
            </span>
          )}
          <StreakFlame streak={streak} fxPrefix={GRAMMAR_FX} />
          <span className="text-xs font-semibold text-muted-foreground">
            <AnimatedScore value={score} /> pts
          </span>
        </div>
      </div>

      <Progress value={overallProgress} className="h-1.5" />
      <div className="flex items-center justify-between gap-2">
        <Badge variant="outline" className="text-xs">{topicName}</Badge>
        <span className="text-xs text-muted-foreground">{displayIndex + 1} / {challenges.length}</span>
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

        {/* Wall-approach bar (drains as the next gate wall arrives) */}
        {mode !== "practice" && (
          <div className="pointer-events-none absolute inset-x-0 top-0 h-1 bg-white/10">
            <div
              className="h-full bg-gradient-to-r from-cyan-400 via-fuchsia-400 to-amber-300"
              style={{ width: `${Math.max(0, Math.min(100, (1 - approachProgress) * 100))}%` }}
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

        {lastBreakdown && (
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
            onClick={handleLaunch}
            disabled={!canInteract || launched}
            title={t("reading.grammar.games.galaxy.launchHint")}
            className="flex h-11 items-center gap-2 rounded-full bg-gradient-to-r from-indigo-500 via-fuchsia-500 to-amber-400 px-4 text-sm font-bold text-white shadow-[0_0_25px_rgba(217,70,239,0.55)] transition hover:brightness-110 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <Rocket className="h-4 w-4" />
            {t("reading.grammar.games.galaxy.lockIn")}
          </button>
        </div>
      </div>

      {/* Answer lanes — tap a chip to fly the ship into that lane */}
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {options.map((opt, i) => {
          const isSelected = selectedLane === i;
          const isElim = eliminated.includes(i);
          return (
            <button
              key={`${i}-${opt}`}
              type="button"
              onClick={() => selectLane(i)}
              disabled={isElim || !canInteract}
              className={cn(
                "flex items-center gap-2 rounded-xl border-2 bg-slate-950/60 px-3 py-2 text-left text-sm font-semibold text-slate-100 transition-all",
                "hover:bg-slate-900/70 disabled:cursor-not-allowed",
                ANSWER_STYLES[i].border,
                isSelected && !isElim && "-translate-y-0.5 ring-2 ring-white/70 shadow-[0_0_18px_rgba(125,211,252,0.35)]",
                isElim && "border-slate-600 text-slate-500 opacity-35 line-through",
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

      {/* Non-blocking result toast for the wall that just passed */}
      <div className="min-h-[72px]">
        {lastResult && (
          <div
            key={`lr-${lastResult.seq}`}
            className={cn(
              "animate-in fade-in slide-in-from-bottom-1 duration-200 rounded-xl border-2 px-4 py-2.5",
              lastResult.correct
                ? "border-emerald-400 bg-emerald-500/10"
                : "border-red-400 bg-red-500/10",
            )}
          >
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-0.5">
              <span
                className={cn(
                  "text-sm font-bold",
                  lastResult.correct
                    ? "text-emerald-600 dark:text-emerald-300"
                    : "text-red-600 dark:text-red-400",
                )}
              >
                {lastResult.correct
                  ? t("reading.grammar.games.correct")
                  : t("reading.grammar.games.incorrect")}
              </span>
              {!lastResult.correct && (
                <span className="text-xs font-medium text-muted-foreground">
                  {t("reading.grammar.games.galaxy.correctAnswer")}:{" "}
                  <span className="font-semibold text-emerald-600 dark:text-emerald-300">
                    {lastResult.correctAnswer}
                  </span>
                </span>
              )}
            </div>
            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">{lastResult.explanation}</p>
          </div>
        )}
      </div>

      <p className="text-center text-[11px] text-muted-foreground sm:hidden">
        {t("reading.grammar.games.galaxy.touchControls")}
      </p>
      <p className="hidden text-center text-[11px] text-muted-foreground sm:block">
        {t("reading.grammar.games.galaxy.controls")}
      </p>
    </div>
  );
}
