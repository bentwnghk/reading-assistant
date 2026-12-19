import { describe, it, expect } from "vitest";
import {
  computeGalaxyPoints,
  computeLaunchBonus,
  splitGalaxySentence,
  HINT_PENALTY,
  LAUNCH_BONUS_MAX,
  galaxySpeedMultiplier,
  galaxyWallSpeed,
  GALAXY_APPROACH_DISTANCE,
  GALAXY_APPROACH_SECONDS,
  GALAXY_MAX_SPEED_MULTIPLIER,
} from "./grammarGalaxyScore";

describe("computeLaunchBonus", () => {
  it("pays the full bonus for launching immediately and nothing at the last instant", () => {
    expect(computeLaunchBonus(0)).toBe(LAUNCH_BONUS_MAX);
    expect(computeLaunchBonus(0.5)).toBe(25);
    expect(computeLaunchBonus(1)).toBe(0);
  });

  it("clamps progress outside 0..1", () => {
    expect(computeLaunchBonus(-0.5)).toBe(LAUNCH_BONUS_MAX);
    expect(computeLaunchBonus(4)).toBe(0);
  });
});

describe("computeGalaxyPoints", () => {
  it("awards the base 100 with no launch and no speed bonus", () => {
    const b = computeGalaxyPoints({ arcade: false, newStreak: 1, hintsUsedThisRound: 0 });
    expect(b).toEqual({ base: 100, timeBonus: 0, streakBonus: 0, hintPenalty: 0, total: 100 });
    const c = computeGalaxyPoints({ arcade: true, launchProgress: null, newStreak: 1, hintsUsedThisRound: 0 });
    expect(c.timeBonus).toBe(0);
    expect(c.total).toBe(100);
  });

  it("awards the Arcade launch speed bonus — earlier launch, bigger bonus", () => {
    const early = computeGalaxyPoints({ arcade: true, launchProgress: 0, newStreak: 1, hintsUsedThisRound: 0 });
    expect(early.timeBonus).toBe(50);
    expect(early.total).toBe(150);

    const mid = computeGalaxyPoints({ arcade: true, launchProgress: 0.5, newStreak: 1, hintsUsedThisRound: 0 });
    expect(mid.timeBonus).toBe(25);
    expect(mid.total).toBe(125);

    const late = computeGalaxyPoints({ arcade: true, launchProgress: 1, newStreak: 1, hintsUsedThisRound: 0 });
    expect(late.timeBonus).toBe(0);
    expect(late.total).toBe(100);
  });

  it("pays no launch bonus outside Arcade", () => {
    const practice = computeGalaxyPoints({ arcade: false, launchProgress: 0, newStreak: 1, hintsUsedThisRound: 0 });
    expect(practice.timeBonus).toBe(0);
    expect(practice.total).toBe(100);
  });

  it("adds a streak bonus from a 3-streak, capped at +50%", () => {
    const s2 = computeGalaxyPoints({ arcade: false, newStreak: 2, hintsUsedThisRound: 0 });
    expect(s2.streakBonus).toBe(0);

    const s3 = computeGalaxyPoints({ arcade: false, newStreak: 3, hintsUsedThisRound: 0 });
    expect(s3.streakBonus).toBe(10);
    expect(s3.total).toBe(110);

    const s20 = computeGalaxyPoints({ arcade: false, newStreak: 20, hintsUsedThisRound: 0 });
    expect(s20.streakBonus).toBe(50);
    expect(s20.total).toBe(150);

    // Streak bonus is a percentage of the score including the launch bonus.
    const hot = computeGalaxyPoints({ arcade: true, launchProgress: 0.5, newStreak: 5, hintsUsedThisRound: 0 });
    expect(hot.streakBonus).toBe(37); // floor(125 * 0.1 * 3)
    expect(hot.total).toBe(162);
  });

  it("subtracts the scanner penalty per hint and floors at 10", () => {
    const one = computeGalaxyPoints({ arcade: false, newStreak: 1, hintsUsedThisRound: 1 });
    expect(one.hintPenalty).toBe(HINT_PENALTY);
    expect(one.total).toBe(70);

    const many = computeGalaxyPoints({ arcade: false, newStreak: 1, hintsUsedThisRound: 10 });
    expect(many.total).toBe(10);
  });

  it("combines a launched Arcade answer with the scanner penalty", () => {
    const b = computeGalaxyPoints({ arcade: true, launchProgress: 0, newStreak: 1, hintsUsedThisRound: 1 });
    expect(b.timeBonus).toBe(50);
    expect(b.hintPenalty).toBe(HINT_PENALTY);
    expect(b.total).toBe(120);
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
