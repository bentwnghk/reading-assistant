import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from "vitest";
import { render, screen, cleanup, fireEvent, act } from "@testing-library/react";

/**
 * Error Surgery — the rules and the 3D operating-theatre wiring.
 *
 * The Three.js scene is replaced by a recording double (jsdom has no WebGL):
 * these tests check that the component tells the scene the right things, at
 * the right moments, that the keyboard scanner drives the same handlers as a
 * tap on a card, and that it falls back to the 2D sentence without WebGL.
 */

vi.mock("react-i18next", () => ({
  useTranslation: () => ({
    t: (key: string, opts?: Record<string, unknown>) => (opts ? `${key}${JSON.stringify(opts)}` : key),
    i18n: { language: "en-US" },
  }),
}));

vi.mock("sonner", () => ({ toast: { info: vi.fn(() => "tid"), dismiss: vi.fn() } }));
vi.mock("next/dynamic", () => ({ default: () => () => null }));
// `burstConfetti` dynamically imports canvas-confetti, which draws on a real
// canvas jsdom lacks — stub the wrapper (see GrammarDuel.test.tsx).
vi.mock("./GameFx", async (importOriginal) => ({
  ...(await importOriginal<typeof import("./GameFx")>()),
  burstConfetti: vi.fn(),
}));

// The other grammar games (pulled in through GrammarGames' shared UI) are irrelevant here.
vi.mock("./GrammarWordScramble", () => ({ default: () => null }));
vi.mock("./GrammarWorkshop", () => ({ default: () => null }));
vi.mock("./GrammarRoulette", () => ({ default: () => null }));
vi.mock("@/components/Internal/GuideDialog", () => ({ default: () => null }));

type SceneCallbacks = {
  onWordPick?: (tokenIndex: number) => void;
  onTrayPick?: (optionIndex: number) => void;
};

type SceneMock = {
  showSentence: ReturnType<typeof vi.fn>;
  setSelectedSpan: ReturnType<typeof vi.fn>;
  setHover: ReturnType<typeof vi.fn>;
  showTray: ReturnType<typeof vi.fn>;
  hideTray: ReturnType<typeof vi.fn>;
  setVitals: ReturnType<typeof vi.fn>;
  setCritical: ReturnType<typeof vi.fn>;
  resolveRound: ReturnType<typeof vi.fn>;
  dispose: ReturnType<typeof vi.fn>;
  callbacks: SceneCallbacks;
};

const sceneMock = vi.hoisted(() => ({
  webgl: true,
  failCtor: false,
  instances: [] as unknown[],
}));

vi.mock("./grammar3dShared", () => ({
  // Loading the real module would pull Three.js into jsdom for one probe.
  canUseWebGL: () => sceneMock.webgl,
}));

vi.mock("./grammarSurgeryScene", () => ({
  SurgeryScene: class {
    showSentence = vi.fn();
    setSelectedSpan = vi.fn();
    setHover = vi.fn();
    showTray = vi.fn();
    hideTray = vi.fn();
    setVitals = vi.fn();
    setCritical = vi.fn();
    resolveRound = vi.fn();
    dispose = vi.fn();
    callbacks: SceneCallbacks = {};
    constructor(_el: unknown, cb: SceneCallbacks) {
      if (sceneMock.failCtor) throw new Error("WebGL unavailable");
      this.callbacks = cb ?? {};
      sceneMock.instances.push(this);
    }
  },
}));

// Store double + fixture data. Everything the `vi.mock` factories close over
// must live in `vi.hoisted` (it runs before the rest of this module).
const { readingState } = vi.hoisted(() => {
  const challenges: ErrorSurgeryChallenge[] = [
    {
      topicId: "t1",
      sentence: "She go to school every day.",
      errorWord: "go",
      correction: "goes",
      distractors: ["gone", "going", "went"],
      explanation: "Third-person singular.",
    },
    {
      topicId: "t1",
      sentence: "They has finished the project already.",
      errorWord: "has",
      correction: "have",
      distractors: ["had", "having", "is"],
      explanation: "Plural subject.",
    },
    {
      topicId: "t1",
      sentence: "If it will rain tomorrow, we will stay home.",
      errorWord: "will rain",
      correction: "rains",
      distractors: ["rained", "rain", "will rains"],
      explanation: "First conditional.",
    },
  ];
  const state = {
    grammarTopics: [{ id: "t1", name: "Present Simple" }],
    grammarErrorChallenges: challenges,
    activeGenerations: {} as Record<string, boolean>,
    grammarSurgeryHighScore: 0,
    grammarSurgeryAccuracy: 0,
    setGrammarSurgeryHighScore: vi.fn(),
    setGrammarGameAccuracy: vi.fn(),
    setGrammarResults: vi.fn(),
    id: "s1",
    backup: vi.fn(() => ({})),
  };
  return { readingState: state };
});

