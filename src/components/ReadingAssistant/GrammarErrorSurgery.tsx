"use client";
import { useState, useEffect, useCallback, useRef } from "react";
import { useTranslation } from "react-i18next";
import { RefreshCw, Stethoscope, ScanLine, Syringe, HeartPulse, LoaderCircle } from "lucide-react";
import { toast } from "sonner";
import { useReadingStore } from "@/store/reading";
import useReadingAssistant from "@/hooks/useReadingAssistant";
import { useHistoryStore } from "@/store/history";
import { cn } from "@/utils/style";
import { Button } from "@/components/ui/button";
import { Progress } from "@/components/ui/progress";
import { Badge } from "@/components/ui/badge";
import { GameBackButton, GameModeSelector, AnswerFeedback, useFeedbackAdvance, type FeedbackPhase } from "./GrammarGames";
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
import { SurgeryScene } from "./grammarSurgeryScene";
import { canUseWebGL } from "./grammar3dShared";
import { moveScanCursor, splitSentenceTokens } from "./grammarSurgeryLayout";

/**
 * Seconds per timed round. Mastery's patient arrives CRITICAL — a much shorter
 * clock and no topic hint are what set it apart from Arcade (which pays the
 * speed bonus in `computeSurgeryPoints`; that formula is deliberately untouched
 * and still assumes Arcade's 20 s). Practice is untimed.
 */
const ROUND_SECONDS: Record<GrammarGameMode, number> = { practice: 0, arcade: 20, mastery: 12 };
const roundSeconds = (mode: GrammarGameMode): number => ROUND_SECONDS[mode] || ROUND_SECONDS.arcade;
/** When the countdown turns red, then starts flashing — scaled with the round length. */
const warnAt = (seconds: number) => Math.round(seconds * 0.35);
const urgentAt = (seconds: number) => Math.round(seconds * 0.15);

/** Mastery: a pulsing red plate where the topic badge would be — the topic is a hint Mastery doesn't give. */
function CriticalBadge({ label }: { label: string }) {
  return (
    <Badge variant="outline" className="animate-pulse border-red-400 bg-red-500/10 text-xs font-bold tracking-wide text-red-600 dark:border-red-500 dark:bg-red-500/15 dark:text-red-300">
      <HeartPulse className="mr-1 h-3 w-3" />
      {label}
    </Badge>
  );
}

/** Neon accent per answer (A–D) for the HTML chips — matches the 3D implant rims. */
const ANSWER_STYLES = [
  { border: "border-cyan-400/70", dot: "bg-cyan-400" },
  { border: "border-fuchsia-400/70", dot: "bg-fuchsia-400" },
  { border: "border-amber-400/70", dot: "bg-amber-400" },
  { border: "border-lime-400/70", dot: "bg-lime-400" },
] as const;

