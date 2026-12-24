import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import type * as THREE from "three";
import type { BossRig, HeroRig } from "./grammarDuelRigs";

/**
 * Grammar Duel 3D — the real scene class.
 *
 * jsdom has neither WebGL nor a 2D canvas, so `WebGLRenderer` is replaced by a
 * recording stub and every 2D context by a no-op proxy; everything else —
 * geometry, rigs, the frame loop, projectiles, choreography — is the real
 * code. These tests drive a hit / stagger / KO through `resolveRound` and pin
 * the exaggerated facial and bodily reactions the scene puts on screen.
 */

const loop = vi.hoisted(() => ({
  next: null as null | ((time: number) => void),
  renders: 0,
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

import { DuelScene } from "./grammarDuelScene";
import type { BossTier } from "./grammarDuelBoss";

interface ActionLike {
  kind: string;
  t: number;
  power: number;
}

interface SceneInternals {
  scene: THREE.Scene;
  hero: HeroRig;
  boss: BossRig;
  heroAction: ActionLike | null;
  bossAction: ActionLike | null;
}

const internals = (): SceneInternals => scene as unknown as SceneInternals;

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

const WIDTH = 1000;
const HEIGHT = 600;
let container: HTMLDivElement;
let scene: DuelScene;
let simClock = 0;

const runFrames = (n: number): void => {
  for (let i = 0; i < n; i++) {
    simClock += 16;
    const tick = loop.next;
    expect(tick, "the scene stopped scheduling frames").toBeTruthy();
    tick?.(simClock);
  }
};

/** Run `n` frames while `active` is true, tracking min/max of a numeric sample. */
const scanWhile = (
  n: number,
  active: () => boolean,
  sample: () => Record<string, number>,
): { min: Record<string, number>; max: Record<string, number>; sawActive: boolean } => {
  const min: Record<string, number> = {};
  const max: Record<string, number> = {};
  let sawActive = false;
  for (let i = 0; i < n; i++) {
    runFrames(1);
    if (!active()) continue;
    sawActive = true;
    const s = sample();
    for (const key of Object.keys(s)) {
      min[key] = Math.min(min[key] ?? Infinity, s[key]);
      max[key] = Math.max(max[key] ?? -Infinity, s[key]);
    }
  }
  return { min, max, sawActive };
};

beforeEach(() => {
  vi.stubGlobal("requestAnimationFrame", (cb: (time: number) => void) => {
    loop.next = cb;
    return 1;
  });
  vi.stubGlobal("cancelAnimationFrame", () => {});
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockImplementation(() => fakeCtx());
  loop.next = null;
  loop.renders = 0;

  container = document.createElement("div");
  Object.defineProperty(container, "clientWidth", { configurable: true, get: () => WIDTH });
  Object.defineProperty(container, "clientHeight", { configurable: true, get: () => HEIGHT });
  document.body.appendChild(container);
  scene = new DuelScene(container);
  simClock = performance.now();
});

afterEach(() => {
  scene?.dispose();
  container?.remove();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("DuelScene — expressive rigs", () => {
  it("builds a full expressive face for the hero and every boss tier", () => {
    runFrames(5);
    const { hero } = internals();
    expect(hero.face.eyes).toHaveLength(2);
    expect(hero.face.brows).toHaveLength(2);
    expect(hero.face.tongue).toBeTruthy();
    for (const tier of ["easy", "medium", "hard"] as BossTier[]) {
      scene.setBossTier(tier);
      const face = internals().boss.face;
      expect(face.eyes).toHaveLength(2);
      expect(face.pupils).toHaveLength(2);
      expect(face.brows).toHaveLength(2);
      expect(face.mouthMesh).toBeTruthy();
      expect(face.tongue).toBeTruthy();
    }
  });

  it("scares the boss into an angrier face while the charge builds", () => {
    runFrames(5);
    const face = internals().boss.face;
    const idleBrow = face.brows[0].position.y;
    const idleEye = face.eyes[0].scale.y;
    scene.setCharge(1);
    runFrames(60);
    expect(face.brows[0].position.y).toBeLessThan(idleBrow - 0.02);
    expect(face.eyes[0].scale.y).toBeLessThan(idleEye * 0.9);
    expect(face.mouthMesh.scale.y).toBeGreaterThan(face.rest.mouthScale.y * 1.1);
  });
});

describe("DuelScene — hero taking a hit", () => {
  it("flinches with wide eyes, a gaping scream, buckled knees and flailing arms", () => {
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    const { hero } = internals();
    const face = hero.face;
    const restEye = face.rest.eyeScale[0].y;
    const restPupil = face.rest.pupilScale[0].x;
    const restMouth = face.rest.mouthScale.y;
    const restArm = hero.swordArm.rotation.z;

    // Wrong answer → boss counter-attacks, landing ~0.8 s later.
    scene.resolveRound("boss-hit", 0, 1, false);
    const scan = scanWhile(
      140,
      () => internals().heroAction?.kind === "hit",
      () => ({
        eye: face.eyes[0].scale.y,
        pupil: face.pupils[0].scale.x,
        mouth: face.mouthMesh.scale.y / restMouth,
        head: Math.abs(face.head.rotation.z),
        body: Math.abs(hero.body.rotation.z),
        lean: Math.abs(hero.root.rotation.z),
        armSwing: restArm - hero.swordArm.rotation.z,
        cape: Math.abs(hero.cape.rotation.z),
      }),
    );

    expect(scan.sawActive).toBe(true);
    // Wide-eyed shock first, then squeezed-shut pain — both extremes visible.
    expect(scan.max.eye).toBeGreaterThan(restEye * 1.3);
    expect(scan.min.eye).toBeLessThan(restEye * 0.4);
    // Pupils shrink to pinpricks in the shock.
    expect(scan.min.pupil).toBeLessThan(restPupil * 0.5);
    // A huge open-mouthed scream.
    expect(scan.max.mouth).toBeGreaterThan(2);
    // Whole-body over-reaction: head snaps back, knees buckle, arms + cape fly.
    expect(scan.max.head).toBeGreaterThan(0.35);
    expect(scan.max.body).toBeGreaterThan(0.25);
    expect(scan.max.lean).toBeGreaterThan(0.15);
    expect(scan.max.armSwing).toBeGreaterThan(0.6);
    expect(scan.max.cape).toBeGreaterThan(0.6);
    // The flinch ends and the hero returns to its idle pose.
    expect(internals().heroAction).toBeNull();
  });

  it("collapses into a dizzy, tongue-out knockout on a lethal hit", () => {
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    scene.resolveRound("boss-hit", 0, 1, true);
    runFrames(60);
    expect(internals().heroAction?.kind).toBe("ko");
    const { hero } = internals();
    const face = hero.face;
    runFrames(70);
    expect(Math.abs(hero.root.rotation.z)).toBeGreaterThan(1.2);
    expect(face.tongue?.visible).toBe(true);
    // Dazed pupils orbit the eyes as the KO settles.
    const p0 = face.pupils[0].position.clone();
    runFrames(5);
    expect(face.pupils[0].position.distanceTo(p0)).toBeGreaterThan(0.002);
  });
});

describe("DuelScene — boss taking a hit", () => {
  const launchHeroHit = (tier: BossTier) => {
    scene.setBossTier(tier);
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    scene.resolveRound("hero-hit", 0, 0, false);
  };

  it("makes the slime jiggle, bounce, bulge its eyes and scream", () => {
    launchHeroHit("easy");
    const face = internals().boss.face;
    const restMouth = face.rest.mouthScale.y;
    const baseY = internals().boss.root.position.y;
    const scan = scanWhile(
      130,
      () => internals().bossAction?.kind === "hit",
      () => ({
        eye: face.eyes[0].scale.y,
        pupil: face.pupils[0].scale.x,
        mouth: face.mouthMesh.scale.y / restMouth,
        sx: internals().boss.body.scale.x,
        sy: internals().boss.body.scale.y,
        tilt: Math.abs(internals().boss.root.rotation.z),
        hop: internals().boss.root.position.y - baseY,
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.eye).toBeGreaterThan(1.3);
    expect(scan.min.pupil).toBeLessThan(face.rest.pupilScale[0].x * 0.55);
    expect(scan.max.mouth).toBeGreaterThan(1.5);
    // Jelly squash / stretch + a startled hop and wobble.
    expect(scan.max.sx - scan.min.sx).toBeGreaterThan(0.25);
    expect(scan.max.sy - scan.min.sy).toBeGreaterThan(0.15);
    expect(scan.max.tilt).toBeGreaterThan(0.08);
    expect(scan.max.hop).toBeGreaterThan(0.12);
    expect(internals().bossAction).toBeNull();
  });

  it("makes the goblin brute reel, drop its jaw and flail both arms and its club", () => {
    launchHeroHit("medium");
    const boss = internals().boss;
    const face = boss.face;
    const restJaw = face.mouth.rotation.z;
    const restArm = boss.arm!.rotation.z;
    const restOffArm = boss.offArm!.rotation.z;
    const restHead = boss.face.head.rotation.z;
    const scan = scanWhile(
      130,
      () => internals().bossAction?.kind === "hit",
      () => ({
        eye: face.eyes[0].scale.y,
        pupil: face.pupils[0].scale.x,
        jaw: restJaw - face.mouth.rotation.z,
        arm: Math.abs(boss.arm!.rotation.z - restArm),
        offArm: Math.abs(boss.offArm!.rotation.z - restOffArm),
        head: Math.abs(face.head.rotation.z - restHead),
        lean: Math.abs(boss.root.rotation.z),
        squash: Math.abs(boss.body.scale.y - 1),
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.eye).toBeGreaterThan(1.3);
    expect(scan.min.pupil).toBeLessThan(face.rest.pupilScale[0].x * 0.55);
    expect(scan.max.jaw).toBeGreaterThan(0.5);
    expect(scan.max.arm).toBeGreaterThan(0.6);
    expect(scan.max.offArm).toBeGreaterThan(0.9);
    expect(scan.max.head).toBeGreaterThan(0.4);
    expect(scan.max.lean).toBeGreaterThan(0.2);
    expect(scan.max.squash).toBeGreaterThan(0.05);
    expect(internals().bossAction).toBeNull();
  });

  it("makes the dragon whip its neck, flare its wings, lash its tail and gape its maw", () => {
    launchHeroHit("hard");
    const boss = internals().boss;
    const face = boss.face;
    const restJaw = face.mouth.rotation.z;
    const restNeck = boss.neck!.rotation.z;
    const restHead = face.head.rotation.z;
    const scan = scanWhile(
      130,
      () => internals().bossAction?.kind === "hit",
      () => ({
        eye: face.eyes[0].scale.y,
        pupil: face.pupils[0].scale.x,
        jaw: restJaw - face.mouth.rotation.z,
        neck: Math.abs(boss.neck!.rotation.z - restNeck),
        head: Math.abs(face.head.rotation.z - restHead),
        neckRoll: Math.abs(boss.neck!.rotation.x),
        wing: Math.abs(boss.wings[0].rotation.x),
        tail: Math.abs(boss.tail[0].rotation.y),
        lean: Math.abs(boss.root.rotation.z),
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.eye).toBeGreaterThan(1.3);
    expect(scan.min.pupil).toBeLessThan(face.rest.pupilScale[0].x * 0.55);
    expect(scan.max.jaw).toBeGreaterThan(0.6);
    expect(scan.max.neck).toBeGreaterThan(0.35);
    expect(scan.max.head).toBeGreaterThan(0.25);
    expect(scan.max.neckRoll).toBeGreaterThan(0.1);
    expect(scan.max.wing).toBeGreaterThan(1.0);
    expect(scan.max.tail).toBeGreaterThan(0.4);
    expect(scan.max.lean).toBeGreaterThan(0.2);
    expect(internals().bossAction).toBeNull();
  });

  it("makes a boss whose own attack backfires stagger dizzily with orbiting pupils", () => {
    scene.setBossTier("medium");
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    scene.resolveRound("boss-miss", 0, null, false);
    const face = internals().boss.face;
    const scan = scanWhile(
      120,
      () => internals().bossAction?.kind === "stagger",
      () => ({
        tilt: Math.abs(internals().boss.root.rotation.z),
        mouth: face.mouthMesh.scale.y / face.rest.mouthScale.y,
        jaw: face.rest.mouthRotZ - face.mouth.rotation.z,
        pupilMove: face.pupils[0].position.distanceTo(face.rest.pupilPos[0]),
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.tilt).toBeGreaterThan(0.3);
    expect(scan.max.mouth).toBeGreaterThan(2);
    expect(scan.max.jaw).toBeGreaterThan(0.4);
    // Later in the stagger the pupils swim as the boss sees stars.
    expect(scan.max.pupilMove).toBeGreaterThan(0.02);
  });

  it("topples a knocked-out boss with a slack, tongue-out maw and swirling eyes", () => {
    scene.setBossTier("hard");
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    scene.resolveRound("hero-hit", 0, 0, true);
    runFrames(60);
    expect(internals().bossAction?.kind).toBe("ko");
    const boss = internals().boss;
    runFrames(70);
    expect(Math.abs(boss.root.rotation.z)).toBeGreaterThan(1.0);
    expect(boss.face.tongue?.visible).toBe(true);
    const p0 = boss.face.pupils[0].position.clone();
    runFrames(5);
    expect(boss.face.pupils[0].position.distanceTo(p0)).toBeGreaterThan(0.002);
  });
});

describe("DuelScene — victorious gloating", () => {
  it("hero strikes a smug salute with a cocky brow and puffed chest after landing a spell", () => {
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    scene.resolveRound("hero-hit", 0, 0, false);
    const { hero } = internals();
    const face = hero.face;
    const scan = scanWhile(
      200,
      () => internals().heroAction?.kind === "victory",
      () => ({
        browAsym: face.brows[1].position.y - face.brows[0].position.y,
        eye: face.eyes[0].scale.y,
        mouth: face.mouthMesh.scale.y / face.rest.mouthScale.y,
        smirk: face.mouth.rotation.x,
        sword: hero.swordArm.rotation.z,
        head: face.head.rotation.z,
        body: hero.body.rotation.z,
        cape: Math.abs(hero.cape.rotation.z),
      }),
    );
    expect(scan.sawActive).toBe(true);
    // Smugness: cocky one-brow raise, half-lidded eyes, tilted grin.
    expect(scan.max.browAsym).toBeGreaterThan(0.08);
    expect(scan.min.eye).toBeLessThan(face.rest.eyeScale[0].y * 0.92);
    expect(scan.max.mouth).toBeGreaterThan(1.5);
    expect(scan.max.smirk).toBeGreaterThan(0.08);
    // Self-satisfied body language: sword hoisted, chin up, chest out, cape flare.
    expect(scan.max.sword).toBeGreaterThan(2);
    expect(scan.max.head).toBeGreaterThan(0.15);
    expect(scan.max.body).toBeGreaterThan(0.06);
    expect(scan.max.cape).toBeGreaterThan(0.2);
    expect(internals().heroAction).toBeNull();
  });

  it("hero throws both arms up and hops in a Power Move triumph", () => {
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    const { hero } = internals();
    const baseY = hero.root.position.y;
    scene.resolveRound("hero-power", 0, 0, false);
    const face = hero.face;
    const scan = scanWhile(
      260,
      () => internals().heroAction?.kind === "victory",
      () => ({
        browAsym: face.brows[1].position.y - face.brows[0].position.y,
        sword: hero.swordArm.rotation.z,
        shield: hero.shieldArm.rotation.z,
        hop: hero.root.position.y - baseY,
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.browAsym).toBeGreaterThan(0.1);
    expect(scan.max.sword).toBeGreaterThan(2.2);
    expect(scan.max.shield).toBeGreaterThan(1.75);
    expect(scan.max.hop).toBeGreaterThan(0.06);
    expect(internals().heroAction).toBeNull();
  });

  const launchBossVictory = (tier: BossTier, outcome: "boss-hit" | "boss-overtake") => {
    scene.setBossTier(tier);
    scene.showRunes(["A", "B", "C", "D"]);
    runFrames(5);
    scene.resolveRound(outcome, 0, outcome === "boss-hit" ? 1 : null, false);
  };

  it("slime gloats over a hit with a bouncy jelly jiggle and a cocky smirk", () => {
    launchBossVictory("easy", "boss-hit");
    const boss = internals().boss;
    const face = boss.face;
    const baseY = boss.root.position.y;
    const scan = scanWhile(
      240,
      () => internals().bossAction?.kind === "victory",
      () => ({
        browAsym: face.brows[1].position.y - face.brows[0].position.y,
        eye: face.eyes[0].scale.y,
        mouth: face.mouthMesh.scale.y / face.rest.mouthScale.y,
        smirk: face.mouth.rotation.x,
        bounce: boss.root.position.y - baseY,
        sway: Math.abs(boss.root.rotation.z),
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.browAsym).toBeGreaterThan(0.08);
    expect(scan.min.eye).toBeLessThan(face.rest.eyeScale[0].y * 0.92);
    expect(scan.max.mouth).toBeGreaterThan(1.4);
    expect(scan.max.smirk).toBeGreaterThan(0.08);
    expect(scan.max.bounce).toBeGreaterThan(0.06);
    expect(scan.max.sway).toBeGreaterThan(0.04);
    expect(internals().bossAction).toBeNull();
  });

  it("brute gloats with a belly laugh, puffed chest and pumping arms", () => {
    launchBossVictory("medium", "boss-hit");
    const boss = internals().boss;
    const face = boss.face;
    const restArm = boss.arm!.rotation.z;
    const scan = scanWhile(
      240,
      () => internals().bossAction?.kind === "victory",
      () => ({
        browAsym: face.brows[1].position.y - face.brows[0].position.y,
        mouth: face.mouthMesh.scale.y / face.rest.mouthScale.y,
        smirk: face.mouth.rotation.x,
        head: face.head.rotation.z,
        offArm: boss.offArm!.rotation.z,
        club: Math.abs(boss.arm!.rotation.z - restArm),
        chest: boss.body.scale.y,
        lean: boss.root.rotation.z,
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.browAsym).toBeGreaterThan(0.08);
    expect(scan.max.mouth).toBeGreaterThan(1.5);
    expect(scan.max.smirk).toBeGreaterThan(0.08);
    // Head thrown back, chest puffed, off-arm pumping, club bobbing, leaning back smugly.
    expect(scan.max.head).toBeGreaterThan(0.28);
    expect(scan.max.offArm).toBeGreaterThan(1.0);
    expect(scan.max.club).toBeGreaterThan(0.15);
    expect(scan.max.chest).toBeGreaterThan(1.05);
    expect(scan.max.lean).toBeGreaterThan(0.07);
    expect(internals().bossAction).toBeNull();
  });

  it("dragon gloats after overtaking the player: tall neck, chest puff, laughing maw, wings and tail", () => {
    launchBossVictory("hard", "boss-overtake");
    const boss = internals().boss;
    const face = boss.face;
    const scan = scanWhile(
      240,
      () => internals().bossAction?.kind === "victory",
      () => ({
        browAsym: face.brows[1].position.y - face.brows[0].position.y,
        mouth: face.mouthMesh.scale.y / face.rest.mouthScale.y,
        smirk: face.mouth.rotation.x,
        jaw: face.rest.mouthRotZ - face.mouth.rotation.z,
        neck: boss.neck!.rotation.z,
        head: face.head.rotation.z - face.headRest.z,
        wing: Math.abs(boss.wings[0].rotation.x),
        chest: boss.body.scale.y,
        lean: boss.root.rotation.z,
      }),
    );
    expect(scan.sawActive).toBe(true);
    expect(scan.max.browAsym).toBeGreaterThan(0.08);
    expect(scan.max.mouth).toBeGreaterThan(1.4);
    expect(scan.max.smirk).toBeGreaterThan(0.08);
    expect(scan.max.jaw).toBeGreaterThan(0.3);
    // Neck rises tall and proud, head tips back laughing, wings and chest swell.
    expect(scan.max.neck).toBeGreaterThan(-0.4);
    expect(scan.max.head).toBeGreaterThan(0.25);
    expect(scan.max.wing).toBeGreaterThan(0.65);
    expect(scan.max.chest).toBeGreaterThan(1.03);
    expect(scan.max.lean).toBeGreaterThan(0.06);
    expect(internals().bossAction).toBeNull();
  });

  it("cuts a gloating boss short as soon as the next question's charge begins", () => {
    launchBossVictory("medium", "boss-overtake");
    runFrames(90);
    expect(internals().bossAction?.kind).toBe("victory");
    scene.setCharge(0.2);
    expect(internals().bossAction).toBeNull();
  });
});