vi.mock("@/store/reading", () => ({
  useReadingStore: Object.assign(() => readingState, { getState: () => readingState }),
}));
vi.mock("@/hooks/useReadingAssistant", () => ({
  default: () => ({ generateErrorSurgeryContent: vi.fn() }),
}));
vi.mock("@/store/history", () => ({
  useHistoryStore: () => ({ update: vi.fn(() => true), save: vi.fn() }),
}));
vi.mock("@/utils/activityLogger", () => ({ logActivity: vi.fn() }));
vi.mock("@/utils/sfx", () => ({ playSfx: vi.fn() }));

import GrammarErrorSurgery from "./GrammarErrorSurgery";

const K = "reading.grammar.games.surgery.";
const START = "reading.grammar.games.start";
const THEATRE = `${K}theatre`;
const CORRECT = "reading.grammar.games.correct";
const INCORRECT = "reading.grammar.games.incorrect";

const advance = (ms: number) =>
  act(() => {
    vi.advanceTimersByTime(ms);
  });

const lastScene = (): SceneMock => sceneMock.instances[sceneMock.instances.length - 1] as SceneMock;

/** Starts a game in `mode` and returns the theatre the component created. */
const startGame = (mode: "practice" | "arcade" | "mastery" = "practice"): SceneMock => {
  render(<GrammarErrorSurgery onBack={() => {}} />);
  if (mode !== "practice") {
    fireEvent.click(screen.getByRole("button", { name: new RegExp(`^reading\\.grammar\\.games\\.${mode}`) }));
  }
  fireEvent.click(screen.getByRole("button", { name: START }));
  return lastScene();
};

/** Taps the word card for `tokenIndex` in the theatre. */
const scan = (scene: SceneMock, tokenIndex: number) =>
  act(() => {
    scene.callbacks.onWordPick?.(tokenIndex);
  });

/** The fixes the tray was last told to show. */
const trayOptions = (scene: SceneMock): string[] => scene.showTray.mock.calls[scene.showTray.mock.calls.length - 1][0];

/** Answers with the chip for exactly `option` (3D chips carry "A" + option; 2D buttons carry the option). */
const pickFix = (option: string) => {
  const isOption = (text: string) =>
    text === option || ["A", "B", "C", "D"].some((letter) => text === letter + option);
  const button = screen
    .getAllByRole("button")
    .find((el) => isOption(el.textContent ?? "") && !(el as HTMLButtonElement).disabled);
  expect(button, `no enabled fix button for "${option}"`).toBeTruthy();
  fireEvent.click(button as HTMLButtonElement);
};

/** Plays a whole round correctly and lets the feedback auto-advance. */
const winRound = (scene: SceneMock, errorIndex: number, fix: string) => {
  scan(scene, errorIndex);
  pickFix(fix);
  advance(4000);
};

beforeAll(() => {
  // AnimatedScore (GameFx) checks prefers-reduced-motion on mount.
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
  sceneMock.webgl = true;
  sceneMock.failCtor = false;
  sceneMock.instances = [];
});

afterEach(() => {
  cleanup();
  // Clear call history but keep the store doubles' implementations.
  vi.clearAllMocks();
  vi.useRealTimers();
});

