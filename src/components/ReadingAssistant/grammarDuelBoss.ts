/**
 * Grammar Duel 3D — boss battle rules that need neither React nor Three.js
 * (mirrors `grammarGalaxyScore.ts`): the difficulty table, the boss that each
 * difficulty fields, the charge-bar model and the round → outcome mapping the
 * 3D scene stages.
 */

export type BossTier = "easy" | "medium" | "hard";

export type DuelDifficulty = BossTier;

/**
 * The AI opponent's tempo. It "thinks" for a random time inside `aiThinkTime`
 * (ms) and then answers, correctly with probability `aiCorrectRate`.
 */
export const DUEL_DIFFICULTY: Record<
  DuelDifficulty,
  { aiThinkTime: [number, number]; aiCorrectRate: number }
> = {
  easy: { aiThinkTime: [16000, 28000], aiCorrectRate: 0.4 },
  medium: { aiThinkTime: [8000, 16000], aiCorrectRate: 0.6 },
  hard: { aiThinkTime: [3000, 8000], aiCorrectRate: 0.8 },
};

export interface BossTierSpec {
  tier: BossTier;
  /** Palette shared by the 3D model, its projectiles and the charge ring. */
  body: number;
  bodyEmissive: number;
  accent: number;
  eye: number;
  projectile: number;
  /** Model scale relative to its 1-unit build (the hero is ~3 units tall). */
  scale: number;
  /** Height of the model's topmost point, in unscaled model units (frames the camera). */
  height: number;
  /** Where hero spells land, in unscaled model units above the boss's feet. */
  hitHeight: number;
  /** Where the boss launches its attack from, in unscaled model units. */
  mouthHeight: number;
  mouthForward: number;
}

export const BOSS_TIERS: Record<BossTier, BossTierSpec> = {
  easy: {
    tier: "easy",
    body: 0x4ade80,
    bodyEmissive: 0x15803d,
    accent: 0xbbf7d0,
    eye: 0xfef9c3,
    projectile: 0x86efac,
    scale: 1.45,
    height: 2.5,
    hitHeight: 1.3,
    mouthHeight: 1.35,
    mouthForward: 1.2,
  },
  medium: {
    tier: "medium",
    body: 0x65a30d,
    bodyEmissive: 0x365314,
    accent: 0xd97706,
    eye: 0xfde047,
    projectile: 0xa16207,
    scale: 1.35,
    height: 4.9,
    hitHeight: 2.3,
    mouthHeight: 2.9,
    mouthForward: 0.9,
  },
  hard: {
    tier: "hard",
    body: 0xb91c1c,
    bodyEmissive: 0x7f1d1d,
    accent: 0xfb923c,
    eye: 0xfbbf24,
    projectile: 0xfb923c,
    scale: 1.25,
    height: 5.4,
    hitHeight: 2.5,
    mouthHeight: 3.9,
    mouthForward: 4.0,
  },
};

/** Human-readable tempo for the setup screen, in seconds. */
export function bossTempo(tier: BossTier): { min: number; max: number; accuracy: number } {
  const cfg = DUEL_DIFFICULTY[tier];
  return {
    min: Math.round(cfg.aiThinkTime[0] / 1000),
    max: Math.round(cfg.aiThinkTime[1] / 1000),
    accuracy: Math.round(cfg.aiCorrectRate * 100),
  };
}

/** How often the charge bar is sampled, and the smallest step worth a re-render. */
export const CHARGE_TICK_MS = 100;
export const CHARGE_MIN_STEP = 0.02;

/**
 * The latest moment the boss can strike (ms after the question appeared).
 * The charge bar is paced by THIS, not by the drawn think time: the bar shows
 * a deadline the boss never outlasts, and the actual strike still lands
 * somewhere in the last part of it — urgency without giving the moment away.
 */
export function bossChargeDeadline(tier: BossTier): number {
  return DUEL_DIFFICULTY[tier].aiThinkTime[1];
}

/** Charge-bar progress (0..1) `elapsedMs` into a question of `tier`. */
export function bossChargeProgress(tier: BossTier, elapsedMs: number): number {
  if (elapsedMs <= 0) return 0;
  return Math.min(1, elapsedMs / bossChargeDeadline(tier));
}

/** What the 3D scene should stage for one resolved round. */
export type DuelOutcome =
  /** Correct answer — the hero's spell hits the boss. */
  | "hero-hit"
  /** Correct answer on a Power Move (every third correct answer in a streak). */
  | "hero-power"
  /** Wrong answer — the boss counter-attacks at once. */
  | "boss-hit"
  /** The boss finished charging first and answered correctly. */
  | "boss-overtake"
  /** The boss finished charging first but answered wrongly — it staggers. */
  | "boss-miss";

/**
 * Maps a resolved round to what the scene plays. `answered` is false when the
 * boss struck before the player chose anything.
 */
export function resolveDuelOutcome(input: { answered: boolean; correct: boolean; power?: boolean }): DuelOutcome {
  if (input.answered) {
    if (!input.correct) return "boss-hit";
    return input.power ? "hero-power" : "hero-hit";
  }
  return input.correct ? "boss-overtake" : "boss-miss";
}
