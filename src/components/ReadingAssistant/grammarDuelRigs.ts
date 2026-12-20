/**
 * Grammar Duel 3D — procedural character rigs (no Three.js scene state).
 *
 * Every model is built from primitives facing local +x with its feet on
 * y = 0, so the hero and the boss only differ by where the scene places them
 * and how it turns them toward the camera. Materials are registered on the
 * rig so the scene can flash them white on a hit; named parts (sword arm,
 * club arm, neck, jaw, wings, tail) are the joints the scene animates.
 */
import * as THREE from "three";
import type { BossTier } from "./grammarDuelBoss";

interface MatOptions {
  emissive?: number;
  emissiveIntensity?: number;
  roughness?: number;
  metalness?: number;
  flatShading?: boolean;
  transparent?: boolean;
  opacity?: number;
  side?: THREE.Side;
}

export interface ActorRig {
  root: THREE.Group;
  /** Every lit material of the rig, with its resting emissive kept alongside. */
  mats: THREE.MeshStandardMaterial[];
  baseEmissive: THREE.Color[];
  baseIntensity: number[];
}

export interface HeroRig extends ActorRig {
  swordArm: THREE.Group;
  shieldArm: THREE.Group;
  cape: THREE.Group;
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
}

/** Accumulates parts and materials so nothing leaks when the rig is disposed. */
class Rig {
  root = new THREE.Group();
  mats: THREE.MeshStandardMaterial[] = [];
  baseEmissive: THREE.Color[] = [];
  baseIntensity: number[] = [];

  mat(color: number, opts: MatOptions = {}): THREE.MeshStandardMaterial {
    const m = new THREE.MeshStandardMaterial({
      color,
      roughness: 0.75,
      metalness: 0.05,
      ...opts,
    });
    this.mats.push(m);
    this.baseEmissive.push(m.emissive.clone());
    this.baseIntensity.push(m.emissiveIntensity);
    return m;
  }

  add<T extends THREE.Object3D>(obj: T, parent: THREE.Object3D = this.root, x = 0, y = 0, z = 0): T {
    obj.position.set(x, y, z);
    parent.add(obj);
    return obj;
  }

  /** An unregistered material (eyes are driven directly, never flash-white). */
  eyeMat(color: number, intensity: number): THREE.MeshStandardMaterial {
    return new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: intensity,
      roughness: 0.3,
    });
  }
}

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sphere = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, seg = 10) => new THREE.CylinderGeometry(rt, rb, h, seg);
const cone = (r: number, h: number, seg = 8) => new THREE.ConeGeometry(r, h, seg);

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
  const eye = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.4 });

  // Legs
  for (const z of [-0.2, 0.2]) {
    r.add(new THREE.Mesh(box(0.52, 0.22, 0.3), dark), r.root, 0.06, 0.11, z);
    r.add(new THREE.Mesh(box(0.34, 0.82, 0.34), dark), r.root, 0, 0.62, z);
  }
  // Torso, belt, emblem
  r.add(new THREE.Mesh(box(0.62, 1.02, 0.96), tunic), r.root, 0, 1.52, 0);
  r.add(new THREE.Mesh(box(0.66, 0.14, 1.0), dark), r.root, 0, 1.1, 0);
  r.add(new THREE.Mesh(box(0.06, 0.1, 0.16), gold), r.root, 0.34, 1.1, 0);
  r.add(new THREE.Mesh(sphere(0.09, 10, 8), gold), r.root, 0.32, 1.74, 0);
  for (const z of [-0.52, 0.52]) r.add(new THREE.Mesh(sphere(0.23, 12, 8), steel), r.root, 0, 2.03, z);
  // Head
  r.add(new THREE.Mesh(cyl(0.12, 0.13, 0.16, 8), skin), r.root, 0, 2.08, 0);
  r.add(new THREE.Mesh(sphere(0.32, 16, 12), skin), r.root, 0, 2.43, 0);
  r.add(new THREE.Mesh(new THREE.SphereGeometry(0.35, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42), steel), r.root, 0, 2.45, 0);
  const plume = r.add(new THREE.Mesh(cone(0.1, 0.52), red), r.root, -0.06, 2.98, 0);
  plume.rotation.z = 0.25;
  for (const z of [-0.12, 0.12]) r.add(new THREE.Mesh(sphere(0.045, 8, 6), eye), r.root, 0.285, 2.47, z);

  // Arms — pivots at the shoulders so the scene can swing them.
  const arm = (parent: Rig, z: number) => {
    const pivot = parent.add(new THREE.Group(), parent.root, 0, 2.0, z);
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
  const face = r.add(new THREE.Mesh(cyl(0.5, 0.5, 0.07, 20), tunic), shield, 0, -0.6, -0.08);
  face.rotation.z = Math.PI / 2;
  const rim = r.add(new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.045, 8, 28), steel), shield, 0, -0.6, -0.08);
  rim.rotation.y = Math.PI / 2;
  r.add(new THREE.Mesh(sphere(0.13, 10, 8), gold), shield, 0.07, -0.6, -0.08);

  // Cape — pivots at the shoulders so it can swing.
  const capePivot = r.add(new THREE.Group(), r.root, -0.31, 1.98, 0);
  r.add(new THREE.Mesh(box(0.05, 1.55, 0.9), cape), capePivot, 0, -0.78, 0);

  return {
    root: r.root,
    mats: r.mats,
    baseEmissive: r.baseEmissive,
    baseIntensity: r.baseIntensity,
    swordArm,
    shieldArm,
    cape: capePivot,
  };
}

