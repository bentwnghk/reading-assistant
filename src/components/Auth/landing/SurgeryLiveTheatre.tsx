"use client";

/**
 * Error Surgery 3D — the REAL operating theatre on the landing page.
 *
 * This chunk is loaded on demand (`next/dynamic`, `ssr: false`) so Three.js
 * never enters the landing bundle. It mounts the game's own `SurgeryScene`
 * (the exact class `GrammarErrorSurgery.tsx` plays) and drives a scripted
 * autoplay loop over three Present-Perfect rounds: the scanner diagnoses the
 * error, four implants rise on the tray, and the autoplay "player" performs
 * the fix — deliberately picking a wrong implant once so visitors see the
 * shatter/alarm choreography too.
 *
 * The theatre stays live underneath the script: tapping a word scans it and
 * raises the tray, tapping an implant resolves the round exactly like the
 * real game (the autoplay politely steps aside and resumes with the next
 * round), mirroring the game's rules — the fix only heals when the scanned
 * word really was the error. Without WebGL (or if the scene cannot start)
 * the static mockup passed in as `fallback` stands in.
 */

import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { Stethoscope } from "lucide-react";
import {
  SurgeryScene,
  type SurgeryOutcome,
  type SurgerySpan,
} from "@/components/ReadingAssistant/grammarSurgeryScene";
import { canUseWebGL } from "@/components/ReadingAssistant/grammar3dShared";
import { splitSentenceTokens } from "@/components/ReadingAssistant/grammarSurgeryLayout";

/** One scripted round of the autoplay loop. */
interface DemoRound {
  sentence: string;
  /** The token the scanner diagnoses. */
  errorWord: string;
  /** The four tray implants, in display order. */
  options: string[];
  /** The right implant. */
  correct: string;
  /** The implant the autoplay player taps (defaults to the right one). */
  pick?: number;
}

const DEMO_ROUNDS: DemoRound[] = [
  {
    sentence: "She have gone to the store already.",
    errorWord: "have",
    options: ["had", "has", "was", "is"],
    correct: "has",
  },
  {
    sentence: "They has visited London twice.",
    errorWord: "has",
    options: ["have", "had", "having", "are"],
    correct: "have",
    // The demo's deliberate wrong fix: the implant shatters, the alarm plays
    // and the true error lights up red — both outcomes on show.
    pick: 1,
  },
  {
    sentence: "We have been friends since five years.",
    errorWord: "since",
    options: ["from", "during", "for", "at"],
    correct: "for",
  },
];

/* Autoplay pacing (ms from the start of a round). */
const SCAN_AT = 1100;
const TRAY_AT = 2200;
const PICK_AT = 3800;
/** Watch the reaction before the next round spawns. */
const HOLD_AFTER: Record<SurgeryOutcome, number> = { correct: 2700, wrong: 2300, timeout: 2300 };
/** A visitor who scans a word themselves gets this long before the round times out. */
const USER_PICK_GRACE = 9000;
/** Vitals drain: 1 → floor across the round so the monitor races as it falls. */
const VITALS_FLOOR = 0.12;
const VITALS_SPAN_MS = 5200;
/** The hurt flash's lifetime (the real game bounds it the same way — and the
    CSS animation is disabled entirely under reduced motion). */
const HURT_FLASH_MS = 700;

type Phase = SurgeryOutcome | "scan" | "pick";

