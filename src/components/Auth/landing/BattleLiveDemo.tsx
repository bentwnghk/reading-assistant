"use client";

/**
 * Multiplayer Spelling Battle — a scripted autoplay round on the landing page
 * (pure markup + CSS, no sockets, so it mounts directly inside the playground
 * panel).
 *
 * Like `RouletteLiveDemo`, it runs a scripted loop you can also tap into: a
 * six-word Listen & Type battle against three opponents. The autoplay "Alex"
 * listens to each word, types letter by letter, banks a clean win, burns a
 * definition hint (the score reflects the real −10 penalty and the
 * hint-aided streak skip), then deliberately drops the classic double-letter
 * miss on "necessary" — the red reveal, the streak reset — before clawing the
 * lead back on the final word, where a clean fast answer crosses the ×3
 * streak milestone and flips the gold medal. Between words the correct answer
 * stays revealed for the engine's real `BETWEEN_WORDS_MS` pause, and a fresh
 * battle loops with the engine's 3-2-1 countdown.
 *
 * Everything the visitor sees is computed by the battle's actual rules — the
 * scoring mirror below is verbatim from `realtime/src/game/scoring.ts`
 * (`scoreAnswer`: 100 base + ≤ +50 speed + 10% × min(streak−2, 5) streak
 * bonus − escalating 10/20/30 hint penalties, floored at 10; wrong = 0).
 * Opponent gains per word are scripted, but Alex's points are always derived
 * from the submit time on the shared clock — never canned numbers.
 *
 * The autoplay politely steps aside: tapping the speaker skips the listening
 * beat, tapping the answer finishes the typing, a hint fires the next hint
 * early (a real hint — real cost, real streak skip), and Send submits at the
 * current clock time (a real speed bonus). All decorative motion is disabled
 * under `prefers-reduced-motion`.
 */

