/**
 * Error Surgery 3D — procedural sets and props (no Three.js scene state).
 *
 * The theatre is a bright, clean operating room modelled on the supplied
 * surgical-team reference illustration: pale-blue tiled walls, a blue floor, a
 * ceiling-mounted surgical lamp, a glass-fronted supply cabinet, a sink
 * counter with a microscope, a wall clock, a plant, a rolling equipment trolley
 * and a vitals monitor on a drawer cart. Two human surgeons (a woman on the
 * left, a man on the right — scrubs, caps, masks, blue gloves) lean over a
 * human patient who lies on the operating table under a teal surgical drape,
 * head resting on a pillow to the right; both play exaggerated heal / wrong /
 * timeout reactions. Everything is built procedurally from primitives and
 * canvas textures (no network assets) and every GPU resource is released by
 * the scene's `dispose()`.
 *
 * `buildPatient` / `buildTheatre` return the handles the scene animates each
 * frame (`updateTheatre`, `drawEkg`).
 */
import * as THREE from "three";
import { Rig, clamp01, makeGlowTexture, roundRectPath, type ActorRig } from "./grammar3dShared";

/**
 * The surgical team (operating table, patient and both surgeons) is built at a
 * human-friendly base scale, then enlarged together so they fill the stage the
 * way the reference illustration's team does while keeping their proportions
 * to the room's furniture.
 */
export const TEAM_SCALE = 1.85;

/** Top of the table's mattress — where the patient lies (the patient rig's y = 0). */
export const TABLE_TOP_Y = 1.16 * TEAM_SCALE;

/** Room ceiling height (keeps the surgical lamp below the hologram band's ceiling). */
const CEILING_Y = 10;

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sphere = (r: number, w = 16, h = 12) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, seg = 14) => new THREE.CylinderGeometry(rt, rb, h, seg);
const capsule = (r: number, len: number, capSeg = 5, radSeg = 12) =>
  new THREE.CapsuleGeometry(r, len, capSeg, radSeg);

