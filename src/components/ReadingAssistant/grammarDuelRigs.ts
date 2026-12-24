/**
 * Grammar Duel 3D — procedural character rigs (no Three.js scene state).
 *
 * Every model is built from primitives facing local +x with its feet on
 * y = 0, so the hero and the boss only differ by where the scene places them
 * and how it turns them toward the camera. Materials are registered on the
 * rig (`Rig` in grammar3dShared) so the scene can flash them white on a hit;
 * named parts (sword arm, club arm, neck, jaw, wings, tail) and the shared
 * `FaceRig` (eyes, pupils, brows, mouth) are the joints the scene animates.
 */
import * as THREE from "three";
import { clamp01, Rig, type ActorRig } from "./grammar3dShared";
import type { BossTier } from "./grammarDuelBoss";

const lerp = THREE.MathUtils.lerp;

/** Resting transforms a face is driven relative to (captured at build time). */
export interface FaceRest {
  eyeScale: THREE.Vector3[];
  pupilScale: THREE.Vector3[];
  pupilPos: THREE.Vector3[];
  /** How far pupils orbit the eye centre when dazed. */
  pupilOrbit: number;
  browPos: THREE.Vector3[];
  browRot: THREE.Euler[];
  /** Slanted brows tilt around the forward axis; dragon ridges tilt around z. */
  browStyle: "slant" | "ridge";
  mouthPos: THREE.Vector3;
  mouthRotZ: number;
  mouthScale: THREE.Vector3;
  mouthOpenScale: THREE.Vector3;
  /** How far (radians) the jaw drops at full mouth-open. */
  jawDrop: number;
  tonguePos: THREE.Vector3;
  tongueScale: THREE.Vector3;
}

/**
 * Shared expressive face handles. Every actor — hero, slime, brute and
 * dragon — exposes the same controls so `poseFace` can drive one exaggerated
 * vocabulary: wide-eyed shock, a squeezed-shut flinch, pinprick pupils,
 * flying eyebrows, gaping mouths and dazed orbiting pupils.
 */
export interface FaceRig {
  /** Head / face joint: snaps back and shakes on impact. */
  head: THREE.Group;
  /** Resting head rotation (the dragon's head is counter-tilted in its neck). */
  headRest: THREE.Euler;
  eyes: THREE.Group[];
  pupils: THREE.Mesh[];
  brows: THREE.Group[];
  /** Mouth pivot: rotated for a dropped jaw (dragon / brute) and quivered. */
  mouth: THREE.Group;
  /** Dark mouth opening stretched vertically as the mouth opens. */
  mouthMesh: THREE.Mesh;
  /** Optional tongue that lolls out when the mouth is wide open. */
  tongue?: THREE.Mesh;
  rest: FaceRest;
}

/** Expression amounts fed per frame; every value is 0..1. */
export interface FaceExpression {
  /** Wide-eyed shock: eyes bulge, pupils shrink, brows shoot up. */
  shock?: number;
  /** Angry / determined: brows knit down, eyes narrow. */
  anger?: number;
  /** Squeeze the eyes shut in pain; the mouth quivers. */
  pain?: number;
  /** Mouth gape 0..1 (scream, gasp, slack jaw). */
  mouth?: number;
  /** Dazed: pupils orbit and brows droop. */
  dizzy?: number;
  /** Self-satisfied victory: half-lidded eyes, one cocky brow, tilted grin. */
  smug?: number;
  /** Eyelid closure 0..1 for idle blinks. */
  blink?: number;
  /** Scene clock (seconds), drives pupil orbits and trembles. */
  time: number;
}

