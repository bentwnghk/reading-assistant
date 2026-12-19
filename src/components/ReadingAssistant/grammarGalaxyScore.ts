/**
 * Grammar Galaxy 3D — pure scoring helpers (no React / Three.js imports so
 * the maths can be unit-tested in isolation).
 */

/** Seconds per question in Arcade / Mastery mode. */
export const QUESTION_TIME = 20;

/** Points deducted per Scanner use (each Scanner use removes one wrong gate). */
export const HINT_PENALTY = 30;

export interface GalaxyScoreOptions {
  /** Arcade mode adds a speed bonus (Mastery/Practice do not). */
  arcade: boolean;
  /** Seconds remaining when the answer was locked in. */
  timeLeft: number;
  /** Streak AFTER this correct answer (streak + 1). */
  newStreak: number;
  /** Scanner uses in this round. */
  hintsUsedThisRound: number;
}

export interface GalaxyScoreBreakdown {
  base: number;
  timeBonus: number;
  streakBonus: number;
  hintPenalty: number;
  total: number;
}

/**
 * Scoring for Grammar Galaxy 3D — same shape as the other grammar games:
 * 100 base, up to +50 speed bonus (Arcade only), streak bonus from a 3-streak
 * (+10% per streak beyond 2, capped at +50%), minus the Scanner penalty,
 * floored at 10 points.
 */
export function computeGalaxyPoints(opts: GalaxyScoreOptions): GalaxyScoreBreakdown {
  let pts = 100;
  let timeBonus = 0;
  if (opts.arcade) {
    timeBonus = Math.round((Math.max(0, opts.timeLeft) / QUESTION_TIME) * 50);
    pts += timeBonus;
  }
  let streakBonus = 0;
  if (opts.newStreak >= 3) {
    streakBonus = Math.floor(pts * 0.1 * Math.min(opts.newStreak - 2, 5));
    pts += streakBonus;
  }
  const hintPenalty = Math.max(0, opts.hintsUsedThisRound) * HINT_PENALTY;
  pts -= hintPenalty;
  return { base: 100, timeBonus, streakBonus, hintPenalty, total: Math.max(pts, 10) };
}

/** Split an AI sentence on its gap marker (`___`, `____`, …) for rendering. */
export function splitGalaxySentence(sentence: string): string[] {
  return sentence.split(/_{2,}/);
}