describe("GrammarErrorSurgery — layout", () => {
  it("plays the 2D sentence when WebGL is unavailable", () => {
    sceneMock.webgl = false;
    render(<GrammarErrorSurgery onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: START }));
    expect(screen.getByRole("button", { name: "She" })).toBeTruthy();
    expect(screen.queryByLabelText(THEATRE)).toBeNull();
    expect(sceneMock.instances).toHaveLength(0);
  });

  it("still plays the 2D way: tap the error word, pick the fix, get feedback", () => {
    sceneMock.webgl = false;
    render(<GrammarErrorSurgery onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: START }));
    fireEvent.click(screen.getByRole("button", { name: "go" }));
    fireEvent.click(screen.getByRole("button", { name: "goes" }));
    expect(screen.getByText(CORRECT)).toBeTruthy();
    expect(screen.getByText(/go → goes\. Third-person singular\./)).toBeTruthy();
  });

  it("builds the theatre and spawns the sentence's word cards", () => {
    const scene = startGame();
    expect(scene.showSentence).toHaveBeenCalledTimes(1);
    expect(scene.showSentence).toHaveBeenCalledWith(["She", "go", "to", "school", "every", "day."]);
    expect(screen.getByLabelText(THEATRE)).toBeTruthy();
    // The flat word buttons belong to the 2D layout only.
    expect(screen.queryByRole("button", { name: "She" })).toBeNull();
    expect(screen.getByText(`${K}tap`)).toBeTruthy();
  });

  it("falls back to the 2D sentence when the scene cannot be created", () => {
    sceneMock.failCtor = true;
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    render(<GrammarErrorSurgery onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: START }));
    expect(sceneMock.instances).toHaveLength(0);
    expect(screen.getByRole("button", { name: "She" })).toBeTruthy();
    expect(screen.queryByLabelText(THEATRE)).toBeNull();
    expect(error).toHaveBeenCalledWith("Error Surgery: WebGL initialisation failed", expect.any(Error));
    error.mockRestore();
  });

  it("disposes the scene on unmount", () => {
    const scene = startGame();
    expect(scene.dispose).not.toHaveBeenCalled();
    cleanup();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("GrammarErrorSurgery — scanning a word", () => {
  it("mirrors the diagnosed word and opens the tray with the four fixes", () => {
    const scene = startGame();
    scan(scene, 1);
    expect(scene.setSelectedSpan).toHaveBeenCalledWith({ start: 1, end: 1 });
    expect(scene.showTray).toHaveBeenCalledTimes(1);
    const options = trayOptions(scene);
    expect(options).toHaveLength(4);
    expect([...options].sort()).toEqual(["goes", "going", "gone", "went"]);
    expect(screen.getByText(`${K}replaceWith${JSON.stringify({ word: "go" })}`)).toBeTruthy();
  });

  it("expands a multi-word error to the whole phrase when any of its words is tapped", () => {
    const scene = startGame();
    winRound(scene, 1, "goes");
    winRound(scene, 1, "have");
    // Round 3: "If it will rain tomorrow, …" — the error is "will rain" (tokens 2–3).
    scan(scene, 3);
    expect(scene.setSelectedSpan).toHaveBeenLastCalledWith({ start: 2, end: 3 });
  });

  it("ignores taps once the round is decided", () => {
    const scene = startGame();
    scan(scene, 1);
    pickFix("goes");
    scan(scene, 0);
    // The null is the selection mirrored when the scene appeared; the scan is the only other call.
    expect(scene.setSelectedSpan.mock.calls).toEqual([[null], [{ start: 1, end: 1 }]]);
    expect(scene.showTray).toHaveBeenCalledTimes(1);
  });
});

describe("GrammarErrorSurgery — staging a round", () => {
  it("stages a correct fix: right word, right implant", () => {
    const scene = startGame();
    scan(scene, 1);
    pickFix("goes");
    const index = trayOptions(scene).indexOf("goes");
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);
    expect(scene.resolveRound).toHaveBeenCalledWith("correct", { start: 1, end: 1 }, index, index);
    expect(screen.getByText(CORRECT)).toBeTruthy();
  });

  it("stages a wrong fix and points at the right implant", () => {
    const scene = startGame();
    scan(scene, 1);
    pickFix("gone");
    const options = trayOptions(scene);
    expect(scene.resolveRound).toHaveBeenCalledWith(
      "wrong",
      { start: 1, end: 1 },
      options.indexOf("gone"),
      options.indexOf("goes"),
    );
    expect(screen.getByText(INCORRECT)).toBeTruthy();
  });

  it("stages a wrong word as wrong, wherever the error really was", () => {
    const scene = startGame();
    scan(scene, 0);
    pickFix("goes");
    const index = trayOptions(scene).indexOf("goes");
    expect(scene.resolveRound).toHaveBeenCalledWith("wrong", { start: 1, end: 1 }, index, index);
  });

  it("stages a timeout with no pick", () => {
    const scene = startGame("arcade");
    scan(scene, 1);
    const options = trayOptions(scene);
    advance(20500);
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);
    expect(scene.resolveRound).toHaveBeenCalledWith("timeout", { start: 1, end: 1 }, null, options.indexOf("goes"));
    expect(screen.getByText(INCORRECT)).toBeTruthy();
  });

  it("tells the scene each round's outcome exactly once", () => {
    const scene = startGame();
    scan(scene, 1);
    pickFix("goes");
    advance(4000);
    scan(scene, 1);
    pickFix("had");
    advance(9000);
    expect(scene.resolveRound).toHaveBeenCalledTimes(2);
    expect(scene.resolveRound.mock.calls[1][0]).toBe("wrong");
  });

  it("keeps the chips during the feedback and shows which fix was right", () => {
    const scene = startGame();
    scan(scene, 1);
    pickFix("gone");
    const buttons = screen.getAllByRole("button").filter((el) => /^[A-D]/.test(el.textContent ?? ""));
    expect(buttons).toHaveLength(4);
    expect(buttons.every((el) => (el as HTMLButtonElement).disabled)).toBe(true);
  });
});

