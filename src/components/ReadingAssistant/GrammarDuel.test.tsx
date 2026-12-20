import React from "react";
import { describe, it, expect, vi, beforeEach, afterEach, beforeAll } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

/**
 * Grammar Duel — the rules and the 3D boss-arena wiring.
 *
 * The Three.js scene is replaced by a recording double (jsdom has no WebGL):
 * these tests check that the component tells the scene the right things, at
 * the right moments, and that it falls back to the 2D duel without WebGL.
 */

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (opts ? `${key}${JSON.stringify(opts)}` : key),
    i18n: { language: "en-US" },
  }),
}));

vi.mock("next/image", () => ({
  // createElement rather than <img> JSX (this file is linted for <img>); `priority` is not a DOM attribute.
  default: ({ priority: _priority, ...props }: { src: string; alt: string; width: number; height: number; priority?: boolean }) =>
    React.createElement("img", props),
}));

vi.mock("sonner", () => ({ toast: { info: vi.fn(() => "tid"), dismiss: vi.fn() } }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
// `burstConfetti` dynamically imports canvas-confetti, which draws on a real
// canvas jsdom lacks. Mocking "canvas-confetti" itself does NOT intercept that
// externalized dynamic import (the real library still runs, and its animation
// frame throws a few ms later — after this file has finished, so the unhandled
// error lands on whatever test file runs next in the worker). Stub the wrapper
// instead, like Learn.test.tsx; the rest of GameFx stays real.
vi.mock("./GameFx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./GameFx")>()),
  burstConfetti: vi.fn(),
}));

// The other grammar games are irrelevant here.
vi.mock("./GrammarWordScramble", () => ({ default: () => null }));
vi.mock("./GrammarWorkshop", () => ({ default: () => null }));
vi.mock("./GrammarErrorSurgery", () => ({ default: () => null }));
vi.mock("./GrammarRoulette", () => ({ default: () => null }));
vi.mock("@/components/Internal/GuideDialog", () => ({ default: () => null }));

type SceneMock = {
  setBossTier: ReturnType<typeof vi.fn>;
  showRunes: ReturnType<typeof vi.fn>;
  resolveRound: ReturnType<typeof vi.fn>;
  setCharge: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
};

const sceneMock = vi.hoisted(() => ({
  webgl: true,
  failCtor: false,
  instances: [] as SceneMock[],
}));

vi.mock("./grammar3dShared", () => ({
  // Loading the real module would pull Three.js into jsdom for one probe.
  canUseWebGL: () => sceneMock.webgl,
}));

vi.mock("./grammarDuelScene", () => ({
  DuelScene: class {
    setBossTier = vi.fn();
    showRunes = vi.fn();
    resolveRound = vi.fn();
    setCharge = vi.fn();
    dispose = vi.fn();
    constructor(_el: unknown, _cb: unknown) {
      if (sceneMock.failCtor) throw new Error("WebGL unavailable");
      sceneMock.instances.push(this);
    }
  },
}));

// Store double + fixture data. Everything the `vi.mock` factories close over
// must live in `vi.hoisted` (it runs before the rest of this module).
const { QUESTIONS, readingState } = vi.hoisted(() => {
  const q = (
    topicId: string,
    question: string,
    options: string[],
    correctIndex: number,
    explanation: string,
  ): GrammarGameQuestion => ({ topicId, question, options, correctIndex, explanation });

  const questions: GrammarGameQuestion[] = [
    q("t1", "Which sentence is correct?", ["walked", "walk", "walking", "walks"], 0, "Past simple."),
    q("t1", "Which sentence is correct?", ["is", "are", "was", "has been"], 1, "Agreement."),
    q("t1", "Which sentence is correct?", ["finishes", "finished", "has finished", "finishing"], 1, "Finished time."),
  ];

  const state = {
    grammarTopics: [{ id: "t1", name: "Past Simple" }],
    grammarGameQuestions: questions,
    activeGenerations: {} as Record<string, boolean>,
    grammarDuelHighScore: 0,
    grammarDuelAccuracy: 0,
    setGrammarDuelHighScore: vi.fn(),
    setGrammarGameAccuracy: vi.fn(),
    setGrammarResults: vi.fn(),
    id: "s1",
    backup: vi.fn(() => ({})),
  };
  return { QUESTIONS: questions, readingState: state };
});

vi.mock("@/store/reading", () => ({
  useReadingStore: Object.assign(() => readingState, { getState: () => readingState }),
}));
vi.mock("@/hooks/useReadingAssistant", () => ({
  default: () => ({ generateGrammarQuestions: vi.fn() }),
}));
vi.mock("@/store/history", () => ({
  useHistoryStore: () => ({ update: vi.fn(() => true), save: vi.fn() }),
}));
vi.mock("@/utils/activityLogger", () => ({ logActivity: vi.fn() }));
vi.mock("@/utils/sfx", () => ({ playSfx: vi.fn() }));

import GrammarDuel from "./GrammarDuel";
import { logActivity } from "@/utils/activityLogger";