/** Applies a cartoon expression on top of each rig's resting face. */
export function poseFace(face: FaceRig, x: FaceExpression): void {
  const shock = clamp01(x.shock ?? 0);
  const anger = clamp01(x.anger ?? 0);
  const pain = clamp01(x.pain ?? 0);
  const mouth = clamp01(x.mouth ?? 0);
  const dizzy = clamp01(x.dizzy ?? 0);
  const smug = clamp01(x.smug ?? 0);
  const blink = clamp01(x.blink ?? 0);
  const t = x.time;
  const r = face.rest;

  // Eyes: shock bulges them wide; pain / blinks squeeze them shut; anger narrows.
  // A smug winner half-lids them and puffs up slightly.
  const bulged = 1 + shock * 0.65 + dizzy * 0.08 + pain * 0.05 + smug * 0.04;
  const lid = Math.max(
    0.07,
    1 - pain * 0.84 - blink * 0.9 - anger * 0.2 - smug * 0.24 + shock * 0.12,
  );
  face.eyes.forEach((eye, i) => {
    const s = r.eyeScale[i];
    eye.scale.set(s.x * (1 + (bulged - 1) * 0.7), s.y * bulged * lid, s.z * bulged);
  });

  // Pupils: shrink to pinpricks in shock, orbit the eye when dazed.
  const pupilScale = Math.max(0.18, 1 - shock * 0.74 - pain * 0.4 - anger * 0.12 - smug * 0.05);
  face.pupils.forEach((p, i) => {
    const ps = r.pupilScale[i];
    p.scale.set(ps.x * pupilScale, ps.y * pupilScale, ps.z * pupilScale);
    const pp = r.pupilPos[i];
    if (dizzy > 0.001) {
      const a = t * 11 + i * Math.PI;
      p.position.set(
        pp.x + Math.sin(t * 7 + i) * 0.15 * r.pupilOrbit * dizzy,
        pp.y + Math.sin(a) * r.pupilOrbit * dizzy,
        pp.z + Math.cos(a) * r.pupilOrbit * dizzy,
      );
    } else {
      p.position.copy(pp);
    }
  });

  // Brows: shock / pain shoot them up and apart; anger knits them down;
  // smugness lifts one brow while the other presses down.
  face.brows.forEach((b, i) => {
    const bp = r.browPos[i];
    const br = r.browRot[i];
    const side = bp.z >= 0 ? 1 : -1;
    const cocky = i === 1 ? smug * 0.13 : -smug * 0.05;
    const lift = shock * 0.17 + pain * 0.06 - anger * 0.07 + dizzy * 0.025 + cocky;
    const quiver = pain * Math.sin(t * 38 + i) * 0.012 + dizzy * Math.sin(t * 9 + i * 1.7) * 0.02;
    b.position.set(bp.x, bp.y + lift + quiver, bp.z + side * shock * 0.06);
    if (r.browStyle === "slant") {
      const tilt = side * (shock * 0.46 + pain * 0.36 + dizzy * 0.12 - anger * 0.36);
      b.rotation.set(br.x + tilt + pain * Math.sin(t * 36 + i) * 0.035, br.y, br.z);
    } else {
      b.rotation.set(
        br.x + pain * Math.sin(t * 36 + i) * 0.04,
        br.y,
        br.z + shock * 0.34 + pain * 0.22 - anger * 0.28 + dizzy * Math.sin(t * 8 + i) * 0.06,
      );
    }
  });

  // Mouth: stretch the dark opening vertically, drop the jaw, let it quiver.
  // Smugness widens it into a lopsided grin.
  const quiver = pain * Math.sin(t * 34) * 0.05 + dizzy * Math.sin(t * 12) * 0.02;
  face.mouth.position.copy(r.mouthPos);
  face.mouth.rotation.set(smug * 0.18, 0, r.mouthRotZ - mouth * r.jawDrop);
  const ms = r.mouthScale;
  const os = r.mouthOpenScale;
  face.mouthMesh.scale.set(
    ms.x * lerp(1, os.x, mouth) * (1 + smug * 0.1),
    ms.y * lerp(1, os.y, mouth) * (1 + quiver) * (1 + smug * 0.22),
    ms.z * lerp(1, os.z, mouth) * (1 + smug * 0.22),
  );

  // Tongue: hidden while the mouth is closed, lolls out and flutters when open.
  // A self-satisfied grin keeps it tucked in (unless the mouth is wide open).
  if (face.tongue) {
    const loll = Math.max(0, mouth - 0.22) / 0.78;
    const grinTucked = smug > 0.35 && mouth < 0.6 && dizzy < 0.2 && pain < 0.2;
    face.tongue.visible = loll > 0.05 && !grinTucked;
    if (face.tongue.visible) {
      const ts = r.tongueScale;
      const droop = dizzy * 0.6 + pain * 0.25;
      face.tongue.position.set(
        r.tonguePos.x + droop * 0.08,
        r.tonguePos.y - droop * 0.07 - loll * 0.02,
        r.tonguePos.z,
      );
      face.tongue.scale.set(
        ts.x * (0.7 + 0.3 * loll),
        ts.y * (0.75 + 0.35 * loll),
        ts.z * (0.65 + 0.35 * loll),
      );
      face.tongue.rotation.x = Math.sin(t * (14 + droop * 12)) * (0.12 + droop * 0.25);
    }
  }
}

export interface HeroRig extends ActorRig {
  /** Upper-body pivot at the hips — bends and buckles while the boots stay planted. */
  body: THREE.Group;
  head: THREE.Group;
  face: FaceRig;
  swordArm: THREE.Group;
  shieldArm: THREE.Group;
  cape: THREE.Group;
  sword: THREE.Group;
}

export interface BossRig extends ActorRig {
  /** Squashes / breathes. */
  body: THREE.Group;
  neck?: THREE.Group;
  jaw?: THREE.Group;
  /** Weapon arm (brute) — the one that smashes. */
  arm?: THREE.Group;
  offArm?: THREE.Group;
  wings: THREE.Group[];
  tail: THREE.Group[];
  /** Eyes: always emissive, glow harder while charging. */
  eyeMats: THREE.MeshStandardMaterial[];
  face: FaceRig;
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sphere = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);

/** A runtime-only dark material for pupils / mouth interiors (never flashes white). */
const inkMat = (color = 0x0b0d16) =>
  new THREE.MeshStandardMaterial({ color, roughness: 0.5 });

