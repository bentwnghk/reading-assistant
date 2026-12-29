/**
 * SurgeryLiveTheatre — the landing page's LIVE Error Surgery theatre.
 *
 * jsdom has no WebGL, so `SurgeryScene` is mocked (same trick as
 * GrammarErrorSurgery.test.tsx). These tests pin the autoplay script —
 * sentence → scan → tray → fix, with a deliberate wrong pick in round 2 —
 * the WebGL fallback, the visitor-tap path (the game's own correct rule:
 * the right implant only heals the real error word), and dispose.
 */
import { act, cleanup, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

interface SceneCallbacks {
  onWordPick?: (tokenIndex: number) => void;
  onTrayPick?: (optionIndex: number) => void;
}

const { sceneMock } = vi.hoisted(() => ({
  sceneMock: {
    webgl: true,
    failCtor: false,
    instances: [] as unknown[],
  },
}));

vi.mock("@/components/ReadingAssistant/grammarSurgeryScene", () => ({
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

vi.mock("@/components/ReadingAssistant/grammar3dShared", () => ({
  // Loading the real module would pull Three.js into jsdom for one probe.
  canUseWebGL: () => sceneMock.webgl,
}));

vi.mock("./Mockups", () => ({
  GrammarErrorSurgeryMockup: () => <div data-testid="static-fallback" />,
}));

import SurgeryLiveTheatre from "./SurgeryLiveTheatre";

const fallback = <div data-testid="static-fallback" />;

function buildExpectations() {
  const scene = sceneMock.instances[sceneMock.instances.length - 1] as unknown as {
    showSentence: ReturnType<typeof vi.fn>;
    setSelectedSpan: ReturnType<typeof vi.fn>;
    showTray: ReturnType<typeof vi.fn>;
    setVitals: ReturnType<typeof vi.fn>;
    resolveRound: ReturnType<typeof vi.fn>;
    dispose: ReturnType<typeof vi.fn>;
    callbacks: SceneCallbacks;
  };
  return { scene };
}

beforeEach(() => {
  vi.useFakeTimers();
  sceneMock.webgl = true;
  sceneMock.failCtor = false;
  sceneMock.instances.length = 0;
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe("SurgeryLiveTheatre — fallback", () => {
  it("renders the static mockup without WebGL and never creates a scene", () => {
    sceneMock.webgl = false;
    render(<SurgeryLiveTheatre fallback={fallback} />);
    expect(screen.getByTestId("static-fallback")).toBeTruthy();
    expect(sceneMock.instances.length).toBe(0);
  });

  it("renders the static mockup when the scene cannot start", () => {
    sceneMock.failCtor = true;
    render(<SurgeryLiveTheatre fallback={fallback} />);
    expect(screen.getByTestId("static-fallback")).toBeTruthy();
  });
});

describe("SurgeryLiveTheatre — autoplay script", () => {
  it("plays round 1 end to end, then round 2 (the deliberate wrong pick)", async () => {
    render(<SurgeryLiveTheatre fallback={fallback} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600); // past the initial delay
    });
    const { scene } = buildExpectations();
    expect(scene.showSentence).toHaveBeenCalledWith([
      "She", "have", "gone", "to", "the", "store", "already.",
    ]);

    // +1100ms: the scanner diagnoses "have" (token 1).
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(scene.setSelectedSpan).toHaveBeenCalledWith({ start: 1, end: 1 });

    // +2200ms: the four implants rise.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1100);
    });
    expect(scene.showTray).toHaveBeenCalledWith(["had", "has", "was", "is"]);

    // +3800ms: the scripted fix — "has" (index 1) heals the sentence.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(1700);
    });
    expect(scene.resolveRound).toHaveBeenCalledWith("correct", { start: 1, end: 1 }, 1, 1);

    // +2700ms hold → round 2, whose scripted pick ("had", index 1) is wrong.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2800);
    });
    expect(scene.showSentence).toHaveBeenLastCalledWith([
      "They", "has", "visited", "London", "twice.",
    ]);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(4300);
    });
    expect(scene.resolveRound).toHaveBeenLastCalledWith("wrong", { start: 1, end: 1 }, 1, 0);
  });

  it("loops back to round 1 after the last round", async () => {
    render(<SurgeryLiveTheatre fallback={fallback} />);
    // Round 1 resolve (500+3800) + hold (2700) + round 2 resolve (+3800)
    // + hold (2300) + round 3 resolve (+3800) + hold (2700) → back to round 1.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(500 + 3800 + 2700 + 3800 + 2300 + 3800 + 2700 + 100);
    });
    const { scene } = buildExpectations();
    expect(scene.showSentence).toHaveBeenLastCalledWith([
      "She", "have", "gone", "to", "the", "store", "already.",
    ]);
  });

  it("disposes the scene on unmount", async () => {
    const { unmount } = render(<SurgeryLiveTheatre fallback={fallback} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const { scene } = buildExpectations();
    unmount();
    expect(scene.dispose).toHaveBeenCalledTimes(1);
  });
});

