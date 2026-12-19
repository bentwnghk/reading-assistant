import { describe, it, expect } from "vitest";
import { computeGalaxyPoints, splitGalaxySentence, HINT_PENALTY, QUESTION_TIME } from "./grammarGalaxyScore";

describe("computeGalaxyPoints", () => {
  it("awards the base 100 in practice mode with no time bonus", () => {
    const b = computeGalaxyPoints({ arcade: false, timeLeft: 20, newStreak: 1, hintsUsedThisRound: 0 });
    expect(b).toEqual({ base: 100, timeBonus: 0, streakBonus: 0, hintPenalty: 0, total: 100 });
  });

  it("scales the arcade speed bonus with the time left", () => {
    const full = computeGalaxyPoints({ arcade: true, timeLeft: QUESTION_TIME, newStreak: 1, hintsUsedThisRound: 0 });
    expect(full.timeBonus).toBe(50);
    expect(full.total).toBe(150);

    const half = computeGalaxyPoints({ arcade: true, timeLeft: QUESTION_TIME / 2, newStreak: 1, hintsUsedThisRound: 0 });
    expect(half.timeBonus).toBe(25);
    expect(half.total).toBe(125);

    const late = computeGalaxyPoints({ arcade: true, timeLeft: 0, newStreak: 1, hintsUsedThisRound: 0 });
    expect(late.timeBonus).toBe(0);
    expect(late.total).toBe(100);
  });

  it("adds a streak bonus from a 3-streak, capped at +50%", () => {
    const s2 = computeGalaxyPoints({ arcade: false, timeLeft: 20, newStreak: 2, hintsUsedThisRound: 0 });
    expect(s2.streakBonus).toBe(0);

    const s3 = computeGalaxyPoints({ arcade: false, timeLeft: 20, newStreak: 3, hintsUsedThisRound: 0 });
    expect(s3.streakBonus).toBe(10);
    expect(s3.total).toBe(110);

    const s20 = computeGalaxyPoints({ arcade: false, timeLeft: 20, newStreak: 20, hintsUsedThisRound: 0 });
    expect(s20.streakBonus).toBe(50);
    expect(s20.total).toBe(150);
  });

  it("subtracts the scanner penalty per hint and floors at 10", () => {
    const one = computeGalaxyPoints({ arcade: false, timeLeft: 20, newStreak: 1, hintsUsedThisRound: 1 });
    expect(one.hintPenalty).toBe(HINT_PENALTY);
    expect(one.total).toBe(70);

    const many = computeGalaxyPoints({ arcade: false, timeLeft: 20, newStreak: 1, hintsUsedThisRound: 10 });
    expect(many.total).toBe(10);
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