import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useReducedMotion } from "motion/react";
import {
  CheckCircle2,
  Clock,
  Copy,
  Crown,
  Flame,
  Lightbulb,
  LogOut,
  Send,
  Swords,
  Trophy,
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

/* ── Scoring constants + mirror — verbatim from
      `realtime/src/game/scoring.ts` (keep both sides in sync) ─────────────── */

/** listen-type · medium — from WORD_DURATION_MS in scoring.ts. */
const WORD_DURATION_MS = 20_000;
const MAX_HINTS_PER_WORD = 3;
const HINT_COSTS: readonly number[] = [10, 20, 30];
/** Pause between words — how long the answer stays revealed (scoring.ts). */
const BETWEEN_WORDS_MS = 2_000;

function clampHintsUsed(reported: number): number {
  if (!Number.isFinite(reported) || reported < 0) return 0;
  return Math.min(Math.floor(reported), MAX_HINTS_PER_WORD);
}

function hintPenalty(count: number): number {
  const n = clampHintsUsed(count);
  let total = 0;
  for (let i = 0; i < n; i++) {
    total += HINT_COSTS[Math.min(i, HINT_COSTS.length - 1)];
  }
  return total;
}

function nextHintCost(usedSoFar: number): number | null {
  if (usedSoFar >= MAX_HINTS_PER_WORD) return null;
  return HINT_COSTS[Math.min(usedSoFar, HINT_COSTS.length - 1)];
}

/** Mirrors normalizeWord in scoring.ts (apostrophes + whitespace/hyphens). */
function normalizeWord(s: string): string {
  return s.replace(/['‘’]/g, "'").replace(/[\s-]+/g, " ").trim().toLowerCase();
}

interface BattleScore {
  correct: boolean;
  /** null when the answer was wrong — the arena shows no popup then. */
  breakdown: (PointBreakdown & { perfect: boolean }) | null;
  points: number;
  newStreak: number;
}

/** Mirrors scoreAnswer in scoring.ts — the formula, including the floor at 10
    and the hint-aided streak skip ("keep the streak, don't advance it"). */
function scoreAnswer(correct: boolean, timeTakenMs: number, hintsUsed: number, oldStreak: number): BattleScore {
  if (!correct) {
    return { correct: false, breakdown: null, points: 0, newStreak: 0 };
  }
  const clampedHints = clampHintsUsed(hintsUsed);
  const newStreak = clampedHints > 0 ? oldStreak : oldStreak + 1;
  const remainingFraction = Math.max(0, Math.min(1, (WORD_DURATION_MS - timeTakenMs) / WORD_DURATION_MS));
  const timeBonus = Math.floor(remainingFraction * 50);
  const streakBonus =
    clampedHints === 0 && newStreak >= 3
      ? Math.floor((100 + timeBonus) * 0.1 * Math.min(newStreak - 2, 5))
      : 0;
  const penalty = hintPenalty(clampedHints);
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
      perfect: clampedHints === 0 && remainingFraction >= 0.5,
    },
  };
}

/* ── Scripted demo ────────────────────────────────────────────────────────── */

type PlayerName = "Alex" | "Bob" | "Carol" | "Dave";
const PLAYERS: Array<{ name: PlayerName; initials: string }> = [
  { name: "Alex", initials: "AL" },
  { name: "Bob", initials: "BO" },
  { name: "Carol", initials: "CA" },
  { name: "Dave", initials: "DA" },
];
/** You are always Alex — the perspective the demo is shot from. */
const ME: PlayerName = "Alex";
/** Word index from which a player has disconnected (dimmed, scores nothing). */
const AWAY_FROM_WORD: Partial<Record<PlayerName, number>> = { Dave: 2 };

interface DemoWord {
  word: string;
  /** What the autoplay types — word 3 is the deliberate double-letter miss. */
  typed: string;
  pos: string;
  definition: string;
  /** Seconds into the word when the script uses a hint (definition first). */
  hintAt: number[];
  /** Seconds into the word when the script submits (others already banked). */
  answerAt: number;
  /** Opponent gains at this word's end — who banked what (they answer early). */
  opponents: Partial<Record<PlayerName, number>>;
}

const DEMO_WORDS: DemoWord[] = [
  {
    word: "guitar",
    typed: "guitar",
    pos: "noun",
    definition: "a musical instrument with strings that you play",
    hintAt: [],
    answerAt: 12,
    opponents: { Bob: 130, Carol: 112, Dave: 95 },
  },
  {
    word: "delicious",
    typed: "delicious",
    pos: "adjective",
    definition: "tasting or smelling very good",
    hintAt: [6],
    answerAt: 11,
    opponents: { Bob: 108, Carol: 117, Dave: 105 },
  },
  {
    word: "necessary",
    typed: "necesary",
    pos: "adjective",
    definition: "needed; that you must have or do",
    hintAt: [5, 8],
    answerAt: 13,
    // Carol misses it too; Dave has already disconnected.
    opponents: { Bob: 142 },
  },
  {
    word: "volcano",
    typed: "volcano",
    pos: "noun",
    definition: "a mountain with an opening at the top where lava comes out",
    hintAt: [],
    answerAt: 12,
    // The leader stumbles while you climb back.
    opponents: { Carol: 126 },
  },
  {
    word: "adventure",
    typed: "adventure",
    pos: "noun",
    definition: "an exciting and unusual experience or trip",
    hintAt: [],
    answerAt: 10,
    opponents: { Bob: 118, Carol: 121 },
  },
  {
    word: "explorer",
    typed: "explorer",
    pos: "noun",
    definition: "someone who travels to unknown places to find out about them",
    hintAt: [],
    answerAt: 7,
    // The comeback: a clean fast answer crosses ×3, flips the gold medal.
    opponents: { Bob: 105, Carol: 112 },
  },
];
const TOTAL_WORDS = DEMO_WORDS.length;

/* ── Autoplay pacing (engine beats: 3-2-1 countdown, 2s answer reveal) ───── */
const COUNTDOWN_FROM = 3;
const COUNTDOWN_STEP_MS = 1_000;
const LISTENING_MS = 2_500;
const TYPE_CADENCE_MS = 300;
const FEEDBACK_MS = { correct: BETWEEN_WORDS_MS + 600, wrong: BETWEEN_WORDS_MS + 1_200 };

type Phase = "countdown" | "listening" | "typing" | "feedback";

export default function BattleLiveDemo() {
  const { t } = useTranslation();
  const reduceMotion = useReducedMotion() ?? false;

  const [phase, setPhase] = useState<Phase>("countdown");
  const [countdownN, setCountdownN] = useState(COUNTDOWN_FROM);
  const [wordNo, setWordNo] = useState(0);
  // Increments on every startWord — keys the per-word scripted-hint effect
  // even when the loop revisits the same index.
  const [wordSeq, setWordSeq] = useState(0);
  /** Word clock (ms since word start) — the single source of truth. */
  const [elapsedMs, setElapsedMs] = useState(0);
  const [typedCount, setTypedCount] = useState(0);
  const [definitionShown, setDefinitionShown] = useState(false);
  const [revealed, setRevealed] = useState<number[]>([]);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [resolution, setResolution] = useState<(BattleScore & { seq: number }) | null>(null);
  const [scores, setScores] = useState<Record<PlayerName, number>>({ Alex: 0, Bob: 0, Carol: 0, Dave: 0 });
  /** Point floats from the last ranking refresh (cleared on the next word). */
  const [deltas, setDeltas] = useState<Partial<Record<PlayerName, number>>>({});
  const [streak, setStreak] = useState(0);
  const [milestone, setMilestone] = useState<{ count: number; seq: number } | null>(null);
  const [away, setAway] = useState<Partial<Record<PlayerName, boolean>>>({});

  // Timer callbacks read live values through refs (no state updaters) — the
  // same pattern as RouletteLiveDemo. `resolvedRef` is managed explicitly so
  // the submit tick and a visitor's Send tap can never both resolve a word.
  const elapsedRef = useRef(0);
  const typingStartRef = useRef(0);
  const resolvedRef = useRef(false);
  const definitionShownRef = useRef(false);
  const revealedRef = useRef<number[]>([]);
  const hintsUsedRef = useRef(0);
  const streakRef = useRef(0);
  const fxSeqRef = useRef(0);

  const script = DEMO_WORDS[wordNo];

  /* ── Real handlers — the script's timers and the visitor's taps both call
        these, so an early tap simply fires that step at the current clock
        time and the score keeps following the real rules ──────────────────── */

  const fireHint = () => {
    if (resolvedRef.current) return;
    if (hintsUsedRef.current >= MAX_HINTS_PER_WORD) return;
    if (!definitionShownRef.current) {
      definitionShownRef.current = true;
      setDefinitionShown(true);
    } else {
      // Reveal a random unrevealed letter — exactly like the real arena.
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
    hintsUsedRef.current += 1;
    setHintsUsed(hintsUsedRef.current);
  };

  const completeTyping = () => {
    setTypedCount(script.typed.length);
  };

  const submit = () => {
    if (resolvedRef.current) return;
    resolvedRef.current = true;
    // The step fires early: the typing finishes, the answer is judged whole.
    setTypedCount(script.typed.length);
    const result = scoreAnswer(
      normalizeWord(script.typed) === normalizeWord(script.word),
      elapsedRef.current,
      hintsUsedRef.current,
      streakRef.current,
    );
    fxSeqRef.current += 1;
    setResolution({ ...result, seq: fxSeqRef.current });
    setStreak(result.newStreak);
    streakRef.current = result.newStreak;
    // word_end resolves for the whole room: whoever banked this word pops
    // their points at the same ranking refresh (Dave is gone from word 3).
    // Computed as plain values — never inside a state updater, which React
    // may invoke lazily (and twice under StrictMode).
    const nextDeltas: Partial<Record<PlayerName, number>> = {};
    const nextScores: Record<PlayerName, number> = { ...scores };
    if (result.correct) {
      nextScores[ME] += result.points;
      nextDeltas[ME] = result.points;
    }
    for (const [name, pts] of Object.entries(script.opponents) as Array<[PlayerName, number]>) {
      if (pts > 0) {
        nextScores[name] += pts;
        nextDeltas[name] = pts;
      }
    }
    setScores(nextScores);
    setDeltas(nextDeltas);
    if (result.correct && STREAK_MILESTONES.includes(result.newStreak)) {
      setMilestone({ count: result.newStreak, seq: fxSeqRef.current });
    }
    setPhase("feedback");
  };

  const startWord = (index: number) => {
    resolvedRef.current = false;
    elapsedRef.current = 0;
    setElapsedMs(0);
    typingStartRef.current = reduceMotion ? 0 : LISTENING_MS;
    setTypedCount(0);
    definitionShownRef.current = false;
    setDefinitionShown(false);
    revealedRef.current = [];
    setRevealed([]);
    hintsUsedRef.current = 0;
    setHintsUsed(0);
    setDeltas({});
    setMilestone(null);
    setResolution(null);
    setWordNo(index);
    setWordSeq((seq) => seq + 1);
    setAway(
      Object.fromEntries(
        Object.entries(AWAY_FROM_WORD).map(([name, fromWord]) => [name, index >= (fromWord ?? 0)]),
      ) as Partial<Record<PlayerName, boolean>>,
    );
    setPhase("listening");
  };

  const beginBattle = () => {
    setScores({ Alex: 0, Bob: 0, Carol: 0, Dave: 0 });
    streakRef.current = 0;
    setStreak(0);
    setWordNo(0);
    setCountdownN(COUNTDOWN_FROM);
    setPhase("countdown");
  };

  /* ── Phase driver — every scheduled step is this effect's cleanup ──────── */
  useEffect(() => {
    if (phase === "countdown") {
      const tm = setTimeout(
        () => {
          if (countdownN > 1) setCountdownN(countdownN - 1);
          else startWord(0);
        },
        reduceMotion ? 400 : COUNTDOWN_STEP_MS,
      );
      return () => clearTimeout(tm);
    }
    if (phase === "listening" || phase === "typing") {
      // The word clock runs from word_start (the listening hold included) —
      // exactly like the real arena's ticker — so every scripted beat keeps
      // its absolute timing.
      const tick = setInterval(() => {
        const next = elapsedRef.current + 100;
        elapsedRef.current = next;
        setElapsedMs(next);
        // Letters appear one by one; a visitor's early tap only ever jumps
        // ahead (the count is monotonic), never back.
        setTypedCount((prev) => {
          const derived = Math.floor(Math.max(0, next - typingStartRef.current) / TYPE_CADENCE_MS);
          return Math.min(script.typed.length, Math.max(prev, derived));
        });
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
          ? 1_500
          : 1_900
        : resolution?.correct
          ? FEEDBACK_MS.correct
          : FEEDBACK_MS.wrong;
      const tm = setTimeout(() => {
        if (wordNo + 1 >= TOTAL_WORDS) beginBattle();
        else startWord(wordNo + 1);
      }, hold);
      return () => clearTimeout(tm);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase, countdownN, wordNo, resolution, reduceMotion]);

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
  const remainingMs = Math.max(0, WORD_DURATION_MS - elapsedMs);
  const timePct = Math.max(0, Math.min(100, (remainingMs / WORD_DURATION_MS) * 100));
  const secondsLeft = (remainingMs / 1000).toFixed(1);
  const urgent = remainingMs <= 3_000;
  const hintsRemaining = MAX_HINTS_PER_WORD - hintsUsed;
  const upcomingCost = nextHintCost(hintsUsed);
  const atHintCap = hintsRemaining <= 0;
  const totals = scores;
  const ranked = [...PLAYERS].sort((a, b) => totals[b.name] - totals[a.name]);
  const leader = ranked[0].name;
  const speakerPulsing = phase === "listening";

  return (
    <div>
      {/* room header — title + inline room code + live status */}
      <div className="mb-2 flex flex-wrap items-center gap-x-2 gap-y-1">
        <div className="flex items-center gap-1.5">
          <Swords className="h-4 w-4 text-fuchsia-500" />
          <span className="font-display text-sm font-semibold text-[var(--lp-ink)]">
            {t("reading.glossary.spelling.multiplayer.roomTitle")}
          </span>
        </div>
        <span
          title={t("reading.glossary.spelling.multiplayer.shareCode")}
          className="inline-flex items-center gap-1.5 rounded-md border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/40 px-2 py-0.5"
        >
          <span className="font-mono text-[11px] font-bold tracking-[0.2em] text-[var(--lp-ink)]">ABC123</span>
          <Copy className="h-3 w-3 text-[var(--lp-ink-soft)]" />
        </span>
        <span className="ml-auto inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 text-[9px] font-semibold text-emerald-600 dark:text-emerald-400">
          <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-500" />
          Live
        </span>
      </div>

      {phase === "countdown" ? (
        /* ── Pre-battle countdown — the engine's real 3-2-1 beat ─────────── */
        <div className="flex min-h-[210px] flex-col items-center justify-center gap-3">
          <div className="animate-pulse text-6xl font-bold text-[var(--lp-accent)]">{countdownN}</div>
          <p className="text-xs text-[var(--lp-ink-soft)]">
            {t("reading.glossary.spelling.multiplayer.getReady")}
          </p>
          <span className="inline-flex items-center gap-0.5 text-[10px] text-[var(--lp-ink-soft)]">
            <LogOut className="h-3 w-3" /> {t("reading.glossary.spelling.multiplayer.leave")}
          </span>
        </div>
      ) : (
        <>
          {/* arena top bar — mirrors the real SpellingBattleArena strip */}
          <div className="mb-1.5 flex items-center gap-2">
            <span className="rounded-full bg-[var(--lp-rule)]/60 px-2 py-0.5 text-[9px] font-medium text-[var(--lp-ink)]">
              {t("reading.glossary.spelling.multiplayer.wordNOf", { current: wordNo + 1, total: TOTAL_WORDS })}
            </span>
            <span className="ml-auto inline-flex items-center gap-1 text-[10px] font-bold tabular-nums text-[var(--lp-ink)]">
              <Trophy className="h-3 w-3 text-yellow-500" />
              <AnimatedScore value={scores[ME]} />
            </span>
            <StreakFlameCompact streak={streak} />
            <span className="inline-flex items-center gap-0.5 text-[9px] text-[var(--lp-ink-soft)]">
              <LogOut className="h-3 w-3" /> {t("reading.glossary.spelling.multiplayer.leave")}
            </span>
          </div>

          {/* shared countdown clock — drains while the word is live */}
          <div className="mb-2">
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--lp-rule)]">
              <div className="h-full rounded-full bg-[var(--lp-accent)]" style={{ width: `${timePct}%` }} />
            </div>
            <div className="mt-0.5 flex items-center justify-between text-[9px] text-[var(--lp-ink-soft)]">
              {locked ? (
                <span className="inline-flex items-center gap-1">
                  <CheckCircle2 className="h-3 w-3" />
                  {t("reading.glossary.spelling.multiplayer.waitingOthers")}
                </span>
              ) : (
                <span
                  className={cn(
                    "inline-flex items-center gap-0.5 tabular-nums",
                    urgent && "animate-urgent-pulse font-semibold text-red-500",
                  )}
                >
                  <Clock className="h-3 w-3" />
                  {secondsLeft}s
                </span>
              )}
              <span>
                {t("reading.glossary.spelling.modes.listen-type")} · Medium · 20s
              </span>
            </div>
          </div>

          {/* arena: play area + live rank (mirrors the real play/ranking split) */}
          <div className="grid gap-2 sm:grid-cols-[1fr_10rem]">
            {/* play area */}
            <div className="relative rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/30 p-2.5">
              {milestone && (
                <MilestoneBanner
                  key={`mb-${milestone.seq}`}
                  message={t("reading.glossary.spelling.fx.milestone", { count: milestone.count })}
                />
              )}
              {locked && resolution?.breakdown && (
                <PointPopup key={`pp-${resolution.seq}`} breakdown={resolution.breakdown} />
              )}

              <div className="mb-2 flex justify-center">
                <span className="rounded-full bg-[var(--lp-rule)]/60 px-2 py-0.5 text-[9px] font-medium text-[var(--lp-ink)]">
                  {t("reading.glossary.spelling.modes.listen-type")}
                </span>
              </div>

              {/* listen + replay — pulses until unlocked, like the real button */}
              <div className="flex flex-col items-center gap-1">
                <button
                  type="button"
                  onClick={() => {
                    if (phase === "listening") setPhase("typing"); // fire the beat early
                  }}
                  title={t("reading.glossary.spelling.clickToHear")}
                  className={cn(
                    "lp-focus lp-press flex h-10 w-10 cursor-pointer items-center justify-center rounded-full border-2 border-[var(--lp-accent)] bg-[var(--lp-accent)]/5 ring-2 ring-[var(--lp-accent)]/30 ring-offset-2",
                    speakerPulsing && "animate-pulse",
                  )}
                >
                  <Volume2 className="h-4 w-4 text-[var(--lp-accent)]" />
                </button>
                <span className="text-[8px] text-[var(--lp-ink-soft)]">
                  {speakerPulsing
                    ? t("reading.glossary.spelling.multiplayer.tapToEnableSound")
                    : t("reading.glossary.spelling.clickToHear")}
                </span>
              </div>

              {/* letter-position hints — revealed letters only, like the real row */}
              {revealed.length > 0 && (
                <div className="mt-2 text-center font-mono text-[13px] tracking-[0.35em] text-[var(--lp-ink)]">
                  {script.word.split("").map((ch, idx) => (
                    <span key={idx} className={revealed.includes(idx) ? "" : "text-[var(--lp-ink-soft)]"}>
                      {revealed.includes(idx) ? ch : "_"}
                    </span>
                  ))}
                </div>
              )}

              {/* definition hint — the first hint's cost is already sunk */}
              {definitionShown && (
                <div
                  className={cn(
                    "mt-2 rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-surface)] px-2 py-1.5 text-center",
                    !reduceMotion && "animate-in fade-in slide-in-from-bottom-2 duration-200",
                  )}
                >
                  <p className="text-[10px] text-[var(--lp-ink)]">{script.definition}</p>
                  <span className="mt-0.5 inline-block rounded-full bg-[var(--lp-rule)]/60 px-1.5 py-px text-[8px] text-[var(--lp-ink-soft)]">
                    {script.pos}
                  </span>
                </div>
              )}

              {/* answer — the visitor can finish the typing with a tap */}
              <div className="mt-2 flex gap-1.5">
                {locked ? (
                  <span
                    className={cn(
                      "flex flex-1 items-center rounded-lg border-2 bg-[var(--lp-surface)] px-2.5 py-1.5 font-mono text-[13px]",
                      resolution?.correct
                        ? "border-green-500 text-green-700 dark:text-green-300"
                        : "border-red-400 text-red-600 dark:text-red-300",
                    )}
                  >
                    {script.typed}
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={completeTyping}
                    title={t("reading.glossary.spelling.typeAnswer")}
                    className="lp-focus flex flex-1 cursor-pointer items-center rounded-lg border-2 border-[var(--lp-stroke)] bg-[var(--lp-surface)] px-2.5 py-1.5 text-left font-mono text-[13px] text-[var(--lp-ink)]"
                  >
                    {typedShown || (
                      <span className="text-[10px] normal-case tracking-normal text-[var(--lp-ink-soft)]">
                        {t("reading.glossary.spelling.typeAnswer")}
                      </span>
                    )}
                    {!typingComplete && (
                      <span className="ml-px inline-block h-3 w-px animate-pulse bg-[var(--lp-ink)] align-middle" />
                    )}
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    if (!locked && typedCount > 0) submit();
                  }}
                  disabled={locked || typedCount === 0}
                  aria-label={t("reading.glossary.spelling.multiplayer.submit")}
                  className="lp-focus lp-press flex items-center justify-center rounded-lg bg-[var(--lp-accent)] px-2.5 text-white disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                </button>
              </div>

              {/* outcome reveal — Correct! / Answer: <word>, the real copy */}
              {locked && resolution && (
                <div
                  className={cn(
                    "mt-2 flex items-center justify-center gap-1.5 text-[11px]",
                    !resolution.correct && !reduceMotion && "animate-shake-x",
                  )}
                >
                  {resolution.correct ? (
                    <>
                      <CheckCircle2 className="h-4 w-4 text-green-500" />
                      <span className="font-semibold text-green-700 dark:text-green-300">
                        {t("reading.glossary.spelling.multiplayer.correct")} · +{resolution.points}
                      </span>
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4 text-red-500" />
                      <span className="font-medium text-red-600 dark:text-red-300">
                        {t("reading.glossary.spelling.multiplayer.answerWas")}{" "}
                        <span className="font-mono">{script.word}</span>
                      </span>
                    </>
                  )}
                </div>
              )}

              {/* hint — the visitor's tap fires the next real hint early */}
              {!locked && (
                <div className="mt-2 flex justify-center">
                  <button
                    type="button"
                    onClick={fireHint}
                    disabled={atHintCap}
                    className={cn(
                      "lp-focus lp-press inline-flex items-center gap-1 rounded-lg border border-[var(--lp-rule)] px-2 py-1 text-[9px]",
                      atHintCap
                        ? "cursor-not-allowed text-[var(--lp-ink-soft)] opacity-60"
                        : "cursor-pointer text-[var(--lp-ink)] hover:border-[var(--lp-accent)]/50",
                    )}
                  >
                    <Lightbulb className="h-3 w-3" />
                    {atHintCap
                      ? t("reading.glossary.spelling.multiplayer.hintsExhausted")
                      : t("reading.glossary.spelling.multiplayer.useHintWithCost", { cost: upcomingCost })}
                    {!atHintCap && (
                      <span className="rounded-full bg-[var(--lp-rule)]/60 px-1.5 text-[8px] font-bold tabular-nums text-[var(--lp-ink-soft)]">
                        {hintsRemaining}
                      </span>
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* live rank strip — medals, point floats, you-row, away seat */}
            <div className="rounded-lg border border-[var(--lp-rule)] bg-[var(--lp-paper-2)]/30 p-2">
              <div className="mb-1.5 flex items-center gap-1 text-[var(--lp-ink)]">
                <Crown className="h-3 w-3 text-amber-500" />
                <span className="text-[10px] font-medium">
                  {t("reading.glossary.spelling.multiplayer.liveRank")}
                </span>
              </div>
              <div className="space-y-1">
                {ranked.map((p, i) => {
                  const isMe = p.name === ME;
                  const delta = deltas[p.name];
                  return (
                    <div
                      key={p.name}
                      className={cn(
                        "flex items-center gap-1 rounded-md border px-1 py-1",
                        isMe ? "border-[var(--lp-accent)]/40 bg-[var(--lp-accent)]/5" : "border-transparent",
                        away[p.name] && "opacity-50",
                      )}
                    >
                      <span className="w-4 shrink-0 text-center text-[10px]">
                        {i === 0 ? (
                          // Remounts on a leader change → the gold medal pops in.
                          <span key={`gold-${leader}`} className="inline-block animate-pop-in">
                            🥇
                          </span>
                        ) : i === 1 ? (
                          "🥈"
                        ) : i === 2 ? (
                          "🥉"
                        ) : (
                          i + 1
                        )}
                      </span>
                      <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[var(--lp-accent)]/15 text-[7px] font-bold uppercase text-[var(--lp-accent)]">
                        {p.initials}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-[9px] font-medium text-[var(--lp-ink)]">
                        {p.name}
                        {isMe && <span className="text-[var(--lp-accent)]"> ({t("reading.glossary.spelling.multiplayer.you")})</span>}
                      </span>
                      {away[p.name] && (
                        <span className="shrink-0 rounded border border-[var(--lp-rule)] px-1 text-[7px] text-[var(--lp-ink-soft)]">
                          {t("reading.glossary.spelling.multiplayer.disconnected")}
                        </span>
                      )}
                      {delta !== undefined && (
                        <span
                          key={`d-${delta}-${wordNo}`}
                          className={cn(
                            "shrink-0 text-[9px] font-bold text-emerald-500",
                            !reduceMotion && "animate-float-fade",
                          )}
                        >
                          +{delta}
                        </span>
                      )}
                      <span className="shrink-0 text-[10px] font-bold tabular-nums text-[var(--lp-ink)]">
                        {totals[p.name]}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <p className="mt-2 text-center font-mono text-[8px] uppercase tracking-[0.15em] text-[var(--lp-ink-soft)]">
            Live demo · tap the speaker, a hint or Send to step ahead
          </p>
        </>
      )}
    </div>
  );
}

/* Compact top-bar streak — the real StreakFlame renders nothing below a
   2-streak and its labels don't fit the mockup's tiny top bar, so the demo
   shows the bare flame + count (what the arena looked like before GameFx). */
function StreakFlameCompact({ streak }: { streak: number }) {
  if (streak < 2) return null;
  return (
    <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-orange-500">
      <Flame className={cn("h-3 w-3", streak >= 5 && "animate-flame-pulse")} /> ×{streak}
    </span>
  );
}