describe("SurgeryLiveTheatre — visitor taps", () => {
  it("a tap scans the word, opens the tray, and an implant resolves the round", async () => {
    render(<SurgeryLiveTheatre fallback={fallback} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const { scene } = buildExpectations();

    // The autoplay steps aside: tapping "She" (not the error) scans it.
    act(() => scene.callbacks.onWordPick?.(0));
    expect(scene.setSelectedSpan).toHaveBeenLastCalledWith({ start: 0, end: 0 });
    expect(scene.showTray).toHaveBeenLastCalledWith(["had", "has", "was", "is"]);

    // Picking the RIGHT implant on the WRONG word does not heal — the game's rule.
    act(() => scene.callbacks.onTrayPick?.(1));
    expect(scene.resolveRound).toHaveBeenCalledWith("wrong", { start: 1, end: 1 }, 1, 1);

    // The next round still arrives after the hold.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    expect(scene.showSentence).toHaveBeenLastCalledWith([
      "They", "has", "visited", "London", "twice.",
    ]);
  });

  it("tapping the error word then the right implant heals", async () => {
    render(<SurgeryLiveTheatre fallback={fallback} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const { scene } = buildExpectations();
    act(() => scene.callbacks.onWordPick?.(1)); // "have" — the error
    expect(scene.setSelectedSpan).toHaveBeenLastCalledWith({ start: 1, end: 1 });
    act(() => scene.callbacks.onTrayPick?.(1)); // "has"
    expect(scene.resolveRound).toHaveBeenLastCalledWith("correct", { start: 1, end: 1 }, 1, 1);
  });

  it("a visitor round times out if no implant is picked", async () => {
    render(<SurgeryLiveTheatre fallback={fallback} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const { scene } = buildExpectations();
    act(() => scene.callbacks.onWordPick?.(2)); // "gone" — scanned, then abandoned
    await act(async () => {
      await vi.advanceTimersByTimeAsync(9000 + 100);
    });
    expect(scene.resolveRound).toHaveBeenCalledWith("timeout", { start: 1, end: 1 }, null, 1);
    // And the loop continues.
    await act(async () => {
      await vi.advanceTimersByTimeAsync(2400);
    });
    expect(scene.showSentence).toHaveBeenLastCalledWith([
      "They", "has", "visited", "London", "twice.",
    ]);
  });

  it("a tap on the scanned word expands to the full error phrase", async () => {
    render(<SurgeryLiveTheatre fallback={fallback} />);
    await act(async () => {
      await vi.advanceTimersByTimeAsync(600);
    });
    const { scene } = buildExpectations();
    // Multi-word errors auto-expand; the demo's are single-word, so tapping
    // inside the error span selects exactly that span.
    act(() => scene.callbacks.onWordPick?.(1));
    expect(scene.setSelectedSpan).toHaveBeenLastCalledWith({ start: 1, end: 1 });
  });
});
