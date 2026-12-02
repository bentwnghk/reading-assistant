"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { useSession } from "next-auth/react";
import { useTranslation } from "react-i18next";
import {
  Volume2,
  Loader2,
  Send,
  Lightbulb,
  CheckCircle2,
  XCircle,
  Crown,
  Trophy,
  LogOut,
  Clock,
  Delete,
  Eye,
  EyeOff,
} from "lucide-react";
import { toast } from "sonner";

import { useSpellingBattle } from "@/hooks/useSpellingBattle";
import { useBattleStore } from "@/store/battle";
import { useSettingStore } from "@/store/setting";
import { speakWord, stopSpeaking, unlockAudio, isAudioUnlocked } from "@/utils/tts";
import { playSfx } from "@/utils/sfx";
import { joinScrambleUnits } from "@/utils/text";
import { cn } from "@/utils/style";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Progress } from "@/components/ui/progress";
import { PointPopup, AnimatedScore, StreakFlame, MilestoneBanner, burstConfetti, STREAK_MILESTONES, type PointBreakdown } from "./GameFx";

interface SpellingBattleArenaProps {
  onExit: () => void;
  /**
   * Tighten the live-ranking height cap (Header dialog context). See the
   * matching note on `SpellingBattleFlowProps.compact`.
   */
  compact?: boolean;
}