// ── Hero ─────────────────────────────────────────────────────────────────────

/** A blue-clad adventurer ~3.2 units tall: sword in the camera-side hand, shield in the other. */
export function buildHero(): HeroRig {
  const r = new Rig();
  const skin = r.mat(0xf3c9a6, { roughness: 0.85 });
  const tunic = r.mat(0x2563eb, { emissive: 0x1e3a8a, emissiveIntensity: 0.35, roughness: 0.8 });
  const dark = r.mat(0x1e293b, { roughness: 0.9 });
  const steel = r.mat(0xc7d2e0, { metalness: 0.85, roughness: 0.3 });
  const gold = r.mat(0xfbbf24, { metalness: 0.7, roughness: 0.35 });
  const blade = r.mat(0xe2e8f0, { metalness: 0.9, roughness: 0.2, emissive: 0x38bdf8, emissiveIntensity: 0.7 });
  const red = r.mat(0xdc2626, { roughness: 0.7 });
  const cape = r.mat(0x1e40af, { roughness: 0.9, side: THREE.DoubleSide });
  const eyeWhite = r.mat(0xf8fafc, { roughness: 0.3 });
  const browMat = r.mat(0x3b2a1e, { roughness: 0.85 });
  const tongueMat = r.mat(0xfb7185, { roughness: 0.6 });
  const pupilMat = inkMat(0x0f172a);
  const mouthMat = inkMat(0x3a0d12);

  // Legs stay planted on the root — the torso and head articulate above them.
  for (const z of [-0.2, 0.2]) {
    r.add(new THREE.Mesh(box(0.52, 0.22, 0.3), dark), r.root, 0.06, 0.11, z);
    r.add(new THREE.Mesh(box(0.34, 0.82, 0.34), dark), r.root, 0, 0.62, z);
  }

  // Upper-body pivot at the hips.
  const body = r.add(new THREE.Group(), r.root, 0, 1.1, 0);
  // Torso, belt, emblem
  r.add(new THREE.Mesh(box(0.62, 1.02, 0.96), tunic), body, 0, 0.42, 0);
  r.add(new THREE.Mesh(box(0.66, 0.14, 1.0), dark), body, 0, 0, 0);
  r.add(new THREE.Mesh(box(0.06, 0.1, 0.16), gold), body, 0.34, 0, 0);
  r.add(new THREE.Mesh(sphere(0.09, 10, 8), gold), body, 0.32, 0.64, 0);
  for (const z of [-0.52, 0.52]) r.add(new THREE.Mesh(sphere(0.23, 12, 8), steel), body, 0, 0.93, z);
  // Neck
  r.add(new THREE.Mesh(cyl(0.12, 0.13, 0.16, 8), skin), body, 0, 0.98, 0);

  // Head pivot at the neck.
  const head = r.add(new THREE.Group(), body, 0, 1.02, 0);
  r.add(new THREE.Mesh(sphere(0.32, 16, 12), skin), head, 0, 0.31, 0);
  r.add(
    new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), steel),
    head,
    0,
    0.33,
    0,
  );
  const plume = r.add(new THREE.Mesh(cone(0.1, 0.52), red), head, -0.06, 0.86, 0);
  plume.rotation.z = 0.25;

  // Eyes — white sclera + dark pupils in scalable groups for wide-eyed shock.
  const eyes: THREE.Group[] = [];
  const pupils: THREE.Mesh[] = [];
  for (const z of [-0.12, 0.12]) {
    const g = r.add(new THREE.Group(), head, 0.262, 0.35, z);
    const sclera = r.add(new THREE.Mesh(sphere(0.085, 12, 10), eyeWhite), g, 0, 0, 0);
    sclera.scale.set(0.62, 1, 0.85);
    const pupil = new THREE.Mesh(sphere(0.045, 10, 8), pupilMat);
    pupil.position.set(0.05, 0, 0);
    g.add(pupil);
    eyes.push(g);
    pupils.push(pupil);
  }

  // Brows — slanted in a determined resting scowl.
  const brows: THREE.Group[] = [];
  for (const z of [-0.12, 0.12]) {
    const side = z > 0 ? 1 : -1;
    const g = r.add(new THREE.Group(), head, 0.295, 0.47, z);
    g.rotation.x = side * -0.16;
    r.add(new THREE.Mesh(box(0.06, 0.05, 0.16), browMat), g, 0, 0, 0);
    brows.push(g);
  }

  // Mouth — a wide dark oval that gapes into a scream.
  const mouth = r.add(new THREE.Group(), head, 0.28, 0.14, 0);
  const mouthMesh = r.add(new THREE.Mesh(sphere(0.5, 12, 8), mouthMat), mouth, 0, 0, 0);
  mouthMesh.scale.set(0.075, 0.05, 0.3);
  const tongue = r.add(new THREE.Mesh(sphere(0.5, 10, 6), tongueMat), mouth, 0.045, -0.035, 0);
  tongue.scale.set(0.11, 0.045, 0.16);
  tongue.visible = false;

  const face: FaceRig = {
    head,
    headRest: new THREE.Euler(0, 0, 0),
    eyes,
    pupils,
    brows,
    mouth,
    mouthMesh,
    tongue,
    rest: {
      eyeScale: eyes.map(() => new THREE.Vector3(1, 1, 1)),
      pupilScale: pupils.map(() => new THREE.Vector3(1, 1, 1)),
      pupilPos: pupils.map((p) => p.position.clone()),
      pupilOrbit: 0.032,
      browPos: brows.map((b) => b.position.clone()),
      browRot: brows.map((b) => b.rotation.clone()),
      browStyle: "slant",
      mouthPos: mouth.position.clone(),
      mouthRotZ: 0,
      mouthScale: mouthMesh.scale.clone(),
      mouthOpenScale: new THREE.Vector3(1.25, 4.2, 0.9),
      jawDrop: 0,
      tonguePos: tongue.position.clone(),
      tongueScale: tongue.scale.clone(),
    },
  };

  // Arms — pivots at the shoulders so the scene can swing them.
  const arm = (parent: Rig, z: number) => {
    const pivot = parent.add(new THREE.Group(), body, 0, 0.9, z);
    parent.add(new THREE.Mesh(cyl(0.125, 0.11, 0.78), tunic), pivot, 0, -0.39, 0);
    parent.add(new THREE.Mesh(sphere(0.13, 10, 8), skin), pivot, 0, -0.8, 0);
    return pivot;
  };
  const swordArm = arm(r, 0.52);
  const sword = new THREE.Group();
  sword.rotation.z = 0.8;
  swordArm.add(sword);
  r.add(new THREE.Mesh(cyl(0.045, 0.05, 0.26, 8), dark), sword, 0, -0.13, 0);
  r.add(new THREE.Mesh(box(0.1, 0.06, 0.3), gold), sword, 0, -0.28, 0);
  r.add(new THREE.Mesh(box(0.05, 1.2, 0.2), blade), sword, 0, -0.9, 0);
  const tip = r.add(new THREE.Mesh(cone(0.1, 0.2, 4), blade), sword, 0, -1.58, 0);
  tip.rotation.x = Math.PI;
  tip.rotation.y = Math.PI / 4;

  const shieldArm = arm(r, -0.52);
  const shield = new THREE.Group();
  shieldArm.add(shield);
  const facePlate = r.add(new THREE.Mesh(cyl(0.5, 0.5, 0.07, 20), tunic), shield, 0, -0.6, -0.08);
  facePlate.rotation.z = Math.PI / 2;
  const rim = r.add(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 28), steel), shield, 0, -0.6, -0.08);
  rim.rotation.y = Math.PI / 2;
  r.add(new THREE.Mesh(sphere(0.13, 10, 8), gold), shield, 0.07, -0.6, -0.08);

  // Cape — pivots at the shoulders so it can swing.
  const capePivot = r.add(new THREE.Group(), body, -0.31, 0.88, 0);
  r.add(new THREE.Mesh(box(0.05, 1.55, 0.9), cape), capePivot, 0, -0.78, 0);

  return {
    root: r.root,
    mats: r.mats,
    baseEmissive: r.baseEmissive,
    baseIntensity: r.baseIntensity,
    body,
    head,
    face,
    swordArm,
    shieldArm,
    cape: capePivot,
    sword,
  };
}