/** Add a box mesh to `parent` (creation helpers keep the set builders readable). */
function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(box(w, h, d), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addSphere(
  parent: THREE.Object3D,
  r: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  sx = 1,
  sy = 1,
  sz = 1,
  ws = 16,
  hs = 12,
): THREE.Mesh {
  const m = new THREE.Mesh(sphere(r, ws, hs), mat);
  m.position.set(x, y, z);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

function addCyl(
  parent: THREE.Object3D,
  rt: number,
  rb: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  seg = 16,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(cyl(rt, rb, h, seg), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

function addCapsule(
  parent: THREE.Object3D,
  r: number,
  len: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
  sx = 1,
  sy = 1,
  sz = 1,
): THREE.Mesh {
  const m = new THREE.Mesh(capsule(r, len, 6, 16), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  m.scale.set(sx, sy, sz);
  parent.add(m);
  return m;
}

/** A round rod between two points (lamp arms, IV pole hooks, mask straps). */
function addRod(
  parent: THREE.Object3D,
  a: THREE.Vector3,
  b: THREE.Vector3,
  radius: number,
  mat: THREE.Material,
  seg = 10,
): THREE.Mesh {
  const dir = new THREE.Vector3().subVectors(b, a);
  const len = Math.max(0.001, dir.length());
  const m = new THREE.Mesh(cyl(radius, radius, len, seg), mat);
  m.position.copy(a).addScaledVector(dir, 0.5);
  m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  parent.add(m);
  return m;
}

function addPlane(
  parent: THREE.Object3D,
  w: number,
  h: number,
  mat: THREE.Material,
  x: number,
  y: number,
  z: number,
  rx = 0,
  ry = 0,
  rz = 0,
): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
  m.position.set(x, y, z);
  m.rotation.set(rx, ry, rz);
  parent.add(m);
  return m;
}

// ── Patient ──────────────────────────────────────────────────────────────────

export interface PatientRig extends ActorRig {
  /** Chest + head + arms — breathes (pivot at the root, small scale). */
  torso: THREE.Group;
  /** Outer pivot at the neck (root axes: x = along the table, y = up, z = to camera). */
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  /** Eye groups — scale y toward 0 to blink. */
  eyes: THREE.Group[];
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  /** A torus arc: rotation.z = PI is a smile, 0 a frown. */
  mouth: THREE.Mesh;
  /** Invisible chest anchor for the heal burst's hearts. */
  heart: THREE.Object3D;
}

interface FaceStyle {
  skin: number;
  skinShade: number;
  hair: number;
  female?: boolean;
  mask?: number;
  cap?: number;
  lip?: number;
}

interface FaceParts {
  face: THREE.Group;
  eyes: THREE.Group[];
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  mouth: THREE.Mesh | null;
}

/**
 * A human head in its canonical frame (skull centre at the origin, face toward
 * +z, crown toward +y). `at` places it on the parent; the patient rotates the
 * whole frame onto its side of the pillow in `buildPatient`.
 */
function buildFace(r: Rig, parent: THREE.Object3D, at: [number, number, number], cfg: FaceStyle): FaceParts {
  const face = new THREE.Group();
  face.position.set(at[0], at[1], at[2]);
  parent.add(face);

  const skin = r.mat(cfg.skin, { roughness: 0.66 });
  const skinShade = r.mat(cfg.skinShade, { roughness: 0.72 });
  const hair = r.mat(cfg.hair, { roughness: 0.86 });
  const eyeWhite = new THREE.MeshStandardMaterial({ color: 0xf8f6f1, roughness: 0.35 });
  const iris = new THREE.MeshStandardMaterial({ color: 0x3d2c24, roughness: 0.4 });
  const pupil = new THREE.MeshStandardMaterial({ color: 0x15100e, roughness: 0.35 });
  const glint = new THREE.MeshBasicMaterial({ color: 0xffffff });

  // Skull, jaw, nose and ears.
  addSphere(face, 1, skin, 0, 0, 0, 0.162, 0.192, 0.172, 22, 16);
  addSphere(face, 1, skin, 0, -0.1, 0.032, 0.118, 0.108, 0.118, 16, 12);
  addSphere(face, 1, skinShade, 0, -0.022, 0.168, 0.042, 0.066, 0.052, 14, 10);
  for (const side of [-1, 1]) {
    addSphere(face, 1, skin, side * 0.163, -0.012, -0.002, 0.034, 0.06, 0.045, 12, 10);
  }

  // Eyes (white, iris, pupil, catch-light) inside blinkable groups.
  const eyes: THREE.Group[] = [];
  for (const side of [-1, 1]) {
    const g = new THREE.Group();
    g.position.set(side * 0.058, 0.02, 0.161);
    face.add(g);
    const sclera = new THREE.Mesh(sphere(0.034, 14, 10), eyeWhite);
    sclera.scale.set(1.06, 0.8, 0.6);
    g.add(sclera);
    const ir = new THREE.Mesh(sphere(0.014, 12, 8), iris);
    ir.position.set(0, 0, 0.012);
    g.add(ir);
    const pu = new THREE.Mesh(sphere(0.0068, 10, 8), pupil);
    pu.position.set(0, 0, 0.021);
    g.add(pu);
    const hl = new THREE.Mesh(sphere(0.003, 8, 6), glint);
    hl.position.set(0.005, 0.005, 0.025);
    g.add(hl);
    eyes.push(g);
  }

  // Eyebrows — rotated in the scene for worried / relieved expressions.
  const browL = addBox(face, 0.072, 0.016, 0.02, hair, -0.058, 0.076, 0.162);
  const browR = addBox(face, 0.072, 0.016, 0.02, hair, 0.058, 0.076, 0.162);

  let mouth: THREE.Mesh | null = null;
  if (cfg.lip != null) {
    const lip = r.mat(cfg.lip, { roughness: 0.6 });
    mouth = new THREE.Mesh(new THREE.TorusGeometry(0.043, 0.011, 6, 18, Math.PI), lip);
    mouth.position.set(0, -0.074, 0.162);
    mouth.rotation.z = Math.PI;
    face.add(mouth);
  }

  if (cfg.mask != null) {
    const maskMat = r.mat(cfg.mask, { roughness: 0.78 });
    const strapMat = r.mat(0xeef7fb, { roughness: 0.85 });
    const shadeMat = r.mat(0xc3dde6, { roughness: 0.85 });
    const mask = new THREE.Mesh(capsule(0.06, 0.14, 6, 16), maskMat);
    mask.position.set(0, -0.08, 0.155);
    mask.rotation.z = Math.PI / 2;
    mask.scale.set(0.95, 1, 0.6);
    face.add(mask);
    addBox(face, 0.232, 0.013, 0.014, strapMat, 0, -0.023, 0.19);
    addBox(face, 0.2, 0.006, 0.01, shadeMat, 0, -0.062, 0.199);
    addBox(face, 0.2, 0.006, 0.01, shadeMat, 0, -0.1, 0.196);
    for (const side of [-1, 1]) {
      addRod(
        face,
        new THREE.Vector3(side * 0.12, -0.072, 0.15),
        new THREE.Vector3(side * 0.162, -0.012, 0.015),
        0.007,
        strapMat,
        6,
      );
    }
  }

  if (cfg.cap != null) {
    const cap = r.mat(cfg.cap, { roughness: 0.78 });
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(0.2, 26, 18, 0, Math.PI * 2, 0, Math.PI * 0.53),
      cap,
    );
    dome.position.set(0, 0.03, -0.018);
    dome.rotation.x = -0.38;
    dome.scale.set(0.94, 0.96, 1.0);
    face.add(dome);
    // Hair peeking out under the cap.
    if (cfg.female) {
      addSphere(face, 1, hair, -0.15, -0.02, -0.07, 0.07, 0.075, 0.065, 14, 10);
      addSphere(face, 1, hair, -0.12, 0.01, -0.13, 0.055, 0.07, 0.05, 12, 8);
      addSphere(face, 1, hair, 0.015, 0.093, 0.149, 0.1, 0.038, 0.032, 14, 10);
      addSphere(face, 1, hair, -0.128, 0.055, 0.062, 0.022, 0.05, 0.034, 10, 8);
      addSphere(face, 1, hair, 0.128, 0.055, 0.062, 0.022, 0.05, 0.034, 10, 8);
    } else {
      addSphere(face, 1, hair, 0.148, 0.035, -0.045, 0.022, 0.065, 0.055, 10, 8);
      addSphere(face, 1, hair, -0.148, 0.035, -0.045, 0.022, 0.065, 0.055, 10, 8);
      addSphere(face, 1, hair, 0, 0.0, -0.17, 0.1, 0.065, 0.03, 12, 8);
      addSphere(face, 1, hair, 0.02, 0.098, 0.142, 0.085, 0.024, 0.028, 12, 8);
    }
  } else {
    // Bare head of the patient: short dark hair, cap of hair over crown/back.
    const cap = new THREE.Mesh(
      new THREE.SphereGeometry(0.181, 24, 16, 0, Math.PI * 2, 0, Math.PI * 0.43),
      hair,
    );
    cap.position.set(0, 0.018, -0.012);
    cap.rotation.x = -0.22;
    cap.scale.set(1.02, 1.02, 1.04);
    face.add(cap);
    addSphere(face, 1, hair, 0, -0.025, -0.108, 0.132, 0.125, 0.08, 14, 10);
    addSphere(face, 1, hair, 0.02, 0.112, 0.13, 0.1, 0.04, 0.034, 14, 10);
    for (const side of [-1, 1]) {
      addSphere(face, 1, hair, side * 0.145, 0.032, 0.04, 0.021, 0.055, 0.036, 10, 8);
    }
  }

  return { face, eyes, browL, browR, mouth };
}

/** Soft vertical fold shading used on the teal surgical drape. */
function makeDrapeShade(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = 256;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, size, 256);
  for (let i = 0; i < 9; i++) {
    const x = ((i + 0.5) / 9) * size + Math.sin(i * 2.3) * 18;
    const w = 28 + (i % 3) * 16;
    const g = ctx.createLinearGradient(x - w, 0, x + w, 0);
    const dark = i % 2 === 0;
    const a = dark ? 0.2 : 0.14;
    const col = dark ? "90,130,128" : "255,255,255";
    g.addColorStop(0, `rgba(${col},0)`);
    g.addColorStop(0.5, `rgba(${col},${a})`);
    g.addColorStop(1, `rgba(${col},0)`);
    ctx.fillStyle = g;
    ctx.fillRect(x - w, 0, w * 2, 256);
  }
  ctx.strokeStyle = "rgba(60,105,102,0.18)";
  ctx.lineWidth = 3;
  for (let i = 0; i < 4; i++) {
    ctx.beginPath();
    const y = 40 + i * 56;
    for (let x = 0; x <= size; x += 24) {
      const yy = y + Math.sin(x * 0.025 + i * 1.7) * 12;
      if (x === 0) ctx.moveTo(x, yy);
      else ctx.lineTo(x, yy);
    }
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/**
 * A human patient lying supine across the operating table, head to the right
 * (+x) on a dark-teal pillow, body covered by a teal surgical drape that
 * spills over the front edge of the table, upper chest exposed at the
 * surgical field. Root origin = table top at the table's centre.
 */
export function buildPatient(): PatientRig {
  const r = new Rig();
  const skin = r.mat(0xe8b591, { roughness: 0.64 });
  const drapeShade = makeDrapeShade();
  const drape = r.mat(0x3b9089, { roughness: 0.95 });
  drape.map = drapeShade;
  const drapeLight = r.mat(0x4aa198, { roughness: 0.95 });
  drapeLight.map = drapeShade;
  const pillowMat = r.mat(0x236f69, { roughness: 0.95 });
  const towelMat = r.mat(0xcfe6f4, { roughness: 0.92 });
  const gauzeMat = r.mat(0xf7fbfd, { roughness: 0.96 });

  // Body under the drape: a soft mound along x, tucked over the table top.
  addCapsule(r.root, 0.31, 1.2, drape, -0.52, 0.17, 0, 0, 0, Math.PI / 2, 0.72, 1, 1.15);
  // A rolled edge where the drape meets the exposed chest.
  addCapsule(r.root, 0.04, 0.5, drapeLight, 0.36, 0.275, 0, Math.PI / 2, 0, 0, 1, 1, 1);
  // Creases on the drape mound (subtle ridges).
  for (const [x, len, rot] of [
    [-1.08, 0.34, 0.16],
    [-0.72, 0.42, -0.1],
    [-0.34, 0.36, 0.14],
  ] as const) {
    addCapsule(r.root, 0.025, len, drapeLight, x, 0.375, -0.03, 0, 0, Math.PI / 2 + rot, 1, 1, 1);
  }

  // Drape skirt spilling over the table's front (camera-facing) edge.
  {
    const w = 2.04;
    const h = 1;
    const geo = new THREE.PlaneGeometry(w, h, 28, 16);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i);
      const py = pos.getY(i);
      const x = -0.52 + px;
      const v = 0.5 - py / h; // 0 top → 1 bottom
      const fold = Math.sin(x * 5.4 + 0.4) * 0.05 + Math.sin(x * 12.5 + 1.2) * 0.022;
      let y: number;
      let z: number;
      if (v < 0.32) {
        const u = v / 0.32;
        y = 0.34 - u * 0.31;
        z = 0.31 + u * 0.55 + fold * (0.2 + u * 0.4);
      } else {
        const u = (v - 0.32) / 0.68;
        y = 0.03 - u * 0.58 + Math.sin(x * 6.4 + 0.8) * 0.04 * u * u;
        z = 0.86 + Math.sin(u * Math.PI) * 0.025 + fold * (0.35 + u * 0.65);
      }
      pos.setXYZ(i, x, y, z);
    }
    geo.computeVertexNormals();
    const skirt = new THREE.Mesh(
      geo,
      new THREE.MeshStandardMaterial({
        color: 0x34847d,
        map: drapeShade,
        roughness: 0.96,
        side: THREE.DoubleSide,
      }),
    );
    r.root.add(skirt);
  }

  // Dark-teal pillow under the head.
  addSphere(r.root, 1, pillowMat, 0.95, 0.075, 0.01, 0.38, 0.11, 0.44, 20, 12);

  // Breathing torso group (chest, neck, head, arms).
  const torso = new THREE.Group();
  r.root.add(torso);

  // Exposed upper chest / shoulders at the surgical field, plus a pale towel
  // and a small sterile gauze pad where the surgeons work.
  addCapsule(torso, 0.205, 0.16, skin, 0.55, 0.12, 0, 0, 0, Math.PI / 2, 0.95, 1, 1.38);
  addSphere(torso, 1, skin, 0.7, 0.14, -0.02, 0.1, 0.13, 0.18, 14, 10);
  addBox(torso, 0.26, 0.03, 0.46, towelMat, 0.33, 0.275, 0.02, 0, 0, 0.06);
  addBox(torso, 0.16, 0.022, 0.2, gauzeMat, 0.49, 0.305, 0.09, 0, 0.16, 0.04);
  addCyl(torso, 0.075, 0.08, 0.18, skin, 0.82, 0.25, 0.01, 12, 0, 0, Math.PI / 2);

  // Head: a neck pivot (head) holding the tilted, camera-facing face.
  const head = new THREE.Group();
  head.position.set(0.82, 0.27, 0.01);
  torso.add(head);
  const headPose = new THREE.Group();
  headPose.position.set(0.12, 0.12, 0.01);
  // Head top toward +x, face toward the camera (+z) tilted slightly up (+y).
  const yAxis = new THREE.Vector3(1, 0, 0);
  const zAxis = new THREE.Vector3(0, 0.36, 0.933).normalize();
  const xAxis = new THREE.Vector3().crossVectors(yAxis, zAxis).normalize();
  headPose.quaternion.setFromRotationMatrix(new THREE.Matrix4().makeBasis(xAxis, yAxis, zAxis));
  head.add(headPose);
  const parts = buildFace(r, headPose, [0, 0, 0], {
    skin: 0xe8b591,
    skinShade: 0xd9a17d,
    hair: 0x2a201d,
    lip: 0xb26a60,
  });

  // Resting arms on the drape (near side visible, far side tucked under the drape).
  const armR = new THREE.Group();
  armR.position.set(0.56, 0.25, 0.3);
  torso.add(armR);
  addCapsule(armR, 0.078, 0.22, skin, -0.16, -0.025, 0.015, 0, 0, Math.PI / 2 + 0.12, 1, 1, 1);
  addSphere(armR, 1, skin, -0.36, -0.03, 0.03, 0.072, 0.045, 0.09, 14, 10);
  for (let i = 0; i < 3; i++) {
    addCapsule(armR, 0.018, 0.055, skin, -0.43, -0.03, -0.01 + i * 0.036, 0, 0, Math.PI / 2 - 0.1, 1, 1, 1);
  }
  const armL = new THREE.Group();
  armL.position.set(0.56, 0.23, -0.3);
  torso.add(armL);
  addCapsule(armL, 0.075, 0.2, skin, -0.15, -0.02, -0.015, 0, 0, Math.PI / 2 - 0.1, 1, 1, 1);
  addSphere(armL, 1, skin, -0.33, -0.025, -0.02, 0.065, 0.042, 0.082, 12, 8);

  // Invisible chest anchor for the heal burst.
  const heart = new THREE.Object3D();
  heart.position.set(0.42, 0.4, 0.08);
  torso.add(heart);

  return {
    root: r.root,
    mats: r.mats,
    baseEmissive: r.baseEmissive,
    baseIntensity: r.baseIntensity,
    torso,
    head,
    armL,
    armR,
    eyes: parts.eyes,
    browL: parts.browL,
    browR: parts.browR,
    mouth: parts.mouth!,
    heart,
  };
}

// ── Surgeons ─────────────────────────────────────────────────────────────────

export type TheatreMood = "cheer" | "hurt" | "worry" | null;

export interface SurgeonRig extends ActorRig {
  torso: THREE.Group;
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  forearmL: THREE.Group;
  forearmR: THREE.Group;
  handL: THREE.Group;
  handR: THREE.Group;
  eyes: THREE.Group[];
  browL: THREE.Mesh;
  browR: THREE.Mesh;
  baseLean: number;
  baseHeadX: number;
  baseHeadY: number;
  baseHeadZ: number;
  baseArmL: THREE.Quaternion;
  baseArmR: THREE.Quaternion;
  baseForearmL: THREE.Quaternion;
  baseForearmR: THREE.Quaternion;
}

interface SurgeonOptions {
  x: number;
  z: number;
  yaw: number;
  lean: number;
  scale: number;
  female: boolean;
  skin: number;
  skinShade: number;
  hair: number;
  scrubs: number;
  scrubsShade: number;
  cap: number;
  mask: number;
  /** World-space wrist targets for the arms (+x local arm is `armL`). */
  targetL: THREE.Vector3;
  targetR: THREE.Vector3;
  instrument: "scalpel" | "forceps" | null;
}

/** Two-bone IK for a surgeon's arm, in torso-local space. */
function solveArm(
  arm: THREE.Group,
  forearm: THREE.Group,
  shoulder: THREE.Vector3,
  target: THREE.Vector3,
  l1: number,
  l2: number,
  pole: THREE.Vector3,
): void {
  const st = new THREE.Vector3().subVectors(target, shoulder);
  let d = st.length();
  const maxReach = l1 + l2 - 0.002;
  if (d > maxReach) {
    st.multiplyScalar(maxReach / d);
    d = maxReach;
  } else if (d < 0.08) {
    st.set(0, -0.08, 0);
    d = 0.08;
  }
  const dir = st.clone().normalize();
  const a = (l1 * l1 - l2 * l2 + d * d) / (2 * d);
  const h = Math.sqrt(Math.max(0, l1 * l1 - a * a));
  const perp = pole.clone().sub(dir.clone().multiplyScalar(pole.dot(dir)));
  if (perp.lengthSq() < 1e-6) perp.set(0, -1, 0);
  perp.normalize();
  const elbow = shoulder.clone().addScaledVector(dir, a).addScaledVector(perp, h);
  const down = new THREE.Vector3(0, -1, 0);

  const qArm = new THREE.Quaternion().setFromUnitVectors(down, elbow.clone().sub(shoulder).normalize());
  arm.position.copy(shoulder);
  arm.quaternion.copy(qArm);
  forearm.position.set(0, -l1, 0);
  const qFore = new THREE.Quaternion().setFromUnitVectors(down, target.clone().sub(elbow).normalize());
  forearm.quaternion.copy(qArm).invert().multiply(qFore);
}

const ARM_L1 = 0.4;
const ARM_L2 = 0.42;

function buildSurgeon(o: SurgeonOptions): SurgeonRig {
  const r = new Rig();
  const skin = r.mat(o.skin, { roughness: 0.66 });
  const skinShade = r.mat(o.skinShade, { roughness: 0.72 });
  const scrubs = r.mat(o.scrubs, { roughness: 0.88 });
  const scrubsShade = r.mat(o.scrubsShade, { roughness: 0.9 });
  const gloveMat = r.mat(0x3f86c8, { roughness: 0.56 });
  const shoeMat = r.mat(0x33415a, { roughness: 0.7 });
  const steel = r.mat(0xc7d6e0, { metalness: 0.7, roughness: 0.3 });

  const HIP_Y = 1.1;
  const root = r.root;
  root.position.set(o.x * TEAM_SCALE, 0, o.z);
  root.rotation.y = o.yaw;
  root.scale.setScalar(o.scale * TEAM_SCALE);

  // Legs and shoes.
  for (const side of [-1, 1]) {
    addCapsule(root, 0.135, 0.72, scrubsShade, side * 0.165, 0.57, 0, 0, 0, 0, 1, 1, 0.9);
    const shoe = addBox(root, 0.235, 0.13, 0.42, shoeMat, side * 0.165, 0.07, 0.075);
    shoe.rotation.x = 0;
    addSphere(root, 1, shoeMat, side * 0.165, 0.065, 0.29, 0.105, 0.06, 0.09, 12, 8);
    addBox(root, 0.25, 0.035, 0.47, r.mat(0x263248, { roughness: 0.8 }), side * 0.165, 0.018, 0.09);
  }

  // Torso — pivots at the hips, leans over the table.
  const torso = new THREE.Group();
  torso.position.set(0, HIP_Y, 0);
  torso.rotation.x = o.lean;
  root.add(torso);

  const body = addCapsule(torso, 0.3, 0.34, scrubs, 0, 0.42, 0, 0, 0, 0, 1.08, 1, 0.74);
  body.renderOrder = 0;
  // Scrub top hem over the hips.
  addCyl(torso, 0.33, 0.35, 0.18, scrubsShade, 0, 0.05, 0, 18, 0, 0, 0).scale.set(1.04, 1, 0.75);
  // V-neck: skin triangle + lapel strips.
  {
    const vShape = new THREE.Shape();
    vShape.moveTo(-0.105, 0.065);
    vShape.lineTo(0, -0.105);
    vShape.lineTo(0.105, 0.065);
    vShape.closePath();
    const vMat = r.mat(o.skin, { roughness: 0.66 });
    const v = new THREE.Mesh(new THREE.ShapeGeometry(vShape), vMat);
    v.position.set(0, 0.665, 0.226);
    torso.add(v);
    addBox(torso, 0.032, 0.2, 0.02, scrubsShade, -0.075, 0.655, 0.232, 0, 0, 0.52);
    addBox(torso, 0.032, 0.2, 0.02, scrubsShade, 0.075, 0.655, 0.232, 0, 0, -0.52);
  }
  // Chest pocket seam line.
  addBox(torso, 0.13, 0.014, 0.01, scrubsShade, 0.17, 0.6, 0.228);

  // Neck.
  addCyl(torso, 0.082, 0.09, 0.17, skin, 0, 0.84, 0.01, 12);

  // Head (face, mask, cap) — pivot at the neck.
  const head = new THREE.Group();
  head.position.set(0, 0.88, 0.01);
  torso.add(head);
  const faceHead = new THREE.Group();
  faceHead.position.set(0, 0.21, 0.012);
  head.add(faceHead);
  const face = buildFace(r, faceHead, [0, 0, 0], {
    skin: o.skin,
    skinShade: o.skinShade,
    hair: o.hair,
    female: o.female,
    mask: o.mask,
    cap: o.cap,
  });

  // Shoulders and arms (IK aims the wrists at the surgical field).
  const shoulderX = 0.285;
  const shoulderY = 0.74;
  const buildArm = (side: -1 | 1) => {
    const arm = new THREE.Group();
    torso.add(arm);
    // Short scrub sleeve.
    addCapsule(arm, 0.11, 0.2, scrubs, 0, -0.17, 0, 0, 0, 0, 1, 1, 0.92);
    addSphere(arm, 1, skin, 0, -0.39, 0, 0.092, 0.095, 0.09, 12, 10);
    const forearm = new THREE.Group();
    arm.add(forearm);
    addCapsule(forearm, 0.085, 0.24, skin, 0, -0.205, 0, 0, 0, 0, 1, 1, 0.95);
    addCapsule(forearm, 0.082, 0.2, skinShade, 0, -0.2, 0, 0, 0, 0, 0.96, 1, 0.88);
    const hand = new THREE.Group();
    hand.position.set(0, -ARM_L2, 0);
    forearm.add(hand);
    // Blue surgical glove: cuff, palm, fingers, thumb.
    addCyl(hand, 0.088, 0.082, 0.07, gloveMat, 0, -0.015, 0, 12);
    addSphere(hand, 1, gloveMat, 0, -0.085, 0, 0.09, 0.115, 0.06, 14, 10);
    for (let f = 0; f < 4; f++) {
      addCapsule(
        hand,
        0.021,
        0.075,
        gloveMat,
        (f - 1.5) * 0.042,
        -0.185,
        0.005,
        0,
        0,
        0.06 * (f - 1.5),
        1,
        1,
        0.85,
      );
    }
    addCapsule(hand, 0.024, 0.06, gloveMat, side * 0.085, -0.095, 0.025, 0, 0, side * 0.85, 1, 1, 0.9);
    if (side === 1 && o.instrument) {
      if (o.instrument === "scalpel") {
        addBox(hand, 0.022, 0.16, 0.016, steel, 0.01, -0.19, 0.035);
        addBox(hand, 0.026, 0.075, 0.012, r.mat(0xeaf4fb, { metalness: 0.5, roughness: 0.25 }), 0.01, -0.3, 0.035, 0, 0, 0.22);
      } else {
        addRod(hand, new THREE.Vector3(0.01, -0.1, 0.035), new THREE.Vector3(0.01, -0.34, 0.07), 0.012, steel, 6);
        addBox(hand, 0.1, 0.016, 0.02, steel, 0.01, -0.095, 0.035);
      }
    }
    if (side === -1 && o.instrument) {
      addRod(hand, new THREE.Vector3(-0.005, -0.1, 0.035), new THREE.Vector3(-0.005, -0.3, 0.06), 0.011, steel, 6);
    }
    return { arm, forearm, hand };
  };
  const leftArm = buildArm(1);
  const rightArm = buildArm(-1);

  // Aim the arms at the patient (targets are world-space; convert to torso-local).
  root.updateMatrixWorld(true);
  const tL = torso.worldToLocal(o.targetL.clone());
  const tR = torso.worldToLocal(o.targetR.clone());
  const sL = new THREE.Vector3(shoulderX, shoulderY, 0);
  const sR = new THREE.Vector3(-shoulderX, shoulderY, 0);
  solveArm(leftArm.arm, leftArm.forearm, sL, tL, ARM_L1, ARM_L2, new THREE.Vector3(1, -0.45, -0.4));
  solveArm(rightArm.arm, rightArm.forearm, sR, tR, ARM_L1, ARM_L2, new THREE.Vector3(-1, -0.45, -0.4));

  // A natural head pose: looking down at the hands, turned slightly inward.
  const baseHeadX = 0.16;
  const baseHeadY = o.x < 0 ? -0.2 : 0.2;
  head.rotation.set(baseHeadX, baseHeadY, 0);

  return {
    root,
    mats: r.mats,
    baseEmissive: r.baseEmissive,
    baseIntensity: r.baseIntensity,
    torso,
    head,
    armL: leftArm.arm,
    armR: rightArm.arm,
    forearmL: leftArm.forearm,
    forearmR: rightArm.forearm,
    handL: leftArm.hand,
    handR: rightArm.hand,
    eyes: face.eyes,
    browL: face.browL,
    browR: face.browR,
    baseLean: o.lean,
    baseHeadX,
    baseHeadY,
    baseHeadZ: 0,
    baseArmL: leftArm.arm.quaternion.clone(),
    baseArmR: rightArm.arm.quaternion.clone(),
    baseForearmL: leftArm.forearm.quaternion.clone(),
    baseForearmR: rightArm.forearm.quaternion.clone(),
  };
}

// ── Theatre types ────────────────────────────────────────────────────────────

export interface MonitorScreen {
  canvas: HTMLCanvasElement;
  texture: THREE.CanvasTexture;
  ctx: CanvasRenderingContext2D | null;
}

export interface Theatre {
  group: THREE.Group;
  /** The operating table — the scene places it per layout. */
  table: THREE.Group;
  lampLight: THREE.PointLight;
  lampGlow: THREE.Sprite;
  /** Everything the Mastery "critical patient" alarm re-tints each frame. */
  lampGlowMat: THREE.SpriteMaterial;
  lampDiscMat: THREE.MeshBasicMaterial;
  lampPodsMat: THREE.MeshBasicMaterial;
  coneMat: THREE.MeshBasicMaterial;
  panelMat: THREE.MeshStandardMaterial;
  railMat: THREE.MeshStandardMaterial;
  /** Red alarm light behind the table — dark until `updateTheatre` raises the alarm. */
  alarmLight: THREE.PointLight;
  ambientLight: THREE.AmbientLight;
  hemiLight: THREE.HemisphereLight;
  keyLight: THREE.DirectionalLight;
  fillLight: THREE.DirectionalLight;
  rimLight: THREE.DirectionalLight;
  screen: MonitorScreen;
  ivBag: THREE.Mesh;
  /** Stainless instrument tray (unit width) — the scene scales x to span the implant row. */
  tray: THREE.Group;
  dust: THREE.Points;
  fontFamily: string;
  surgeons: SurgeonRig[];
  clockMinute: THREE.Mesh;
  clockHour: THREE.Mesh;
  /** One-shot reaction shared by both surgeons, mirrored from the round outcome. */
  mood: TheatreMood;
  moodT: number;
}

// ── Textures ─────────────────────────────────────────────────────────────────

function finish(canvas: HTMLCanvasElement, repeatX: number, repeatY: number): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

/** Bright blue vinyl floor tiles. */
function makeFloorTiles(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#5888c2";
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const cell = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * cell + 1.5;
      const y = r * cell + 1.5;
      const w = cell - 3;
      const h = cell - 3;
      ctx.fillStyle = `hsl(213 50% ${60 + Math.random() * 2}%)`;
      roundRectPath(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.07)";
      ctx.fillRect(x + 5, y + 5, w - 10, 3);
      ctx.fillStyle = "rgba(18,60,108,0.13)";
      ctx.fillRect(x + 5, y + h - 8, w - 10, 3);
    }
  }
  return canvas;
}