function shuffleArray<T>(arr: T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

/** Locate the token-index span of errorWord within the sentence token array.
 *  Returns null if not found. Handles both single-word and multi-word errorWords.
 */
function computeErrorSpan(
  tokens: string[],
  errorWord: string
): { start: number; end: number } | null {
  const strip = (w: string) => w.toLowerCase().replace(/[,.:;?!'"()]+$/g, "");
  const errorTokens = errorWord.split(/\s+/).map(strip);
  for (let i = 0; i <= tokens.length - errorTokens.length; i++) {
    if (errorTokens.every((et, j) => strip(tokens[i + j]) === et)) {
      return { start: i, end: i + errorTokens.length - 1 };
    }
  }
  return null;
}

interface Props { onBack: () => void }

/**
 * Surgery scoring, extracted verbatim from the old inline math in
 * `handleCorrectionSelect` so the breakdown (base / time / streak) can be
 * surfaced to the UI (PointPopup). Do NOT change the formula.
 */
function computeSurgeryPoints(opts: {
  arcade: boolean;
  timeLeft: number;
  /** Streak AFTER this correct answer (streak + 1). */
  newStreak: number;
}): PointBreakdown {
  let pts = 100;
  let timeBonus = 0;
  if (opts.arcade) {
    timeBonus = Math.round((opts.timeLeft / 20) * 50);
    pts += timeBonus;
  }
  let streakBonus = 0;
  if (opts.newStreak >= 3) {
    streakBonus = Math.floor(pts * 0.1 * Math.min(opts.newStreak - 2, 5));
    pts += streakBonus;
  }
  return { base: 100, timeBonus, streakBonus, hintPenalty: 0, total: pts };
}

export default function GrammarErrorSurgery({ onBack }: Props) {
  const { t } = useTranslation();
  const {
    grammarTopics,
    grammarErrorChallenges,
    activeGenerations,
    grammarSurgeryHighScore,
    grammarSurgeryAccuracy,
    setGrammarSurgeryHighScore,
    setGrammarGameAccuracy,
    setGrammarResults,
    id,
    backup,
  } = useReadingStore();
  const { generateErrorSurgeryContent } = useReadingAssistant();
  const { update, save } = useHistoryStore();

  const [gameStatus, setGameStatus] = useState<GrammarGameStatus>("setup");
  const [mode, setMode] = useState<GrammarGameMode>("practice");
  const [challenges, setChallenges] = useState<ErrorSurgeryChallenge[]>([]);
  const [roundIndex, setRoundIndex] = useState(0);
  const [selectedWord, setSelectedWord] = useState<string | null>(null);
  const [selectedSpan, setSelectedSpan] = useState<{ start: number; end: number } | null>(null);
  const [result, setResult] = useState<"pending" | "correct" | "incorrect">("pending");
  const [showOptions, setShowOptions] = useState(false);
  const [correctionOptions, setCorrectionOptions] = useState<string[]>([]);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [correctCount, setCorrectCount] = useState(0);
  const [timeLeft, setTimeLeft] = useState(ROUND_SECONDS.arcade);
  const isGenerating = !!activeGenerations["grammar-surgery"];
  const isAutoGenerating = isGenerating && challenges.length === 0;
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Per-round outcomes for the teacher drill-down (ReadingStore.grammarResults).
  // Keyed `${roundIndex}|${sentence}` so timeout-path writes from inside
  // double-invoked state updaters (StrictMode) stay idempotent.
  const resultsRef = useRef<Map<string, GrammarResultEntry>>(new Map());
  // Render-synced mirror of currentChallenge — the round timer's interval
  // closure must read the live challenge without going through a state updater.
  const currentChallengeRef = useRef<ErrorSurgeryChallenge | null>(null);

  // Game-juice state (see GameFx.tsx). `seq` keys each event so the popup /
  // banner components remount (replaying their one-shot animations) per answer.
  const [lastBreakdown, setLastBreakdown] = useState<(PointBreakdown & { seq: number }) | null>(null);
  const [milestone, setMilestone] = useState<{ streak: number; seq: number } | null>(null);
  // `bestBefore` snapshots the store best at game start (the store only keeps a
  // max); the ref makes the in-game banner a one-shot per game, and the
  // snapshot freezes `isNewHigh` for the result screen (recomputing it from
  // the store would self-cancel once the completion effect raises the best).
  const [bestBefore, setBestBefore] = useState(0);
  const [newBestSeq, setNewBestSeq] = useState(0);
  const newBestFiredRef = useRef(false);
  const fxSeqRef = useRef(0);

  // 3D operating theatre. `use3D` is decided when a game starts (WebGL probe)
  // and drops to false if the scene cannot be created — the 2D layout below is
  // a complete fallback, so play is never blocked by a missing GPU.
  const [use3D, setUse3D] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const sceneRef = useRef<SurgeryScene | null>(null);
  const [sceneEpoch, setSceneEpoch] = useState(0);
  // The round the sentence cards / the outcome were last staged for (-1 = none yet).
  const sentenceSpawnedForRef = useRef(-1);
  const resolvedForRoundRef = useRef(-1);
  // Scene callbacks → latest handlers (assigned every render).
  const wordHandlerRef = useRef<(tokenIndex: number) => void>(() => {});
  const trayHandlerRef = useRef<(optionIndex: number) => void>(() => {});
  // The fix the player picked this round (index into correctionOptions; null = none / timed out).
  const [pickedIndex, setPickedIndex] = useState<number | null>(null);
  // Keyboard scanner cursor (token index) — mirrored into the scene as a hover.
  const [cursor, setCursor] = useState<number | null>(null);
  // Replayed per wrong answer / timeout: the one-shot red hurt flash over the theatre.
  const [hurt, setHurt] = useState<{ seq: number } | null>(null);
  // Mastery opens with the critical-patient briefing in the instruction strip, until the first scan.
  const [criticalIntro, setCriticalIntro] = useState(false);

  // ── Sync store cache → local challenges ──────────────────────────────────
  useEffect(() => {
    if (grammarErrorChallenges.length > 0) {
      setChallenges(grammarErrorChallenges);
    }
  }, [grammarErrorChallenges]);

  // ── Auto-generate on first entry if cache is empty ───────────────────────
  useEffect(() => {
    if (grammarErrorChallenges.length === 0 && grammarTopics.length > 0 && !activeGenerations["grammar-surgery"]) {
      const tid = toast.info(t("reading.grammar.games.generatingWait"), { duration: Infinity, position: "bottom-right" });
      generateErrorSurgeryContent().finally(() => { toast.dismiss(tid); });
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Bound the hurt flash's lifetime (also covers reduced-motion, where the
  // CSS animation that normally fades it out is disabled).
  useEffect(() => {
    if (!hurt) return;
    const tm = setTimeout(() => setHurt(null), 700);
    return () => clearTimeout(tm);
  }, [hurt]);

  const currentChallenge = challenges[roundIndex] ?? null;
  currentChallengeRef.current = currentChallenge;
  const topicName = grammarTopics.find((t) => t.id === currentChallenge?.topicId)?.name ?? "";
  const words = currentChallenge ? splitSentenceTokens(currentChallenge.sentence) : [];
  // Mastery = the critical patient (see ROUND_SECONDS): timed hardest, no topic hint, alarm in the theatre.
  const critical = mode === "mastery";
  const seconds = roundSeconds(mode);

  useEffect(() => {
    if (!criticalIntro) return;
    const tm = setTimeout(() => setCriticalIntro(false), 4000);
    return () => clearTimeout(tm);
  }, [criticalIntro]);
  // The first scan ends the briefing: the strip goes back to the step it is on.
  useEffect(() => {
    if (selectedSpan) setCriticalIntro(false);
  }, [selectedSpan]);

  // ── Build correction options for the selected error word ─────────────────
  const buildCorrectionOptions = useCallback((challenge: ErrorSurgeryChallenge): string[] => {
    const distractors = (challenge.distractors ?? [])
      .filter(w => w && w.trim().length > 0)
      .slice(0, 3);
    return shuffleArray([challenge.correction, ...distractors]);
  }, []);

  const handleWordClick = useCallback((word: string, index: number, tokens: string[]) => {
    if (result !== "pending" || !currentChallenge) return;
    const errorSpan = computeErrorSpan(tokens, currentChallenge.errorWord);
    if (errorSpan && index >= errorSpan.start && index <= errorSpan.end) {
      // Tapped within the error phrase — auto-expand selection to cover the full phrase
      setSelectedWord(currentChallenge.errorWord);
      setSelectedSpan(errorSpan);
    } else {
      setSelectedWord(word);
      setSelectedSpan({ start: index, end: index });
    }
    setCorrectionOptions(buildCorrectionOptions(currentChallenge));
    setShowOptions(true);
  }, [result, currentChallenge, buildCorrectionOptions]);

  const handleCorrectionSelect = useCallback((correction: string) => {
    if (!currentChallenge) return;
    if (timerRef.current) clearInterval(timerRef.current);

    const isCorrect =
      selectedWord?.toLowerCase().replace(/[,.]$/, "") === currentChallenge.errorWord.toLowerCase().replace(/[,.]$/, "") &&
      correction.toLowerCase() === currentChallenge.correction.toLowerCase();

    resultsRef.current.set(`${roundIndex}|${currentChallenge.sentence}`, {
      game: "surgery",
      question: currentChallenge.sentence,
      userAnswer: `${selectedWord ?? ""} → ${correction}`,
      correctAnswer: `${currentChallenge.errorWord} → ${currentChallenge.correction}`,
      correct: isCorrect,
    });

    // Which implant was picked — the scene stages it, the chips colour it.
    setPickedIndex(correctionOptions.indexOf(correction));

    if (isCorrect) {
      const newStreak = streak + 1;
      const breakdown = computeSurgeryPoints({ arcade: mode === "arcade", timeLeft, newStreak });
      fxSeqRef.current += 1;
      setLastBreakdown({
        ...breakdown,
        perfect: mode === "arcade" && breakdown.timeBonus >= 25,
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
      // First time this game's running total passes the previous best score.
      if (bestBefore > 0 && score + breakdown.total > bestBefore && !newBestFiredRef.current) {
        newBestFiredRef.current = true;
        setNewBestSeq(fxSeqRef.current);
        playSfx("newBest");
        burstConfetti({ count: 40, spread: 70 });
      }
    } else {
      setStreak(0);
      setLastBreakdown(null);
      // Wrong-answer SFX fires from the result effect below (it also covers
      // the timeout path).
    }

    setResult(isCorrect ? "correct" : "incorrect");
    setShowOptions(false);
    // Auto-advance + Continue button handled by useFeedbackAdvance.
  }, [currentChallenge, selectedWord, streak, score, bestBefore, roundIndex, mode, timeLeft, correctionOptions]);

  const startGame = useCallback(() => {
    if (challenges.length === 0) return;
    setUse3D(canUseWebGL());
    setRoundIndex(0);
    setScore(0);
    setStreak(0);
    setMaxStreak(0);
    setCorrectCount(0);
    setSelectedWord(null);
    setSelectedSpan(null);
    setResult("pending");
    setShowOptions(false);
    setPickedIndex(null);
    setCursor(null);
    setHurt(null);
    setCriticalIntro(mode === "mastery");
    setTimeLeft(roundSeconds(mode));
    setLastBreakdown(null);
    setMilestone(null);
    resolvedForRoundRef.current = -1;
    // Snapshot via getState() — startGame's closure would otherwise capture a
    // stale best across consecutive games.
    setBestBefore(useReadingStore.getState().grammarSurgeryHighScore);
    setNewBestSeq(0);
    newBestFiredRef.current = false;
    resultsRef.current.clear();
    setGameStatus("playing");
  }, [challenges, mode]);

  const advanceRound = useCallback(() => {
    const nextIndex = roundIndex + 1;
    if (nextIndex >= challenges.length) {
      setGameStatus("completed");
    } else {
      setRoundIndex(nextIndex);
      setSelectedWord(null);
      setSelectedSpan(null);
      setResult("pending");
      setPickedIndex(null);
      setCursor(null);
      setTimeLeft(roundSeconds(mode));
    }
  }, [roundIndex, challenges.length, mode]);

  const feedbackPhase: FeedbackPhase = result === "pending" ? "hidden" : result;
  const { canContinue, continueNow } = useFeedbackAdvance(feedbackPhase, advanceRound);

  // ── Arcade / Mastery countdown timer ─────────────────────────────────────
  useEffect(() => {
    if (gameStatus !== "playing" || mode === "practice" || result !== "pending") {
      if (timerRef.current) clearInterval(timerRef.current);
      return;
    }
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          // Time's up — count as incorrect, advance
          const c = currentChallengeRef.current;
          if (c) {
            resultsRef.current.set(`${roundIndex}|${c.sentence}`, {
              game: "surgery",
              question: c.sentence,
              userAnswer: "",
              correctAnswer: `${c.errorWord} → ${c.correction}`,
              correct: false,
            });
          }
          setStreak(0);
          setResult("incorrect");
          setShowOptions(false);
          // Feedback flow (wrong-answer duration + Continue button) is owned
          // by useFeedbackAdvance, triggered by the result flip above.
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [gameStatus, mode, result, roundIndex]);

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
      timeLeft > 0 &&
      timeLeft <= urgentAt(seconds)
    ) {
      playSfx("tick");
    }
  }, [timeLeft, gameStatus, mode, result, seconds]);

  useEffect(() => {
    if (gameStatus === "completed" && challenges.length > 0) {
      const accuracy = challenges.length > 0 ? Math.round((correctCount / challenges.length) * 100) : 0;
      setGrammarSurgeryHighScore(score, accuracy);
      setGrammarGameAccuracy(accuracy);
      setGrammarResults(Array.from(resultsRef.current.values()));
      logActivity("grammar_surgery_complete", { sessionId: id || undefined, score, accuracy });
      // Achievement-granular event (On Fire): 5+ streak in one game. Separate
      // activity type — doesn't disturb the surgery completion counter.
      if (maxStreak >= 5) {
        logActivity("grammar_hot_streak", {
          sessionId: id || undefined,
          score,
          accuracy,
          details: { mode, game: "surgery", streak: maxStreak },
        });
      }
      const session = backup();
      const updated = update(id, session);
      if (!updated) save(session);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [gameStatus]);

  // ══ 3D operating theatre ═════════════════════════════════════════════════
  // Every effect below is a no-op without a scene (`sceneRef.current` is null
  // in the 2D layout), so the rules above never branch on the layout.

  // ── Scene lifecycle (only while playing in 3D — disposed on results) ──
  useEffect(() => {
    if (gameStatus !== "playing" || !use3D) return;
    const el = containerRef.current;
    if (!el) return;
    let scene: SurgeryScene | null = null;
    try {
      scene = new SurgeryScene(el, {
        onWordPick: (index) => wordHandlerRef.current(index),
        onTrayPick: (index) => trayHandlerRef.current(index),
      });
    } catch (err) {
      console.error("Error Surgery: WebGL initialisation failed", err);
      scene?.dispose();
      setUse3D(false);
      return;
    }
    sceneRef.current = scene;
    sentenceSpawnedForRef.current = -1;
    setSceneEpoch((n) => n + 1);
    return () => {
      sceneRef.current = null;
      scene?.dispose();
    };
  }, [gameStatus, use3D]);

  // Spawn the round's word cards once per round (also after a scene
  // re-creation, via sceneEpoch).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || gameStatus !== "playing" || !currentChallenge) return;
    if (sentenceSpawnedForRef.current === roundIndex) return;
    sentenceSpawnedForRef.current = roundIndex;
    scene.showSentence(splitSentenceTokens(currentChallenge.sentence));
  }, [roundIndex, gameStatus, currentChallenge, sceneEpoch]);

  // Mirror the diagnosis into the hologram.
  useEffect(() => {
    sceneRef.current?.setSelectedSpan(selectedSpan);
  }, [selectedSpan, sceneEpoch]);

  // Mirror the instrument tray. Once the round is decided, `resolveRound`
  // owns the implants (the component hides its own panel at that moment).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || result !== "pending") return;
    if (showOptions && correctionOptions.length > 0) scene.showTray(correctionOptions);
    else scene.hideTray();
  }, [showOptions, correctionOptions, result, sceneEpoch]);

  // Mirror the clock into the vitals monitor (1 = full time, 0 = none; null = untimed).
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;
    const timed = gameStatus === "playing" && mode !== "practice" && result === "pending";
    scene.setVitals(timed ? timeLeft / seconds : null);
  }, [timeLeft, mode, result, gameStatus, sceneEpoch, seconds]);

  // Mastery's critical patient: the theatre's alarm mood (it stays up across rounds).
  useEffect(() => {
    sceneRef.current?.setCritical(critical);
  }, [critical, sceneEpoch]);

  // ── Stage the resolved round — exactly once per round ────────────────────
  // Driven by an effect on `result`, never from inside the timeout path's
  // `setTimeLeft` updater (StrictMode double-invokes that). Both ways a round
  // can end — a picked fix or a timeout — flip `result`, so this is the one
  // site; `pickedIndex` tells them apart.
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene || gameStatus !== "playing" || result === "pending") return;
    if (resolvedForRoundRef.current === roundIndex) return;
    resolvedForRoundRef.current = roundIndex;
    if (!currentChallenge) return;
    const tokens = splitSentenceTokens(currentChallenge.sentence);
    const correctSpan = computeErrorSpan(tokens, currentChallenge.errorWord);
    const correctIndex = correctionOptions.indexOf(currentChallenge.correction);
    const outcome = result === "correct" ? "correct" : pickedIndex != null ? "wrong" : "timeout";
    if (outcome !== "correct") setHurt((h) => ({ seq: (h?.seq ?? 0) + 1 }));
    scene.resolveRound(outcome, correctSpan, pickedIndex, correctIndex >= 0 ? correctIndex : null);
  }, [result, gameStatus, roundIndex, currentChallenge, correctionOptions, pickedIndex]);

  // The keyboard scanner's cursor is shown as a hover on the card.
  useEffect(() => {
    sceneRef.current?.setHover(cursor);
  }, [cursor, sceneEpoch]);

  // ── Scene callbacks (read the live state through render-synced mirrors) ──
  const resultRef = useRef(result);
  resultRef.current = result;
  const showOptionsRef = useRef(showOptions);
  showOptionsRef.current = showOptions;
  const correctionOptionsRef = useRef(correctionOptions);
  correctionOptionsRef.current = correctionOptions;
  const wordsRef = useRef(words);
  wordsRef.current = words;
  const cursorRef = useRef(cursor);
  cursorRef.current = cursor;

  wordHandlerRef.current = (tokenIndex) => {
    const tokens = wordsRef.current;
    const word = tokens[tokenIndex];
    if (word == null || resultRef.current !== "pending") return;
    playSfx("tick");
    handleWordClick(word, tokenIndex, tokens);
  };
  trayHandlerRef.current = (optionIndex) => {
    const option = correctionOptionsRef.current[optionIndex];
    if (option == null || resultRef.current !== "pending" || !showOptionsRef.current) return;
    handleCorrectionSelect(option);
  };

  // ── Keyboard: ← → move the scanner, Enter / Space scan it, 1–4 pick the fix ──
  const moveCursor = useCallback((dir: -1 | 1) => {
    const next = moveScanCursor(cursorRef.current, dir, wordsRef.current.length);
    cursorRef.current = next;
    setCursor(next);
    playSfx("tick");
  }, []);

  const scanCursorWord = useCallback(() => {
    const tokens = wordsRef.current;
    if (tokens.length === 0) return;
    let index = cursorRef.current;
    if (index == null) {
      index = 0;
      cursorRef.current = 0;
      setCursor(0);
    }
    handleWordClick(tokens[index], index, tokens);
  }, [handleWordClick]);

  const keyHandlersRef = useRef({ move: moveCursor, scan: scanCursorWord });
  keyHandlersRef.current = { move: moveCursor, scan: scanCursorWord };

  useEffect(() => {
    if (gameStatus !== "playing" || !use3D) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.metaKey || e.ctrlKey || e.altKey) return;
      const target = e.target as HTMLElement | null;
      const tag = target?.tagName;
      // A focused button (a chip, Continue) handles its own Enter / Space.
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "BUTTON" || target?.isContentEditable) return;
      if (["1", "2", "3", "4"].includes(e.key)) {
        const index = Number(e.key) - 1;
        if (!showOptionsRef.current || resultRef.current !== "pending" || correctionOptionsRef.current[index] == null) return;
        e.preventDefault();
        trayHandlerRef.current(index);
        return;
      }
      if (resultRef.current !== "pending") return;
      if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
        e.preventDefault();
        keyHandlersRef.current.move(e.key === "ArrowLeft" ? -1 : 1);
      } else if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        keyHandlersRef.current.scan();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [gameStatus, use3D]);

  const handleGenerateNew = async () => {
    const tid = toast.info(t("reading.grammar.games.generatingWait"), { duration: Infinity, position: "bottom-right" });
    try {
      await generateErrorSurgeryContent();
    } finally {
      toast.dismiss(tid);
    }
  };

  // ── Setup ─────────────────────────────────────────────────────────────────
  if (gameStatus === "setup") {
    return (
      <div className="space-y-5">
        <GameBackButton onBack={onBack} />
        <div className="space-y-1">
          <h3 className="font-bold text-base">{t("reading.grammar.games.surgery.name")}</h3>
          <p className="text-sm text-muted-foreground">{t("reading.grammar.games.surgery.description")}</p>
        </div>

        {isAutoGenerating ? (
          <div className="flex flex-col items-center gap-3 py-8 text-muted-foreground">
            <LoaderCircle className="h-8 w-8 animate-spin text-primary" />
            <p className="text-sm text-center">{t("reading.grammar.games.surgery.generating")}</p>
          </div>
        ) : (
          <>
            <GameModeSelector
              mode={mode}
              onChange={setMode}
              descriptions={{ mastery: t("reading.grammar.games.surgery.masteryDesc") }}
            />
            <div className="flex items-center justify-between text-sm text-muted-foreground border rounded-lg px-4 py-3">
              <span>{t("reading.grammar.games.rounds", { count: challenges.length })}</span>
              {grammarSurgeryHighScore > 0 && (
                <span className="flex items-center gap-2">
                  <span className="flex items-center gap-1 font-semibold text-amber-600 dark:text-amber-400">
                    🏆 {grammarSurgeryHighScore}
                  </span>
                  {grammarSurgeryAccuracy > 0 && (
                    <span className="flex items-center gap-1 font-medium text-green-600 dark:text-green-400">
                      🎯 {grammarSurgeryAccuracy}%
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

  // ── Completed ─────────────────────────────────────────────────────────────
  if (gameStatus === "completed") {
    const accuracy = challenges.length > 0 ? Math.round((correctCount / challenges.length) * 100) : 0;
    // Frozen against the start-of-game snapshot — the completion effect has
    // already raised the store best by the time this renders.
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

  // ── Playing ───────────────────────────────────────────────────────────────
  if (!currentChallenge) return null;
  const errorSpan = computeErrorSpan(words, currentChallenge.errorWord);
  const feedback = result !== "pending" ? (
    <AnswerFeedback
      isCorrect={result === "correct"}
      explanation={`${currentChallenge.errorWord} → ${currentChallenge.correction}. ${currentChallenge.explanation}`}
      canContinue={canContinue}
      onContinue={continueNow}
    />
  ) : null;

  // ── Playing: 3D operating theatre ────────────────────────────────────────
  if (use3D) {
    const trayOpen = showOptions && result === "pending";
    // The chips stay during the feedback so the player sees which fix was right.
    const showChips = correctionOptions.length > 0 && (showOptions || result !== "pending");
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
              <span className={cn(
                "text-lg font-bold tabular-nums",
                timeLeft <= urgentAt(seconds)
                  ? "text-red-500 animate-urgent-pulse"
                  : timeLeft <= warnAt(seconds)
                    ? "text-red-500 animate-pulse"
                    : "text-muted-foreground"
              )}>
                {timeLeft}s
              </span>
            )}
            <StreakFlame streak={streak} fxPrefix={GRAMMAR_FX} />
            <span className="text-xs font-semibold text-muted-foreground"><AnimatedScore value={score} /> pts</span>
          </div>
        </div>

        <Progress value={(roundIndex / challenges.length) * 100} className="h-1.5" />
        <div className="flex items-center justify-between gap-2">
          {critical ? <CriticalBadge label={t("reading.grammar.games.surgery.critical")} /> : <Badge variant="outline" className="text-xs">{topicName}</Badge>}
          <span className="text-xs text-muted-foreground">{roundIndex + 1} / {challenges.length}</span>
        </div>

        {/* The step: scan the error word, then pick the fix (Mastery opens with the critical briefing) */}
        <div
          className={cn(
            "flex items-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-medium",
            trayOpen
              ? "border-amber-300 bg-amber-50 text-amber-800 dark:border-amber-700 dark:bg-amber-900/10 dark:text-amber-200"
              : "border-red-200 bg-red-50 text-red-700 dark:border-red-800 dark:bg-red-900/10 dark:text-red-400",
          )}
        >
          {trayOpen ? <Syringe className="h-4 w-4 shrink-0" /> : criticalIntro ? <HeartPulse className="h-4 w-4 shrink-0" /> : <ScanLine className="h-4 w-4 shrink-0" />}
          <span>
            {trayOpen
              ? t("reading.grammar.games.surgery.replaceWith", { word: selectedWord })
              : criticalIntro
                ? t("reading.grammar.games.surgery.criticalIntro")
                : t("reading.grammar.games.surgery.tap")}
          </span>
        </div>

        {/* Theatre */}
        <div className="relative select-none overflow-hidden rounded-2xl border-2 border-teal-400/40 bg-[#061318] shadow-[0_0_45px_-14px_rgba(45,212,191,0.9)]">
          <div
            ref={containerRef}
            className="h-[400px] w-full sm:h-[460px] lg:h-[500px]"
            role="img"
            aria-label={t("reading.grammar.games.surgery.theatre")}
          />

          {/* Hurt flash — red vignette when the sentence gets worse */}
          {hurt && (
            <div
              key={`hurt-${hurt.seq}`}
              className="pointer-events-none absolute inset-0 z-30 animate-hurt-flash bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(239,68,68,0.5)_100%)]"
            />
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

        {/* The fix — tap an implant in the theatre, a chip, or press 1–4 */}
        {showChips && (
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {correctionOptions.map((opt, i) => {
              const isSelected = pickedIndex === i;
              const isCorrect = opt === currentChallenge.correction;
              return (
                <button
                  key={`${i}-${opt}`}
                  type="button"
                  onClick={() => trayOpen && handleCorrectionSelect(opt)}
                  disabled={!trayOpen}
                  className={cn(
                    "flex items-center gap-2 rounded-xl border-2 bg-slate-950/60 px-3 py-2 text-left text-sm font-semibold text-slate-100 transition-all",
                    "hover:bg-slate-900/70 disabled:cursor-not-allowed",
                    ANSWER_STYLES[i].border,
                    result !== "pending"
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
                      result !== "pending" && !isSelected && !isCorrect && "opacity-50",
                    )}
                  >
                    {String.fromCharCode(65 + i)}
                  </span>
                  <span className="flex-1 leading-tight">{opt}</span>
                </button>
              );
            })}
          </div>
        )}

        {feedback}
        <p className="text-center text-[11px] text-muted-foreground sm:hidden">
          {t("reading.grammar.games.surgery.touchControls")}
        </p>
        <p className="hidden text-center text-[11px] text-muted-foreground sm:block">
          {t("reading.grammar.games.surgery.controls")}
        </p>
      </div>
    );
  }

  // ── Playing: 2D sentence (WebGL unavailable) ──────────────────────────────
  return (
    <div className="relative space-y-4">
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
            <span className={cn(
              "text-lg font-bold tabular-nums",
              timeLeft <= urgentAt(seconds)
                ? "text-red-500 animate-urgent-pulse"
                : timeLeft <= warnAt(seconds)
                ? "text-red-500 animate-pulse"
                : "text-muted-foreground"
            )}>
              {timeLeft}s
            </span>
          )}
          <StreakFlame streak={streak} fxPrefix={GRAMMAR_FX} />
          <span className="text-xs font-semibold text-muted-foreground"><AnimatedScore value={score} /> pts</span>
        </div>
      </div>

      <Progress value={(roundIndex / challenges.length) * 100} className="h-1.5" />
      <div className="text-xs text-muted-foreground text-right">{roundIndex + 1} / {challenges.length}</div>

      {critical ? <CriticalBadge label={t("reading.grammar.games.surgery.critical")} /> : <Badge variant="outline" className="text-xs">{topicName}</Badge>}

      {/* Instruction (Mastery: the critical briefing until the first scan) */}
      <div className="rounded-lg bg-red-50 dark:bg-red-900/10 border border-red-200 dark:border-red-800 px-4 py-2.5">
        <div className="flex items-center gap-2 text-red-700 dark:text-red-400">
          {criticalIntro ? <HeartPulse className="h-4 w-4 shrink-0" /> : <Stethoscope className="h-4 w-4 shrink-0" />}
          <p className="text-sm font-medium">
            {criticalIntro ? t("reading.grammar.games.surgery.criticalIntro") : t("reading.grammar.games.surgery.tap")}
          </p>
        </div>
      </div>

      {/* Sentence with clickable words */}
      <div className="relative rounded-xl border p-4 leading-loose">
        {result !== "pending" && lastBreakdown && (
          <PointPopup key={`pp-${lastBreakdown.seq}`} breakdown={lastBreakdown} fxPrefix={GRAMMAR_FX} />
        )}
        <p className="flex flex-wrap gap-x-1 gap-y-1.5 text-sm">
          {words.map((word, i) => {
            const isError = errorSpan !== null && i >= errorSpan.start && i <= errorSpan.end;
            const isSelected = selectedSpan !== null && i >= selectedSpan.start && i <= selectedSpan.end;
            return (
              <button
                key={`${word}-${i}`}
                onClick={() => handleWordClick(word, i, words)}
                disabled={result !== "pending"}
                className={cn(
                  "rounded px-1 py-0.5 transition-all text-sm",
                  result !== "pending" && isError
                    ? "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-300 border border-red-400 font-semibold"
                    : isSelected
                    ? "bg-amber-100 dark:bg-amber-900/30 border-2 border-amber-500 text-amber-800 dark:text-amber-200 font-semibold"
                    : result === "pending"
                    ? "hover:bg-muted cursor-pointer border border-transparent hover:border-border"
                    : "cursor-default"
                )}
              >
                {word}
              </button>
            );
          })}
        </p>
      </div>

      {/* Correction options panel */}
      {showOptions && selectedWord && (
        <div className="rounded-xl border-2 border-amber-400 bg-amber-50 dark:bg-amber-900/10 p-4 space-y-2 animate-in slide-in-from-bottom-2">
          <p className="text-xs font-medium text-amber-800 dark:text-amber-300">
            {t("reading.grammar.games.surgery.correction")}: <span className="font-mono">{selectedWord}</span> →
          </p>
          <div className="grid grid-cols-2 gap-2">
            {correctionOptions.map((opt) => (
              <button
                key={opt}
                onClick={() => handleCorrectionSelect(opt)}
                className="px-3 py-2 rounded-lg border text-sm font-medium bg-card hover:bg-primary/5 hover:border-primary transition-all"
              >
                {opt}
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Feedback */}
      {feedback}
    </div>
  );
}
