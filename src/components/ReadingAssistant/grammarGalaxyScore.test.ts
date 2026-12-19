import { describe, it, expect } from "vitest";
import {
  computeGalaxyPoints,
  splitGalaxySentence,
  HINT_PENALTY,
  galaxySpeedMultiplier,
  galaxyWallSpeed,
  GALAXY_APPROACH_DISTANCE,
  GALAXY_APPROACH_SECONDS,
  GALAXY_MAX_SPEED_MULTIPLIER,
} from "./grammarGalaxyScore";

describe("computeGalaxyPoints", () => {
  it("awards the base 100 in practice with no speed bonus", () => {
    const b = computeGalaxyPoints({ arcade: false, speedMultiplier: 1, newStreak: 1, hintsUsedThisRound: 0 });
    expect(b).toEqual({ base: 100, timeBonus: 0, streakBonus: 0, hintPenalty: 0, total: 100 });
    // Even a boosted multiplier gives no speed bonus outside Arcade.
    const boosted = computeGalaxyPoints({ arcade: false, speedMultiplier: 1.35, newStreak: 1, hintsUsedThisRound: 0 });
    expect(boosted.timeBonus).toBe(0);
  });

  it("scales the arcade speed bonus with the streak-driven speed multiplier", () => {
    const base = computeGalaxyPoints({ arcade: true, speedMultiplier: 1, newStreak: 1, hintsUsedThisRound: 0 });
    expect(base.timeBonus).toBe(0);
    expect(base.total).toBe(100);

    const mid = computeGalaxyPoints({ arcade: true, speedMultiplier: 1.175, newStreak: 1, hintsUsedThisRound: 0 });
    expect(mid.timeBonus).toBe(25);
    expect(mid.total).toBe(125);

    const full = computeGalaxyPoints({
      arcade: true,
      speedMultiplier: GALAXY_MAX_SPEED_MULTIPLIER,
      newStreak: 1,
      hintsUsedThisRound: 0,
    });
    expect(full.timeBonus).toBe(50);
    expect(full.total).toBe(150);

    // Anything above the cap is clamped to the same +50.
    const over = computeGalaxyPoints({ arcade: true, speedMultiplier: 3, newStreak: 1, hintsUsedThisRound: 0 });
    expect(over.timeBonus).toBe(50);
  });

  it("adds a streak bonus from a 3-streak, capped at +50%", () => {
    const s2 = computeGalaxyPoints({ arcade: false, speedMultiplier: 1, newStreak: 2, hintsUsedThisRound: 0 });
    expect(s2.streakBonus).toBe(0);

    const s3 = computeGalaxyPoints({ arcade: false, speedMultiplier: 1, newStreak: 3, hintsUsedThisRound: 0 });
    expect(s3.streakBonus).toBe(10);
    expect(s3.total).toBe(110);

    const s20 = computeGalaxyPoints({ arcade: false, speedMultiplier: 1, newStreak: 20, hintsUsedThisRound: 0 });
    expect(s20.streakBonus).toBe(50);
    expect(s20.total).toBe(150);

    // Streak bonus is a percentage of the score including the speed bonus.
    const hot = computeGalaxyPoints({ arcade: true, speedMultiplier: 1.175, newStreak: 5, hintsUsedThisRound: 0 });
    expect(hot.streakBonus).toBe(37); // floor(125 * 0.1 * 3)
    expect(hot.total).toBe(162);
  });

  it("subtracts the scanner penalty per hint and floors at 10", () => {
    const one = computeGalaxyPoints({ arcade: false, speedMultiplier: 1, newStreak: 1, hintsUsedThisRound: 1 });
    expect(one.hintPenalty).toBe(HINT_PENALTY);
    expect(one.total).toBe(70);

    const many = computeGalaxyPoints({ arcade: false, speedMultiplier: 1, newStreak: 1, hintsUsedThisRound: 10 });
    expect(many.total).toBe(10);
  });
});

describe("galaxy runner pacing", () => {
  it("practice never speeds up; Arcade / Mastery ramp with the streak up to a 10-streak", () => {
    expect(galaxySpeedMultiplier("practice", 0)).toBe(1);
    expect(galaxySpeedMultiplier("practice", 50)).toBe(1);

    expect(galaxySpeedMultiplier("arcade", 0)).toBe(1);
    expect(galaxySpeedMultiplier("arcade", 5)).toBeCloseTo(1.175, 5);
    expect(galaxySpeedMultiplier("arcade", 10)).toBeCloseTo(GALAXY_MAX_SPEED_MULTIPLIER, 5);
    expect(galaxySpeedMultiplier("arcade", 99)).toBeCloseTo(GALAXY_MAX_SPEED_MULTIPLIER, 5);

    expect(galaxySpeedMultiplier("mastery", 10)).toBeCloseTo(GALAXY_MAX_SPEED_MULTIPLIER, 5);
    // Negative streaks are treated as zero.
    expect(galaxySpeedMultiplier("arcade", -3)).toBe(1);
  });

  it("wall speed is the approach distance divided by the mode's seconds, scaled by the multiplier", () => {
    for (const m of ["practice", "arcade", "mastery"] as const) {
      expect(galaxyWallSpeed(m, 0)).toBeCloseTo(GALAXY_APPROACH_DISTANCE / GALAXY_APPROACH_SECONDS[m], 5);
    }
    expect(galaxyWallSpeed("arcade", 10)).toBeCloseTo(
      (GALAXY_APPROACH_DISTANCE / GALAXY_APPROACH_SECONDS.arcade) * GALAXY_MAX_SPEED_MULTIPLIER,
      5,
    );
    // A faster streak really does shorten the approach time.
    const baseSeconds = GALAXY_APPROACH_DISTANCE / galaxyWallSpeed("arcade", 0);
    const hotSeconds = GALAXY_APPROACH_DISTANCE / galaxyWallSpeed("arcade", 10);
    expect(baseSeconds).toBeCloseTo(9, 5);
    expect(hotSeconds).toBeLessThan(baseSeconds);
  });
});

describe("splitGalaxySentence", () => {
  it("splits on two-or-more underscores and keeps surrounding text", () => {
    expect(splitGalaxySentence("She ___ to school every day.")).toEqual(["She ", " to school every day."]);
    expect(splitGalaxySentence("If I ____ rich, I would travel.")).toEqual(["If I ", " rich, I would travel."]);
  });

  it("returns a single part when there is no gap marker", () => {
    expect(splitGalaxySentence("No gap here.")).toEqual(["No gap here."]);
  });
});