/** Pale-blue square wall tiles with soft blue grout, like the reference OR. */
function makeWallTiles(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#9dc3e3";
  ctx.fillRect(0, 0, size, size);
  const n = 8;
  const cell = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * cell + 2.5;
      const y = r * cell + 2.5;
      const w = cell - 5;
      const h = cell - 5;
      ctx.fillStyle = `hsl(205 58% ${82 + Math.random() * 4}%)`;
      roundRectPath(ctx, x, y, w, h, 3);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.42)";
      ctx.fillRect(x + 4, y + 4, w - 8, 2.5);
      ctx.fillStyle = "rgba(116,162,202,0.25)";
      ctx.fillRect(x + 4, y + h - 6, w - 8, 2.5);
    }
  }
  return canvas;
}

/** Soft dark contact-shadow ellipse (for the floor beneath the table / carts). */
function makeShadowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(22,58,104,0.5)");
  g.addColorStop(0.55, "rgba(22,58,104,0.26)");
  g.addColorStop(1, "rgba(22,58,104,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Clock face: white dial, pale-blue rim, coral hour ticks (hands are meshes). */
function makeClockFace(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const c = size / 2;
  ctx.clearRect(0, 0, size, size);
  ctx.beginPath();
  ctx.arc(c, c, 122, 0, Math.PI * 2);
  ctx.fillStyle = "#f8fbff";
  ctx.fill();
  ctx.lineWidth = 10;
  ctx.strokeStyle = "#bcd8ec";
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(c, c, 100, 0, Math.PI * 2);
  ctx.lineWidth = 3;
  ctx.strokeStyle = "rgba(142,181,214,0.55)";
  ctx.stroke();
  for (let i = 0; i < 60; i++) {
    const ang = (i / 60) * Math.PI * 2;
    const major = i % 5 === 0;
    const r0 = major ? 86 : 94;
    const r1 = major ? 106 : 101;
    ctx.beginPath();
    ctx.moveTo(c + Math.sin(ang) * r0, c - Math.cos(ang) * r0);
    ctx.lineTo(c + Math.sin(ang) * r1, c - Math.cos(ang) * r1);
    ctx.lineWidth = major ? 6 : 2.5;
    ctx.strokeStyle = major ? "#e6a28d" : "rgba(150,188,220,0.85)";
    ctx.stroke();
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

// ── Furniture builders ───────────────────────────────────────────────────────

const WHITE_FURNITURE = () =>
  new THREE.MeshStandardMaterial({ color: 0xedf6fb, roughness: 0.55, metalness: 0.05 });

function buildCabinet(group: THREE.Group, x: number, z: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  group.add(g);
  const bodyMat = WHITE_FURNITURE();
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.5 });
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc7dfef, roughness: 0.5 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x8ba4b8, metalness: 0.5, roughness: 0.35 });
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0xdcf1fc,
    transparent: true,
    opacity: 0.18,
    roughness: 0.12,
    metalness: 0.1,
    depthWrite: false,
  });
  const shelfMat = new THREE.MeshStandardMaterial({ color: 0xe7f2fa, roughness: 0.6 });

  // Lower solid cabinet with two doors.
  addBox(g, 2.15, 1.45, 0.95, bodyMat, 0, 0.82, 0);
  addBox(g, 2.26, 0.1, 1.02, trimMat, 0, 1.52, 0);
  for (const sx of [-0.53, 0.53]) {
    addBox(g, 0.93, 1.25, 0.035, panelMat, sx, 0.82, 0.487);
    addBox(g, 0.77, 1.06, 0.012, trimMat, sx, 0.82, 0.508).scale.set(1, 1, 0.5);
    addBox(g, 0.035, 0.3, 0.05, handleMat, sx > 0 ? 0.1 : -0.1, 0.86, 0.53, 0, 0, 0);
  }
  // Feet.
  for (const sx of [-0.9, 0.9]) for (const sz of [-0.35, 0.35]) addCyl(g, 0.07, 0.07, 0.12, handleMat, sx, 0.06, sz, 10, Math.PI / 2);

  // Upper glass-fronted supply section (built open so the shelves are real).
  const UP_Y = 1.57;
  const UP_H = 1.86;
  addBox(g, 2.16, 0.09, 0.95, bodyMat, 0, UP_Y + UP_H + 0.03, 0);
  addBox(g, 0.09, UP_H, 0.95, bodyMat, -1.035, UP_Y + UP_H / 2, 0);
  addBox(g, 0.09, UP_H, 0.95, bodyMat, 1.035, UP_Y + UP_H / 2, 0);
  addBox(g, 2.0, UP_H, 0.06, new THREE.MeshStandardMaterial({ color: 0xd6eaf7, roughness: 0.7 }), 0, UP_Y + UP_H / 2, -0.43);
  // Shelves + binders.
  const rows = 4;
  const binderMats = [
    new THREE.MeshStandardMaterial({ color: 0xb7dcf3, roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: 0xdceefb, roughness: 0.6 }),
    new THREE.MeshStandardMaterial({ color: 0x8dc3e8, roughness: 0.6 }),
  ];
  for (let r = 0; r <= rows; r++) {
    const sy = UP_Y + 0.06 + r * ((UP_H - 0.18) / rows);
    addBox(g, 1.98, 0.045, 0.8, shelfMat, 0, sy, 0.02);
    if (r === rows) break;
    const shelfTop = sy + 0.0225;
    for (let i = 0; i < 9; i++) {
      const bw = 0.13 + ((i + r) % 3) * 0.017;
      const bh = 0.24 + ((i * 2 + r) % 4) * 0.026;
      const bx = -0.83 + i * 0.2 + ((r + i) % 2) * 0.01;
      addBox(g, bw, bh, 0.24, binderMats[(i + r) % 3], bx, shelfTop + bh / 2, 0.04);
      addBox(g, bw * 0.55, 0.035, 0.01, panelMat, bx, shelfTop + bh * 0.72, 0.165);
    }
  }
  // Framed glass doors.
  for (const sx of [-0.515, 0.515]) {
    addBox(g, 0.965, 0.06, 0.05, bodyMat, sx, UP_Y + 0.035, 0.485);
    addBox(g, 0.965, 0.06, 0.05, bodyMat, sx, UP_Y + UP_H - 0.025, 0.485);
    addBox(g, 0.055, UP_H, 0.05, bodyMat, sx - 0.455, UP_Y + UP_H / 2, 0.485);
    addBox(g, 0.055, UP_H, 0.05, bodyMat, sx + 0.455, UP_Y + UP_H / 2, 0.485);
    addPlane(g, 0.87, UP_H - 0.1, glassMat, sx, UP_Y + UP_H / 2, 0.492);
    addBox(g, 0.035, 0.24, 0.045, handleMat, sx > 0 ? 0.06 : -0.06, UP_Y + 0.55, 0.52);
  }
  addBox(g, 0.055, UP_H, 0.055, bodyMat, 0, UP_Y + UP_H / 2, 0.488);
}

