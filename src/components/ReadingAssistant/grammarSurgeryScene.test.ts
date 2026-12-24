import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type * as THREE from "three";

/**
 * Error Surgery 3D — a smoke test for the real scene class.
 *
 * jsdom has neither WebGL nor a 2D canvas, so `WebGLRenderer` is replaced by a
 * recording stub and every 2D context by a no-op proxy; everything else —
 * geometry, the camera, raycasting, the frame loop, the choreography — is the
 * real code. This proves the scene constructs, runs its update loop through a
 * whole round (scan → fix → heal → re-flow, a wrong answer, a timeout) without
 * throwing, and that a tap on a word card / an implant reaches the right
 * callback while a drag or a long press does not.
 */

const loop = vi.hoisted(() => ({
  next: null as null | ((time: number) => void),
  renders: 0,
  cancels: 0,
}));

vi.mock("three", async (importOriginal) => {
  const actual = await importOriginal<typeof import("three")>();
  return {
    ...actual,
    WebGLRenderer: class {
      domElement = document.createElement("canvas");
      capabilities = { getMaxAnisotropy: () => 8 };
      outputColorSpace = "";
      toneMapping = 0;
      toneMappingExposure = 1;
      setClearColor(): void {}
      setPixelRatio(): void {}
      setSize(): void {}
      render(): void {
        loop.renders += 1;
      }
      dispose(): void {}
    },
  };
});

import { SurgeryScene } from "./grammarSurgeryScene";
import type { PatientRig, Theatre } from "./grammarSurgeryRigs";

/** The scene's private state, read directly so taps can be aimed at real cards. */
interface SceneInternals {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  theatre: Theatre;
  patient: PatientRig;
  cards: { index: number; text: string; state: string; group: THREE.Group }[];
  implants: { index: number; group: THREE.Group }[];
  tokens: string[];
}

const WIDTH = 640;
const HEIGHT = 420;
const TOKENS = ["She", "go", "to", "school."];
const FIXES = ["goes", "gone", "going", "went"];

/**
 * A 2D context stand-in: every method returns another stand-in (so chained
 * calls such as `createRadialGradient(...).addColorStop(...)` work), every
 * property can be assigned, and `measureText` measures 32px per character.
 */
const anything: any = new Proxy(function () {}, {
  get: (_target, prop) =>
    prop === "measureText"
      ? (text: string) => ({ width: text.length * 32 })
      : prop === Symbol.toPrimitive
        ? () => 0
        : anything,
  set: () => true,
  apply: () => anything,
});
const fakeCtx = (): CanvasRenderingContext2D => anything as CanvasRenderingContext2D;

let container: HTMLDivElement;
let canvas: HTMLCanvasElement;
/** Assigned in `beforeEach`; `afterEach` still guards for a failed construction. */
let scene!: SurgeryScene;
let onWordPick: ReturnType<typeof vi.fn>;
let onTrayPick: ReturnType<typeof vi.fn>;

const internals = (): SceneInternals => scene as unknown as SceneInternals;

/**
 * Pump the scene clock by `n` frames of 16 ms. The real renderer refreshes
 * the world matrices during `render()`; the stub does not, so do it here —
 * otherwise the raycaster would test last frame's (never-updated) transforms.
 */
const runFrames = (n: number): void => {
  let now = performance.now();
  for (let i = 0; i < n; i++) {
    now += 16;
    const tick = loop.next;
    expect(tick, "the scene stopped scheduling frames").toBeTruthy();
    tick?.(now);
    const { scene: graph, camera } = internals();
    graph.updateMatrixWorld(true);
    if (camera.parent === null) camera.updateMatrixWorld();
  }
};

/** Where a world position lands on the 640×420 canvas. */
const screenPoint = (world: THREE.Vector3): { x: number; y: number } => {
  const v = world.clone().project(internals().camera);
  return { x: ((v.x + 1) / 2) * WIDTH, y: ((1 - v.y) / 2) * HEIGHT };
};

const pointer = (type: "pointerdown" | "pointerup" | "pointermove", x: number, y: number) =>
  canvas.dispatchEvent(new MouseEvent(type, { clientX: x, clientY: y, bubbles: true }));

/** A tap (down and up in the same place) on whatever projects to a world position. */
const tapAt = (world: THREE.Vector3) => {
  const { x, y } = screenPoint(world);
  pointer("pointerdown", x, y);
  pointer("pointerup", x, y);
};

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (cb: (time: number) => void) => {
    loop.next = cb;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {
    loop.cancels += 1;
  });
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => fakeCtx());
  loop.next = null;
  loop.renders = 0;
  loop.cancels = 0;
  onWordPick = vi.fn();
  onTrayPick = vi.fn();

  container = document.createElement("div");
  document.body.appendChild(container);
  scene = new SurgeryScene(container, { onWordPick, onTrayPick });
  canvas = container.querySelector("canvas") as HTMLCanvasElement;
  canvas.getBoundingClientRect = () =>
    ({ left: 0, top: 0, right: WIDTH, bottom: HEIGHT, width: WIDTH, height: HEIGHT, x: 0, y: 0 }) as DOMRect;
});