// ── Bosses ───────────────────────────────────────────────────────────────────

interface BossParts {
  body: THREE.Group;
  neck?: THREE.Group;
  jaw?: THREE.Group;
  arm?: THREE.Group;
  offArm?: THREE.Group;
  wings: THREE.Group[];
  tail: THREE.Group[];
  eyes: THREE.MeshStandardMaterial[];
  face: FaceRig;
}

function buildSlime(r: Rig): BossParts {
  const bodyMat = r.mat(0x4ade80, { emissive: 0x15803d, emissiveIntensity: 0.55, roughness: 0.3, flatShading: true });
  const body = r.add(new THREE.Group());
  const blob = r.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 2), bodyMat), body, 0, 1.22, 0);
  blob.scale.set(1.25, 0.95, 1.15);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 });
  r.add(new THREE.Mesh(sphere(0.3, 10, 8), shine), body, 0.62, 2.02, 0.95);
  const dark = r.mat(0x14532d, { roughness: 0.5 });
  const eyeWhite = r.mat(0xf8fafc, { roughness: 0.4 });
  const browMat = r.mat(0x166534, { roughness: 0.6 });
  const tongueMat = r.mat(0xfb7185, { roughness: 0.6 });
  const pupilMat = inkMat(0x0b2a18);

  // Eyes — white sclera + dark pupils sitting proud of the blob's surface.
  const eyes: THREE.Group[] = [];
  const pupils: THREE.Mesh[] = [];
  for (const z of [-0.44, 0.44]) {
    const g = r.add(new THREE.Group(), body, 1.38, 1.72, z);
    r.add(new THREE.Mesh(sphere(0.26, 12, 10), eyeWhite), g, 0, 0, 0);
    const pupil = new THREE.Mesh(sphere(0.12, 10, 8), pupilMat);
    pupil.position.set(0.2, 0.02, 0);
    g.add(pupil);
    eyes.push(g);
    pupils.push(pupil);
  }

  // Brows — hovering dark-green bars above each eye.
  const brows: THREE.Group[] = [];
  for (const z of [-0.44, 0.44]) {
    const side = z > 0 ? 1 : -1;
    const g = r.add(new THREE.Group(), body, 1.4, 2.02, z);
    g.rotation.x = side * -0.12;
    r.add(new THREE.Mesh(box(0.12, 0.09, 0.38), browMat), g, 0, 0, 0);
    brows.push(g);
  }

  // Mouth — the dark smile-bowl, now on a pivot so it can gape into a scream.
  const mouth = r.add(new THREE.Group(), body, 1.56, 1.0, 0);
  const mouthMesh = r.add(new THREE.Mesh(sphere(0.5, 12, 8), dark), mouth, 0, 0, 0);
  mouthMesh.scale.set(0.22, 0.36, 1.0);
  const tongue = r.add(new THREE.Mesh(sphere(0.5, 10, 6), tongueMat), mouth, 0.06, -0.1, 0);
  tongue.scale.set(0.14, 0.24, 0.46);
  tongue.visible = false;

  const face: FaceRig = {
    head: body,
    headRest: new THREE.Euler(0, 0, 0),
    eyes,
    pupils,
    brows,
    mouth,
    mouthMesh,
    tongue,
    rest: {
      eyeScale: eyes.map(() => new THREE.Vector3(1, 1, 1)),
      pupilScale: pupils.map(() => new THREE.Vector3(1, 1, 1)),
      pupilPos: pupils.map((p) => p.position.clone()),
      pupilOrbit: 0.13,
      browPos: brows.map((b) => b.position.clone()),
      browRot: brows.map((b) => b.rotation.clone()),
      browStyle: "slant",
      mouthPos: mouth.position.clone(),
      mouthRotZ: 0,
      mouthScale: mouthMesh.scale.clone(),
      mouthOpenScale: new THREE.Vector3(1.35, 2.2, 0.55),
      jawDrop: 0,
      tonguePos: tongue.position.clone(),
      tongueScale: tongue.scale.clone(),
    },
  };

  // Drips around the base
  const drip = r.mat(0x22c55e, { emissive: 0x15803d, emissiveIntensity: 0.4, roughness: 0.35 });
  const drips: [number, number, number, number][] = [
    [1.35, 0.13, 0.85, 0.34],
    [-1.1, 0.1, -0.95, 0.26],
    [0.4, 0.08, -1.35, 0.2],
    [-1.45, 0.07, 0.9, 0.16],
  ];
  for (const [x, y, z, s] of drips) r.add(new THREE.Mesh(sphere(s, 10, 8), drip), body, x, y, z);
  return { body, wings: [], tail: [], eyes: [], face };
}