// Fold the three apostrophe variants — U+0027 ('), U+2018 (') and U+2019 (')
// — onto the straight ASCII apostrophe so any keyboard's curly quote matches
// the canonical entry. Mirrors foldApostrophes in realtime/src/game/scoring.ts
// and the solo game's checkAnswer in VocabularySpelling.tsx.
function foldApostrophes(s: string): string {
  return s.replace(/['‘’]/g, "'");
}

function normalize(s: string): string {
  // Collapse internal whitespace AND hyphens to single spaces so multi-unit
  // entries reconstructed from word-tile scramble (or typed in listen-type)
  // match regardless of which separator the canonical entry uses. Mirrors the
  // server's normalizeWord in realtime/src/game/scoring.ts and the solo game's
  // checkAnswer in VocabularySpelling.tsx.
  return foldApostrophes(s.replace(/[\s-]+/g, " ")).trim().toLowerCase();
}

// Mirror of the authoritative hint policy in `realtime/src/game/scoring.ts`.
// The server clamps any client-reported hint count to MAX_HINTS_PER_WORD and
// applies the escalating HINT_COSTS penalty, so the client UI must match to
// avoid showing the player a misleading "next hint" cost or remaining count.
// Keep both sides in sync.
const MAX_HINTS_PER_WORD = 3;
const HINT_COSTS: readonly number[] = [10, 20, 30];
function nextHintCost(usedSoFar: number): number | null {
  if (usedSoFar >= MAX_HINTS_PER_WORD) return null;
  return HINT_COSTS[Math.min(usedSoFar, HINT_COSTS.length - 1)];
}

/**
 * Optimistic local answer check — mirrors the server's `judgeAnswer` so client
 * feedback matches the authoritative server result.
 * - listen-type / scramble: whole-word equality (case- + whitespace-insensitive).
 *   For scramble the caller joins tiles with "" for single words or " " for
 *   phrases before passing `answer`; normalize() collapses any spacing diffs.
 * - fill-blanks: only the missing letters (NO trim — matches the solo game).
 */
function checkAnswer(
  gameMode: SpellingGameMode,
  wordStr: string,
  answer: string,
  blankPositions?: number[],
): boolean {
  if (gameMode === "fill-blanks") {
    if (!blankPositions || blankPositions.length === 0) return false;
    const missing = blankPositions.map((p) => foldApostrophes(wordStr[p].toLowerCase())).join("");
    return foldApostrophes(answer.toLowerCase()) === missing;
  }
  return normalize(answer) === normalize(wordStr);
}

// Mobile (especially landscape): focusing the answer textbox opens the
// on-screen keyboard and the browser auto-scrolls the page to keep the input
// above it, so the game screen drifts off-screen word after word. This resets
// to a known-good state by centering the game area — touch devices only, so
// desktop scroll positions are never hijacked. Mirrors the solo game's
// centerGameArea in VocabularySpelling.tsx.
function centerGameArea(area: { current: HTMLDivElement | null }, delayMs = 0) {
  if (typeof window === "undefined") return;
  if (!window.matchMedia("(pointer: coarse)").matches) return;
  window.setTimeout(() => {
    area.current?.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
  }, delayMs);
}

export function SpellingBattleArena({ onExit, compact }: SpellingBattleArenaProps) {
  const { t } = useTranslation();
  const { data: session } = useSession();
  const battle = useSpellingBattle();
  // Per-player display preference (battle store — survives SPA navigation,
  // like the rest of the battle state). Controls the Chinese line of every
  // in-game definition clue below. The spectator's post-word_end answer
  // reveal keeps Chinese unconditionally — that's teaching material.
  const showChineseDefinition = useBattleStore((s) => s.showChineseDefinition);
  const { ttsModel, ttsVoice, ttsPlaybackRate, mode, openaicompatibleApiKey, accessPassword, openaicompatibleApiProxy } =
    useSettingStore();

  const [userInput, setUserInput] = useState("");
  const [hasSubmitted, setHasSubmitted] = useState(false);
  const [hintsUsed, setHintsUsed] = useState(0);
  const [showDefinition, setShowDefinition] = useState(false);
  const [optimisticCorrect, setOptimisticCorrect] = useState<boolean | null>(null);
  const [isTTSLoading, setIsTTSLoading] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const [inputType, setInputType] = useState<"password" | "text">("password");
  // scramble: tiles selected so far + their indices into shuffledLetters.
  const [selectedLetters, setSelectedLetters] = useState<string[]>([]);
  const [usedTileIndices, setUsedTileIndices] = useState<number[]>([]);
  // listen-type / fill-blanks: letter positions revealed by hints.
  const [revealedPositions, setRevealedPositions] = useState<number[]>([]);
  // Whether the Web Audio session is "running". On iOS Safari / mobile Chrome
  // the AudioContext must be resumed inside a user gesture before any audio can
  // play; until then the speaker button pulses and prompts for a tap. Once
  // running it stays running for the page lifetime, so every later word
  // auto-plays without another gesture.
  const [soundEnabled, setSoundEnabled] = useState(false);

  // Game-juice state (see GameFx.tsx). The PointPopup breakdown is derived
  // client-side from mirrored scoring inputs captured at submit time; the
  // authoritative total shown on the trophy badge comes from the server.
  const [popup, setPopup] = useState<(PointBreakdown & { seq: number }) | null>(null);
  const [milestone, setMilestone] = useState<{ streak: number; seq: number } | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const gameAreaRef = useRef<HTMLDivElement | null>(null);
  const tickerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const submitElapsedRef = useRef(0);
  const submitHintsRef = useRef(0);
  const fxSeqRef = useRef(0);

  const word = battle.currentWord;
  const myUserId = session?.user?.id;
  // Spectator seat (host-only): watch the battle — no input, scoring, or
  // outcome SFX. Rendered as a supervision view further below.
  const isSpectator = battle.isSpectator;
  const gameMode: SpellingGameMode = word?.gameMode ?? "listen-type";
  // Scramble uses whole-word tiles for multi-unit entries (the entry's "word"
  // contains spaces OR hyphens) instead of individual characters, so phrases
  // and hyphenated compounds stay solvable. Mirrors the solo game's
  // scrambleByWord in VocabularySpelling.tsx and the server's
  // computeShuffledLetters in realtime/src/game/words.ts.
  const scrambleByWord = gameMode === "scramble" && !!word && /[\s-]/.test(word.word.trim());

  const doSpeak = useCallback(
    async (text: string) => {
      await speakWord({
        word: text,
        model: ttsModel,
        voice: ttsVoice,
        speed: ttsPlaybackRate,
        mode,
        openaicompatibleApiKey,
        accessPassword,
        openaicompatibleApiProxy,
        audioRef,
        onStart: () => setIsTTSLoading(true),
        onEnd: () => setIsTTSLoading(false),
        onError: (msg) => toast.error(msg),
        // Auto-play attempted before the user has unlocked the session. The
        // always-visible speaker button is the persistent recovery affordance
        // (it never disappears), so we just flag the UI to pulse it rather
        // than relying on an ephemeral toast.
        onBlocked: () => setSoundEnabled(false),
      });
    },
    [ttsModel, ttsVoice, ttsPlaybackRate, mode, openaicompatibleApiKey, accessPassword, openaicompatibleApiProxy],
  );

  // Per-word lifecycle: reset state + speak the word (listen-type only) on a new word.
  useEffect(() => {
    if (!word) return;
    setUserInput("");
    setHasSubmitted(false);
    setHintsUsed(0);
    setShowDefinition(false);
    setOptimisticCorrect(null);
    setElapsedMs(0);
    setInputType("password");
    setSelectedLetters([]);
    setUsedTileIndices([]);
    setRevealedPositions([]);
    setPopup(null);
    setMilestone(null);
    // Only listen-type reveals the word via audio; the other modes show a visual clue.
    // Auto-play only when the audio session is already unlocked — otherwise iOS
    // Safari blocks it. The speaker button (always visible) lets the user unlock
    // with one tap, after which all later words auto-play. Spectators hear the
    // word too (classroom smartboard) — but never SEE it before word_end, so
    // the audio is their only live feed.
    const speakTimer =
      gameMode === "listen-type" && isAudioUnlocked()
        ? setTimeout(() => {
            void doSpeak(word.word);
          }, 250)
        : null;
    const focusTimer =
      !isSpectator ? setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 300) : null;
    // Re-center after the browser settles the newly focused input (mobile
    // landscape keyboard scroll). See centerGameArea.
    centerGameArea(gameAreaRef, 650);
    return () => {
      if (speakTimer) clearTimeout(speakTimer);
      if (focusTimer) clearTimeout(focusTimer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word?.index]);

  // Per-word countdown ticker.
  useEffect(() => {
    if (!word) return;
    const startedAt = word.startedAt;
    tickerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startedAt);
    }, 100);
    return () => {
      if (tickerRef.current) clearInterval(tickerRef.current);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [word?.index, word?.startedAt]);

  const handleSubmit = useCallback(() => {
    if (!word || hasSubmitted) return;
    // Build the answer string per mode.
    let answer: string;
    if (gameMode === "scramble") {
      // For phrases, tiles are whole words joined with the entry's original
      // separators (hyphens stay hyphens); normalize() on both sides makes
      // separator style irrelevant to correctness. Single words join with ""
      // (characters).
      answer = scrambleByWord ? joinScrambleUnits(selectedLetters, word.word) : selectedLetters.join("");
    } else if (gameMode === "fill-blanks") {
      answer = userInput; // missing letters only — NO trim
    } else {
      answer = userInput.trim();
    }
    if (!answer) return;
    // Capture the mirrored scoring inputs at submit time so the PointPopup
    // breakdown effect can reconstruct base/time/streak/hint components later
    // (when the server result arrives) without worrying about later state
    // changes (hints are frozen once submitted). Computed from the word's
    // startedAt (same base the ticker uses) so this callback doesn't need the
    // 100ms-churning elapsedMs state in its deps.
    submitElapsedRef.current = Math.max(0, Date.now() - word.startedAt);
    submitHintsRef.current = hintsUsed;
    // Optimistic local feedback (server judges identically).
    setOptimisticCorrect(checkAnswer(gameMode, word.word, answer, word.blankPositions));
    setHasSubmitted(true);
    // Dismiss the on-screen keyboard and reset the scroll the browser did to
    // keep the focused input above it (mobile landscape). See centerGameArea.
    inputRef.current?.blur();
    centerGameArea(gameAreaRef, 100);
    battle.submitAnswer({
      index: word.index,
      answer,
      submittedAt: Date.now(),
      hintsUsed,
    });
  }, [word, hasSubmitted, gameMode, scrambleByWord, userInput, selectedLetters, hintsUsed, battle]);

  const handleTileClick = useCallback((letter: string, index: number) => {
    setSelectedLetters((prev) => [...prev, letter]);
    setUsedTileIndices((prev) => [...prev, index]);
  }, []);

  const handleUndoLast = useCallback(() => {
    if (selectedLetters.length === 0) return;
    setSelectedLetters((prev) => prev.slice(0, -1));
    setUsedTileIndices((prev) => prev.slice(0, -1));
  }, [selectedLetters.length]);

  const handleScrambleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if (e.key === "Backspace") {
        handleUndoLast();
      } else if (e.key === "Enter") {
        handleSubmit();
      }
    },
    [handleUndoLast, handleSubmit],
  );

  const handleHint = useCallback(() => {
    if (!word || hasSubmitted) return;
    // Hard cap: no more hints once MAX_HINTS_PER_WORD is reached. The server
    // also clamps, but we short-circuit here so the UI never lies about
    // granting a hint that the server will ignore.
    if (hintsUsed >= MAX_HINTS_PER_WORD) return;
    if (gameMode === "listen-type") {
      if (!showDefinition) {
        setShowDefinition(true);
        setHintsUsed((n) => n + 1);
        return;
      }
      // Reveal a random unrevealed letter position.
      const unrevealed = word.word.split("").map((_, idx) => idx).filter((idx) => !revealedPositions.includes(idx));
      if (unrevealed.length > 0) {
        const hintPos = unrevealed[Math.floor(Math.random() * unrevealed.length)];
        setRevealedPositions((prev) => [...prev, hintPos].sort((a, b) => a - b));
      }
      setHintsUsed((n) => n + 1);
    } else if (gameMode === "fill-blanks") {
      // Reveal + auto-type the next missing letter.
      const blanks = word.blankPositions ?? [];
      const nextBlankIndex = userInput.length;
      if (nextBlankIndex < blanks.length) {
        const hintPos = blanks[nextBlankIndex];
        setRevealedPositions((prev) => [...prev, hintPos].sort((a, b) => a - b));
        setUserInput((prev) => prev + word.word[hintPos]);
      }
      setHintsUsed((n) => n + 1);
    } else if (gameMode === "scramble") {
      // Auto-place the next correct tile. For multi-unit entries the units
      // are whole words (split by whitespace or hyphens); for single words
      // they're characters. Mirrors the solo game's scramble hint in
      // VocabularySpelling.tsx.
      const tiles = word.shuffledLetters ?? [];
      const units = scrambleByWord ? word.word.trim().split(/[\s-]+/) : word.word.split("");
      const nextCorrectUnit = units[selectedLetters.length];
      if (nextCorrectUnit) {
        const tileIndex = tiles.findIndex(
          (letter, idx) => letter.toLowerCase() === nextCorrectUnit.toLowerCase() && !usedTileIndices.includes(idx),
        );
        if (tileIndex !== -1) {
          setSelectedLetters((prev) => [...prev, tiles[tileIndex]]);
          setUsedTileIndices((prev) => [...prev, tileIndex]);
        }
      }
      setHintsUsed((n) => n + 1);
    }
  }, [word, hasSubmitted, gameMode, scrambleByWord, showDefinition, revealedPositions, userInput, selectedLetters, usedTileIndices, hintsUsed]);

  // Cleanup audio on unmount.
  useEffect(() => {
    return () => {
      stopSpeaking();
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  // Best-effort unlock on mount. On desktop the AudioContext can often resume
  // without a fresh gesture (sticky activation), so sound works from the first
  // word. On iOS Safari resume() will reject until a real gesture — handled by
  // the listener + speaker button below.
  useEffect(() => {
    void unlockAudio().then((unlocked) => setSoundEnabled(unlocked));
  }, []);

  // iOS Safari / mobile Chrome: resume the AudioContext inside the user's
  // gestures (any tap in the arena). Once "running" it stays running for the
  // page lifetime, so every subsequent word auto-plays. unlockAudio() is a
  // no-op when already running, so it's cheap to call on every gesture.
  useEffect(() => {
    if (typeof window === "undefined") return;
    const onGesture = () => {
      void unlockAudio().then((unlocked) => {
        if (unlocked) setSoundEnabled(true);
      });
    };
    window.addEventListener("pointerdown", onGesture);
    window.addEventListener("touchend", onGesture);
    return () => {
      window.removeEventListener("pointerdown", onGesture);
      window.removeEventListener("touchend", onGesture);
    };
  }, []);

  // ── Derived game state (used by the juice effects below AND the render) ──
  const durationMs = word?.durationMs ?? 0;
  const timeRemainingMs = word ? Math.max(0, durationMs - elapsedMs) : 0;
  const timedOut = !!word && !isSpectator && timeRemainingMs === 0 && !hasSubmitted;
  const myResult = battle.myLastResult;
  const showCorrect = hasSubmitted ? (myResult?.correct ?? optimisticCorrect ?? false) : null;
  // The current word is over for this player if they submitted, their local
  // timer expired, or the server resolved the word (covers the case where all
  // OTHER players submitted early). In any of these cases, reveal the answer.
  const wordEndedForThisWord = !!battle.wordEnded && !!word && battle.wordEnded.index === word.index;
  const locked = hasSubmitted || timedOut || wordEndedForThisWord;
  const secondsLeft = word ? Math.ceil(timeRemainingMs / 1000) : 0;

  // ── Juice: reveal SFX (fire once per word — the derived booleans transition
  // false→true exactly once: on submit, timeout, or server reveal). A locked
  // word without a correct reveal (wrong submit, timeout, or the server
  // resolving the word before this player answered) counts as wrong.
  // Spectators hear none of it — the outcome isn't theirs. ──────────────────
  const correctRevealed = !isSpectator && locked && showCorrect === true;
  const wrongRevealed = !isSpectator && locked && !correctRevealed;
  useEffect(() => {
    if (correctRevealed) playSfx("correct");
  }, [correctRevealed]);
  useEffect(() => {
    if (wrongRevealed) playSfx("wrong");
  }, [wrongRevealed]);

  // ── Juice: server result → point-breakdown popup + streak milestone. The
  // breakdown is reconstructed from mirrored scoring inputs captured at
  // submit; the displayed total is the authoritative server value. ─────────
  useEffect(() => {
    if (isSpectator) return;
    const r = battle.myLastResult;
    if (!r || !word || r.index !== word.index || !r.correct) return;
    const remainingFraction = Math.max(
      0,
      Math.min(1, (word.durationMs - submitElapsedRef.current) / word.durationMs),
    );
    const timeBonus = Math.floor(remainingFraction * 50);
    const hints = Math.min(submitHintsRef.current, MAX_HINTS_PER_WORD);
    let streakBonus = 0;
    if (hints === 0 && r.streak >= 3) {
      streakBonus = Math.floor((100 + timeBonus) * 0.1 * Math.min(r.streak - 2, 5));
    }
    let hintPenalty = 0;
    for (let i = 0; i < hints; i++) {
      hintPenalty += HINT_COSTS[Math.min(i, HINT_COSTS.length - 1)];
    }
    fxSeqRef.current += 1;
    setPopup({
      base: 100,
      timeBonus,
      streakBonus,
      hintPenalty,
      total: r.pointsAwarded,
      perfect: hints === 0 && remainingFraction >= 0.5,
      seq: fxSeqRef.current,
    });
    if (STREAK_MILESTONES.includes(r.streak)) {
      playSfx("streak");
      setMilestone({ streak: r.streak, seq: fxSeqRef.current });
      burstConfetti({ count: 24, spread: 55 });
    }
  }, [battle.myLastResult, word, isSpectator]);

  // ── Juice: final-seconds tick (muted while TTS speaks — see playSfx).
  // Spectators hear it too — it is ambient timing info on the shared clock,
  // not an outcome cue. ─────────────────────────────────────────────────────
  useEffect(() => {
    if (!word || locked || secondsLeft < 1 || secondsLeft > 3) return;
    playSfx("tick");
  }, [secondsLeft, word, locked]);

  // ── Juice: pre-game countdown blips ───────────────────────────────────────
  useEffect(() => {
    if (battle.countdownN !== null && battle.countdownN > 0) playSfx("countdown");
  }, [battle.countdownN]);

  // ── Countdown overlay ────────────────────────────────────────────────────
  if (!word && battle.countdownN !== null) {
    return (
      <div className="flex flex-col items-center justify-center gap-4 py-16">
        <div className="text-6xl font-bold text-primary animate-pulse">{battle.countdownN}</div>
        <p className="text-muted-foreground">{t(`${M}.getReady`)}</p>
        <Button variant="ghost" size="sm" onClick={onExit}>
          <LogOut className="h-4 w-4 mr-2" />
          {t(`${M}.leave`)}
        </Button>
      </div>
    );
  }

  if (!word) {
    return (
      <div className="flex items-center justify-center gap-2 py-16 text-muted-foreground">
        <Loader2 className="h-5 w-5 animate-spin" />
        <span>{t(`${M}.starting`)}</span>
      </div>
    );
  }

  const timePct = Math.min(100, (timeRemainingMs / durationMs) * 100);

  // ── Spectator view (host-only seat): watch the battle without playing.
  // The word is SPOKEN (listen-type, classroom smartboard) but hidden from
  // this screen until the server resolves it (word_end) — the battle may be
  // projected where players can read it. In scramble / fill-blanks the screen
  // instead mirrors the exact visual clue every player already sees (tiles /
  // masked blanks / definitions), so nothing extra is leaked. ──────────────
  if (isSpectator) {
    // True once the server resolved THIS word (word_end carries the answer).
    const revealed = wordEndedForThisWord;
    const revealedWord = battle.wordEnded?.correctWord ?? word.word;
    return (
      <div ref={gameAreaRef} className="relative mx-auto max-w-3xl space-y-4">
        {/* Top bar: progress + spectating badge + exit */}
        <div className="flex items-center justify-between gap-3">
          <Badge variant="secondary">
            {t(`${M}.wordNOf`, { current: word.index + 1, total: word.total })}
          </Badge>
          <Badge variant="outline" className="gap-1 text-muted-foreground">
            <Eye className="h-3 w-3" />
            {t(`${M}.spectating`)}
          </Badge>
          <Button variant="ghost" size="sm" onClick={onExit}>
            <LogOut className="h-4 w-4 mr-1" />
            {t(`${M}.leave`)}
          </Button>
        </div>

        {/* Timer bar (informational for the spectator) */}
        <div className="space-y-1">
          <Progress value={timePct} className="h-1.5" />
          <div className="flex items-center justify-between text-xs text-muted-foreground">
            <span
              className={cn(
                "flex items-center gap-1",
                secondsLeft <= 3 && !locked && "font-semibold text-destructive animate-urgent-pulse",
              )}
            >
              <Clock className="h-3 w-3" />
              {(timeRemainingMs / 1000).toFixed(1)}s
            </span>
          </div>
        </div>

        <div className="grid gap-4 md:grid-cols-[1fr_220px]">
          <Card>
            <CardContent className="space-y-4 py-6">
              {/* Mode badge */}
              <div className="text-center">
                <Badge variant="secondary" className="text-xs">
                  {t(`reading.glossary.spelling.modes.${gameMode}`)}
                </Badge>
              </div>

              {/* Listen + replay (listen-type only). The button is ALWAYS
                  available — it is the persistent unlock + replay affordance
                  (iOS / smartboard browsers need a gesture before audio can
                  auto-play). One tap resumes the AudioContext inside the
                  gesture; afterwards every word auto-plays. */}
              {gameMode === "listen-type" && (
                <div className="flex flex-col items-center gap-2">
                  <Button
                    variant="outline"
                    size="lg"
                    className={cn(
                      "h-16 w-16 rounded-full",
                      !soundEnabled && "animate-pulse ring-2 ring-primary ring-offset-2 ring-offset-background",
                    )}
                    onClick={async () => {
                      const unlocked = await unlockAudio();
                      setSoundEnabled(unlocked || isAudioUnlocked());
                      void doSpeak(word.word);
                    }}
                    title={t("reading.glossary.spelling.clickToHear")}
                  >
                    {isTTSLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Volume2 className="h-6 w-6" />}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {soundEnabled
                      ? t("reading.glossary.spelling.clickToHear")
                      : t(`${M}.tapToEnableSound`)}
                  </span>
                </div>
              )}

              {revealed ? (
                <>
                  <p className="text-center text-[10px] uppercase tracking-wide text-muted-foreground">
                    {t(`${M}.spectatorWord`)}
                  </p>
                  <div className="text-center font-mono text-3xl font-bold tracking-wider break-all">
                    {revealedWord}
                  </div>
                  {(word.partOfSpeech || word.syllabification) && (
                    <p className="text-center text-xs text-muted-foreground">
                      {[word.partOfSpeech, word.syllabification].filter(Boolean).join(" · ")}
                    </p>
                  )}
                  {(word.englishDefinition || word.chineseDefinition) && (
                    <div className="rounded-lg border bg-muted/40 p-3 text-center text-sm">
                      {word.englishDefinition && <p>{word.englishDefinition}</p>}
                      {word.chineseDefinition && <p className="text-muted-foreground">{word.chineseDefinition}</p>}
                    </div>
                  )}
                </>
              ) : gameMode === "listen-type" ? (
                /* listen-type: players only HEAR the word — showing it here
                   would spoil the answer on a projected screen. Masked until
                   word_end. */
                <div className="flex flex-col items-center gap-2 py-6">
                  <EyeOff className="h-8 w-8 text-muted-foreground" />
                  <p className="text-sm text-muted-foreground">{t(`${M}.spectatorHidden`)}</p>
                </div>
              ) : (
                /* scramble / fill-blanks: mirror the players' visual clue
                   exactly — the same tiles / masked blanks / definition every
                   player's screen shows, so the big screen adds no leaks.
                   Non-interactive: the spectator never enters an answer. */
                <>
                  {(word.englishDefinition || word.chineseDefinition) && (
                    <div className="rounded-lg border bg-muted/40 p-3 text-center text-sm">
                      {word.englishDefinition && <p>{word.englishDefinition}</p>}
                      {showChineseDefinition && word.chineseDefinition && (
                        <p className="text-muted-foreground">{word.chineseDefinition}</p>
                      )}
                      {word.partOfSpeech && <Badge variant="secondary" className="mt-1 text-xs">{word.partOfSpeech}</Badge>}
                    </div>
                  )}

                  {gameMode === "fill-blanks" ? (
                    /* Masked word — identical to the player view's display,
                       minus the player's own typed/hint letters (blanks stay
                       empty boxes). */
                    <div className="text-center font-mono text-2xl tracking-wider">
                      {word.word.split("").map((ch, idx) => {
                        const blanks = word.blankPositions ?? [];
                        if (blanks.includes(idx)) {
                          return <span key={idx} className="inline-block w-6 h-8 mx-0.5 border-b-2 border-primary align-bottom" />;
                        }
                        return <span key={idx} className="inline-block w-6 h-8 mx-0.5">{ch}</span>;
                      })}
                    </div>
                  ) : (
                    /* Scramble — the same shuffled letter tiles every player
                       sees (word-tiles for phrases/hyphenates), static. */
                    <div className="flex flex-wrap justify-center gap-2">
                      {(word.shuffledLetters ?? []).map((letter, idx) => (
                        <span
                          key={idx}
                          className={cn(
                            "inline-flex items-center justify-center rounded-lg border-2 border-primary bg-primary/10 text-lg font-semibold",
                            scrambleByWord ? "h-10 px-3" : "w-10 h-10",
                          )}
                        >
                          {scrambleByWord ? letter : letter.toUpperCase()}
                        </span>
                      ))}
                    </div>
                  )}
                </>
              )}

              <p className="text-center text-xs text-muted-foreground">
                {t(`${M}.spectatorWatching`)}
              </p>
            </CardContent>
          </Card>

          {/* Live ranking strip */}
          <RankingStrip ranking={battle.liveRanking} myUserId={myUserId} compact={compact} />
        </div>
      </div>
    );
  }

  return (
    <div ref={gameAreaRef} className="relative mx-auto max-w-3xl space-y-4">
      {milestone && (
        <MilestoneBanner
          key={`mb-${milestone.seq}`}
          message={t("reading.glossary.spelling.fx.milestone", { count: milestone.streak })}
        />
      )}
      {/* Top bar: progress + exit */}
      <div className="flex items-center justify-between gap-3">
        <Badge variant="secondary">
          {t(`${M}.wordNOf`, { current: word.index + 1, total: word.total })}
        </Badge>
        <div className="flex items-center gap-2">
          <Badge variant="outline" className="gap-1">
            <Trophy className="h-3 w-3 text-yellow-500" />
            <AnimatedScore value={myResult?.total ?? 0} />
          </Badge>
          <StreakFlame streak={myResult?.streak ?? 0} />
        </div>
        <Button variant="ghost" size="sm" onClick={onExit}>
          <LogOut className="h-4 w-4 mr-1" />
          {t(`${M}.leave`)}
        </Button>
      </div>

      {/* Timer bar */}
      <div className="space-y-1">
        <Progress value={timePct} className="h-1.5" />
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span className={cn("flex items-center gap-1", secondsLeft <= 3 && !locked && "font-semibold text-destructive animate-urgent-pulse")}>
            <Clock className="h-3 w-3" />
            {(timeRemainingMs / 1000).toFixed(1)}s
          </span>
          {hasSubmitted && <span className="text-muted-foreground">{t(`${M}.waitingOthers`)}</span>}
          {timedOut && <span className="text-destructive">{t(`${M}.timeUp`)}</span>}
        </div>
      </div>

      <div className="grid gap-4 md:grid-cols-[1fr_220px]">
        {/* Main play area */}
        <Card className="relative">
          <CardContent className="space-y-4 py-6">
            {locked && popup && <PointPopup key={`pp-${popup.seq}`} breakdown={popup} />}
            {/* Mode badge */}
            <div className="text-center">
              <Badge variant="secondary" className="text-xs">
                {t(`reading.glossary.spelling.modes.${gameMode}`)}
              </Badge>
            </div>

            {gameMode === "listen-type" && (
              <div className="space-y-4">
                {/* Listen + replay. The button is ALWAYS available (it is the
                    persistent recovery affordance). Until the audio session is
                    unlocked it pulses and prompts for a tap; one tap resumes
                    the AudioContext inside the gesture and all later words
                    auto-play. After that it replays the current word on tap. */}
                <div className="flex flex-col items-center gap-2">
                  <Button
                    variant="outline"
                    size="lg"
                    className={cn(
                      "h-16 w-16 rounded-full",
                      !soundEnabled && "animate-pulse ring-2 ring-primary ring-offset-2 ring-offset-background",
                    )}
                    onClick={async () => {
                      // Genuine user gesture — resume the AudioContext (iOS
                      // unlock) then speak the current word.
                      const unlocked = await unlockAudio();
                      setSoundEnabled(unlocked || isAudioUnlocked());
                      void doSpeak(word.word);
                    }}
                    title={t("reading.glossary.spelling.clickToHear")}
                  >
                    {isTTSLoading ? <Loader2 className="h-6 w-6 animate-spin" /> : <Volume2 className="h-6 w-6" />}
                  </Button>
                  <span className="text-xs text-muted-foreground">
                    {soundEnabled
                      ? t("reading.glossary.spelling.clickToHear")
                      : t(`${M}.tapToEnableSound`)}
                  </span>
                </div>

                {/* Letter-position hints */}
                {revealedPositions.length > 0 && (
                  <div className="text-center font-mono text-2xl tracking-widest">
                    {word.word.split("").map((ch, idx) => (
                      <span key={idx}>{revealedPositions.includes(idx) ? ch : "_"}</span>
                    ))}
                  </div>
                )}

                {/* Definition hint */}
                {showDefinition && (word.englishDefinition || word.chineseDefinition) && (
                  <div className="rounded-lg border bg-muted/40 p-3 text-center text-sm">
                    {word.englishDefinition && <p>{word.englishDefinition}</p>}
                    {showChineseDefinition && word.chineseDefinition && (
                      <p className="text-muted-foreground">{word.chineseDefinition}</p>
                    )}
                    {word.partOfSpeech && <Badge variant="secondary" className="mt-1 text-xs">{word.partOfSpeech}</Badge>}
                  </div>
                )}

                {/* Input */}
                <div className="flex gap-2">
                  <Input
                    ref={inputRef}
                    type={inputType}
                    onFocus={() => setInputType("text")}
                    onChange={(e) => {
                      if (inputType === "password") setInputType("text");
                      setUserInput(e.target.value);
                    }}
                    value={userInput}
                    onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); }}
                    disabled={locked}
                    placeholder={t("reading.glossary.spelling.typeAnswer")}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    {...({ writingsuggestions: "false" } as React.InputHTMLAttributes<HTMLInputElement>)}
                    className={cn(
                      "text-center text-lg",
                      showCorrect === true && "border-green-500 bg-green-500/10",
                      showCorrect === false && "border-destructive bg-destructive/10",
                    )}
                  />
                  <Button onClick={handleSubmit} disabled={locked || !userInput.trim()}>
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {gameMode === "fill-blanks" && (
              <div className="space-y-4">
                {/* Definition clue (always shown — the word isn't spoken) */}
                {(word.englishDefinition || word.chineseDefinition) && (
                  <div className="rounded-lg border bg-muted/40 p-3 text-center text-sm">
                    {word.englishDefinition && <p>{word.englishDefinition}</p>}
                    {showChineseDefinition && word.chineseDefinition && (
                      <p className="text-muted-foreground">{word.chineseDefinition}</p>
                    )}
                    {word.partOfSpeech && <Badge variant="secondary" className="mt-1 text-xs">{word.partOfSpeech}</Badge>}
                  </div>
                )}

                {/* Masked word display: blanks show the Nth typed char / hint-revealed letter */}
                <div className="text-center font-mono text-2xl tracking-wider">
                  {word.word.split("").map((ch, idx) => {
                    const blanks = word.blankPositions ?? [];
                    const isBlank = blanks.includes(idx);
                    const isRevealed = revealedPositions.includes(idx);
                    const blankIdx = isBlank ? blanks.indexOf(idx) : -1;
                    const userChar = blankIdx !== -1 && blankIdx < userInput.length ? userInput[blankIdx] : null;
                    if (isBlank && !isRevealed && !userChar) {
                      return <span key={idx} className="inline-block w-6 h-8 mx-0.5 border-b-2 border-primary align-bottom" />;
                    }
                    return (
                      <span key={idx} className="inline-block w-6 h-8 mx-0.5">
                        {isRevealed ? ch : isBlank && userChar ? userChar : ch}
                      </span>
                    );
                  })}
                </div>

                {/* Missing-letters input */}
                <div className="flex gap-2">
                  <Input
                    ref={inputRef}
                    type={inputType}
                    onFocus={() => setInputType("text")}
                    onChange={(e) => {
                      if (inputType === "password") setInputType("text");
                      setUserInput(e.target.value);
                    }}
                    value={userInput}
                    onKeyDown={(e) => { if (e.key === "Enter") handleSubmit(); }}
                    disabled={locked}
                    placeholder={t("reading.glossary.spelling.typeMissing")}
                    autoComplete="off"
                    autoCorrect="off"
                    autoCapitalize="off"
                    spellCheck={false}
                    {...({ writingsuggestions: "false" } as React.InputHTMLAttributes<HTMLInputElement>)}
                    className={cn(
                      "text-center text-lg",
                      showCorrect === true && "border-green-500 bg-green-500/10",
                      showCorrect === false && "border-destructive bg-destructive/10",
                    )}
                  />
                  <Button onClick={handleSubmit} disabled={locked || !userInput}>
                    <Send className="h-4 w-4" />
                  </Button>
                </div>
              </div>
            )}

            {gameMode === "scramble" && (
              <div className="space-y-4">
                {/* Definition clue (always shown — the word isn't spoken) */}
                {(word.englishDefinition || word.chineseDefinition) && (
                  <div className="rounded-lg border bg-muted/40 p-3 text-center text-sm">
                    {word.englishDefinition && <p>{word.englishDefinition}</p>}
                    {showChineseDefinition && word.chineseDefinition && (
                      <p className="text-muted-foreground">{word.chineseDefinition}</p>
                    )}
                    {word.partOfSpeech && <Badge variant="secondary" className="mt-1 text-xs">{word.partOfSpeech}</Badge>}
                  </div>
                )}

                {/* Selected letters so far */}
                <div className={cn(
                  "text-center font-mono text-2xl tracking-wider min-h-[2.5rem] p-2 border-b-2 border-dashed",
                  showCorrect === true && "border-green-500 text-green-600",
                  showCorrect === false && "border-destructive text-destructive",
                )}>
                  {selectedLetters.length > 0 ? (
                    scrambleByWord ? joinScrambleUnits(selectedLetters, word.word) : selectedLetters.join("").toUpperCase()
                  ) : (
                    <span className="text-muted-foreground">
                      {scrambleByWord
                        ? word.word.replace(/[^\s-]+/g, "___")
                        : Array.from({ length: word.word.length }).fill("_").join(" ")}
                    </span>
                  )}
                </div>

                {/* Tile grid */}
                <div
                  className="flex flex-wrap justify-center gap-2 focus:outline-none"
                  onKeyDown={handleScrambleKeyDown}
                  tabIndex={0}
                >
                  {(word.shuffledLetters ?? []).map((letter, idx) => {
                    const isSelected = usedTileIndices.includes(idx);
                    return (
                      <button
                        key={idx}
                        type="button"
                        onClick={() => !isSelected && handleTileClick(letter, idx)}
                        disabled={isSelected || locked}
                        className={cn(
                          "text-lg font-semibold rounded-lg border-2 transition-all",
                          scrambleByWord ? "h-10 px-3" : "w-10 h-10",
                          isSelected
                            ? "border-muted bg-muted text-muted-foreground cursor-not-allowed"
                            : "border-primary bg-primary/10 hover:bg-primary/20",
                        )}
                      >
                        {scrambleByWord ? letter : letter.toUpperCase()}
                      </button>
                    );
                  })}
                </div>

                {/* Undo + clear + submit */}
                <div className="flex gap-2 justify-center">
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleUndoLast}
                    disabled={selectedLetters.length === 0 || locked}
                  >
                    <Delete className="h-4 w-4 mr-1" />
                    {t("reading.glossary.spelling.undo")}
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={() => { setSelectedLetters([]); setUsedTileIndices([]); }}
                    disabled={selectedLetters.length === 0 || locked}
                  >
                    {t("reading.glossary.spelling.clear")}
                  </Button>
                  <Button size="sm" onClick={handleSubmit} disabled={locked || selectedLetters.length === 0}>
                    <Send className="h-4 w-4 mr-1" />
                    {t(`${M}.submit`)}
                  </Button>
                </div>
              </div>
            )}

            {/* Feedback (shared) */}
            {locked && (
              <div
                className={cn(
                  "flex items-center justify-center gap-2 text-sm",
                  showCorrect === false && "animate-shake-x",
                )}
              >
                {showCorrect ? (
                  <>
                    <CheckCircle2 className="h-5 w-5 text-green-500" />
                    <span className="font-medium text-green-600 dark:text-green-400">
                      {t(`${M}.correct`)} · +{myResult?.pointsAwarded ?? 0}
                    </span>
                  </>
                ) : (
                  <>
                    <XCircle className="h-5 w-5 text-destructive" />
                    <span className="font-medium text-destructive">
                      {t(`${M}.answerWas`)} <span className="font-mono">{word.word}</span>
                    </span>
                  </>
                )}
              </div>
            )}

            {/* Hint (shared, mode-aware). Hard cap of MAX_HINTS_PER_WORD per
                word with an escalating point cost (10/20/30). The badge shows
                remaining hints; the label previews the upcoming penalty. */}
            {!locked && (() => {
              const hintsRemaining = MAX_HINTS_PER_WORD - hintsUsed;
              const upcomingCost = nextHintCost(hintsUsed);
              const atCap = hintsRemaining <= 0;
              return (
                <div className="flex justify-center">
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={handleHint}
                    disabled={atCap}
                    title={atCap ? t(`${M}.hintsExhausted`) : undefined}
                  >
                    <Lightbulb className="h-4 w-4 mr-1" />
                    {atCap
                      ? t(`${M}.hintsExhausted`)
                      : upcomingCost !== null
                        ? t(`${M}.useHintWithCost`, { cost: upcomingCost })
                        : t("reading.glossary.spelling.useHint")}
                    {!atCap && (
                      <Badge variant="secondary" className="ml-2 h-5 min-w-[1.25rem] px-1 text-[10px] tabular-nums">
                        {hintsRemaining}
                      </Badge>
                    )}
                  </Button>
                </div>
              );
            })()}
          </CardContent>
        </Card>

        {/* Live ranking strip */}
        <RankingStrip ranking={battle.liveRanking} myUserId={myUserId} compact={compact} />
      </div>
    </div>
  );
}

function RankingStrip({
  ranking,
  myUserId,
  compact,
}: {
  ranking: BattleRankingEntry[];
  myUserId?: string;
  compact?: boolean;
}) {
  const { t } = useTranslation();
  // Live-juice: per-player point deltas since the previous ranking event,
  // a pop animation when the leader changes, and an "overtaken" alert when MY
  // rank worsens. live_ranking arrives at most once per word, so the alert is
  // naturally throttled to that cadence.
  const [deltas, setDeltas] = useState<Record<string, number>>({});
  const [leaderPulse, setLeaderPulse] = useState(0);
  const prevRef = useRef<{
    totals: Map<string, number>;
    ranks: Map<string, number>;
    leader: string | null;
  }>({ totals: new Map(), ranks: new Map(), leader: null });

  useEffect(() => {
    const prev = prevRef.current;
    const nextTotals = new Map<string, number>();
    const nextRanks = new Map<string, number>();
    const nextDeltas: Record<string, number> = {};
    let nextLeader: string | null = null;
    for (const entry of ranking) {
      if (entry.rank === 1) nextLeader = entry.userId;
      const prevTotal = prev.totals.get(entry.userId);
      if (prevTotal !== undefined && entry.total > prevTotal) {
        nextDeltas[entry.userId] = entry.total - prevTotal;
      }
      nextTotals.set(entry.userId, entry.total);
      nextRanks.set(entry.userId, entry.rank);
    }
    prevRef.current = { totals: nextTotals, ranks: nextRanks, leader: nextLeader };

    const timers: ReturnType<typeof setTimeout>[] = [];
    if (Object.keys(nextDeltas).length > 0) {
      setDeltas(nextDeltas);
      timers.push(setTimeout(() => setDeltas({}), 1800));
    }
    // Leader takeover → replay the 🥇 pop animation (skips the first ranking).
    if (prev.leader !== null && nextLeader !== null && nextLeader !== prev.leader) {
      setLeaderPulse((n) => n + 1);
    }
    // My rank worsened → pressure alert (skips the first ranking).
    if (myUserId && prev.ranks.has(myUserId)) {
      const before = prev.ranks.get(myUserId)!;
      const now = nextRanks.get(myUserId);
      if (now !== undefined && now > before) {
        playSfx("overtaken");
        toast(t(`${M}.overtaken`), { icon: "⚡" });
      }
    }
    return () => timers.forEach(clearTimeout);
  }, [ranking, myUserId, t]);

  return (
    <Card className="h-fit">
      <CardContent className="py-4">
        <div className="mb-2 flex items-center gap-2 text-sm font-medium">
          <Crown className="h-4 w-4 text-amber-500" />
          {t(`${M}.liveRank`)}
        </div>
        {/*
          In-container scroll with a hidden scrollbar (matches GuideDialog's
          `scrollbar-hide`). Caps are viewport-relative so the play area (the
          grid's main column) stays fully visible alongside/above the ranking
          without scrolling the page/dialog. `compact` lowers the caps for the
          shorter Header battle dialog; the inline spelling-tab mount uses the
          more generous defaults.
        */}
        <div
          className={cn(
            "space-y-1.5 overflow-y-auto scrollbar-hide",
            compact ? "max-h-[26vh] md:max-h-[60vh]" : "max-h-[38vh] md:max-h-[72vh]",
          )}
        >
          {ranking.length === 0 && (
            <p className="text-xs text-muted-foreground">{t(`${M}.awaitingFirst`)}</p>
          )}
          {ranking.map((entry) => {
            const isMe = entry.userId === myUserId;
            const delta = deltas[entry.userId];
            return (
              <div
                key={entry.userId}
                className={cn(
                  "flex items-center gap-2 rounded-md border p-1.5",
                  isMe ? "border-primary/40 bg-primary/5" : "",
                )}
              >
                <span className="w-5 text-center text-sm font-bold">
                  {entry.rank === 1 ? (
                    <span key={`gold-${leaderPulse}`} className="inline-block animate-pop-in">
                      🥇
                    </span>
                  ) : entry.rank === 2 ? (
                    "🥈"
                  ) : entry.rank === 3 ? (
                    "🥉"
                  ) : (
                    entry.rank
                  )}
                </span>
                <Avatar className="h-6 w-6">
                  {entry.image && <AvatarImage src={entry.image} alt={entry.name ?? ""} />}
                  <AvatarFallback className="text-[10px]">
                    {(entry.name ?? "?").slice(0, 2).toUpperCase()}
                  </AvatarFallback>
                </Avatar>
                <div
                  className="flex-1 break-words text-xs leading-tight line-clamp-2"
                  title={entry.name ?? undefined}
                >
                  {entry.name ?? t(`${M}.anonymous`)}
                  {isMe && <span className="ml-1 text-primary">({t(`${M}.you`)})</span>}
                </div>
                {delta && (
                  <span
                    key={`d-${entry.total}`}
                    className="animate-float-fade text-[10px] font-bold text-emerald-500"
                  >
                    +{delta}
                  </span>
                )}
                <span className="text-xs font-bold tabular-nums">{entry.total}</span>
              </div>
            );
          })}
        </div>
      </CardContent>
    </Card>
  );
}

const M = "reading.glossary.spelling.multiplayer";