function buildSinkCounter(group: THREE.Group, x: number, z: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  group.add(g);
  const bodyMat = WHITE_FURNITURE();
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.5 });
  const counterMat = new THREE.MeshStandardMaterial({ color: 0xb8ddf2, roughness: 0.4 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x8ba4b8, metalness: 0.55, roughness: 0.35 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xd5e1ea, metalness: 0.65, roughness: 0.3 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x9bb8cd, roughness: 0.55 });

  // Base cabinet (casters + body + drawer front + door).
  const body = addBox(g, 1.85, 1.52, 1.0, bodyMat, 0, 0.9, 0);
  body.renderOrder = 0;
  for (const sx of [-0.72, 0.72]) for (const sz of [-0.32, 0.32]) {
    addCyl(g, 0.075, 0.075, 0.1, handleMat, sx, 0.07, sz, 10, 0, 0, Math.PI / 2);
  }
  for (let i = 0; i < 3; i++) {
    addBox(g, 0.6, 0.34, 0.04, panelMat, -0.52, 0.42 + i * 0.42, 0.505);
    addBox(g, 0.22, 0.022, 0.04, handleMat, -0.52, 0.42 + i * 0.42 + 0.09, 0.53);
  }
  addBox(g, 0.92, 1.16, 0.04, panelMat, 0.38, 0.88, 0.505);
  addBox(g, 0.22, 0.024, 0.04, handleMat, 0.12, 0.9, 0.53, 0, 0, Math.PI / 2);
  // Counter top + sink + faucet.
  addBox(g, 2.02, 0.11, 1.12, counterMat, 0, 1.7, 0);
  addBox(g, 0.68, 0.045, 0.48, darkMat, 0.3, 1.765, 0.06);
  addBox(g, 0.56, 0.03, 0.36, new THREE.MeshStandardMaterial({ color: 0xd9f0fb, roughness: 0.35 }), 0.3, 1.785, 0.06);
  addRod(g, new THREE.Vector3(0.67, 1.76, -0.06), new THREE.Vector3(0.67, 2.06, -0.06), 0.024, steelMat, 8);
  addRod(g, new THREE.Vector3(0.67, 2.06, -0.06), new THREE.Vector3(0.48, 2.06, -0.02), 0.024, steelMat, 8);
  addRod(g, new THREE.Vector3(0.48, 2.06, -0.02), new THREE.Vector3(0.48, 1.94, -0.02), 0.022, steelMat, 8);
  // Soap bottle + little vials.
  addCyl(g, 0.055, 0.065, 0.18, new THREE.MeshStandardMaterial({ color: 0x8fc6ea, roughness: 0.45 }), 0.87, 1.84, 0.16, 12);
  addCyl(g, 0.03, 0.03, 0.06, handleMat, 0.87, 1.96, 0.16, 10);
  for (let i = 0; i < 3; i++) {
    addCyl(g, 0.026, 0.026, 0.15, i === 1 ? panelMat : counterMat, 0.02 + i * 0.075, 1.83, -0.28, 10);
  }
  addBox(g, 0.25, 0.03, 0.1, darkMat, 0.095, 1.768, -0.28);

  // Microscope on the left of the counter.
  const mic = new THREE.Group();
  mic.position.set(-0.55, 1.76, 0.02);
  g.add(mic);
  addCyl(mic, 0.16, 0.17, 0.05, darkMat, 0, 0.025, 0, 16);
  addCyl(mic, 0.03, 0.035, 0.3, steelMat, -0.02, 0.2, -0.02, 10);
  addRod(mic, new THREE.Vector3(-0.02, 0.34, -0.02), new THREE.Vector3(0.1, 0.48, 0.04), 0.03, steelMat, 8);
  addCyl(mic, 0.04, 0.045, 0.34, new THREE.MeshStandardMaterial({ color: 0x7fb2d6, roughness: 0.4 }), 0.12, 0.52, 0.06, 12, 0.35, 0, -0.45);
  addCyl(mic, 0.035, 0.035, 0.16, darkMat, 0.19, 0.72, 0.08, 10, 0.35, 0, -0.45);
  addCyl(mic, 0.028, 0.028, 0.2, steelMat, 0.01, 0.73, 0.11, 8, 0.9, 0, 0.1);
  addBox(mic, 0.26, 0.03, 0.24, darkMat, 0.1, 0.22, 0.1);
}