function buildBrute(r: Rig): BossParts {
  const hide = r.mat(0x65a30d, { emissive: 0x365314, emissiveIntensity: 0.35, roughness: 0.8 });
  const belly = r.mat(0xa3e635, { roughness: 0.85 });
  const leather = r.mat(0x4a2c17, { roughness: 0.95 });
  const wood = r.mat(0x78350f, { roughness: 0.9 });
  const iron = r.mat(0x52525b, { metalness: 0.8, roughness: 0.4 });
  const bone = r.mat(0xf5f0e1, { roughness: 0.6 });
  const dark = r.mat(0x1a1a1a, { roughness: 0.6 });
  const tongueMat = r.mat(0xfb7185, { roughness: 0.6 });
  const mouthMat = inkMat(0x3a0d12);
  const pupilMat = inkMat(0x0a0a0a);
  const eyeMats = [r.eyeMat(0xfde047, 1.8), r.eyeMat(0xfde047, 1.8)];

  const body = r.add(new THREE.Group());
  for (const z of [-0.46, 0.46]) {
    r.add(new THREE.Mesh(box(0.6, 0.22, 0.44), leather), body, 0.1, 0.11, z);
    r.add(new THREE.Mesh(cyl(0.28, 0.32, 0.8, 8), hide), body, 0, 0.45, z);
  }
  r.add(new THREE.Mesh(box(1.25, 1.55, 1.95), hide), body, 0, 1.95, 0);
  const gut = r.add(new THREE.Mesh(sphere(1, 14, 10), belly), body, 0.35, 1.85, 0);
  gut.scale.set(0.5, 0.75, 0.95);
  for (const a of [0.6, -0.6]) {
    const strap = r.add(new THREE.Mesh(box(1.3, 0.16, 0.3), leather), body, 0, 2.2, 0);
    strap.rotation.x = a;
  }
  for (const z of [-1.05, 1.05]) {
    r.add(new THREE.Mesh(sphere(0.4, 12, 10), hide), body, 0, 2.75, z);
    const spike = r.add(new THREE.Mesh(cone(0.16, 0.42, 6), bone), body, 0, 3.12, z);
    spike.rotation.x = z > 0 ? -0.5 : 0.5;
  }

  // Head pivot at the neck (everything below is relative to world y 2.78).
  const head = r.add(new THREE.Group(), body, 0, 2.78, 0);
  r.add(new THREE.Mesh(box(0.95, 0.9, 1.15), hide), head, 0, 0.57, 0);
  for (const z of [-0.9, 0.9]) {
    const ear = r.add(new THREE.Mesh(cone(0.2, 0.75, 5), hide), head, -0.05, 0.62, z);
    ear.rotation.x = z > 0 ? Math.PI / 2 : -Math.PI / 2;
  }

  // Eyes — yellow emissive sclera + dark pupils inside scalable groups.
  const eyes: THREE.Group[] = [];
  const pupils: THREE.Mesh[] = [];
  eyeMats.forEach((m, i) => {
    const z = i === 0 ? -0.32 : 0.32;
    const g = r.add(new THREE.Group(), head, 0.44, 0.67, z);
    r.add(new THREE.Mesh(sphere(0.16, 10, 8), m), g, 0, 0, 0);
    const pupil = new THREE.Mesh(sphere(0.07, 8, 6), pupilMat);
    pupil.position.set(0.13, 0, 0);
    g.add(pupil);
    eyes.push(g);
    pupils.push(pupil);
  });

  // Heavy leather brows — rotated for rage or wide-eyed shock.
  const brows: THREE.Group[] = [];
  for (const z of [-0.32, 0.32]) {
    const side = z > 0 ? 1 : -1;
    const g = r.add(new THREE.Group(), head, 0.46, 0.82, z);
    g.rotation.x = side * -0.35;
    r.add(new THREE.Mesh(box(0.12, 0.1, 0.42), leather), g, 0, 0, 0);
    brows.push(g);
  }

  // Heavy upper lip / snout.
  r.add(new THREE.Mesh(box(0.12, 0.14, 0.68), dark), head, 0.46, 0.31, 0);

  // Mouth interior (dark cavity) revealed when the jaw drops.
  const mouthMesh = r.add(new THREE.Mesh(box(0.11, 0.36, 0.66), mouthMat), head, 0.44, 0.13, 0);
  mouthMesh.scale.set(1, 0.24, 0.95);

  // Jaw pivot — drops open for a gaping scream, tusks and tongue riding it.
  const jaw = r.add(new THREE.Group(), head, 0, 0.18, 0);
  r.add(new THREE.Mesh(box(0.55, 0.16, 0.95), hide), jaw, 0.27, -0.14, 0);
  for (const z of [-0.3, 0.3]) {
    r.add(new THREE.Mesh(cone(0.09, 0.32, 6), bone), jaw, 0.5, 0.02, z);
  }
  const tongue = r.add(new THREE.Mesh(sphere(0.5, 10, 6), tongueMat), jaw, 0.4, -0.02, 0);
  tongue.scale.set(0.42, 0.12, 0.58);
  tongue.visible = false;

  const face: FaceRig = {
    head,
    headRest: new THREE.Euler(0, 0, 0),
    eyes,
    pupils,
    brows,
    mouth: jaw,
    mouthMesh,
    tongue,
    rest: {
      eyeScale: eyes.map(() => new THREE.Vector3(1, 1, 1)),
      pupilScale: pupils.map(() => new THREE.Vector3(1, 1, 1)),
      pupilPos: pupils.map((p) => p.position.clone()),
      pupilOrbit: 0.08,
      browPos: brows.map((b) => b.position.clone()),
      browRot: brows.map((b) => b.rotation.clone()),
      browStyle: "slant",
      mouthPos: jaw.position.clone(),
      mouthRotZ: 0,
      mouthScale: mouthMesh.scale.clone(),
      mouthOpenScale: new THREE.Vector3(1.15, 5.5, 0.95),
      jawDrop: 0.72,
      tonguePos: tongue.position.clone(),
      tongueScale: tongue.scale.clone(),
    },
  };

  // Arms: the club arm is on the camera side (local −z for a boss).
  const arm = (z: number) => {
    const pivot = r.add(new THREE.Group(), body, 0, 2.6, z);
    r.add(new THREE.Mesh(cyl(0.3, 0.34, 1.1, 8), hide), pivot, 0, -0.55, 0);
    r.add(new THREE.Mesh(sphere(0.45, 12, 10), hide), pivot, 0, -1.15, 0);
    return pivot;
  };
  const offArm = arm(1.25);
  const weapon = arm(-1.25);
  const club = new THREE.Group();
  weapon.add(club);
  r.add(new THREE.Mesh(cyl(0.09, 0.11, 1.6, 8), wood), club, 0, -0.6, 0);
  r.add(new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), iron), club, 0, -1.5, 0);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const s = r.add(new THREE.Mesh(cone(0.09, 0.3, 5), iron), club, Math.cos(a) * 0.42, -1.5, Math.sin(a) * 0.42);
    s.rotation.z = -Math.cos(a) * (Math.PI / 2);
    s.rotation.x = Math.sin(a) * (Math.PI / 2);
  }
  return { body, arm: weapon, offArm, wings: [], tail: [], eyes: eyeMats, face };
}