export default function SurgeryLiveTheatre({ fallback }: { fallback: ReactNode }) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  // Client-only chunk (ssr: false), so the probe is safe during render.
  const [webgl] = useState(() => canUseWebGL());
  const [phase, setPhase] = useState<Phase>("scan");
  const [scannedWord, setScannedWord] = useState(DEMO_ROUNDS[0].errorWord);
  const [roundNo, setRoundNo] = useState(1);
  const [hurtSeq, setHurtSeq] = useState(0);
  const [failed, setFailed] = useState(false);

  // Bound the one-shot hurt flash's lifetime (also covers reduced motion).
  useEffect(() => {
    if (hurtSeq === 0) return;
    const tm = setTimeout(() => setHurtSeq(0), HURT_FLASH_MS);
    return () => clearTimeout(tm);
  }, [hurtSeq]);

  useEffect(() => {
    if (!webgl) return;
    const el = containerRef.current;
    if (!el) return;
    let scene: SurgeryScene | null = null;
    try {
      scene = new SurgeryScene(el, {
        onWordPick: (index) => onWordPick(index),
        onTrayPick: (index) => onTrayPick(index),
      });
    } catch (err) {
      console.error("Landing Error Surgery demo: WebGL initialisation failed", err);
      setFailed(true);
      return;
    }

    // ── Scripted autoplay loop ────────────────────────────────────────────
    // Everything is guarded by `alive` (this effect's cleanup) so the loop
    // never touches a disposed scene, including under StrictMode remounts.
    let alive = true;
    const timers: number[] = [];
    let vitalsTimer = 0;
    let vitalsStart = 0;
    // The live round the scene callbacks act on (null between rounds).
    let roundCtx: { index: number; round: DemoRound; span: SurgerySpan; resolved: boolean } | null = null;

    const later = (ms: number, fn: () => void): void => {
      const id = window.setTimeout(() => {
        if (!alive) return;
        fn();
      }, ms);
      timers.push(id);
    };
    const cancelPending = (): void => {
      for (const id of timers) window.clearTimeout(id);
      timers.length = 0;
    };
    const startVitals = (): void => {
      if (vitalsTimer) window.clearInterval(vitalsTimer);
      vitalsStart = performance.now();
      vitalsTimer = window.setInterval(() => {
        if (!alive || !scene) return;
        const elapsed = performance.now() - vitalsStart;
        scene.setVitals(Math.max(VITALS_FLOOR, 1 - elapsed / VITALS_SPAN_MS));
      }, 200);
      scene.setVitals(1);
    };
    const stopVitals = (): void => {
      if (vitalsTimer) window.clearInterval(vitalsTimer);
      vitalsTimer = 0;
      scene?.setVitals(null);
    };
    const spanOf = (round: DemoRound): SurgerySpan => {
      const strip = (w: string) => w.toLowerCase().replace(/[,.:;?!'"()]+$/g, "");
      const tokens = splitSentenceTokens(round.sentence);
      const start = Math.max(0, tokens.findIndex((t) => strip(t) === strip(round.errorWord)));
      return { start, end: start };
    };

    /** Decide the open round — the same rule the real game judges by. */
    const resolve = (index: number, round: DemoRound, span: SurgerySpan, pickIndex: number | null): void => {
      if (!alive || !scene) return;
      cancelPending();
      stopVitals();
      if (roundCtx) roundCtx.resolved = true;
      const correctIndex = Math.max(0, round.options.indexOf(round.correct));
      const outcome: SurgeryOutcome =
        pickIndex == null
          ? "timeout"
          : pickIndex === correctIndex && span.start === spanOf(round).start
            ? "correct"
            : "wrong";
      scene.resolveRound(outcome, spanOf(round), pickIndex, correctIndex);
      setPhase(outcome);
      if (outcome === "wrong") setHurtSeq((s) => s + 1);
      later(HOLD_AFTER[outcome], () => runRound(index + 1));
    };

    const runRound = (index: number): void => {
      if (!alive || !scene) return;
      const i = index % DEMO_ROUNDS.length;
      const round = DEMO_ROUNDS[i];
      const span = spanOf(round);
      roundCtx = { index, round, span, resolved: false };
      setRoundNo(i + 1);
      setPhase("scan");
      setScannedWord(round.errorWord);
      scene.showSentence(splitSentenceTokens(round.sentence));
      startVitals();
      later(SCAN_AT, () => scene?.setSelectedSpan(span));
      later(TRAY_AT, () => {
        if (!alive || !scene) return;
        setPhase("pick");
        scene.showTray(round.options);
      });
      later(PICK_AT, () => resolve(index, round, span, round.pick ?? round.options.indexOf(round.correct)));
    };

    // Visitor taps — the autoplay steps aside for the rest of the round.
    const onWordPick = (tokenIndex: number): void => {
      if (!alive || !scene || !roundCtx || roundCtx.resolved) return;
      const tokens = splitSentenceTokens(roundCtx.round.sentence);
      const word = tokens[tokenIndex];
      if (word == null) return;
      cancelPending();
      // Tapping inside the error phrase selects the whole phrase (the real game auto-expands).
      const errorSpan = spanOf(roundCtx.round);
      const span: SurgerySpan =
        tokenIndex >= errorSpan.start && tokenIndex <= errorSpan.end
          ? errorSpan
          : { start: tokenIndex, end: tokenIndex };
      roundCtx.span = span;
      setScannedWord(tokens.slice(span.start, span.end + 1).join(" "));
      setPhase("pick");
      scene.setSelectedSpan(span);
      scene.showTray(roundCtx.round.options);
      // Keep the demo moving if the visitor walks away: the round times out.
      const ctx = roundCtx;
      later(USER_PICK_GRACE, () => resolve(ctx.index, ctx.round, ctx.span, null));
    };
    const onTrayPick = (optionIndex: number): void => {
      if (!alive || !scene || !roundCtx || roundCtx.resolved) return;
      resolve(roundCtx.index, roundCtx.round, roundCtx.span, optionIndex);
    };

    later(500, () => runRound(0));

    return () => {
      alive = false;
      cancelPending();
      if (vitalsTimer) window.clearInterval(vitalsTimer);
      scene.dispose();
    };
  }, [webgl]);

  if (!webgl || failed) return <>{fallback}</>;

  const caption =
    phase === "pick"
      ? `Replace: ${scannedWord} →`
      : phase === "scan"
        ? "Tap the error word in the sentence"
        : phase === "correct"
          ? "Healed — the sentence re-flows"
          : phase === "wrong"
            ? "Wrong implant — the real error lights up red"
            : "Out of time — the error stays marked red";

  return (
    <div className="space-y-2.5">
      {/* instruction strip — mirrors the real game's, with a live badge */}
      <div className="flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 px-2.5 py-1.5 text-red-700 dark:border-red-800 dark:bg-red-900/10 dark:text-red-400">
        <Stethoscope className="h-3.5 w-3.5 shrink-0" />
        <span className="truncate text-[10px] font-medium">{caption}</span>
        <span className="ml-auto inline-flex shrink-0 items-center gap-1.5 rounded-md border border-teal-400/40 bg-teal-500/10 px-1.5 py-0.5 text-[9px] font-bold tracking-wider text-teal-600 dark:text-teal-400">
          <span className="relative flex h-1.5 w-1.5">
            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-teal-400 opacity-60" />
            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-teal-500" />
          </span>
          LIVE 3D
        </span>
      </div>

      {/* the real theatre — same container treatment as the in-game one */}
      <div className="relative select-none overflow-hidden rounded-2xl border-2 border-teal-400/40 bg-[#061318] shadow-[0_0_45px_-14px_rgba(45,212,191,0.9)]">
        <div
          ref={containerRef}
          className="h-[320px] w-full sm:h-[400px] lg:h-[440px]"
          role="img"
          aria-label="Error Surgery 3D operating theatre — live demo"
        />

        {/* HUD pills — topic, round counter, tap hint */}
        <div className="pointer-events-none absolute inset-x-3 top-3 z-20 flex items-center justify-between">
          <span className="rounded-md border border-teal-400/40 bg-[#061318]/75 px-2 py-0.5 text-[9px] font-bold tracking-wide text-teal-200 backdrop-blur-sm">
            Present Perfect
          </span>
          <span className="rounded-md border border-white/15 bg-[#061318]/75 px-2 py-0.5 text-[9px] font-bold text-slate-200 backdrop-blur-sm">
            Round {roundNo} / {DEMO_ROUNDS.length}
          </span>
        </div>
        <span className="pointer-events-none absolute bottom-3 right-3 z-20 inline-flex items-center gap-1.5 rounded-md border border-teal-400/30 bg-[#061318]/75 px-2 py-0.5 text-[9px] font-bold text-teal-200 backdrop-blur-sm">
          TAP A WORD TO TRY
        </span>

        {/* hurt flash — red vignette when a fix makes things worse (same as in-game) */}
        {hurtSeq > 0 && (
          <div
            key={`hurt-${hurtSeq}`}
            className="pointer-events-none absolute inset-0 z-30 animate-hurt-flash bg-[radial-gradient(ellipse_at_center,transparent_35%,rgba(239,68,68,0.5)_100%)]"
          />
        )}
      </div>
    </div>
  );
}