function buildPlantShelf(group: THREE.Group, x: number, y: number, z: number): void {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  group.add(g);
  const white = WHITE_FURNITURE();
  addBox(g, 1.0, 0.08, 0.46, white, 0, 0, 0);
  addBox(g, 0.08, 0.12, 0.3, white, -0.43, -0.09, 0);
  addBox(g, 0.08, 0.12, 0.3, white, 0.43, -0.09, 0);
  const potMat = new THREE.MeshStandardMaterial({ color: 0x9dc9e8, roughness: 0.5 });
  addCyl(g, 0.17, 0.13, 0.26, potMat, -0.08, 0.17, 0.04, 16);
  addCyl(g, 0.185, 0.175, 0.05, new THREE.MeshStandardMaterial({ color: 0xb9dbf0, roughness: 0.5 }), -0.08, 0.3, 0.04, 16);
  const leafA = new THREE.MeshStandardMaterial({ color: 0x4fae7c, roughness: 0.8 });
  const leafB = new THREE.MeshStandardMaterial({ color: 0x3c9468, roughness: 0.8 });
  for (let i = 0; i < 7; i++) {
    const a = (i / 6 - 0.5) * 1.9;
    const leaf = addSphere(
      g,
      1,
      i % 2 ? leafA : leafB,
      -0.08 + Math.sin(a) * 0.13,
      0.52 + Math.cos(a) * 0.12,
      0.04,
      0.045,
      0.2,
      0.032,
      10,
      8,
    );
    leaf.rotation.z = -a * 0.85;
  }
  addCyl(g, 0.11, 0.09, 0.15, potMat, 0.28, 0.11, 0.05, 12);
  addSphere(g, 1, leafA, 0.28, 0.25, 0.05, 0.11, 0.12, 0.11, 10, 8);
}

function buildClock(group: THREE.Group, x: number, y: number, z: number, faceTex: THREE.CanvasTexture): {
  minute: THREE.Mesh;
  hour: THREE.Mesh;
} {
  const g = new THREE.Group();
  g.position.set(x, y, z);
  group.add(g);
  const rimMat = new THREE.MeshStandardMaterial({ color: 0xc8deee, roughness: 0.45 });
  addCyl(g, 0.56, 0.56, 0.07, rimMat, 0, 0, 0, 30, Math.PI / 2);
  const faceMat = new THREE.MeshBasicMaterial({ map: faceTex, transparent: true });
  addPlane(g, 1.08, 1.08, faceMat, 0, 0, 0.045);
  const handMat = new THREE.MeshBasicMaterial({ color: 0xe6a18d });
  const hour = new THREE.Mesh(box(0.045, 0.3, 0.02), handMat);
  hour.geometry.translate(0, 0.15, 0);
  hour.position.set(0, 0, 0.065);
  g.add(hour);
  const minute = new THREE.Mesh(box(0.032, 0.42, 0.02), handMat);
  minute.geometry.translate(0, 0.21, 0);
  minute.position.set(0, 0, 0.075);
  g.add(minute);
  addCyl(g, 0.045, 0.045, 0.03, handMat, 0, 0, 0.07, 12, Math.PI / 2);
  // Static 10:10-ish pose (the scene's clock hands drift very slowly in updateTheatre).
  hour.rotation.z = 1.0;
  minute.rotation.z = -1.15;
  return { minute, hour };
}

function buildMonitorCart(group: THREE.Group): {
  screen: MonitorScreen;
  monitor: THREE.Group;
} {
  const monitor = new THREE.Group();
  monitor.position.set(4.15, 0, -0.9);
  monitor.rotation.y = -0.32;
  group.add(monitor);
  const bodyMat = WHITE_FURNITURE();
  const trimMat = new THREE.MeshStandardMaterial({ color: 0xc9dfee, roughness: 0.5 });
  const panelMat = new THREE.MeshStandardMaterial({ color: 0xf7fbff, roughness: 0.5 });
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x4d5c6d, roughness: 0.6 });
  const handleMat = new THREE.MeshStandardMaterial({ color: 0x8aa3b8, metalness: 0.5, roughness: 0.35 });

  // Rolling cart body with three drawers.
  addBox(monitor, 1.34, 1.48, 0.82, bodyMat, 0, 0.86, 0);
  addBox(monitor, 1.45, 0.08, 0.9, trimMat, 0, 1.64, 0);
  for (const sx of [-0.55, 0.55]) for (const sz of [-0.28, 0.28]) {
    const wheel = addCyl(monitor, 0.075, 0.075, 0.09, darkMat, sx, 0.075, sz, 12);
    wheel.rotation.x = Math.PI / 2;
  }
  for (let i = 0; i < 3; i++) {
    addBox(monitor, 1.1, 0.36, 0.035, panelMat, 0, 0.34 + i * 0.44, 0.415);
    addBox(monitor, 0.34, 0.025, 0.04, handleMat, 0, 0.34 + i * 0.44 + 0.1, 0.445);
  }
  // Auxiliary unit with two round gauges on the left of the counter.
  addBox(monitor, 0.66, 0.44, 0.36, bodyMat, -0.4, 1.9, 0.02);
  for (const gx of [-0.52, -0.28]) {
    addCyl(monitor, 0.095, 0.095, 0.04, darkMat, gx, 1.93, 0.21, 18, Math.PI / 2);
    addCyl(monitor, 0.065, 0.065, 0.045, trimMat, gx, 1.93, 0.225, 18, Math.PI / 2);
  }
  addBox(monitor, 0.42, 0.06, 0.02, trimMat, -0.4, 1.75, 0.21);
  // Monitor on its stand.
  addCyl(monitor, 0.07, 0.09, 0.32, trimMat, 0.08, 1.8, 0, 12);
  addBox(monitor, 1.56, 1.0, 0.2, bodyMat, 0.08, 2.38, 0);
  addBox(monitor, 1.42, 0.86, 0.06, trimMat, 0.0, 2.38, 0.1);
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 256;
  screenCanvas.height = 128;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screenMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1.34, 0.67),
    new THREE.MeshBasicMaterial({ map: screenTexture }),
  );
  screenMesh.position.set(-0.03, 2.39, 0.136);
  monitor.add(screenMesh);
  // Buttons / knobs to the right of the screen.
  for (let i = 0; i < 3; i++) {
    addCyl(monitor, 0.036, 0.036, 0.03, i === 0 ? new THREE.MeshStandardMaterial({ color: 0x3f86c8, roughness: 0.4 }) : handleMat, 0.69, 2.62 - i * 0.13, 0.13, 12, Math.PI / 2);
  }
  // Signal cable from the monitor to the auxiliary unit.
  const cableMat = new THREE.MeshStandardMaterial({ color: 0x2c3e50, roughness: 0.55 });
  addRod(monitor, new THREE.Vector3(0.86, 2.2, 0), new THREE.Vector3(1.02, 1.84, 0.03), 0.022, cableMat, 6);
  addRod(monitor, new THREE.Vector3(1.02, 1.84, 0.03), new THREE.Vector3(0.52, 1.72, 0.06), 0.022, cableMat, 6);
  return {
    monitor,
    screen: { canvas: screenCanvas, texture: screenTexture, ctx: screenCanvas.getContext("2d") },
  };
}

function buildTrolley(group: THREE.Group, x: number, z: number): void {
  const g = new THREE.Group();
  g.position.set(x, 0, z);
  group.add(g);
  const steel = new THREE.MeshStandardMaterial({ color: 0xdbe6ee, metalness: 0.45, roughness: 0.35 });
  const white = WHITE_FURNITURE();
  const dark = new THREE.MeshStandardMaterial({ color: 0x4d5c6d, roughness: 0.6 });
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xbfd7e8, roughness: 0.55 });
  const green = new THREE.MeshStandardMaterial({ color: 0x58b391, roughness: 0.8 });
  for (const sx of [-0.6, 0.6]) for (const sz of [-0.36, 0.36]) {
    addCyl(g, 0.025, 0.025, 1.82, steel, sx, 1.06, sz, 10);
    const wheel = addCyl(g, 0.07, 0.07, 0.08, dark, sx, 0.08, sz, 12);
    wheel.rotation.x = Math.PI / 2;
  }
  for (const y of [0.34, 1.06, 1.78]) {
    addBox(g, 1.34, 0.09, 0.86, white, 0, y, 0);
    addBox(g, 1.36, 0.025, 0.88, steel, 0, y + 0.0575, 0);
  }
  addBox(g, 0.52, 0.16, 0.34, trayMat, -0.3, 0.46, 0);
  addBox(g, 0.5, 0.13, 0.32, green, 0.22, 0.45, 0);
  addBox(g, 0.62, 0.13, 0.36, trayMat, -0.24, 1.18, 0);
  addBox(g, 0.44, 0.22, 0.38, white, 0.26, 1.24, 0);
  addBox(g, 0.6, 0.08, 0.36, trayMat, 0, 1.88, 0);
}

function buildTable(group: THREE.Group): THREE.Group {
  const table = new THREE.Group();
  group.add(table);
  const steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.32 });
  const darkSteel = new THREE.MeshStandardMaterial({ color: 0x4a5666, metalness: 0.35, roughness: 0.55 });
  const padMat = new THREE.MeshStandardMaterial({ color: 0x3b596c, roughness: 0.9 });

  // Wide pedestal foot, telescoping column and table top (top surface at TABLE_TOP_Y).
  addBox(table, 2.5, 0.16, 1.5, darkSteel, 0, 0.08, 0);
  addBox(table, 2.05, 0.14, 1.18, darkSteel, 0, 0.21, 0);
  addBox(table, 0.78, 0.72, 0.56, darkSteel, 0, 0.62, 0);
  addBox(table, 0.9, 0.1, 0.66, steel, 0, 0.93, 0);
  addBox(table, 0.86, 0.07, 0.62, darkSteel, 0, 0.84, 0);
  addBox(table, 3.24, 0.14, 1.72, steel, 0, 1.02, 0);
  addBox(table, 3.06, 0.1, 1.56, padMat, 0, 1.11, 0);
  // The table keeps its depth (so the patient and surgeons stay within reach of
  // each other) while its length and height are enlarged with the team.
  table.scale.set(TEAM_SCALE, TEAM_SCALE, 1);
  return table;
}