describe("GrammarErrorSurgery — Mastery: the critical patient", () => {
  it("alarms the theatre, hides the topic hint and opens with the briefing on a 12-second clock", () => {
    const scene = startGame("mastery");
    expect(scene.setCritical).toHaveBeenLastCalledWith(true);
    expect(screen.queryByText("Present Simple")).toBeNull();
    expect(screen.getByText(`${K}critical`)).toBeTruthy();
    expect(screen.getByText(`${K}criticalIntro`)).toBeTruthy();
    expect(screen.getByText("12s")).toBeTruthy();
    expect(scene.setVitals.mock.calls[0][0]).toBe(1);
  });

  it("describes what Mastery means on the setup screen", () => {
    render(<GrammarErrorSurgery onBack={() => {}} />);
    expect(screen.getByText(`${K}masteryDesc`)).toBeTruthy();
  });

  it("times out after 12 seconds, not 20, and ends the briefing at the first scan", () => {
    const scene = startGame("mastery");
    scan(scene, 1);
    expect(screen.queryByText(`${K}criticalIntro`)).toBeNull();
    advance(11500);
    expect(scene.resolveRound).not.toHaveBeenCalled();
    advance(1000);
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);
    expect(scene.resolveRound.mock.calls[0][0]).toBe("timeout");
  });

  it("feeds the monitor a 12-second clock", () => {
    const scene = startGame("mastery");
    advance(3000);
    const values = scene.setVitals.mock.calls.map((call) => call[0]).filter((v): v is number => typeof v === "number");
    expect(values[values.length - 1]).toBeCloseTo(9 / 12, 10);
  });

  it("keeps the alarm for Mastery only — Arcade and Practice show the topic and run their own clocks", () => {
    const arcade = startGame("arcade");
    expect(arcade.setCritical).toHaveBeenLastCalledWith(false);
    expect(screen.getByText("Present Simple")).toBeTruthy();
    expect(screen.queryByText(`${K}critical`)).toBeNull();
    expect(screen.queryByText(`${K}criticalIntro`)).toBeNull();
    expect(screen.getByText("20s")).toBeTruthy();

    cleanup();
    sceneMock.instances = [];
    const practice = startGame("practice");
    expect(practice.setCritical).toHaveBeenLastCalledWith(false);
    expect(screen.getByText("Present Simple")).toBeTruthy();
    expect(screen.queryByText(`${K}critical`)).toBeNull();
  });

  it("applies the mode rule without WebGL too: the 2D layout hides the topic and briefs the same way", () => {
    sceneMock.webgl = false;
    render(<GrammarErrorSurgery onBack={() => {}} />);
    fireEvent.click(screen.getByRole("button", { name: /^reading\.grammar\.games\.mastery/ }));
    fireEvent.click(screen.getByRole("button", { name: START }));
    expect(screen.getByRole("button", { name: "She" })).toBeTruthy();
    expect(screen.queryByText("Present Simple")).toBeNull();
    expect(screen.getByText(`${K}critical`)).toBeTruthy();
    expect(screen.getByText(`${K}criticalIntro`)).toBeTruthy();
    expect(screen.getByText("12s")).toBeTruthy();
  });
});

