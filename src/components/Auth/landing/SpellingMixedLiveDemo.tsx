"use client";

/**
 * Mixed Mode solo spelling round — a scripted autoplay round on the landing
 * page (pure markup + CSS, no audio, no sockets).
 *
 * The solo game's Mixed Mode resolves every word's DISPLAY challenge at play
 * time: the word list carries mode-agnostic data (scramble tiles + blank
 * positions, `generateChallenge` in VocabularySpelling.tsx) and each word
 * rolls one of the three base modes when it appears. This demo pre-rolls that
 * sequence across a five-word Medium round so the visitor sees every mode:
 * Listen & Type words arrive through the pulsing speaker and are typed into
 * the password-style dot box (the word is never shown — classmates can't
 * copy it), "tomorrow" lands as Letter Scramble where the autoplay drops the
 * classic double-letter miss (7 of its 8 tiles spell "tomorow" — the red
 * reveal, the streak reset), and "gravity" is Fill Blanks (type just the
 * missing letters into the masked word). Between words the solo game's own
 * feedback pace applies: a correct answer confirms for 2s, a wrong one
 * teaches for 4s (correct spelling + Chinese), then the next word's mode
 * arrives. The round ends with a clean fast answer crossing the ×3 streak
 * milestone ("3 in a row!"), and the whole round loops. Each mode runs on
 * its own clock — Medium's WORD_DURATION_MS (scramble's 30s vs 20s).
 *
 * Everything the visitor sees is computed by the game's actual rules — the
 * scoring mirror below is verbatim from `computeSoloPoints` in
 * VocabularySpelling.tsx (100 base + ≤ +50 speed + 10% × min(streak−2, 5)
 * streak bonus − 10 per hint, floored at 10; "Perfect!" = a fast, hint-free
 * answer; wrong = 0). Unlike the multiplayer battle, a hint-aided answer
 * still advances the streak — hints only cost points here. Hints are
 * game-wide (3 on Medium) and mode-aware: the first Listen & Type hint
 * reveals the definition, a Fill Blanks hint reveals + types the next
 * missing letter, a Scramble hint places the next correct tile.
 *
 * The autoplay politely steps aside: tapping the speaker skips the listening
 * beat (Listen & Type), tapping a scramble tile places the next correct tile
 * early, tapping the answer finishes the typing, tapping the header hint
 * fires the next mode-aware hint early (a real hint — real cost), and Send
 * submits at the current clock time (a real speed bonus). All decorative
 * motion is disabled under `prefers-reduced-motion`.
 */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  Flame,
  Lightbulb,
  Send,
  Timer,
  Volume2,
  XCircle,
} from "lucide-react";
import { cn } from "@/utils/style";
import {
  AnimatedScore,
  MilestoneBanner,
  PointPopup,
  STREAK_MILESTONES,
  type PointBreakdown,
} from "@/components/ReadingAssistant/GameFx";

/* ── Solo game constants + mirror — verbatim from
      `VocabularySpelling.tsx` (keep both sides in sync) ───────────────────── */

/** Per-word DISPLAY mode — what Mixed rolls each word to at play time
 *  (BASE_MODES in VocabularySpelling startGame/moveToNext). Each mode's clock
 *  is the Medium row of DIFFICULTY_CONFIG.timeLimits here. */
type SoloMode = "listen-type" | "scramble" | "fill-blanks";

const WORD_DURATION_MS: Record<SoloMode, number> = {
  "listen-type": 20_000,
  scramble: 30_000, // tile reordering gets longer than transcription
  "fill-blanks": 20_000,
};
/** Medium difficulty: 3 hints for the WHOLE game (hintsUsed accumulates). */
const HINTS_ALLOWED = 3;
/** Solo feedback pace — correct confirms, wrong teaches (VocabularySpelling). */
const CORRECT_FEEDBACK_MS = 2_000;
const WRONG_FEEDBACK_MS = 4_000;

/**
 * Mirrors `computeSoloPoints` in VocabularySpelling.tsx — the formula,
 * including the floor at 10. Solo (unlike the battle) advances the streak on
 * EVERY correct answer; a hint only costs points and forfeits "Perfect!".
 * `durationMs` is the word's own clock (per-mode in Mixed).
 */
interface SoloScore {
  correct: boolean;
  /** null when the answer was wrong — the card shows no popup then. */
  breakdown: (PointBreakdown & { perfect: boolean }) | null;
  points: number;
  newStreak: number;
}