function buildLamp(group: THREE.Group): {
  lampLight: THREE.PointLight;
  lampGlow: THREE.Sprite;
  lampGlowMat: THREE.SpriteMaterial;
  lampDiscMat: THREE.MeshBasicMaterial;
  lampPodsMat: THREE.MeshBasicMaterial;
  coneMat: THREE.MeshBasicMaterial;
} {
  const dishPos = new THREE.Vector3(0.25, 7.45, 0.35);
  const lamp = new THREE.Group();
  lamp.position.copy(dishPos);
  group.add(lamp);

  const shellMat = new THREE.MeshStandardMaterial({ color: 0xc0d8e6, metalness: 0.35, roughness: 0.4 });
  const steel = new THREE.MeshStandardMaterial({ color: 0xdbe6ee, metalness: 0.6, roughness: 0.3 });
  // Outer dish (slightly wider at its underside) + rim.
  addCyl(lamp, 1.32, 1.44, 0.28, shellMat, 0, 0, 0, 36);
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.37, 0.055, 8, 40), steel);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = -0.145;
  lamp.add(lip);
  const lampDiscMat = new THREE.MeshBasicMaterial({ color: 0xe1ebf2 });
  const disc = new THREE.Mesh(new THREE.CircleGeometry(1.28, 36), lampDiscMat);
  disc.rotation.x = Math.PI / 2;
  disc.position.y = -0.155;
  lamp.add(disc);
  // Five warm circular lamp pods.
  const lampPodsMat = new THREE.MeshBasicMaterial({ color: 0xfff1b8 });
  const podCentres: [number, number][] = [
    [0, 0],
    [0.58, 0],
    [-0.58, 0],
    [0, 0.58],
    [0, -0.58],
  ];
  for (const [px, pz] of podCentres) {
    const ring = new THREE.Mesh(new THREE.TorusGeometry(0.245, 0.035, 8, 24), steel);
    ring.rotation.x = Math.PI / 2;
    ring.position.set(px, -0.18, pz);
    lamp.add(ring);
    const pod = new THREE.Mesh(new THREE.CircleGeometry(0.22, 24), lampPodsMat);
    pod.rotation.x = Math.PI / 2;
    pod.position.set(px, -0.182, pz);
    lamp.add(pod);
  }
  const lampGlowMat = new THREE.SpriteMaterial({
    map: makeGlowTexture(),
    color: 0xfff1c9,
    transparent: true,
    opacity: 0.5,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const lampGlow = new THREE.Sprite(lampGlowMat);
  lampGlow.scale.set(3.6, 3.6, 1);
  lampGlow.position.y = -0.3;
  lamp.add(lampGlow);
  const coneH = 5.1;
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff8e8,
    transparent: true,
    opacity: 0.055,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.15, coneH, 28, 1, true), coneMat);
  cone.position.y = -0.15 - coneH / 2;
  lamp.add(cone);
  const lampLight = new THREE.PointLight(0xfff1d6, 34, 22, 2);
  lampLight.position.y = -0.5;
  lamp.add(lampLight);

  // Articulated ceiling arm reaching up-right from the dish (reference pose).
  const mountX = 2.55;
  const mountZ = 0.4;
  addCyl(group, 0.3, 0.34, 0.12, shellMat, mountX, CEILING_Y - 0.06, mountZ, 18);
  addCyl(group, 0.075, 0.075, 1.0, shellMat, mountX, CEILING_Y - 0.56, mountZ, 12);
  addSphere(group, 0.14, shellMat, mountX, CEILING_Y - 1.08, mountZ, 1, 1, 1, 16, 12);
  const j1 = new THREE.Vector3(mountX, CEILING_Y - 1.08, mountZ);
  const j2 = new THREE.Vector3(1.28, 8.45, 0.42);
  const j3 = new THREE.Vector3(0.25, 7.76, 0.35);
  addRod(group, j1, j2, 0.075, shellMat, 12);
  addSphere(group, 0.12, shellMat, j2.x, j2.y, j2.z, 1, 1, 1, 16, 12);
  addRod(group, j2, j3, 0.075, shellMat, 12);
  addSphere(group, 0.1, shellMat, j3.x, j3.y, j3.z, 1, 1, 1, 14, 10);

  return {
    lampLight,
    lampGlow,
    lampGlowMat,
    lampDiscMat,
    lampPodsMat,
    coneMat,
  };
}

// ── Build ────────────────────────────────────────────────────────────────────

/** Scale a wrist target (given in the team's base coordinates) into the stage. */
function teamPoint(x: number, y: number, z: number): THREE.Vector3 {
  return new THREE.Vector3(x * TEAM_SCALE, y * TEAM_SCALE, z);
}

export function buildTheatre(fontFamily: string): Theatre {
  const group = new THREE.Group();

  // Room: light-blue tiled walls (back + sides), blue floor, white ceiling.
  const floorTex = finish(makeFloorTiles(), 4, 2.9);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 32),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.48, metalness: 0.05 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 9);
  group.add(floor);

  const wallMat = (): THREE.MeshStandardMaterial =>
    new THREE.MeshStandardMaterial({ map: finish(makeWallTiles(), 44 / (8 * 1.15), CEILING_Y / (8 * 1.15)), roughness: 0.82 });
  const backWall = new THREE.Mesh(new THREE.PlaneGeometry(44, CEILING_Y), wallMat());
  backWall.position.set(0, CEILING_Y / 2, -4.6);
  group.add(backWall);

  const sideW = 22;
  const sideTexL = finish(makeWallTiles(), sideW / (8 * 1.15), CEILING_Y / (8 * 1.15));
  const sideTexR = finish(makeWallTiles(), sideW / (8 * 1.15), CEILING_Y / (8 * 1.15));
  const leftWall = new THREE.Mesh(
    new THREE.PlaneGeometry(sideW, CEILING_Y),
    new THREE.MeshStandardMaterial({ map: sideTexL, roughness: 0.82 }),
  );
  leftWall.rotation.y = Math.PI / 2;
  leftWall.position.set(-14.2, CEILING_Y / 2, 6.4);
  group.add(leftWall);
  const rightWall = new THREE.Mesh(
    new THREE.PlaneGeometry(sideW, CEILING_Y),
    new THREE.MeshStandardMaterial({ map: sideTexR, roughness: 0.82 }),
  );
  rightWall.rotation.y = -Math.PI / 2;
  rightWall.position.set(14.2, CEILING_Y / 2, 6.4);
  group.add(rightWall);

  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 32),
    new THREE.MeshStandardMaterial({ color: 0xf3f9fe, roughness: 1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, CEILING_Y, 9);
  group.add(ceiling);

  // Ceiling light panels (visible up near the back wall).
  const ceilingLightMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const x of [-3.3, 3.3]) {
    addPlane(group, 3.4, 1.0, ceilingLightMat, x, CEILING_Y - 0.03, -3.95, Math.PI / 2);
    addBox(group, 3.6, 0.05, 1.2, new THREE.MeshStandardMaterial({ color: 0xdcebf6, roughness: 0.8 }), x, CEILING_Y - 0.01, -3.95);
  }

  // Top blue border trim along the back wall.
  const railMat = new THREE.MeshStandardMaterial({
    color: 0x2e8cc4,
    emissive: 0x0f766e,
    emissiveIntensity: 0.25,
    roughness: 0.5,
  });
  addBox(group, 44, 0.26, 0.16, railMat, 0, CEILING_Y - 0.62, -4.51);

  // Floor contact shadows for the table and the tall furniture.
  const shadowTex = makeShadowTexture();
  const shadowMat = new THREE.MeshBasicMaterial({
    map: shadowTex,
    transparent: true,
    depthWrite: false,
  });
  const shadowTable = addPlane(group, 6.4, 3.3, shadowMat, 0, 0.012, 1.4, -Math.PI / 2);
  shadowTable.renderOrder = 1;
  addPlane(group, 3.4, 2.0, shadowMat, -5.35, 0.011, -3.6, -Math.PI / 2);
  addPlane(group, 3.0, 1.9, shadowMat, -2.85, 0.012, -3.45, -Math.PI / 2);
  addPlane(group, 2.5, 1.7, shadowMat, 4.15, 0.011, -0.8, -Math.PI / 2);
  addPlane(group, 2.2, 1.6, shadowMat, 6.15, 0.012, -0.8, -Math.PI / 2);

  // Furniture.
  buildCabinet(group, -5.35, -3.95);
  buildSinkCounter(group, -2.85, -3.8);
  buildPlantShelf(group, -2.85, 2.95, -4.15);
  const clock = buildClock(group, -3.15, 5.05, -4.47, makeClockFace());
  const monitor = buildMonitorCart(group);
  buildTrolley(group, 6.15, -0.9);

  // Wall poster / lightbox on the right (uses panelMat — re-tinted by the alarm).
  const panelMat = new THREE.MeshStandardMaterial({
    color: 0x1c6a9c,
    emissive: 0x38bdf8,
    emissiveIntensity: 0.55,
    roughness: 0.35,
  });
  addBox(group, 1.62, 2.12, 0.08, new THREE.MeshStandardMaterial({ color: 0xe8f3fa, roughness: 0.5 }), 3.85, 4.4, -4.52);
  addBox(group, 1.7, 2.2, 0.05, new THREE.MeshStandardMaterial({ color: 0xc7dff0, roughness: 0.55 }), 3.85, 4.4, -4.56);
  addPlane(group, 1.34, 0.98, panelMat, 3.85, 4.74, -4.47);
  addBox(group, 1.34, 0.04, 0.02, new THREE.MeshBasicMaterial({ color: 0xffffff }), 3.85, 5.23, -4.465);
  addBox(group, 0.04, 0.98, 0.02, new THREE.MeshBasicMaterial({ color: 0xffffff }), 3.2, 4.74, -4.465);
  addBox(group, 0.04, 0.98, 0.02, new THREE.MeshBasicMaterial({ color: 0xffffff }), 4.5, 4.74, -4.465);
  addPlane(group, 1.34, 0.76, new THREE.MeshStandardMaterial({ color: 0xf8fcff, roughness: 0.6 }), 3.85, 3.78, -4.47);
  const posterLine = new THREE.MeshBasicMaterial({ color: 0xbedcf0 });
  for (let i = 0; i < 3; i++) {
    addBox(group, 0.98, 0.03, 0.01, posterLine, 3.85, 4.0 - i * 0.15, -4.465);
  }

  // Small wall socket plate behind the surgeons.
  addBox(group, 0.92, 0.46, 0.04, new THREE.MeshStandardMaterial({ color: 0xf4faff, roughness: 0.6 }), 0.15, 3.72, -4.54);
  for (let i = 0; i < 4; i++) {
    addCyl(group, 0.075, 0.075, 0.035, new THREE.MeshStandardMaterial({ color: 0xc7deee, roughness: 0.5 }), -0.18 + i * 0.22, 3.72, -4.51, 14, Math.PI / 2);
  }

  // Operating table.
  const table = buildTable(group);

  // Surgical lamp + arm.
  const lamp = buildLamp(group);

  // Alarm light behind the table, dark until the scene raises it (Mastery).
  const alarmLight = new THREE.PointLight(0xff5a4d, 0, 22, 2);
  alarmLight.position.set(0, 6.4, -1.8);
  group.add(alarmLight);

  // IV stand with a saline bag (left of the table).
  const iv = new THREE.Group();
  iv.position.set(-2.15, 0, 0.25);
  const steelMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.55, roughness: 0.32 });
  addCyl(iv, 0.34, 0.4, 0.07, steelMat, 0, 0.035, 0, 16);
  addCyl(iv, 0.04, 0.04, 3.2, steelMat, 0, 1.6, 0, 10);
  addCyl(iv, 0.028, 0.028, 0.7, steelMat, 0, 3.2, 0, 8, 0, 0, Math.PI / 2);
  const ivBag = new THREE.Mesh(
    box(0.34, 0.5, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xb7dcf2, transparent: true, opacity: 0.78, roughness: 0.25 }),
  );
  ivBag.position.set(-0.28, 2.9, 0);
  iv.add(ivBag);
  const tube = new THREE.Mesh(
    cyl(0.012, 0.012, 1.55, 6),
    new THREE.MeshStandardMaterial({ color: 0xe6f4fc, transparent: true, opacity: 0.8, roughness: 0.3 }),
  );
  tube.position.set(-0.28, 1.85, 0);
  iv.add(tube);
  group.add(iv);

  // Instrument tray (unit width — scaled per layout by the scene), teal cloth.
  const tray = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xdbe7f0, metalness: 0.75, roughness: 0.28 });
  tray.add(new THREE.Mesh(box(1, 0.08, 1.5), trayMat));
  for (const z of [-0.72, 0.72]) {
    const lip = new THREE.Mesh(box(1, 0.1, 0.06), trayMat);
    lip.position.set(0, 0.06, z);
    tray.add(lip);
  }
  const cloth = new THREE.Mesh(box(1, 0.03, 1.3), new THREE.MeshStandardMaterial({ color: 0x69cdc0, roughness: 0.95 }));
  cloth.position.y = 0.055;
  tray.add(cloth);
  group.add(tray);

  // Two human surgeons leaning over the patient.
  const surgeons = [
    buildSurgeon({
      x: -0.25,
      z: 0.34,
      yaw: 0.14,
      lean: 0.4,
      scale: 0.95,
      female: true,
      skin: 0xe8b28c,
      skinShade: 0xd79c78,
      hair: 0x3a2b24,
      scrubs: 0x3d9b91,
      scrubsShade: 0x2f837a,
      cap: 0x3d9b91,
      mask: 0xe3f2f6,
      targetL: teamPoint(0.36, 1.69, 1.36),
      targetR: teamPoint(0.11, 1.68, 1.28),
      instrument: "forceps",
    }),
    buildSurgeon({
      x: 0.45,
      z: 0.3,
      yaw: -0.12,
      lean: 0.38,
      scale: 1,
      female: false,
      skin: 0xe3ad86,
      skinShade: 0xd39872,
      hair: 0x2a2220,
      scrubs: 0x3b978d,
      scrubsShade: 0x2d8077,
      cap: 0x3b978d,
      mask: 0xe3f2f6,
      targetL: teamPoint(0.655, 1.68, 1.3),
      targetR: teamPoint(0.5, 1.69, 1.36),
      instrument: "scalpel",
    }),
  ];
  for (const s of surgeons) group.add(s.root);

  // Lights — a bright, clean, evenly lit operating room.
  const ambientLight = new THREE.AmbientLight(0xdcecf8, 0.7);
  group.add(ambientLight);
  const hemiLight = new THREE.HemisphereLight(0xf6fbff, 0x8fb5d8, 0.65);
  group.add(hemiLight);
  const keyLight = new THREE.DirectionalLight(0xffffff, 1.0);
  keyLight.position.set(2, 10, 8);
  group.add(keyLight);
  const fillLight = new THREE.DirectionalLight(0xc9e2ff, 0.35);
  fillLight.position.set(-8, 5, 6);
  group.add(fillLight);
  const rimLight = new THREE.DirectionalLight(0xffffff, 0.35);
  rimLight.position.set(0, 7, -6);
  group.add(rimLight);

  // Dust motes drifting through the lamplight.
  const dustCount = 110;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = -2.5 + Math.random() * 5.5;
    dustPos[i * 3 + 1] = 1.5 + Math.random() * 5.4;
    dustPos[i * 3 + 2] = -1.4 + Math.random() * 3.6;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xfff3d6,
      size: 0.055,
      transparent: true,
      opacity: 0.4,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    }),
  );
  dust.frustumCulled = false;
  group.add(dust);

  return {
    group,
    table,
    lampLight: lamp.lampLight,
    lampGlow: lamp.lampGlow,
    lampGlowMat: lamp.lampGlowMat,
    lampDiscMat: lamp.lampDiscMat,
    lampPodsMat: lamp.lampPodsMat,
    coneMat: lamp.coneMat,
    panelMat,
    railMat,
    alarmLight,
    ambientLight,
    hemiLight,
    keyLight,
    fillLight,
    rimLight,
    screen: monitor.screen,
    ivBag,
    tray,
    dust,
    fontFamily,
    surgeons,
    clockMinute: clock.minute,
    clockHour: clock.hour,
    mood: null,
    moodT: 0,
  };
}