// ── Bosses ───────────────────────────────────────────────────────────────────

function buildSlime(r: Rig): BossParts {
  const bodyMat = r.mat(0x4ade80, { emissive: 0x15803d, emissiveIntensity: 0.55, roughness: 0.3, flatShading: true });
  const body = r.add(new THREE.Group());
  const blob = r.add(new THREE.Mesh(new THREE.IcosahedronGeometry(1.3, 2), bodyMat), body, 0, 1.22, 0);
  blob.scale.set(1.25, 0.95, 1.15);
  const shine = new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.32 });
  r.add(new THREE.Mesh(sphere(0.3, 10, 8), shine), body, 0.62, 2.02, 0.95);
  const dark = r.mat(0x14532d, { roughness: 0.5 });
  // Eyes and mouth sit proud of the blob's surface (x ≈ 1.4 at their height).
  for (const z of [-0.44, 0.44]) {
    r.add(new THREE.Mesh(sphere(0.26, 12, 10), r.mat(0xf8fafc, { roughness: 0.4 })), body, 1.38, 1.72, z);
    r.add(new THREE.Mesh(sphere(0.12, 10, 8), dark), body, 1.58, 1.74, z);
  }
  const mouth = r.add(new THREE.Mesh(sphere(0.5, 12, 8), dark), body, 1.56, 1.0, 0);
  mouth.scale.set(0.22, 0.36, 1.0);
  // Drips around the base
  const drip = r.mat(0x22c55e, { emissive: 0x15803d, emissiveIntensity: 0.4, roughness: 0.35 });
  const drips: [number, number, number, number][] = [
    [1.35, 0.13, 0.85, 0.34],
    [-1.1, 0.1, -0.95, 0.26],
    [0.4, 0.08, -1.35, 0.2],
    [-1.45, 0.07, 0.9, 0.16],
  ];
  for (const [x, y, z, s] of drips) r.add(new THREE.Mesh(sphere(s, 10, 8), drip), body, x, y, z);
  return { body, wings: [], tail: [], eyes: [] };
}