const K = "reading.grammar.games.duel.";
const START = "reading.grammar.games.start";
const ARENA = `${K}arena`;
const CHARGING = `${K}charging`;

let clockOrigin = 0;
/** Structural types for the spies (vi.spyOn's return type is a complex union). */
let clockSpy: { mockRestore: () => void } | null = null;
let randomSpy: { mockReturnValueOnce: (value: number) => unknown; mockRestore: () => void } | null = null;

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

const clickButton = (name: string) => {
  const button = screen.getByRole("button", { name });
  fireEvent.click(button);
};

/** Answers with the chip for exactly `option` (2D buttons carry the option; 3D chips carry "A" + option). */
const answer = (option: string) => {
  const isOption = (text: string) => text === option || ["A", "B", "C", "D"].some((letter) => text === letter + option);
  const button = screen
    .getAllByRole("button")
    .find((el) => isOption(el.textContent ?? "") && !(el as HTMLButtonElement).disabled);
  expect(button, `no enabled answer button for "${option}"`).toBeTruthy();
  fireEvent.click(button as HTMLButtonElement);
};

/** Starts a game against `tier`; `rolls` drive the boss's think time (0..1) then its accuracy roll. */
const startGame = (tier: "easy" | "medium" | "hard" = "medium", rolls: number[] = []) => {
  randomSpy = vi.spyOn(Math, "random");
  rolls.forEach((r) => randomSpy!.mockReturnValueOnce(r));
  render(<GrammarDuel onBack={() => {}} />);
  clickButton(`${K}${tier}`);
  clickButton(START);
  return sceneMock.instances[sceneMock.instances.length - 1];
};

beforeAll(() => {
  Object.defineProperty(window, "matchMedia", {
    writable: true,
    value: vi.fn().mockImplementation((query: string) => ({
      matches: false,
      media: query,
      onchange: null,
      addListener: vi.fn(),
      removeListener: vi.fn(),
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
      dispatchEvent: vi.fn(),
    })),
  });
});

beforeEach(() => {
  vi.useFakeTimers();
  // The charge bar reads performance.now(); keep it on the fake clock.
  clockOrigin = Date.now();
  clockSpy = vi.spyOn(performance, "now").mockImplementation(() => Date.now() - clockOrigin);
  sceneMock.webgl = true;
  sceneMock.failCtor = false;
  sceneMock.instances = [];
});