function scoreAnswer(
  correct: boolean,
  timeTakenMs: number,
  hintsUsed: number,
  oldStreak: number,
  durationMs: number,
): SoloScore {
  if (!correct) {
    return { correct: false, breakdown: null, points: 0, newStreak: 0 };
  }
  const newStreak = oldStreak + 1;
  const remainingFraction = Math.max(0, Math.min(1, (durationMs - timeTakenMs) / durationMs));
  const timeBonus = Math.floor(remainingFraction * 50);
  let streakBonus = 0;
  if (newStreak >= 3) {
    // Computed on base+time BEFORE the hint penalty — mirrors the original.
    streakBonus = Math.floor((100 + timeBonus) * 0.1 * Math.min(newStreak - 2, 5));
  }
  const penalty = hintsUsed * 10;
  const points = Math.max(100 + timeBonus + streakBonus - penalty, 10);
  return {
    correct: true,
    points,
    newStreak,
    breakdown: {
      base: 100,
      timeBonus,
      streakBonus,
      hintPenalty: penalty,
      total: points,
      // "Perfect" = fast (top-half time bonus) AND hint-free.
      perfect: hintsUsed === 0 && timeBonus >= 25,
    },
  };
}

/**
 * Fold the three apostrophe variants onto the straight ASCII apostrophe.
 * Mirrors foldApostrophes in VocabularySpelling.tsx.
 */