function buildDragon(r: Rig): BossParts {
  const scale = r.mat(0xb91c1c, { emissive: 0x7f1d1d, emissiveIntensity: 0.45, roughness: 0.55, flatShading: true });
  const plate = r.mat(0xfb923c, { emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.6, flatShading: true });
  const membrane = r.mat(0x7f1d1d, { emissive: 0x450a0a, emissiveIntensity: 0.4, roughness: 0.8, side: THREE.DoubleSide });
  const horn = r.mat(0xfde68a, { roughness: 0.5 });
  const dark = r.mat(0x1c1917, { roughness: 0.6 });
  const tongueMat = r.mat(0xfb7185, { roughness: 0.6 });
  const mouthMat = inkMat(0x3f0d0d);
  const pupilMat = inkMat(0x0a0a0a);
  const eyeMats = [r.eyeMat(0xfbbf24, 2.2), r.eyeMat(0xfbbf24, 2.2)];

  const body = r.add(new THREE.Group());
  const torso = r.add(new THREE.Mesh(sphere(1.15, 20, 14), scale), body, -0.1, 2.0, 0);
  torso.scale.set(1.5, 1.05, 1.0);
  const bellySpots: [number, number, number][] = [
    [1.0, 1.35, 0],
    [0.55, 1.2, 0],
    [0.05, 1.15, 0],
  ];
  for (const [x, y, z] of bellySpots) {
    const p = r.add(new THREE.Mesh(sphere(1, 12, 8), plate), body, x, y, z);
    p.scale.set(0.5, 0.18, 0.75);
  }
  for (let i = 0; i < 5; i++) {
    r.add(new THREE.Mesh(cone(0.16, 0.5, 5), horn), body, -1.5 + i * 0.58, 3.08 - Math.abs(i - 2) * 0.05, 0);
  }
  // Legs
  for (const [x, z] of [
    [0.75, 0.75],
    [0.75, -0.75],
    [-0.95, 0.72],
    [-0.95, -0.72],
  ]) {
    r.add(new THREE.Mesh(cyl(0.26, 0.3, 1.0, 8), scale), body, x, 0.5, z);
    r.add(new THREE.Mesh(box(0.62, 0.2, 0.5), scale), body, x + 0.1, 0.1, z);
  }
  // Neck + head
  const neck = r.add(new THREE.Group(), body, 1.25, 2.65, 0);
  neck.rotation.z = -0.7;
  r.add(new THREE.Mesh(cyl(0.36, 0.6, 1.8), scale), neck, 0, 0.9, 0);
  const head = r.add(new THREE.Group(), neck, 0, 1.8, 0);
  head.rotation.z = 0.7;
  r.add(new THREE.Mesh(box(1.1, 0.75, 0.95), scale), head, 0.25, 0.1, 0);
  r.add(new THREE.Mesh(box(1.0, 0.5, 0.7), scale), head, 1.1, -0.02, 0);
  for (const z of [-0.18, 0.18]) r.add(new THREE.Mesh(sphere(0.06, 6, 5), dark), head, 1.58, 0.12, z);

  // Eyes — glowing amber orbs with slit pupils, on scalable groups.
  const eyes: THREE.Group[] = [];
  const pupils: THREE.Mesh[] = [];
  for (const z of [-0.42, 0.42]) {
    const g = r.add(new THREE.Group(), head, 0.55, 0.32, z);
    r.add(new THREE.Mesh(sphere(0.15, 10, 8), eyeMats[z < 0 ? 0 : 1]), g, 0, 0, 0);
    const pupil = new THREE.Mesh(sphere(0.055, 8, 6), pupilMat);
    pupil.position.set(0.12, 0, 0);
    pupil.scale.set(1, 1.25, 0.45);
    g.add(pupil);
    eyes.push(g);
    pupils.push(pupil);
  }

  // Brows — heavy plate ridges that flare up on shock and slope on rage.
  const brows: THREE.Group[] = [];
  for (const z of [-0.42, 0.42]) {
    const g = r.add(new THREE.Group(), head, 0.58, 0.48, z);
    g.rotation.z = -0.25;
    r.add(new THREE.Mesh(box(0.42, 0.11, 0.22), plate), g, 0, 0, 0);
    brows.push(g);
  }
  for (const z of [-0.42, 0.42]) {
    const h = r.add(new THREE.Mesh(cone(0.13, 0.8, 6), horn), head, -0.2, 0.5, z);
    h.rotation.z = 1.0;
  }
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.16, 4), horn), head, 0.85 + i * 0.2, -0.3, 0.24);
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.16, 4), horn), head, 0.85 + i * 0.2, -0.3, -0.24);

  // Dark maw interior behind the jaw.
  const mouthMesh = r.add(new THREE.Mesh(box(0.9, 0.26, 0.64), mouthMat), head, 0.5, -0.22, 0);

  const jaw = r.add(new THREE.Group(), head, 0.15, -0.28, 0);
  r.add(new THREE.Mesh(box(1.35, 0.2, 0.7), scale), jaw, 0.6, -0.1, 0);
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.18, 4), horn), jaw, 0.95 + i * 0.18, 0.06, 0.2);
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.18, 4), horn), jaw, 0.95 + i * 0.18, 0.06, -0.2);
  const tongue = r.add(new THREE.Mesh(sphere(0.5, 10, 6), tongueMat), jaw, 0.65, 0.02, 0);
  tongue.scale.set(0.7, 0.12, 0.55);
  tongue.visible = false;

  const face: FaceRig = {
    head,
    headRest: new THREE.Euler(0, 0, 0.7),
    eyes,
    pupils,
    brows,
    mouth: jaw,
    mouthMesh,
    tongue,
    rest: {
      eyeScale: eyes.map(() => new THREE.Vector3(1, 1, 1)),
      pupilScale: pupils.map((p) => p.scale.clone()),
      pupilPos: pupils.map((p) => p.position.clone()),
      pupilOrbit: 0.075,
      browPos: brows.map((b) => b.position.clone()),
      browRot: brows.map((b) => b.rotation.clone()),
      browStyle: "ridge",
      mouthPos: jaw.position.clone(),
      mouthRotZ: 0.02,
      mouthScale: mouthMesh.scale.clone(),
      mouthOpenScale: new THREE.Vector3(1.05, 1.4, 1.0),
      jawDrop: 0.82,
      tonguePos: tongue.position.clone(),
      tongueScale: tongue.scale.clone(),
    },
  };

  // Wings — a bat-wing outline in local xy (+y outward, +x forward), laid flat.
  const shape = new THREE.Shape();
  shape.moveTo(0, 0);
  shape.lineTo(0.75, 0.35);
  shape.lineTo(1.1, 1.6);
  shape.lineTo(0.55, 1.45);
  shape.lineTo(0.75, 2.6);
  shape.lineTo(0.2, 2.2);
  shape.lineTo(0.2, 3.1);
  shape.lineTo(-0.55, 2.0);
  shape.lineTo(-0.9, 1.0);
  shape.lineTo(-0.7, 0.3);
  shape.closePath();
  const wingGeo = new THREE.ShapeGeometry(shape);
  const wings: THREE.Group[] = [];
  for (const z of [-0.85, 0.85]) {
    const pivot = r.add(new THREE.Group(), body, -0.35, 2.95, z);
    const w = new THREE.Mesh(wingGeo, membrane);
    // +y outward → −z for the near wing, +z for the far one.
    w.rotation.x = z < 0 ? -Math.PI / 2 : Math.PI / 2;
    pivot.add(w);
    wings.push(pivot);
  }
  // Tail
  const tail: THREE.Group[] = [];
  let parent: THREE.Object3D = body;
  const segs: [number, number, number, number, number][] = [
    [-1.75, 1.75, 0.42, 0.3, 1.6],
    [-1.6, 0, 0.3, 0.18, 1.5],
  ];
  for (const [x, y, rt, rb, len] of segs) {
    const pivot = r.add(new THREE.Group(), parent, x, y, 0);
    const m = r.add(new THREE.Mesh(cyl(rt, rb, len, 8), scale), pivot, -len / 2, 0, 0);
    m.rotation.z = Math.PI / 2;
    tail.push(pivot);
    parent = pivot;
  }
  const tipPivot = r.add(new THREE.Group(), parent, -1.5, 0, 0);
  const tip = r.add(new THREE.Mesh(cone(0.18, 1.0, 6), plate), tipPivot, -0.5, 0, 0);
  tip.rotation.z = Math.PI / 2;
  tail.push(tipPivot);

  return { body, neck, jaw, wings, tail, eyes: eyeMats, face };
}

/** Builds the boss a difficulty fields. The caller positions and turns `root`. */
export function buildBoss(tier: BossTier): BossRig {
  const r = new Rig();
  const parts: BossParts =
    tier === "easy" ? buildSlime(r) : tier === "medium" ? buildBrute(r) : buildDragon(r);
  return {
    root: r.root,
    mats: r.mats,
    baseEmissive: r.baseEmissive,
    baseIntensity: r.baseIntensity,
    body: parts.body,
    neck: parts.neck,
    jaw: parts.jaw,
    arm: parts.arm,
    offArm: parts.offArm,
    wings: parts.wings,
    tail: parts.tail,
    eyeMats: parts.eyes,
    face: parts.face,
  };
}