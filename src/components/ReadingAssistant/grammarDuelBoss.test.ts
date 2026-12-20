import { describe, it, expect } from "vitest";
import {
  BOSS_TIERS,
  DUEL_DIFFICULTY,
  bossChargeDeadline,
  bossChargeProgress,
  bossTempo,
  resolveDuelOutcome,
  type BossTier,
} from "./grammarDuelBoss";

const TIERS: BossTier[] = ["easy", "medium", "hard"];

describe("DUEL_DIFFICULTY (moved from the component — values must not drift)", () => {
  it("keeps the AI opponent's tempo per difficulty", () => {
    expect(DUEL_DIFFICULTY.easy).toEqual({ aiThinkTime: [16000, 28000], aiCorrectRate: 0.4 });
    expect(DUEL_DIFFICULTY.medium).toEqual({ aiThinkTime: [8000, 16000], aiCorrectRate: 0.6 });
    expect(DUEL_DIFFICULTY.hard).toEqual({ aiThinkTime: [3000, 8000], aiCorrectRate: 0.8 });
  });

  it("describes each tempo in whole seconds and percent for the setup screen", () => {
    expect(bossTempo("easy")).toEqual({ min: 16, max: 28, accuracy: 40 });
    expect(bossTempo("medium")).toEqual({ min: 8, max: 16, accuracy: 60 });
    expect(bossTempo("hard")).toEqual({ min: 3, max: 8, accuracy: 80 });
  });
});

describe("BOSS_TIERS", () => {
  it("fields a distinct, sensibly proportioned boss for every difficulty", () => {
    const bodies = new Set<number>();
    for (const tier of TIERS) {
      const spec = BOSS_TIERS[tier];
      expect(spec.tier).toBe(tier);
      expect(spec.scale).toBeGreaterThan(0);
      expect(spec.height).toBeGreaterThan(spec.hitHeight);
      expect(spec.hitHeight).toBeGreaterThan(0);
      expect(spec.mouthHeight).toBeGreaterThan(0);
      expect(spec.mouthForward).toBeGreaterThan(0);
      bodies.add(spec.body);
    }
    expect(bodies.size).toBe(3);
  });

  it("makes the harder boss the taller one on the stage", () => {
    const heights = TIERS.map((t) => BOSS_TIERS[t].height * BOSS_TIERS[t].scale);
    expect(heights[2]).toBeGreaterThan(heights[1]);
    expect(heights[1]).toBeGreaterThan(heights[0]);
  });
});

describe("bossChargeProgress", () => {
  it("is 0 at the start and clamps at the deadline", () => {
    expect(bossChargeProgress("hard", 0)).toBe(0);
    expect(bossChargeProgress("hard", -500)).toBe(0);
    expect(bossChargeProgress("hard", bossChargeDeadline("hard"))).toBe(1);
    expect(bossChargeProgress("hard", bossChargeDeadline("hard") + 9999)).toBe(1);
  });

  it("is paced by the LATEST possible strike, so the bar is never full before the boss can strike", () => {
    for (const tier of TIERS) {
      const [earliest, latest] = DUEL_DIFFICULTY[tier].aiThinkTime;
      expect(bossChargeDeadline(tier)).toBe(latest);
      const atEarliest = bossChargeProgress(tier, earliest);
      expect(atEarliest).toBeGreaterThan(0);
      expect(atEarliest).toBeLessThan(1);
      // Half-way through the deadline the bar is half full (linear).
      expect(bossChargeProgress(tier, latest / 2)).toBeCloseTo(0.5, 10);
    }
  });

  it("fills faster on harder difficulties", () => {
    const elapsed = 3000;
    expect(bossChargeProgress("hard", elapsed)).toBeGreaterThan(bossChargeProgress("medium", elapsed));
    expect(bossChargeProgress("medium", elapsed)).toBeGreaterThan(bossChargeProgress("easy", elapsed));
  });
});

describe("resolveDuelOutcome", () => {
  it("maps every resolved round to what the scene stages", () => {
    expect(resolveDuelOutcome({ answered: true, correct: true })).toBe("hero-hit");
    expect(resolveDuelOutcome({ answered: true, correct: true, power: true })).toBe("hero-power");
    expect(resolveDuelOutcome({ answered: true, correct: true, power: false })).toBe("hero-hit");
    expect(resolveDuelOutcome({ answered: true, correct: false })).toBe("boss-hit");
    expect(resolveDuelOutcome({ answered: false, correct: true })).toBe("boss-overtake");
    expect(resolveDuelOutcome({ answered: false, correct: false })).toBe("boss-miss");
  });

  it("ignores the power flag on a wrong or un-answered round", () => {
    expect(resolveDuelOutcome({ answered: true, correct: false, power: true })).toBe("boss-hit");
    expect(resolveDuelOutcome({ answered: false, correct: true, power: true })).toBe("boss-overtake");
  });
});