function buildBrute(r: Rig): BossParts {
  const hide = r.mat(0x65a30d, { emissive: 0x365314, emissiveIntensity: 0.35, roughness: 0.8 });
  const belly = r.mat(0xa3e635, { roughness: 0.85 });
  const leather = r.mat(0x4a2c17, { roughness: 0.95 });
  const wood = r.mat(0x78350f, { roughness: 0.9 });
  const iron = r.mat(0x52525b, { metalness: 0.8, roughness: 0.4 });
  const bone = r.mat(0xf5f0e1, { roughness: 0.6 });
  const dark = r.mat(0x1a1a1a, { roughness: 0.6 });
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
  // Head
  r.add(new THREE.Mesh(box(0.95, 0.9, 1.15), hide), body, 0, 3.35, 0);
  for (const z of [-0.9, 0.9]) {
    const ear = r.add(new THREE.Mesh(cone(0.2, 0.75, 5), hide), body, -0.05, 3.4, z);
    ear.rotation.x = z > 0 ? Math.PI / 2 : -Math.PI / 2;
  }
  eyeMats.forEach((m, i) => {
    const z = i === 0 ? -0.32 : 0.32;
    r.add(new THREE.Mesh(sphere(0.16, 10, 8), m), body, 0.44, 3.45, z);
    r.add(new THREE.Mesh(sphere(0.07, 8, 6), dark), body, 0.56, 3.45, z);
    const brow = r.add(new THREE.Mesh(box(0.12, 0.1, 0.42), leather), body, 0.46, 3.6, z);
    brow.rotation.x = z > 0 ? -0.35 : 0.35;
  });
  r.add(new THREE.Mesh(box(0.1, 0.18, 0.62), dark), body, 0.46, 3.08, 0);
  for (const z of [-0.26, 0.26]) r.add(new THREE.Mesh(cone(0.07, 0.26, 6), bone), body, 0.5, 3.12, z);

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
  return { body, arm: weapon, offArm, wings: [], tail: [], eyes: eyeMats };
}

function buildDragon(r: Rig): BossParts {
  const scale = r.mat(0xb91c1c, { emissive: 0x7f1d1d, emissiveIntensity: 0.45, roughness: 0.55, flatShading: true });
  const plate = r.mat(0xfb923c, { emissive: 0x9a3412, emissiveIntensity: 0.3, roughness: 0.6, flatShading: true });
  const membrane = r.mat(0x7f1d1d, { emissive: 0x450a0a, emissiveIntensity: 0.4, roughness: 0.8, side: THREE.DoubleSide });
  const horn = r.mat(0xfde68a, { roughness: 0.5 });
  const dark = r.mat(0x1c1917, { roughness: 0.6 });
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
  for (const z of [-0.42, 0.42]) {
    r.add(new THREE.Mesh(sphere(0.15, 10, 8), eyeMats[z < 0 ? 0 : 1]), head, 0.55, 0.32, z);
    const ridge = r.add(new THREE.Mesh(box(0.4, 0.1, 0.2), plate), head, 0.6, 0.47, z);
    ridge.rotation.z = -0.25;
    const h = r.add(new THREE.Mesh(cone(0.13, 0.8, 6), horn), head, -0.2, 0.5, z);
    h.rotation.z = 1.0;
  }
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.16, 4), horn), head, 0.85 + i * 0.2, -0.3, 0.24);
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.16, 4), horn), head, 0.85 + i * 0.2, -0.3, -0.24);
  const jaw = r.add(new THREE.Group(), head, 0.15, -0.28, 0);
  r.add(new THREE.Mesh(box(1.35, 0.2, 0.7), scale), jaw, 0.6, -0.1, 0);
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.18, 4), horn), jaw, 0.95 + i * 0.18, 0.06, 0.2);
  for (let i = 0; i < 4; i++) r.add(new THREE.Mesh(cone(0.05, 0.18, 4), horn), jaw, 0.95 + i * 0.18, 0.06, -0.2);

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

  return { body, neck, jaw, wings, tail, eyes: eyeMats };
}

/** Named joints of a boss model; absent joints are simply left undefined. */
interface BossParts {
  body: THREE.Group;
  neck?: THREE.Group;
  jaw?: THREE.Group;
  arm?: THREE.Group;
  offArm?: THREE.Group;
  wings: THREE.Group[];
  tail: THREE.Group[];
  eyes: THREE.MeshStandardMaterial[];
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
  };
}

/** Releases every geometry / material the rig created (the scene removes it from the graph). */
export function disposeRig(rig: ActorRig): void {
  rig.root.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    mesh.geometry?.dispose();
    const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
    if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
    else mat?.dispose();
  });
}