describe("GrammarErrorSurgery — vitals", () => {
  it("feeds the scene the time left in Arcade, and nothing once the round is decided", () => {
    const scene = startGame("arcade");
    expect(scene.setVitals.mock.calls[0][0]).toBe(1);
    advance(5000);
    const values = scene.setVitals.mock.calls.map((call) => call[0]).filter((v): v is number => typeof v === "number");
    for (let i = 1; i < values.length; i++) expect(values[i]).toBeLessThanOrEqual(values[i - 1]);
    expect(values[values.length - 1]).toBeCloseTo(15 / 20, 10);
    scan(scene, 1);
    pickFix("goes");
    expect(scene.setVitals.mock.calls[scene.setVitals.mock.calls.length - 1][0]).toBeNull();
  });

  it("leaves the monitor steady in Practice", () => {
    const scene = startGame("practice");
    advance(3000);
    expect(scene.setVitals).toHaveBeenCalled();
    expect(scene.setVitals.mock.calls.every((call) => call[0] === null)).toBe(true);
  });
});

describe("GrammarErrorSurgery — keyboard scanner", () => {
  it("moves the scanner with ← → and scans with Enter", () => {
    const scene = startGame();
    fireEvent.keyDown(window, { key: "ArrowRight" });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    // (The leading null is the cursor's initial state, mirrored when the scene appears.)
    expect(scene.setHover.mock.calls.map((call) => call[0])).toEqual([null, 0, 1]);
    fireEvent.keyDown(window, { key: "ArrowLeft" });
    expect(scene.setHover).toHaveBeenLastCalledWith(0);
    fireEvent.keyDown(window, { key: "Enter" });
    expect(scene.setSelectedSpan).toHaveBeenCalledWith({ start: 0, end: 0 });
    expect(scene.showTray).toHaveBeenCalledTimes(1);
  });

  it("scans the first word when Enter arrives before any arrow", () => {
    const scene = startGame();
    fireEvent.keyDown(window, { key: " " });
    expect(scene.setSelectedSpan).toHaveBeenCalledWith({ start: 0, end: 0 });
  });

  it("picks a fix with 1–4", () => {
    const scene = startGame();
    scan(scene, 1);
    const options = trayOptions(scene);
    fireEvent.keyDown(window, { key: String(options.indexOf("goes") + 1) });
    const index = options.indexOf("goes");
    expect(scene.resolveRound).toHaveBeenCalledWith("correct", { start: 1, end: 1 }, index, index);
  });

  it("ignores 1–4 before a word is scanned, keys once the round is decided, modified / held keys and keys typed into a field", () => {
    const scene = startGame();
    fireEvent.keyDown(window, { key: "1" });
    expect(scene.resolveRound).not.toHaveBeenCalled();
    fireEvent.keyDown(window, { key: "Enter", repeat: true });
    fireEvent.keyDown(window, { key: "Enter", ctrlKey: true });
    expect(scene.showTray).not.toHaveBeenCalled();
    scan(scene, 1);
    const options = trayOptions(scene);
    fireEvent.keyDown(window, { key: String(options.indexOf("goes") + 1) });
    fireEvent.keyDown(window, { key: String(options.indexOf("gone") + 1) });
    fireEvent.keyDown(window, { key: "ArrowRight" });
    expect(scene.resolveRound).toHaveBeenCalledTimes(1);

    cleanup();
    sceneMock.instances = [];
    const fresh = startGame();
    const input = document.createElement("input");
    document.body.appendChild(input);
    fireEvent.keyDown(input, { key: "Enter" });
    expect(fresh.showTray).not.toHaveBeenCalled();
  });

  it("leaves Enter / Space to a focused button", () => {
    const scene = startGame();
    const start = screen.getByRole("button", { name: /backToGames/ });
    fireEvent.keyDown(start, { key: "Enter" });
    expect(scene.showTray).not.toHaveBeenCalled();
  });
});