// ── Mood & animation ─────────────────────────────────────────────────────────

/** Resting colours and what each becomes under the alarm (Mastery's critical patient). */
const WARM = {
  light: new THREE.Color(0xfff1d6),
  glow: new THREE.Color(0xfff1c9),
  disc: new THREE.Color(0xe1ebf2),
  pods: new THREE.Color(0xffecad),
  cone: new THREE.Color(0xfff0c8),
  panel: new THREE.Color(0x38bdf8),
  rail: new THREE.Color(0x0f766e),
  ambient: new THREE.Color(0xdcecf8),
  hemiSky: new THREE.Color(0xf6fbff),
  hemiGround: new THREE.Color(0x8fb5d8),
  key: new THREE.Color(0xffffff),
  fill: new THREE.Color(0xc9e2ff),
  rim: new THREE.Color(0xffffff),
};
const ALARM = {
  light: new THREE.Color(0xff9e8a),
  glow: new THREE.Color(0xff8f7a),
  disc: new THREE.Color(0xffb3a0),
  pods: new THREE.Color(0xff9a86),
  cone: new THREE.Color(0xff9f8c),
  red: new THREE.Color(0xef4444),
  lightWarm: new THREE.Color(0xff9380),
  lightCool: new THREE.Color(0x8a3530),
  key: new THREE.Color(0xffa48e),
};
const LIGHT_REST = { ambient: 0.7, hemi: 0.65, key: 1.0, fill: 0.35, rim: 0.35, lamp: 34 };
const LIGHT_ALARM = { ambient: 0.32, hemi: 0.22, key: 0.34, fill: 0.16, rim: 0.22, lamp: 22 };

const _e = new THREE.Euler();
const _q = new THREE.Quaternion();
const _qMood = new THREE.Quaternion();

/** One-shot reaction durations shared by the patient and both surgeons. */
export const MOOD_DURATION: Record<Exclude<TheatreMood, null>, number> = {
  cheer: 1.8,
  hurt: 1.0,
  worry: 2.4,
};

/** Idle work, blinks and one-shot reactions for the two surgeons. */
function animateSurgeons(theatre: Theatre, time: number, dt: number, alarm: number): void {
  let env = 0;
  const mood = theatre.mood;
  if (mood) {
    theatre.moodT += dt;
    const dur = MOOD_DURATION[mood];
    if (theatre.moodT >= dur) {
      theatre.mood = null;
      theatre.moodT = 0;
    } else {
      const u = clamp01(theatre.moodT / dur);
      // Hurt stabs in hard and rings out; cheer and panic breathe across the window.
      env = mood === "hurt" ? Math.pow(Math.sin(Math.PI * u), 0.55) : Math.sin(Math.PI * u);
    }
  }
  const cheer = mood === "cheer" ? env : 0;
  const hurt = mood === "hurt" ? env : 0;
  const worry = mood === "worry" ? env : 0;
  const moodT = mood ? theatre.moodT : 0;

  theatre.surgeons.forEach((s, idx) => {
    const phase = idx * 1.9;
    const side = idx === 0 ? 1 : -1;
    const breathe = Math.sin(time * 1.5 + phase) * 0.012;
    const cheerPump = cheer * (0.86 + 0.14 * Math.sin(moodT * 11 + phase));
    const hurtShudder = Math.sin(time * 34 + phase);
    const worryWobble = Math.sin(moodT * 15 + phase);

    // Torso: straighten up and bounce for a heal; recoil and tremble for a
    // wrong fix; lean right in and bob anxiously on a timeout.
    s.torso.rotation.x =
      s.baseLean +
      breathe -
      cheer * 0.34 -
      hurt * 0.36 +
      worry * 0.24 +
      alarm * 0.015 * Math.sin(time * 5.2 + phase);
    s.torso.rotation.z =
      Math.sin(time * 0.7 + phase) * 0.008 + side * hurt * 0.13 + worry * worryWobble * 0.045;
    s.torso.position.x = side * hurt * 0.05 + worry * Math.sin(moodT * 17 + phase) * 0.018;
    s.torso.position.y =
      1.1 +
      Math.abs(Math.sin(time * 1.5 + phase)) * 0.004 +
      cheer * 0.075 * Math.abs(Math.sin(moodT * 10 + phase)) +
      hurt * 0.07 +
      worry * 0.025 * Math.abs(Math.sin(moodT * 12 + phase));
    s.root.position.y =
      cheer * 0.09 * Math.abs(Math.sin(moodT * 9 + idx * 1.4)) +
      hurt * 0.05 * Math.abs(Math.sin(moodT * 22 + idx));

    const glance = alarm > 0.1 ? Math.sin(time * 2.2 + phase) * 0.1 * alarm : 0;
    s.head.rotation.x =
      s.baseHeadX +
      Math.sin(time * 0.85 + phase) * 0.02 -
      cheer * 0.34 -
      hurt * 0.48 +
      worry * 0.16;
    s.head.rotation.y =
      s.baseHeadY +
      Math.sin(time * 0.45 + phase) * 0.06 +
      side * hurt * 0.22 +
      hurtShudder * 0.12 * hurt +
      worry * Math.sin(moodT * 6.5 + phase * 1.7) * 0.32 +
      glance;
    s.head.rotation.z =
      s.baseHeadZ +
      Math.sin(time * 0.65 + phase) * 0.015 +
      Math.sin(moodT * 12 + phase) * 0.1 * cheer +
      hurtShudder * 0.13 * hurt +
      side * hurt * 0.1 +
      worry * Math.sin(moodT * 7.5 + phase) * 0.08;
    s.head.position.y = 0.88 + Math.sin(time * 1.5 + phase) * 0.002 + hurt * 0.035 - cheer * 0.01;

    // Arms: thrown up in celebration on a heal, flung back on a wrong fix,
    // pumping fast over the patient during a timeout. The mood rotation is
    // applied in torso space so it swings the whole articulated arm.
    const liftX = -cheerPump * 1.33 - hurt * 0.78 + worry * worryWobble * 0.1;
    const spreadY = side * (cheerPump * 0.5 + hurt * 0.4 + worry * 0.08);
    const tiltZ = side * (cheerPump * 0.24 - hurt * 0.18);
    _e.set(liftX, spreadY, tiltZ);
    _qMood.setFromEuler(_e);
    _e.set(
      Math.sin(time * 1.9 + phase) * 0.03 + Math.sin(time * 4.1 + phase * 0.4) * 0.015 + cheer * 0.12 - hurt * 0.12,
      Math.sin(time * 1.3 + phase + 0.7) * 0.02,
      Math.sin(time * 1.6 + phase + 1.1) * 0.02 + worry * worryWobble * 0.07,
    );
    _q.setFromEuler(_e);
    s.armL.quaternion.copy(_qMood).multiply(s.baseArmL).multiply(_q);
    _e.set(
      Math.sin(time * 1.7 + phase + 1.2) * 0.03 + Math.sin(time * 3.8 + phase * 0.5) * 0.015 + cheer * 0.12 - hurt * 0.12,
      Math.sin(time * 1.25 + phase + 0.2) * 0.02,
      Math.sin(time * 1.5 + phase + 2.1) * 0.02 + worry * worryWobble * 0.07,
    );
    _q.setFromEuler(_e);
    s.armR.quaternion.copy(_qMood).multiply(s.baseArmR).multiply(_q);

    _e.set(
      Math.sin(time * 2.6 + phase) * 0.05 +
        cheer * (0.28 + 0.18 * Math.sin(moodT * 13 + phase)) -
        hurt * (0.34 + 0.22 * Math.sin(time * 28 + phase)) +
        worry * worryWobble * 0.18,
      Math.sin(time * 2.1 + phase + 0.5) * 0.04 + hurtShudder * 0.1 * hurt,
      Math.sin(time * 2.3 + phase + 0.9) * 0.05 +
        side * worry * worryWobble * 0.16 +
        side * hurt * 0.12,
    );
    _q.setFromEuler(_e);
    s.forearmL.quaternion.copy(s.baseForearmL).multiply(_q);
    _e.set(
      Math.sin(time * 2.4 + phase + 1.4) * 0.05 +
        cheer * (0.3 + 0.2 * Math.sin(moodT * 13 + phase + 1.1)) -
        hurt * (0.34 + 0.22 * Math.sin(time * 26 + phase + 0.7)) +
        worry * worryWobble * 0.18,
      Math.sin(time * 2.0 + phase + 0.9) * 0.04 - hurtShudder * 0.1 * hurt,
      Math.sin(time * 2.2 + phase + 1.9) * 0.05 -
        side * worry * worryWobble * 0.16 -
        side * hurt * 0.12,
    );
    _q.setFromEuler(_e);
    s.forearmR.quaternion.copy(s.baseForearmR).multiply(_q);

    s.handL.rotation.x =
      Math.sin(time * 3.1 + phase) * 0.08 +
      cheer * (0.36 + 0.3 * Math.sin(moodT * 15 + phase)) -
      hurt * (0.36 + 0.25 * Math.sin(time * 36 + phase)) +
      worry * Math.sin(moodT * 19 + phase) * 0.32;
    s.handL.rotation.z =
      Math.sin(time * 2.5 + phase + 0.4) * 0.06 +
      cheer * Math.sin(moodT * 14 + phase) * 0.36 +
      worry * Math.sin(moodT * 17 + phase + 0.5) * 0.22 +
      hurtShudder * 0.18 * hurt;
    s.handR.rotation.x =
      Math.sin(time * 2.9 + phase + 0.8) * 0.08 +
      cheer * (0.36 + 0.3 * Math.sin(moodT * 15 + phase + 1.2)) -
      hurt * (0.36 + 0.25 * Math.sin(time * 32 + phase + 0.9)) +
      worry * Math.sin(moodT * 19 + phase + 1.1) * 0.32;
    s.handR.rotation.z =
      Math.sin(time * 2.4 + phase + 1.3) * 0.06 +
      cheer * Math.sin(moodT * 14 + phase + 0.8) * 0.36 +
      worry * Math.sin(moodT * 17 + phase + 1.6) * 0.22 -
      hurtShudder * 0.18 * hurt;

    // Eyes and brows: wide-eyed alarm, squeezed-shut flinches and happy eyes.
    const cycleLen = alarm > 0.5 ? 1.7 : 3.6;
    const cycle = (time + idx * 1.7 + phase) % cycleLen;
    const blink = cycle > cycleLen - 0.12 ? 0.12 : 1;
    const eyeY = blink * (1 - 0.32 * cheer - 0.35 * hurt - 0.15 * worry);
    for (const eye of s.eyes) eye.scale.set(1, Math.max(0.12, eyeY), 1);
    const worried = Math.max(worry, hurt, alarm * 0.7);
    s.browL.rotation.z = 0.3 * worried - 0.16 * cheer;
    s.browR.rotation.z = -0.3 * worried + 0.16 * cheer;
    s.browL.position.y = 0.076 + 0.012 * cheer + 0.004 * worried;
    s.browR.position.y = 0.076 + 0.012 * cheer + 0.004 * worried;
  });
}