function foldApostrophes(s: string): string {
  return s.replace(/['‘’]/g, "'");
}

/** Mirrors the solo `checkAnswer` judging — fill-blanks compares only the
    missing letters (no trim); the other modes compare whole words with
    whitespace/hyphens normalized. */
function judgeAnswer(mode: SoloMode, word: string, answer: string, blankPositions?: number[]): boolean {
  if (mode === "fill-blanks") {
    if (!blankPositions || blankPositions.length === 0) return false;
    return (
      foldApostrophes(answer.toLowerCase()) ===
      blankPositions.map((p) => foldApostrophes(word[p].toLowerCase())).join("")
    );
  }
  const normalize = (s: string) => foldApostrophes(s.toLowerCase().replace(/[\s-]+/g, " ")).trim();
  return normalize(answer) === normalize(word);
}

/** Tile indices that spell `answer` from the shuffled tiles, in pick order —
 *  the game's hint walk applied to the whole word. The demo's scramble words
 *  are all single words, so tiles are characters. */
function scramblePickOrder(answer: string, tiles: string[]): number[] {
  const used = new Set<number>();
  const order: number[] = [];
  for (const ch of answer.split("")) {
    const idx = tiles.findIndex((tile, i) => tile.toLowerCase() === ch.toLowerCase() && !used.has(i));
    if (idx !== -1) {
      order.push(idx);
      used.add(idx);
    }
  }
  return order;
}

/* ── Scripted demo ────────────────────────────────────────────────────────── */

interface DemoWord {
  word: string;
  /** Per-word challenge — what Mixed rolled this word to. */
  mode: SoloMode;
  /** What the autoplay submits: the typed word (listen-type / scramble —
      word 2 spells the deliberate double-letter miss) or just the missing
      letters in `blankPositions` order (fill-blanks). */
  typed: string;
  /** fill-blanks: the blanked positions (generateChallenge in
      VocabularySpelling — Medium's 0.35 blank ratio). */
  blankPositions?: number[];
  /** scramble: the pre-shuffled tiles (generateChallenge). */
  shuffledLetters?: string[];
  definition: string;
  chinese: string;
  /** Seconds into the word when the script uses a hint (the definition
      reveal on listen-type; fill-blanks reveals+types a letter; scramble
      places a tile). */
  hintAt: number[];
  /** Seconds into the word when the script submits. */
  answerAt: number;
}

const DEMO_WORDS: DemoWord[] = [
  {
    // Listen & Type — the familiar opening: hear it, type it. A clean fast
    // answer earns the gold "Perfect!" badge (+100 + 37 speed = 137).
    word: "physics",
    mode: "listen-type",
    typed: "physics",
    definition: "the science of matter and energy",
    chinese: "物理學",
    hintAt: [],
    answerAt: 5, // 15s left on the 20s clock → +37 speed
  },
  {
    // Letter Scramble — the deliberate miss: the autoplay drops one of the
    // two r-tiles, so 7 of the 8 tiles spell "tomorow" — one of English's
    // most common misspellings. Red reveal, streak reset; a wrong answer
    // teaches, so the correct spelling + Chinese stay up for 4s.
    word: "tomorrow",
    mode: "scramble",
    typed: "tomorow",
    shuffledLetters: ["m", "o", "r", "t", "o", "w", "o", "r"],
    definition: "the day after today",
    chinese: "明天",
    hintAt: [],
    answerAt: 13, // judged wrong on the 30s scramble clock
  },
  {
    // Fill Blanks — type just the two missing letters of the masked word
    // (g r _ v _ t y). Clean and fast → Perfect! again (+133).
    word: "gravity",
    mode: "fill-blanks",
    typed: "ai",
    blankPositions: [2, 4],
    definition: "the force that makes things fall to the ground",
    chinese: "重力；地心引力",
    hintAt: [],
    answerAt: 6.5, // 13.5s left → +33 speed
  },
  {
    // Listen & Type — the definition hint fires mid-word (−10; the popup's
    // grey Lightbulb chip, and no "Perfect!"). Solo hints cost points but
    // the streak keeps climbing — unlike the battle, where hints freeze it.
    word: "biology",
    mode: "listen-type",
    typed: "biology",
    definition: "the science of living things",
    chinese: "生物學",
    hintAt: [6],
    answerAt: 9.5, // +26 speed − 10 hint = 116
  },
  {
    // Letter Scramble — the clean fast finale crosses the ×3 streak
    // milestone: the streak bonus chips in (+13) under the "3 in a row!"
    // banner. Word 4's hint still costs its −10 here (solo hintsUsed is
    // game-wide), and the whole round loops.
    word: "chemistry",
    mode: "scramble",
    typed: "chemistry",
    shuffledLetters: ["m", "e", "h", "c", "i", "s", "t", "r", "y"],
    definition: "the science of substances and how they react",
    chinese: "化學",
    hintAt: [],
    answerAt: 10, // +33 speed + 13 streak bonus − 10 carried hint = 136
  },
];
const TOTAL_WORDS = DEMO_WORDS.length;

/* ── Autoplay pacing ──────────────────────────────────────────────────────── */
/** The spoken-word beat: the solo game auto-speaks each Listen & Type word
 *  on arrival (startGame's 300ms, then TTS), so the demo holds a listening
 *  phase before the dots start landing. Visual modes show their clue at
 *  once — no listening phase. */
const LISTENING_MS = 2_500;
const TYPE_CADENCE_MS = 300;

type Phase = "listening" | "typing" | "feedback";

export default function SpellingMixedLiveDemo() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion() ?? false;

  const [phase, setPhase] = useState<Phase>("listening");
  const [wordNo, setWordNo] = useState(0);
  // Increments on every startWord — keys the per-word scripted-hint effect
  // even when the loop revisits the same index.
  const [wordSeq, setWordSeq] = useState(0);
  /** Word clock (ms since word start) — the single source of truth. */
  const [elapsedMs, setElapsedMs] = useState(0);
  /** Progress units entered: characters typed (listen-type / fill-blanks) or
      tiles placed (scramble) — the display derives from this per mode. */
  const [typedCount, setTypedCount] = useState(0);
  const [definitionShown, setDefinitionShown] = useState(false);
  /** Letter positions revealed by hints — the listen-type letter row and the
      fill-blanks masked word both read this (like the game's
      revealedPositions). */
  const [revealed, setRevealed] = useState<number[]>([]);
  /** Hints used across the WHOLE round (solo hints are game-wide). */
  const [hintsUsed, setHintsUsed] = useState(0);
  const [resolution, setResolution] = useState<(SoloScore & { seq: number }) | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [milestone, setMilestone] = useState<{ count: number; seq: number } | null>(null);

  // Timer callbacks read live values through refs (no state updaters) —
  // the same pattern as BattleLiveDemo. `resolvedRef` is managed explicitly
  // so the submit tick and a visitor's Send tap can never both resolve a
  // word.
  const elapsedRef = useRef(0);
  // The round opens on word 1 (Listen & Type) already in its listening beat —
  // no startWord call — so seed the typing hold to match.
  const typedCountRef = useRef(0);
  const typingStartRef = useRef(!reduceMotion ? LISTENING_MS : 0);
  const resolvedRef = useRef(false);
  const definitionShownRef = useRef(false);
  const revealedRef = useRef<number[]>([]);
  const hintsUsedRef = useRef(0);
  const streakRef = useRef(0);
  const scoreRef = useRef(0);
  const fxSeqRef = useRef(0);

  const script = DEMO_WORDS[wordNo];
  const mode = script.mode;
  const durationMs = WORD_DURATION_MS[mode];

  /* ── Real handlers — the script's timers and the visitor's taps both call
        these, so an early tap simply fires that step at the current clock
        time and the score keeps following the real rules ──────────────────── */

  const fireHint = () => {
    if (resolvedRef.current) return;
    if (hintsUsedRef.current >= HINTS_ALLOWED) return;
    if (mode === "listen-type") {
      if (!definitionShownRef.current) {
        definitionShownRef.current = true;
        setDefinitionShown(true);
      } else {
        // Reveal a random unrevealed letter — exactly like the real game.
        const unrevealed = script.word
          .split("")
          .map((_, idx) => idx)
          .filter((idx) => !revealedRef.current.includes(idx));
        if (unrevealed.length > 0) {
          const pos = unrevealed[Math.floor(Math.random() * unrevealed.length)];
          revealedRef.current = [...revealedRef.current, pos];
          setRevealed(revealedRef.current);
        }
      }
    } else if (mode === "fill-blanks") {
      // Reveal + auto-type the next missing letter (mirrors the game).
      const blanks = script.blankPositions ?? [];
      const nextIdx = typedCountRef.current;
      if (nextIdx < blanks.length) {
        const pos = blanks[nextIdx];
        revealedRef.current = [...revealedRef.current, pos];
        setRevealed(revealedRef.current);
        typedCountRef.current = Math.min(script.typed.length, Math.max(typedCountRef.current, nextIdx + 1));
        setTypedCount(typedCountRef.current);
      }
    } else {
      // Scramble: auto-place the next correct tile (mirrors the game).
      if (typedCountRef.current < script.typed.length) {
        typedCountRef.current += 1;
        setTypedCount(typedCountRef.current);
      }
    }
    hintsUsedRef.current += 1;
    setHintsUsed(hintsUsedRef.current);
  };

  const completeTyping = () => {
    typedCountRef.current = script.typed.length;
    setTypedCount(script.typed.length);
  };

  /** A scramble tile tap places the next correct tile early. */
  const placeNextTile = () => {
    if (resolvedRef.current) return;
    if (typedCountRef.current < script.typed.length) {
      typedCountRef.current += 1;
      setTypedCount(typedCountRef.current);
    }
  };

  const submit = () => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    // The step fires early: the typing finishes, the answer is judged whole.
    typedCountRef.current = script.typed.length;
    setTypedCount(script.typed.length);
    const result = scoreAnswer(
      judgeAnswer(mode, script.word, script.typed, script.blankPositions),
      elapsedRef.current,
      hintsUsedRef.current,
      streakRef.current,
      durationMs,
    );
    fxSeqRef.current += 1;
    setResolution({ ...result, seq: fxSeqRef.current });
    setStreak(result.newStreak);
    streakRef.current = result.newStreak;
    // Plain values — never inside a state updater, which React may invoke
    // lazily (and twice under StrictMode).
    scoreRef.current += result.points;
    setScore(scoreRef.current);
    if (result.correct && STREAK_MILESTONES.includes(result.newStreak)) {
      setMilestone({ count: result.newStreak, seq: fxSeqRef.current });
    }
    setPhase("feedback");
  };

  const startWord = (index: number) => {
    const target = DEMO_WORDS[index];
    resolvedRef.current = false;
    elapsedRef.current = 0;
    setElapsedMs(0);
    // Listen & Type opens with the listening hold (the speaker beat); the
    // visual modes show their clue immediately — no listening phase.
    typingStartRef.current = !reduceMotion && target.mode === "listen-type" ? LISTENING_MS : 0;
    typedCountRef.current = 0;
    setTypedCount(0);
    definitionShownRef.current = false;
    setDefinitionShown(false);
    revealedRef.current = [];
    setRevealed([]);
    setMilestone(null);
    setResolution(null);
    setWordNo(index);
    setWordSeq((seq) => seq + 1);
    setPhase(target.mode === "listen-type" ? "listening" : "typing");
  };

  const beginRound = () => {
    // A fresh round: the solo game resets score, streak and the game-wide
    // hint budget.
    scoreRef.current = 0;
    setScore(0);
    streakRef.current = 0;
    setStreak(0);
    hintsUsedRef.current = 0;
    setHintsUsed(0);
    setWordNo(0);
    startWord(0);
  };

  /* ── Phase driver — every scheduled step is this effect's cleanup ──────── */
  useEffect(() => {
    if (phase === "listening" || phase === "typing") {
      // The word clock runs from word start (the listening hold included) —
      // so every scripted beat keeps its absolute timing.
      const tick = setInterval(() => {
        const next = elapsedRef.current + 100;
        elapsedRef.current = next;
        setElapsedMs(next);
        // Units appear one by one (letters / tiles); a visitor's early tap
        // only ever jumps ahead (the count is monotonic), never back.
        const derived = Math.floor(Math.max(0, next - typingStartRef.current) / TYPE_CADENCE_MS);
        const count = Math.min(script.typed.length, Math.max(typedCountRef.current, derived));
        if (count !== typedCountRef.current) {
          typedCountRef.current = count;
          setTypedCount(count);
        }
        if (next >= script.answerAt * 1000) submit();
      }, 100);
      if (phase === "listening") {
        const tm = setTimeout(() => setPhase("typing"), reduceMotion ? 700 : LISTENING_MS);
        return () => {
          clearInterval(tick);
          clearTimeout(tm);
        };
      }
      if (reduceMotion) setTypedCount(script.typed.length); // no letter-by-letter
      return () => clearInterval(tick);
    }
    if (phase === "feedback") {
      const hold = reduceMotion
        ? resolution?.correct
          ? 1_200
          : 1_800
        : resolution?.correct
          ? CORRECT_FEEDBACK_MS
          : WRONG_FEEDBACK_MS;
      const tm = setTimeout(() => {
        if (wordNo + 1 >= TOTAL_WORDS) beginRound();
        else startWord(wordNo + 1);
      }, hold);
      return () => clearTimeout(tm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, wordNo, resolution, reduceMotion]);

  /* ── Scripted hints — scheduled once per word at word start, so their
        absolute word-clock times hold no matter which phase the word is in
        (the listening → typing transition must not re-arm them) ──────────── */
  useEffect(() => {
    const timers = script.hintAt.map((at) => setTimeout(() => fireHint(), at * 1_000));
    return () => timers.forEach(clearTimeout);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wordSeq]);

  /* ── Derived state ─────────────────────────────────────────────────────── */
  const locked = phase === "feedback";
  const typedShown = script.typed.slice(0, typedCount);
  const typingComplete = typedCount >= script.typed.length;
  const remainingMs = Math.max(0, durationMs - elapsedMs);
  const secondsLeft = Math.ceil(remainingMs / 1000);
  // Timer colour mirrors the real game's timerColor (≤3s red, ≤7s yellow).
  const urgent = secondsLeft <= 3;
  const warning = secondsLeft <= 7;
  const hintsRemaining = HINTS_ALLOWED - hintsUsed;
  const atHintCap = hintsRemaining <= 0;
  // Scramble: the tiles picked so far, in order (for word 2 that order
  // spells the deliberate miss).
  const scrambleTiles = script.shuffledLetters ?? [];
  const pickOrder = mode === "scramble" ? scramblePickOrder(script.typed, scrambleTiles) : [];
  const pickedIndices = new Set(pickOrder.slice(0, typedCount));
  const pickedShown = pickOrder
    .slice(0, typedCount)
    .map((i) => scrambleTiles[i])
    .join("")
    .toUpperCase();
  const speakerPulsing = phase === "listening";

  return (
    <div>
      {/* solo header — counter · streak · hints · timer, the real strip */}
      <div className="mb-1.5 flex items-center justify-between text-[11px]">
        <div className="flex items-center gap-2 text-[var(--lp-ink-soft)]">
          <span>
            {wordNo + 1} / {TOTAL_WORDS}
          </span>
          {streak >= 2 && (
            <span className="inline-flex items-center gap-0.5 font-semibold text-orange-500">
              <Flame className={cn("h-3.5 w-3.5", streak >= 5 && "animate-flame-pulse")} />
              {streak}
            </span>
          )}
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={fireHint}
            disabled={locked || atHintCap}
            title={t("reading.glossary.spelling.useHint")}
            className={cn(
              "lp-focus inline-flex cursor-pointer items-center gap-0.5 rounded-md px-1 py-0.5 text-[var(--lp-ink-soft)] transition-colors hover:text-[var(--lp-ink)]",
              (locked || atHintCap) && "cursor-not-allowed opacity-50 hover:text-[var(--lp-ink-soft)]",
            )}
          >
            <Lightbulb className="h-3.5 w-3.5" />
            <span className="tabular-nums">{Math.max(0, hintsRemaining)}</span>
          </button>
          <span
            className={cn(
              "inline-flex items-center gap-0.5 tabular-nums",
              urgent ? "font-semibold text-red-500" : warning ? "text-yellow-500" : "text-[var(--lp-ink-soft)]",
              urgent && !reduceMotion && "animate-urgent-pulse",
            )}
          >
            <Timer className="h-3.5 w-3.5" />
            {secondsLeft}s
          </span>
        </div>
      </div>
      <div className="mb-2">
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
          <div
            className="h-full rounded-full bg-[var(--lp-accent)] transition-[width] duration-300"
            style={{ width: `${((wordNo + 1) / TOTAL_WORDS) * 100}%` }}
          />
        </div>
        {/* the round's game mode is Mixed — each word rolls its own challenge
            and its own clock (scramble's 30s vs 20s), exactly like the solo */}
        <div className="mt-0.5 flex items-center justify-end text-[9px] text-[var(--lp-ink-soft)]">
          <span>{t("reading.glossary.spelling.modes.mixed")} · Medium</span>
        </div>
      </div>

      {/* challenge card — the solo game's playing card */}
      <div className="relative rounded-xl border border-[var(--lp-rule)] bg-[var(--lp-surface)] p-4">
        {locked && resolution?.breakdown && (
          <PointPopup key={`pp-${resolution.seq}`} breakdown={resolution.breakdown} />
        )}
        {milestone && (
          <MilestoneBanner
            key={`mb-${milestone.seq}`}
            message={t("reading.glossary.spelling.fx.milestone", { count: milestone.count })}
          />
        )}

        {/* per-word mode badge — Mixed resolves this per word */}
        <div className="mb-2 flex justify-center">
          <span className="rounded-full bg-[var(--lp-rule)]/60 px-2 py-0.5 text-[10px] text-[var(--lp-ink-soft)]">
            {t(`reading.glossary.spelling.modes.${mode}`)}
          </span>
        </div>

        <div className="flex flex-col items-center">
          {/* ── Listen & Type: the word is only ever SPOKEN — speaker with a
              playing pulse and a tiny equalizer while the audio runs ── */}
          {mode === "listen-type" && (
            <div className="flex flex-col items-center">
              <span className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[var(--lp-accent)]/10">
                {speakerPulsing && !reduceMotion && (
                  <span className="absolute inset-0 animate-ping rounded-full bg-[var(--lp-accent)]/25" aria-hidden="true" />
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (phase === "listening") setPhase("typing"); // fire the beat early
                  }}
                  title={t("reading.glossary.spelling.clickToHear")}
                  className="lp-focus flex h-full w-full cursor-pointer items-center justify-center rounded-full"
                >
                  <Volume2 className="h-7 w-7 text-[var(--lp-accent)]" />
                </button>
                {speakerPulsing && !reduceMotion && (
                  <span className="pointer-events-none absolute -right-1.5 -top-1.5 flex items-end gap-[2px]" aria-hidden="true">
                    {[0, 1, 2].map((i) => (
                      <span
                        key={i}
                        className="h-3 w-[3px] origin-bottom animate-pulse rounded-full bg-[var(--lp-accent)]"
                        style={{ animationDelay: `${i * 140}ms` }}
                      />
                    ))}
                  </span>
                )}
              </span>
              <p className="mt-2 text-[11px] text-[var(--lp-ink-soft)]">
                {t("reading.glossary.spelling.clickToHear")}
              </p>

              {/* hint-revealed letters — the real game's `_ h _ _ _ _ _` row */}
              {revealed.length > 0 && (
                <div className="mt-2 flex h-6 items-center justify-center gap-[0.55em] font-mono text-base">
                  {script.word.split("").map((ch, idx) =>
                    revealed.includes(idx) ? (
                      <span key={idx} className="text-[var(--lp-ink)]">
                        {ch}
                      </span>
                    ) : (
                      <span key={idx} className="text-[var(--lp-rule)]">
                        _
                      </span>
                    ),
                  )}
                </div>
              )}

              {/* the definition hint — the first hint's reveal */}
              {definitionShown && (
                <div className="mt-1 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-1 text-center">
                  <p className="text-[10px] text-[var(--lp-ink)]">{script.definition}</p>
                  <p className="text-[10px] text-[var(--lp-ink-soft)]">{script.chinese}</p>
                </div>
              )}
            </div>
          )}

          {/* ── Scramble / Fill Blanks: the definition clue is always shown
              (nothing is spoken) ── */}
          {mode !== "listen-type" && (
            <p className="mb-2 flex items-center justify-center gap-1 text-center text-[11px] text-[var(--lp-ink-soft)]">
              {script.definition} · {script.chinese}
            </p>
          )}

          {/* ── Fill Blanks: masked word — blanks fill as letters arrive ── */}
          {mode === "fill-blanks" && (
            <div className="flex justify-center gap-0.5 font-mono text-lg tracking-wider">
              {script.word.split("").map((ch, idx) => {
                const blanks = script.blankPositions ?? [];
                const blankIdx = blanks.indexOf(idx);
                const isBlank = blankIdx !== -1;
                const hinted = revealed.includes(idx);
                const userChar = isBlank && blankIdx < typedCount ? script.typed[blankIdx] : null;
                if (isBlank && !hinted && !userChar) {
                  return (
                    <span
                      key={idx}
                      className="inline-flex h-7 w-4 items-center justify-center border-b-2 border-[var(--lp-accent)]"
                    />
                  );
                }
                return (
                  <span key={idx} className="inline-flex h-7 w-4 items-center justify-center text-[var(--lp-ink)]">
                    {hinted ? ch : isBlank ? userChar : ch}
                  </span>
                );
              })}
            </div>
          )}

          {/* ── Letter Scramble: assembly area + tile grid — the assembly IS
                 the answer (the solo game has no input here); tap it to place
                 the remaining tiles early, tap a tile to place one ── */}
          {mode === "scramble" && (
            <>
              <button
                type="button"
                onClick={completeTyping}
                disabled={locked || typingComplete}
                title={typingComplete ? undefined : "Tap to finish the word"}
                data-typed={pickedShown.toLowerCase()}
                className="lp-focus flex min-h-[2.25rem] w-full cursor-pointer items-center justify-center border-b-2 border-dashed border-[var(--lp-rule)] p-1.5 font-mono text-lg tracking-widest text-[var(--lp-ink)] disabled:cursor-default"
              >
                {pickedShown || (
                  <span className="text-sm tracking-normal text-[var(--lp-ink-soft)]">
                    {Array.from({ length: script.word.length })
                      .fill("_")
                      .join(" ")}
                  </span>
                )}
                {!typingComplete && (
                  <span
                    className="ml-px inline-block h-4 w-px animate-pulse bg-[var(--lp-ink)] align-middle"
                    aria-hidden="true"
                  />
                )}
              </button>
              <div className="mt-3 flex flex-wrap justify-center gap-1.5">
                {scrambleTiles.map((letter, idx) => {
                  const used = pickedIndices.has(idx);
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => {
                        if (!locked && !used) placeNextTile();
                      }}
                      disabled={locked || used}
                      title={used ? undefined : "Tap to place the next letter"}
                      className={cn(
                        "lp-focus lp-press flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border-2 font-display text-sm font-semibold transition-colors",
                        used
                          ? "cursor-not-allowed border-[var(--lp-rule)] bg-[var(--lp-paper-2)] text-[var(--lp-ink-soft)] opacity-40"
                          : "border-[var(--lp-accent)] bg-[var(--lp-accent)]/10 text-[var(--lp-accent)] hover:bg-[var(--lp-accent)]/20",
                      )}
                    >
                      {letter.toUpperCase()}
                    </button>
                  );
                })}
              </div>
            </>
          )}

          {/* answer — password-style dots for Listen & Type (anti-copy, like
              the real game — the word is never shown), the typed missing
              letters for Fill Blanks; the visitor can finish the typing with
              a tap. Scramble answers in the assembly area above. */}
          {mode !== "scramble" && (
            <button
              type="button"
              onClick={() => {
                if (!locked && !typingComplete) completeTyping();
              }}
              disabled={locked || typingComplete}
              title={
                mode === "fill-blanks"
                  ? t("reading.glossary.spelling.typeMissing")
                  : t("reading.glossary.spelling.typeAnswer")
              }
              data-typed={typedShown}
              className={cn(
                "lp-focus mt-2 w-full cursor-pointer rounded-lg border px-3 py-2.5 text-center text-sm font-mono transition-colors duration-200 disabled:cursor-default",
                locked && resolution?.correct && "border-emerald-500 bg-emerald-500/10",
                locked && !resolution?.correct && "border-red-400 bg-red-500/10",
                !locked && typedCount > 0 && "border-[var(--lp-accent)] ring-2 ring-[var(--lp-accent)]/25",
                !locked && typedCount === 0 && "border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40",
              )}
            >
              {typedCount > 0 ? (
                mode === "listen-type" && !locked ? (
                  <span className="tracking-[0.35em] text-[var(--lp-ink)]">
                    {"•".repeat(typedCount)}
                    {!typingComplete && (
                      <span
                        className="ml-px inline-block h-3 w-px animate-pulse bg-[var(--lp-ink)] align-middle"
                        aria-hidden="true"
                      />
                    )}
                  </span>
                ) : (
                  <span className="tracking-[0.3em] text-[var(--lp-ink)]">{typedShown}</span>
                )
              ) : (
                <span className="font-sans text-[var(--lp-ink-soft)]">
                  {mode === "fill-blanks"
                    ? t("reading.glossary.spelling.typeMissing")
                    : t("reading.glossary.spelling.typeAnswer")}
                </span>
              )}
            </button>
          )}

          {/* submit — Send submits at the current clock time (a real speed
              bonus). Scramble's submit waits for the last tile, like the
              real game's disabled state. */}
          <button
            type="button"
            onClick={() => {
              if (!locked && typedCount > 0) submit();
            }}
            disabled={locked || typedCount === 0}
            aria-label={t("reading.glossary.spelling.submit")}
            className="lp-focus lp-press mt-2 inline-flex w-full cursor-pointer items-center justify-center gap-1.5 rounded-lg bg-[var(--lp-cta)] px-3 py-1.5 text-xs font-bold text-white disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {t("reading.glossary.spelling.submit")}
          </button>
        </div>
      </div>

      {/* outcome card — the solo game's feedback card: green confirms for 2s,
          red teaches the correct spelling for 4s */}
      {locked && resolution && (
        <div
          className={cn(
            "mt-2 flex items-center justify-center gap-2 rounded-xl border-2 p-3",
            resolution.correct
              ? "border-emerald-500 bg-emerald-500/10"
              : "border-red-500 bg-red-500/10",
            !resolution.correct && !reduceMotion && "animate-shake-x",
          )}
        >
          {resolution.correct ? (
            <>
              <CheckCircle2 className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
              <span className="text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                {t("reading.glossary.quiz.correct")}
              </span>
            </>
          ) : (
            <>
              <XCircle className="h-5 w-5 text-red-600 dark:text-red-400" />
              <span className="text-base font-bold text-[var(--lp-ink)]">{script.word.toUpperCase()}</span>
              <span className="text-sm text-[var(--lp-ink-soft)]">({script.chinese})</span>
            </>
          )}
        </div>
      )}

      {/* solo score row — Score | streak flame. `data-score` carries the raw
          total for tests (AnimatedScore counts up via rAF, which fake-timer
          test environments never fire). */}
      <div data-score={score} className="mt-2 flex items-center justify-center gap-2 text-[11px] text-[var(--lp-ink-soft)]">
        <span>{t("reading.glossary.spelling.score")}:</span>
        <AnimatedScore value={score} className="font-semibold text-[var(--lp-ink)]" />
        {streak >= 2 && (
          <>
            <span className="text-[var(--lp-rule)]">|</span>
            <Flame className="h-3.5 w-3.5 text-orange-500" />
            <span className="font-semibold tabular-nums text-[var(--lp-ink)]">{streak}</span>
          </>
        )}
      </div>

      <p className="mt-2 text-center font-mono text-[8px] uppercase tracking-[0.15em] text-[var(--lp-ink-soft)]">
        Live demo · tap the speaker, tiles, a hint or Send to step ahead
      </p>
    </div>
  );
}