afterEach(() => {
  cleanup();
  clockSpy?.mockRestore();
  randomSpy?.mockRestore();
  // Clear call history but keep the store doubles' implementations.
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("GrammarDuel — layout", () => {
  it("plays the 2D duel when WebGL is unavailable", () => {
    sceneMock.webgl = false;
    render(<GrammarDuel onBack={() => {}} />);
    clickButton(START);
    expect(screen.getByRole("img", { name: "Player" })).toBeTruthy();
    expect(screen.getByRole("img", { name: "AI Opponent" })).toBeTruthy();
    expect(screen.queryByLabelText(ARENA)).toBeNull();
    expect(sceneMock.instances).toHaveLength(0);
  });

  it("builds the arena for the chosen boss and spawns the question's spell tablets", () => {
    const scene = startGame("hard");
    expect(scene.setBossTier).toHaveBeenCalledWith("hard");
    expect(scene.showRunes).toHaveBeenCalledTimes(1);
    expect(scene.showRunes).toHaveBeenCalledWith(QUESTIONS[0].options);
    expect(screen.getByLabelText(ARENA)).toBeTruthy();
    expect(screen.getByText(`${K}boss.hard`)).toBeTruthy();
    expect(screen.getByText(CHARGING)).toBeTruthy();
    // The flat avatars belong to the 2D duel only.
    expect(screen.queryByRole("img", { name: "Player" })).toBeNull();
  });

  it("falls back to the 2D duel when the scene cannot be created", () => {
    sceneMock.failCtor = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<GrammarDuel onBack={() => {}} />);
    clickButton(START);
    expect(sceneMock.instances).toHaveLength(0);
    expect(screen.getByRole("img", { name: "Player" })).toBeTruthy();
    expect(screen.queryByLabelText(ARENA)).toBeNull();
    expect(error).toHaveBeenCalledWith("Grammar Duel: WebGL initialisation failed", expect.any(Error));
    // Restore the real console.error for the rest of this file.
    error.mockRestore();
  });

  it("disposes the scene on unmount", () => {
    const scene = startGame();
    expect(scene.dispose).not.toHaveBeenCalled();
    cleanup();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("GrammarDuel — boss charge", () => {
  it("feeds the scene a rising charge while the boss thinks", () => {
    const scene = startGame("medium");
    advance(6000);
    const values = scene.setCharge.mock.calls.map((call) => call[0]).filter((v): v is number => typeof v === "number");
    // React batches the interval's updates inside one act() scope, so what
    // matters is that the scene ends on the right value and never goes back.
    expect(values.length).toBeGreaterThanOrEqual(2);
    expect(values[values.length - 1]).toBeCloseTo(6000 / 16000, 2);
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeGreaterThanOrEqual(values[i - 1]);
    expect(screen.getByRole("progressbar").getAttribute("aria-valuenow")).toBe("38");
  });

  it("stops the charge as soon as the player answers", () => {
    const scene = startGame("medium");
    advance(4000);
    answer(QUESTIONS[0].options[0]);
    expect(scene.setCharge.mock.calls[scene.setCharge.mock.calls.length - 1][0]).toBeNull();
    expect(screen.queryByText(CHARGING)).toBeNull();
    expect(screen.queryByRole("progressbar")).toBeNull();
  });
});

describe("GrammarDuel — staging a round", () => {
  it("stages hero-hit for a correct answer and damages the boss", () => {
    const scene = startGame();
    answer(QUESTIONS[0].options[0]);
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);
    expect(scene.resolveRound).toHaveBeenCalledWith("hero-hit", 0, 0, false);
    expect(screen.getByText("100/100")).toBeTruthy(); // hero
    expect(screen.getByText("90/100")).toBeTruthy(); // boss
  });

  it("stages boss-hit for a wrong answer and damages the hero", () => {
    const scene = startGame();
    answer(QUESTIONS[0].options[1]);
    expect(scene.resolveRound).toHaveBeenCalledWith("boss-hit", 0, 1, false);
    expect(screen.getByText("90/100")).toBeTruthy(); // hero
    expect(screen.getByText("100/100")).toBeTruthy(); // boss
  });

  it("stages boss-overtake when the boss strikes first and is right", () => {
    // easy: 16000 + 0.5 × 12000 = 22000 ms think time, then a correct answer.
    const scene = startGame("easy", [0.5, 0]);
    advance(22050);
    expect(scene.resolveRound).toHaveBeenCalledWith("boss-overtake", 0, null, false);
    expect(screen.getByText(/duel\.aiAnswered/)).toBeTruthy();
    expect(screen.getByText("90/100")).toBeTruthy(); // hero
    // The boss answered, not the player → recorded as not answered.
    expect(readingState.setGrammarResults).not.toHaveBeenCalled();
  });

  it("stages boss-miss when the boss strikes first and is wrong", () => {
    const scene = startGame("easy", [0.5, 0.99]);
    advance(22050);
    expect(scene.resolveRound).toHaveBeenCalledWith("boss-miss", 0, null, false);
    expect(screen.getByText("100/100")).toBeTruthy(); // hero unharmed
    expect(screen.getByText("90/100")).toBeTruthy(); // boss staggered
  });

  it("unleashes hero-power on every third correct answer in a row", () => {
    const scene = startGame();
    const correct = [QUESTIONS[0].options[0], QUESTIONS[1].options[1], QUESTIONS[2].options[1]];
    correct.forEach((option, i) => {
      answer(option);
      if (i < correct.length - 1) advance(4000); // correct-answer feedback auto-advances
    });
    const outcomes = scene.resolveRound.mock.calls.map((call) => call[0]);
    expect(outcomes).toEqual(["hero-hit", "hero-hit", "hero-power"]);
    // 10 + 10 + 20 damage.
    expect(screen.getByText("60/100")).toBeTruthy();
  });

  it("marks the blow that ends the fight as lethal, then shows the result screen", () => {
    const scene = startGame();
    const correct = [QUESTIONS[0].options[0], QUESTIONS[1].options[1], QUESTIONS[2].options[1]];
    // 10+10+20, twice, then 10 + 10: the eighth hit takes the boss to 0.
    // (Power-Move rounds linger 4500 ms before auto-advancing.)
    for (let i = 0; i < 8; i++) {
      answer(correct[i % 3]);
      if (i < 7) advance(4600);
    }
    const calls = scene.resolveRound.mock.calls;
    expect(calls).toHaveLength(8);
    expect(calls.slice(0, 7).every((call) => call[3] === false)).toBe(true);
    // Round 8 is the second question again (correct index 1).
    expect(calls[7]).toEqual(["hero-hit", 1, 1, true]);

    advance(4000);
    expect(screen.getByText(`${K}victory`)).toBeTruthy();
    expect(screen.queryByLabelText(ARENA)).toBeNull();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
    expect(logActivity).toHaveBeenCalledWith("grammar_duel_complete", expect.objectContaining({ accuracy: 100 }));
  });
});

describe("GrammarDuel — keyboard", () => {
  it("answers with 1–4", () => {
    const scene = startGame();
    fireEvent.keyDown(window, { key: "3" });
    expect(scene.resolveRound).toHaveBeenCalledWith("boss-hit", 0, 2, false);
  });

  it("ignores keys once the round is answered, and modified / held keys", () => {
    const scene = startGame();
    fireEvent.keyDown(window, { key: "2", ctrlKey: true });
    fireEvent.keyDown(window, { key: "2", repeat: true });
    expect(scene.resolveRound).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "1" });
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(window, { key: "1" });
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);
  });

  it("ignores keys typed into a field", () => {
    const scene = startGame();
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "1" });
    expect(scene.resolveRound).not.toHaveBeenCalled();
  });
});