/** Lamp breathing, saline sway, drifting dust, clock hands, surgeons — and the alarm. */
export function updateTheatre(theatre: Theatre, time: number, dt: number, alarm = 0): void {
  const a = clamp01(alarm);
  const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);
  const k = 0.96 + 0.04 * Math.sin(time * 9.1) * Math.sin(time * 5.3);
  theatre.lampGlowMat.color.copy(WARM.glow).lerp(ALARM.glow, a);
  theatre.lampGlowMat.opacity = 0.26 * k * (1 - 0.25 * a);
  theatre.lampLight.color.copy(WARM.light).lerp(ALARM.light, a);
  theatre.lampLight.intensity = LIGHT_REST.lamp * (0.97 + 0.03 * Math.sin(time * 7.7)) * (1 - 0.3 * a * (0.6 + 0.4 * pulse));
  theatre.lampDiscMat.color.copy(WARM.disc).lerp(ALARM.disc, a);
  theatre.lampPodsMat.color.copy(WARM.pods).lerp(ALARM.pods, a);
  theatre.coneMat.color.copy(WARM.cone).lerp(ALARM.cone, a);
  theatre.coneMat.opacity = 0.055 + 0.03 * a * pulse;
  theatre.panelMat.emissive.copy(WARM.panel).lerp(ALARM.red, a);
  theatre.panelMat.emissiveIntensity = 0.55 + a * (0.35 + 0.35 * pulse);
  theatre.railMat.emissive.copy(WARM.rail).lerp(ALARM.red, a);
  theatre.railMat.emissiveIntensity = 0.25 + a * 0.6 * pulse;
  theatre.alarmLight.intensity = a * (55 + 25 * pulse);

  // Tint the room lights red under the alarm; exact resting values at a = 0.
  theatre.ambientLight.color.copy(WARM.ambient).lerp(ALARM.lightWarm, a);
  theatre.ambientLight.intensity = LIGHT_REST.ambient + (LIGHT_ALARM.ambient - LIGHT_REST.ambient) * a;
  theatre.hemiLight.color.copy(WARM.hemiSky).lerp(ALARM.lightWarm, a);
  theatre.hemiLight.groundColor.copy(WARM.hemiGround).lerp(ALARM.lightCool, a);
  theatre.hemiLight.intensity = LIGHT_REST.hemi + (LIGHT_ALARM.hemi - LIGHT_REST.hemi) * a;
  theatre.keyLight.color.copy(WARM.key).lerp(ALARM.key, a);
  theatre.keyLight.intensity = LIGHT_REST.key + (LIGHT_ALARM.key - LIGHT_REST.key) * a;
  theatre.fillLight.color.copy(WARM.fill).lerp(ALARM.lightWarm, a);
  theatre.fillLight.intensity = LIGHT_REST.fill + (LIGHT_ALARM.fill - LIGHT_REST.fill) * a;
  theatre.rimLight.color.copy(WARM.rim).lerp(ALARM.key, a);
  theatre.rimLight.intensity = LIGHT_REST.rim + (LIGHT_ALARM.rim - LIGHT_REST.rim) * a;

  theatre.ivBag.rotation.z = Math.sin(time * 0.9) * 0.05;
  // The wall clock ticks slowly.
  theatre.clockMinute.rotation.z = -1.15 - time * 0.008;
  theatre.clockHour.rotation.z = 1.0 - time * 0.0007;

  animateSurgeons(theatre, time, dt, a);

  const attr = theatre.dust.geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = attr.array as Float32Array;
  for (let i = 0; i < arr.length / 3; i++) {
    arr[i * 3 + 1] += dt * (0.05 + (i % 5) * 0.012);
    arr[i * 3] += Math.sin(time * 0.5 + i) * dt * 0.03;
    if (arr[i * 3 + 1] > 7.2) arr[i * 3 + 1] = 1.5;
  }
  attr.needsUpdate = true;
}

// ── Vitals monitor ───────────────────────────────────────────────────────────

/** One PQRST complex in [0, 1): a small P bump, the QRS spike, the T wave. */
function ekgPulse(u: number): number {
  const g = (c: number, w: number) => Math.exp(-((u - c) ** 2) / (2 * w * w));
  return 0.12 * g(0.18, 0.03) + g(0.4, 0.014) - 0.28 * g(0.46, 0.02) + 0.24 * g(0.66, 0.045);
}

/** Beats per second for an urgency (0 = resting, 1 = critical). */
const beatRate = (urgency: number) => 0.9 + urgency * 1.3;

/** Current strength (0..1) of the heartbeat — drives the patient's heart lamp in step with the monitor. */
export function ekgBeat(time: number, urgency: number): number {
  const u = (time * beatRate(urgency)) % 1;
  return Math.max(0, ekgPulse(u));
}

/** Redraw the monitor: a scrolling trace that races and turns red as the patient's vitals drop. */
export function drawEkg(theatre: Theatre, time: number, urgency: number, flatline: boolean): void {
  const { canvas, ctx, texture } = theatre.screen;
  if (!ctx) return;
  const W = canvas.width;
  const H = canvas.height;
  ctx.fillStyle = "#06141b";
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(45,212,191,0.1)";
  ctx.lineWidth = 1;
  for (let x = 0; x <= W; x += 16) {
    ctx.beginPath();
    ctx.moveTo(x + 0.5, 0);
    ctx.lineTo(x + 0.5, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y + 0.5);
    ctx.lineTo(W, y + 0.5);
    ctx.stroke();
  }

  const col = new THREE.Color(0x4ade80);
  if (urgency < 0.5) col.lerp(new THREE.Color(0xfbbf24), urgency * 2);
  else col.setHex(0xfbbf24).lerp(new THREE.Color(0xef4444), (urgency - 0.5) * 2);
  const hex = `#${col.getHexString()}`;
  const base = H * 0.6;
  const amp = H * 0.24 * (0.85 + urgency * 0.35);
  const cycles = 2.4;
  const off = (time * beatRate(urgency)) / cycles;
  ctx.strokeStyle = flatline ? "#ef4444" : hex;
  ctx.lineWidth = 2.5;
  ctx.shadowColor = flatline ? "#ef4444" : hex;
  ctx.shadowBlur = 8;
  ctx.beginPath();
  for (let x = 0; x <= W; x += 2) {
    let u = (x / W) * cycles - off;
    u -= Math.floor(u);
    const y = flatline ? base : base - ekgPulse(u) * amp;
    if (x === 0) ctx.moveTo(x, y);
    else ctx.lineTo(x, y);
  }
  ctx.stroke();
  ctx.shadowBlur = 0;

  ctx.textAlign = "left";
  ctx.textBaseline = "top";
  ctx.fillStyle = flatline ? "#ef4444" : "#e2fbf7";
  ctx.font = `700 14px ${theatre.fontFamily}`;
  ctx.fillText(flatline ? "---" : `${Math.round(54 + urgency * 84)}`, 8, 6);
  ctx.fillStyle = "rgba(148,163,184,0.9)";
  ctx.font = `600 9px ${theatre.fontFamily}`;
  ctx.fillText("BPM", 8, 22);
  texture.needsUpdate = true;
}