afterEach(() => {
  scene?.dispose();
  container?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("SurgeryScene — construction and frame loop", () => {
  it("stages the reference operating room with a human patient and two human surgeons", () => {
    const { theatre, patient } = internals();
    expect(theatre.surgeons).toHaveLength(2);
    expect(theatre.surgeons[0].root.position.x).toBeLessThan(0);
    expect(theatre.surgeons[1].root.position.x).toBeGreaterThan(0);
    for (const surgeon of theatre.surgeons) {
      // Human faces (two eyes each), articulated arms and hands; no robot parts.
      expect(surgeon.eyes).toHaveLength(2);
      expect(surgeon.head.children.length).toBeGreaterThan(0);
      expect(surgeon.armL.children.length).toBeGreaterThan(0);
      expect(surgeon.armR.children.length).toBeGreaterThan(0);
      expect(surgeon.forearmL.children.length).toBeGreaterThan(0);
      expect(surgeon.handL.children.length).toBeGreaterThan(0);
    }
    expect(patient.head.children.length).toBeGreaterThan(0);
    expect(patient.eyes).toHaveLength(2);
    expect(patient.mouth).toBeDefined();
    expect(patient.torso.children.length).toBeGreaterThan(0);
  });

  it("builds the theatre, the patient and one card per word, and keeps rendering", () => {
    scene.showSentence(TOKENS);
    runFrames(90);
    expect(loop.renders).toBe(90);
    expect(internals().tokens).toEqual(TOKENS);
    expect(internals().cards.map((c) => c.text)).toEqual(TOKENS);
    // Every card has landed on the back-wall hologram behind and above the patient.
    for (const card of internals().cards) {
      expect(card.group.visible).toBe(true);
      expect(card.group.position.z).toBeLessThan(-3.5);
      expect(card.group.position.y).toBeGreaterThan(4);
    }
  });

  it("stops scheduling frames once disposed", () => {
    scene.showSentence(TOKENS);
    runFrames(5);
    const before = loop.renders;
    scene.dispose();
    expect(loop.cancels).toBe(1);
    loop.next?.(performance.now() + 16);
    expect(loop.renders).toBe(before);
    expect(container.querySelector("canvas")).toBeNull();
  });
});

describe("SurgeryScene — pointer routing", () => {
  it("routes a tap on a word card to onWordPick with its token index", () => {
    scene.showSentence(TOKENS);
    runFrames(60);
    internals().cards.forEach((card) => {
      onWordPick.mockClear();
      tapAt(card.group.position);
      expect(onWordPick).toHaveBeenCalledWith(card.index);
    });
    expect(onTrayPick).not.toHaveBeenCalled();
  });

  it("never turns a drag or a long press into a pick", () => {
    scene.showSentence(TOKENS);
    runFrames(60);
    const { x, y } = screenPoint(internals().cards[1].group.position);
    pointer("pointerdown", x, y);
    pointer("pointerup", x + 60, y + 20);
    // A press held for a second is a long press, not a tap.
    pointer("pointerdown", x, y);
    const clock = vi.spyOn(performance, "now").mockReturnValue(performance.now() + 1000);
    pointer("pointerup", x, y);
    clock.mockRestore();
    expect(onWordPick).not.toHaveBeenCalled();
  });

  it("routes a tap on an implant to onTrayPick while the tray is open, and prefers it over the cards", () => {
    scene.showSentence(TOKENS);
    scene.showTray(FIXES);
    runFrames(60);
    internals().implants.forEach((implant) => {
      onTrayPick.mockClear();
      tapAt(implant.group.position);
      expect(onTrayPick).toHaveBeenCalledWith(implant.index);
    });
    expect(onWordPick).not.toHaveBeenCalled();
  });

  it("takes no picks once the round is resolved", () => {
    scene.showSentence(TOKENS);
    scene.setSelectedSpan({ start: 1, end: 1 });
    scene.showTray(FIXES);
    runFrames(60);
    const cards = internals().cards;
    const implants = internals().implants;
    scene.resolveRound("wrong", { start: 1, end: 1 }, 0, 0);
    runFrames(10);
    tapAt(cards[0].group.position);
    tapAt(implants[1].group.position);
    expect(onWordPick).not.toHaveBeenCalled();
    expect(onTrayPick).not.toHaveBeenCalled();
  });
});

describe("SurgeryScene — a whole round", () => {
  it("scans, heals and re-flows the sentence on a correct fix", () => {
    scene.showSentence(TOKENS);
    scene.setVitals(0.5);
    runFrames(60);
    scene.setSelectedSpan({ start: 1, end: 1 });
    scene.showTray(FIXES);
    runFrames(60);
    expect(internals().cards[1].state).toBe("selected");

    scene.resolveRound("correct", { start: 1, end: 1 }, 0, 0);
    runFrames(150);
    // "go" was replaced by the chosen implant's label and the cards re-laid out.
    expect(internals().tokens).toEqual(["She", "goes", "to", "school."]);
    expect(internals().cards.map((c) => c.text)).toEqual(["She", "goes", "to", "school."]);
    expect(internals().cards[1].state).toBe("replaced");
    for (const card of internals().cards) expect(card.group.visible).toBe(true);
    scene.setVitals(null);
    runFrames(30);
  });

  it("marks the real error and shatters the wrong implant on a wrong fix", () => {
    scene.showSentence(TOKENS);
    runFrames(60);
    // The player scanned "She" (token 0) but the error is "go" (token 1).
    scene.setSelectedSpan({ start: 0, end: 0 });
    scene.showTray(FIXES);
    runFrames(30);
    scene.resolveRound("wrong", { start: 1, end: 1 }, 1, 0);
    runFrames(90);
    expect(internals().cards[1].state).toBe("error");
    expect(internals().cards[0].state).toBe("idle");
    expect(internals().tokens).toEqual(TOKENS);
  });

  it("flatlines on a timeout even when the tray never opened", () => {
    scene.showSentence(TOKENS);
    runFrames(60);
    scene.resolveRound("timeout", { start: 1, end: 1 }, null, null);
    runFrames(200);
    expect(internals().cards[1].state).toBe("error");
  });

  it("anchors the implant row near the bottom of a wide frame, leaving the height for a zoomed team", () => {
    Object.defineProperty(container, "clientWidth", { configurable: true, get: () => 1200 });
    Object.defineProperty(container, "clientHeight", { configurable: true, get: () => 630 });
    window.dispatchEvent(new Event("resize"));
    scene.showSentence(TOKENS);
    scene.showTray(FIXES);
    runFrames(40);
    const implant = internals().implants[0];
    expect(implant).toBeTruthy();
    // Bottom edge of the first implant card in NDC (y = -1 is the bottom edge).
    const bottom = implant.group.position.clone();
    bottom.y -= 0.625; // IMPLANT_H / 2 at trayScale 1
    bottom.project(internals().camera);
    expect(bottom.y).toBeLessThan(-0.88);
    expect(bottom.y).toBeGreaterThan(-1);
    // The human surgical team is scaled up to use the freed height.
    expect(internals().patient.root.scale.x).toBeGreaterThan(1.6);
  });

  it("lays the sentence out again on resize and keeps the cards readable", () => {
    scene.showSentence(TOKENS);
    runFrames(60);
    const before = internals().cards.map((c) => c.group.position.x);
    // Portrait phone: the container becomes tall and narrow.
    Object.defineProperty(container, "clientWidth", { configurable: true, get: () => 360 });
    Object.defineProperty(container, "clientHeight", { configurable: true, get: () => 480 });
    window.dispatchEvent(new Event("resize"));
    runFrames(90);
    const after = internals().cards.map((c) => c.group.position.x);
    expect(after).not.toEqual(before);
    expect(internals().cards).toHaveLength(4);
  });

  it("starts a new round clean after a resolved one", () => {
    scene.showSentence(TOKENS);
    scene.setSelectedSpan({ start: 1, end: 1 });
    scene.showTray(FIXES);
    runFrames(30);
    scene.resolveRound("correct", { start: 1, end: 1 }, 0, 0);
    runFrames(120);
    scene.showSentence(["They", "has", "left."]);
    runFrames(60);
    expect(internals().tokens).toEqual(["They", "has", "left."]);
    expect(internals().cards.map((c) => c.state)).toEqual(["idle", "idle", "idle"]);
    expect(internals().implants).toHaveLength(0);
    tapAt(internals().cards[1].group.position);
    expect(onWordPick).toHaveBeenCalledWith(1);
  });
});

describe("SurgeryScene — Mastery's critical patient", () => {
  it("raises the alarm: red lamp, pulsing alarm light, dark-red room — and the round still plays", () => {
    const { theatre } = internals();
    expect(theatre.alarmLight.intensity).toBe(0);
    scene.showSentence(TOKENS);
    scene.setCritical(true);
    scene.setVitals(1);
    runFrames(120);
    expect(theatre.alarmLight.intensity).toBeGreaterThan(1);
    expect(theatre.lampLight.color.getHex()).not.toBe(0xff_f1_d6);
    expect(theatre.panelMat.emissive.getHex()).not.toBe(0x38_bd_f8);

    scene.setSelectedSpan({ start: 1, end: 1 });
    scene.showTray(FIXES);
    runFrames(30);
    scene.resolveRound("correct", { start: 1, end: 1 }, 0, 0);
    runFrames(150);
    expect(internals().tokens).toEqual(["She", "goes", "to", "school."]);
    // The alarm is a mode, not a round: it is still up for the next sentence.
    scene.showSentence(["They", "has", "left."]);
    runFrames(30);
    expect(theatre.alarmLight.intensity).toBeGreaterThan(1);
  });

  it("stands down when the mode is switched off", () => {
    const { theatre } = internals();
    scene.setCritical(true);
    runFrames(90);
    const raised = theatre.alarmLight.intensity;
    scene.setCritical(false);
    runFrames(300);
    expect(raised).toBeGreaterThan(1);
    expect(theatre.alarmLight.intensity).toBeLessThan(0.2);
    expect(theatre.lampLight.color.getHex()).toBe(0xff_f1_d6);
  });
});
