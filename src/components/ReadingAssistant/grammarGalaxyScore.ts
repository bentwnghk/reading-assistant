/**
 * Grammar Galaxy 3D — pure pacing & scoring helpers (no React / Three.js
 * imports so they can be unit-tested and shared with the 3D scene).
 *
 * The game is a continuous runner: each question's gate wall flies toward the
 * ship, and the lane the ship is in when the wall reaches it is the answer.
 * Speed (and therefore how long the player has to steer) is driven by these
 * constants.
 */

export type GalaxyMode = "practice" | "arcade" | "mastery";

/** World units a gate wall travels from spawn to the ship plane (mirrors the scene). */
export const GALAXY_APPROACH_DISTANCE = 44;

/** Seconds for a gate wall to reach the ship at base (1×) speed, per mode. */
export const GALAXY_APPROACH_SECONDS: Record<GalaxyMode, number> = {
  practice: 14,
  arcade: 9,
  mastery: 7,
};

/** Each streak point adds 3.5% wall speed (Arcade/Mastery only)... */
export const GALAXY_SPEED_RAMP_PER_STREAK = 0.035;
/** ...capped at a 10-streak. */
export const GALAXY_SPEED_RAMP_MAX_STREAK = 10;
/** ×1.35 at the cap. */
export const GALAXY_MAX_SPEED_MULTIPLIER = 1 + GALAXY_SPEED_RAMP_PER_STREAK * GALAXY_SPEED_RAMP_MAX_STREAK;

/** Points deducted per Scanner use (each Scanner use removes one wrong gate). */
export const HINT_PENALTY = 30;

/**
 * Speed multiplier for the wall speed. Practice never speeds up; Arcade and
 * Mastery ramp with the current streak so a hot run feels faster and a
 * mistake lets the player catch their breath.
 */
export function galaxySpeedMultiplier(mode: GalaxyMode, streak: number): number {
  if (mode === "practice") return 1;
  return 1 + Math.min(Math.max(streak, 0), GALAXY_SPEED_RAMP_MAX_STREAK) * GALAXY_SPEED_RAMP_PER_STREAK;
}

/** World units per second for a gate wall at the given mode & streak. */
export function galaxyWallSpeed(mode: GalaxyMode, streak: number): number {
  return (GALAXY_APPROACH_DISTANCE / GALAXY_APPROACH_SECONDS[mode]) * galaxySpeedMultiplier(mode, streak);
}

/** Maximum speed bonus for launching through the gate at the earliest moment. */
export const LAUNCH_BONUS_MAX = 50;

/**
 * Speed bonus for launching through the gate. `progress` is the approaching
 * wall's progress (0 = just spawned, 1 = at the ship plane) at the moment the
 * player pressed Launch: launching early earns the full bonus, launching at
 * the last instant earns nothing.
 */
export function computeLaunchBonus(progress: number): number {
  const p = Math.min(1, Math.max(0, progress));
  return Math.round(LAUNCH_BONUS_MAX * (1 - p));
}

export interface GalaxyScoreOptions {
  /** Arcade mode pays the launch speed bonus (Practice/Mastery do not). */
  arcade: boolean;
  /**
   * Approach progress (0..1) when Launch was pressed, or null/undefined when
   * the player let the wall arrive on its own.
   */
  launchProgress?: number | null;
  /** Streak AFTER this correct answer (streak + 1). */
  newStreak: number;
  /** Scanner uses in this round. */
  hintsUsedThisRound: number;
}

export interface GalaxyScoreBreakdown {
  base: number;
  /** Speed bonus for launching through the gate (Arcade only) — same slot as the other games' time bonus. */
  timeBonus: number;
  streakBonus: number;
  hintPenalty: number;
  total: number;
}

/**
 * Scoring for Grammar Galaxy 3D — same shape as the other grammar games:
 * 100 base, up to +50 launch speed bonus (Arcade only: launch through the gate
 * before the wall arrives), streak bonus from a 3-streak (+10% per streak
 * beyond 2, capped at +50%), minus the Scanner penalty, floored at 10 points.
 */
export function computeGalaxyPoints(opts: GalaxyScoreOptions): GalaxyScoreBreakdown {
  let pts = 100;
  const timeBonus =
    opts.arcade && opts.launchProgress != null ? computeLaunchBonus(opts.launchProgress) : 0;
  pts += timeBonus;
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
