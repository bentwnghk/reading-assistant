/**
 * Error Surgery 3D — procedural sets and props (no Three.js scene state):
 * the robot patient who "carries" the sentence, and the operating theatre
 * around them — tiled walls, the surgical lamp, a vitals monitor, an IV stand
 * and the instrument tray. Built from primitives and canvas textures only
 * (no network assets). `buildPatient` / `buildTheatre` return the handles the
 * scene animates each frame (`updateTheatre`, `drawEkg`).
 */
import * as THREE from "three";
import { Rig, makeGlowTexture, roundRectPath, type ActorRig } from "./grammar3dShared";

/** Top of the table's mattress — where the patient sits (the patient rig's y = 0). */
export const TABLE_TOP_Y = 1.16;

const box = (w: number, h: number, d: number) => new THREE.BoxGeometry(w, h, d);
const sphere = (r: number, w = 14, h = 10) => new THREE.SphereGeometry(r, w, h);
const cyl = (rt: number, rb: number, h: number, seg = 12) => new THREE.CylinderGeometry(rt, rb, h, seg);

// ── Patient ──────────────────────────────────────────────────────────────────

export interface PatientRig extends ActorRig {
  /** Pivot at the hips — breathes. */
  torso: THREE.Group;
  /** Pivot at the neck — nods, shakes, droops. */
  head: THREE.Group;
  armL: THREE.Group;
  armR: THREE.Group;
  kneeL: THREE.Group;
  kneeR: THREE.Group;
  /** Eye groups — scale y toward 0 to blink. */
  eyes: THREE.Group[];
  /** Driven directly by the scene (cyan → green → red), never flash-white. */
  eyeMats: THREE.MeshStandardMaterial[];
  /** A torus arc: rotation.z = PI is a smile, 0 a frown. */
  mouth: THREE.Mesh;
  heart: THREE.Mesh;
  heartMat: THREE.MeshStandardMaterial;
  antennaMat: THREE.MeshStandardMaterial;
}

/**
 * A friendly training robot ~2.2 units tall, sitting on the table edge and
 * facing local +z (the camera), thighs along the table top and shins hanging
 * over the front edge. Built around a seat at y = 0 so the scene only has to
 * place it on `TABLE_TOP_Y`.
 */
export function buildPatient(): PatientRig {
  const r = new Rig();
  const shell = r.mat(0xf1f7f8, { roughness: 0.45, metalness: 0.12 });
  const teal = r.mat(0x2dd4bf, { emissive: 0x0f766e, emissiveIntensity: 0.35, roughness: 0.5 });
  const dark = r.mat(0x1e293b, { roughness: 0.6 });
  const screen = r.mat(0x0b1f2a, { roughness: 0.3, metalness: 0.2 });
  const sheet = r.mat(0xd1fae5, { roughness: 0.95 });
  const steel = r.mat(0xe2e8f0, { metalness: 0.7, roughness: 0.3 });
  const cheek = r.mat(0xf9a8d4, { roughness: 1 });
  const mouthMat = r.mat(0x0f766e, { emissive: 0x2dd4bf, emissiveIntensity: 0.7, roughness: 0.4 });
  const eyeMats = [r.eyeMat(0x38bdf8, 2.2), r.eyeMat(0x38bdf8, 2.2)];
  const heartMat = r.eyeMat(0x4ade80, 1.8);
  const antennaMat = r.eyeMat(0xf472b6, 1.4);

  // Torso — pivots at the hips so it can breathe.
  const torso = r.add(new THREE.Group());
  r.add(new THREE.Mesh(box(1.0, 0.32, 0.8), shell), torso, 0, 0.16, 0);
  r.add(new THREE.Mesh(box(0.96, 0.86, 0.66), shell), torso, 0, 0.78, 0);
  r.add(new THREE.Mesh(box(0.6, 0.4, 0.06), teal), torso, 0, 0.84, 0.34);
  r.add(new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.035, 8, 20), steel), torso, 0, 0.84, 0.39);
  const heart = r.add(new THREE.Mesh(sphere(0.075, 12, 10), heartMat), torso, 0, 0.84, 0.4);
  for (const x of [-0.6, 0.6]) r.add(new THREE.Mesh(sphere(0.17, 12, 10), teal), torso, x, 1.12, 0);
  // A blanket over the lap.
  r.add(new THREE.Mesh(box(1.12, 0.14, 1.0), sheet), torso, 0, 0.38, 0.2);

  // Head — pivots at the neck.
  const head = r.add(new THREE.Group(), torso, 0, 1.24, 0);
  r.add(new THREE.Mesh(cyl(0.14, 0.16, 0.16, 10), dark), head, 0, 0.06, 0);
  const skull = r.add(new THREE.Mesh(sphere(1, 20, 16), shell), head, 0, 0.52, 0);
  skull.scale.set(0.46, 0.4, 0.42);
  r.add(new THREE.Mesh(box(0.62, 0.4, 0.08), screen), head, 0, 0.54, 0.37);
  const eyes: THREE.Group[] = [];
  eyeMats.forEach((m, i) => {
    const g = r.add(new THREE.Group(), head, i === 0 ? -0.16 : 0.16, 0.58, 0.42);
    const eye = new THREE.Mesh(cyl(0.075, 0.075, 0.03, 14), m);
    eye.rotation.x = Math.PI / 2;
    g.add(eye);
    eyes.push(g);
  });
  const mouth = r.add(
    new THREE.Mesh(new THREE.TorusGeometry(0.1, 0.022, 6, 14, Math.PI), mouthMat),
    head,
    0,
    0.45,
    0.42,
  );
  mouth.rotation.z = Math.PI;
  for (const x of [-0.27, 0.27]) {
    const c = r.add(new THREE.Mesh(cyl(0.055, 0.055, 0.02, 12), cheek), head, x, 0.47, 0.4);
    c.rotation.x = Math.PI / 2;
  }
  for (const x of [-0.45, 0.45]) {
    const ear = r.add(new THREE.Mesh(cyl(0.1, 0.1, 0.08, 12), teal), head, x, 0.52, 0);
    ear.rotation.z = Math.PI / 2;
  }
  r.add(new THREE.Mesh(cyl(0.025, 0.025, 0.26, 8), dark), head, 0.12, 0.98, 0);
  r.add(new THREE.Mesh(sphere(0.07, 10, 8), antennaMat), head, 0.12, 1.13, 0);

  // Arms — shoulder pivots; at rest the hands lie on the lap.
  const arm = (x: number) => {
    const pivot = r.add(new THREE.Group(), torso, x, 1.1, 0);
    r.add(new THREE.Mesh(cyl(0.1, 0.09, 0.5, 10), shell), pivot, 0, -0.3, 0);
    r.add(new THREE.Mesh(sphere(0.12, 12, 10), teal), pivot, 0, -0.6, 0);
    pivot.rotation.x = -0.55;
    return pivot;
  };
  const armL = arm(-0.6);
  const armR = arm(0.6);

  // Legs — the thigh lies along the table top, the shin hangs over the edge (the knee pivots swing).
  const leg = (x: number) => {
    const hip = r.add(new THREE.Group(), r.root, x, 0.14, 0.3);
    r.add(new THREE.Mesh(box(0.34, 0.28, 0.78), shell), hip, 0, -0.02, 0.36);
    const knee = r.add(new THREE.Group(), hip, 0, -0.06, 0.78);
    r.add(new THREE.Mesh(cyl(0.11, 0.1, 0.62, 10), shell), knee, 0, -0.33, 0);
    r.add(new THREE.Mesh(box(0.26, 0.14, 0.4), teal), knee, 0, -0.7, 0.08);
    return knee;
  };
  const kneeL = leg(-0.27);
  const kneeR = leg(0.27);

  return {
    root: r.root,
    mats: r.mats,
    baseEmissive: r.baseEmissive,
    baseIntensity: r.baseIntensity,
    torso,
    head,
    armL,
    armR,
    kneeL,
    kneeR,
    eyes,
    eyeMats,
    mouth,
    heart,
    heartMat,
    antennaMat,
  };
}

// ── Theatre ──────────────────────────────────────────────────────────────────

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
  coneMat: THREE.MeshBasicMaterial;
  panelMat: THREE.MeshStandardMaterial;
  railMat: THREE.MeshStandardMaterial;
  /** Red alarm light behind the table — dark until `updateTheatre` raises the alarm. */
  alarmLight: THREE.PointLight;
  screen: MonitorScreen;
  ivBag: THREE.Mesh;
  /** Stainless instrument tray (unit width) — the scene scales x to span the implant row. */
  tray: THREE.Group;
  dust: THREE.Points;
  fontFamily: string;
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

/** Dark teal vinyl floor tiles with lighter grout. */
function makeFloorTiles(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#08171c";
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const cell = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * cell + 3;
      const y = r * cell + 3;
      const w = cell - 6;
      const h = cell - 6;
      ctx.fillStyle = `hsl(190 24% ${16 + Math.random() * 5}%)`;
      roundRectPath(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(x + 6, y + 6, w - 12, 3);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(x + 6, y + h - 9, w - 12, 3);
      for (let i = 0; i < 40; i++) {
        ctx.fillStyle = `rgba(255,255,255,${0.02 + Math.random() * 0.04})`;
        ctx.fillRect(x + Math.random() * w, y + Math.random() * h, 2, 2);
      }
    }
  }
  return canvas;
}

/** Pale sea-green wall tiles, offset like bricks, on a darker grout. */
function makeWallTiles(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#7fa6ab";
  ctx.fillRect(0, 0, size, size);
  const rows = 8;
  const bh = size / rows;
  const bw = size / 4;
  for (let r = 0; r < rows; r++) {
    const offset = (r % 2) * (bw / 2);
    for (let c = -1; c < 5; c++) {
      const x = c * bw + offset + 3;
      const y = r * bh + 3;
      const w = bw - 6;
      const h = bh - 6;
      ctx.fillStyle = `hsl(176 32% ${78 + Math.random() * 6}%)`;
      roundRectPath(ctx, x, y, w, h, 5);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.35)";
      ctx.fillRect(x + 4, y + 4, w - 8, 3);
      ctx.fillStyle = "rgba(0,0,0,0.08)";
      ctx.fillRect(x + 4, y + h - 7, w - 8, 3);
    }
  }
  return canvas;
}

// ── Build ────────────────────────────────────────────────────────────────────

export function buildTheatre(fontFamily: string): Theatre {
  const group = new THREE.Group();
  const steel = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, metalness: 0.85, roughness: 0.3 });

  // Room: floor, back wall, ceiling, a teal dado rail and two X-ray light panels.
  const floorTex = finish(makeFloorTiles(), 11, 8);
  const floor = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 32),
    new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.55, metalness: 0.1 }),
  );
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(0, 0, 10);
  group.add(floor);
  const wallTex = finish(makeWallTiles(), 15, 4.5);
  const wall = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 14),
    new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.8 }),
  );
  wall.position.set(0, 6, -4.6);
  group.add(wall);
  const ceiling = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 32),
    new THREE.MeshStandardMaterial({ color: 0xdfe9ea, roughness: 1 }),
  );
  ceiling.rotation.x = Math.PI / 2;
  ceiling.position.set(0, 13, 10);
  group.add(ceiling);
  const railMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, emissive: 0x0f766e, emissiveIntensity: 0.25, roughness: 0.5 });
  const rail = new THREE.Mesh(new THREE.BoxGeometry(44, 0.16, 0.06), railMat);
  rail.position.set(0, 3.6, -4.56);
  group.add(rail);
  const panelMat = new THREE.MeshStandardMaterial({ color: 0x0c4a6e, emissive: 0x38bdf8, emissiveIntensity: 0.55, roughness: 0.3 });
  const ribMat = new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.5 });
  for (const x of [-6.4, 6.4]) {
    const frame = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.3, 0.1), steel);
    frame.position.set(x, 5.4, -4.56);
    group.add(frame);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.6, 2.0), panelMat);
    panel.position.set(x, 5.4, -4.5);
    group.add(panel);
    for (let i = 0; i < 4; i++) {
      const rib = new THREE.Mesh(new THREE.PlaneGeometry(1.1 - i * 0.1, 0.08), ribMat);
      rib.position.set(x, 5.9 - i * 0.3, -4.49);
      group.add(rib);
    }
  }

  // Operating table — its own group so the layout can place it.
  const table = new THREE.Group();
  const base = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.1, 1.2), steel);
  base.position.y = 0.05;
  table.add(base);
  const column = new THREE.Mesh(new THREE.BoxGeometry(1.2, 0.94, 0.9), steel);
  column.position.y = 0.57;
  table.add(column);
  const top = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.14, 1.7), steel);
  top.position.y = 1.03;
  table.add(top);
  const pad = new THREE.Mesh(new THREE.BoxGeometry(3.0, 0.08, 1.55), new THREE.MeshStandardMaterial({ color: 0xcfede9, roughness: 0.9 }));
  pad.position.y = 1.12;
  table.add(pad);
  group.add(table);

  // Surgical lamp: a ceiling arm, a dish with a glowing underside, a light cone down to the table.
  const lamp = new THREE.Group();
  lamp.position.set(0.6, 7.7, 0.2);
  const mount = new THREE.Mesh(cyl(0.09, 0.09, 5.2, 10), steel);
  mount.position.y = 2.6;
  lamp.add(mount);
  lamp.add(new THREE.Mesh(new THREE.CylinderGeometry(1.25, 1.05, 0.34, 28), new THREE.MeshStandardMaterial({ color: 0xe7edf2, metalness: 0.5, roughness: 0.4 })));
  const lip = new THREE.Mesh(new THREE.TorusGeometry(1.12, 0.05, 8, 36), steel);
  lip.rotation.x = Math.PI / 2;
  lip.position.y = -0.17;
  lamp.add(lip);
  const lampDiscMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
  const lampDisc = new THREE.Mesh(new THREE.CircleGeometry(1.0, 32), lampDiscMat);
  lampDisc.rotation.x = Math.PI / 2;
  lampDisc.position.y = -0.175;
  lamp.add(lampDisc);
  const lampGlowMat = new THREE.SpriteMaterial({
    map: makeGlowTexture(),
    color: 0xfff1c9,
    transparent: true,
    opacity: 0.55,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const lampGlow = new THREE.Sprite(lampGlowMat);
  lampGlow.scale.set(4.6, 4.6, 1);
  lampGlow.position.y = -0.3;
  lamp.add(lampGlow);
  const coneH = 6.1;
  const coneMat = new THREE.MeshBasicMaterial({
    color: 0xfff0c8,
    transparent: true,
    opacity: 0.06,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(2.4, coneH, 28, 1, true), coneMat);
  cone.position.y = -0.17 - coneH / 2;
  lamp.add(cone);
  const lampLight = new THREE.PointLight(0xfff1d6, 70, 20, 2);
  lampLight.position.y = -0.5;
  lamp.add(lampLight);
  group.add(lamp);

  // The alarm: a red light behind the table, dark until the scene raises it (Mastery).
  const alarmLight = new THREE.PointLight(0xff5a4d, 0, 18, 2);
  alarmLight.position.set(0, 7.0, -1.8);
  group.add(alarmLight);

  // Vitals monitor on a stand, turned a little toward the table.
  const monitor = new THREE.Group();
  monitor.position.set(3.3, 0, -0.6);
  monitor.rotation.y = -0.3;
  const mBase = new THREE.Mesh(cyl(0.45, 0.5, 0.08, 16), steel);
  mBase.position.y = 0.04;
  monitor.add(mBase);
  const pole = new THREE.Mesh(cyl(0.05, 0.05, 2.0, 10), steel);
  pole.position.y = 1.0;
  monitor.add(pole);
  const body = new THREE.Mesh(box(1.7, 1.05, 0.16), new THREE.MeshStandardMaterial({ color: 0xe7edf2, roughness: 0.5 }));
  body.position.y = 2.35;
  monitor.add(body);
  const screenCanvas = document.createElement("canvas");
  screenCanvas.width = 256;
  screenCanvas.height = 128;
  const screenTexture = new THREE.CanvasTexture(screenCanvas);
  screenTexture.colorSpace = THREE.SRGBColorSpace;
  const screenMesh = new THREE.Mesh(new THREE.PlaneGeometry(1.5, 0.85), new THREE.MeshBasicMaterial({ map: screenTexture }));
  screenMesh.position.set(-0.04, 2.37, 0.085);
  monitor.add(screenMesh);
  const knobMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.5 });
  for (const y of [2.0, 2.2]) {
    const knob = new THREE.Mesh(cyl(0.05, 0.05, 0.04, 10), knobMat);
    knob.rotation.x = Math.PI / 2;
    knob.position.set(0.72, y, 0.09);
    monitor.add(knob);
  }
  group.add(monitor);

  // IV stand with a bag of saline.
  const iv = new THREE.Group();
  iv.position.set(-3.1, 0, 0.2);
  const ivBase = new THREE.Mesh(cyl(0.35, 0.4, 0.06, 16), steel);
  ivBase.position.y = 0.03;
  iv.add(ivBase);
  const ivPole = new THREE.Mesh(cyl(0.04, 0.04, 3.2, 8), steel);
  ivPole.position.y = 1.6;
  iv.add(ivPole);
  const bar = new THREE.Mesh(cyl(0.03, 0.03, 0.7, 8), steel);
  bar.rotation.z = Math.PI / 2;
  bar.position.y = 3.2;
  iv.add(bar);
  const ivBag = new THREE.Mesh(
    box(0.34, 0.5, 0.12),
    new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.75, roughness: 0.2 }),
  );
  ivBag.position.set(-0.28, 2.9, 0);
  iv.add(ivBag);
  const tube = new THREE.Mesh(
    cyl(0.012, 0.012, 1.5, 6),
    new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.8, roughness: 0.3 }),
  );
  tube.position.set(-0.28, 1.9, 0);
  iv.add(tube);
  group.add(iv);

  // Instrument tray (unit width — scaled per layout), with a teal cloth.
  const tray = new THREE.Group();
  const trayMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.25 });
  tray.add(new THREE.Mesh(box(1, 0.08, 1.5), trayMat));
  for (const z of [-0.72, 0.72]) {
    const lip = new THREE.Mesh(box(1, 0.1, 0.06), trayMat);
    lip.position.set(0, 0.06, z);
    tray.add(lip);
  }
  const cloth = new THREE.Mesh(box(1, 0.03, 1.3), new THREE.MeshStandardMaterial({ color: 0x5eead4, roughness: 0.95 }));
  cloth.position.y = 0.055;
  tray.add(cloth);
  group.add(tray);

  // Lights
  group.add(new THREE.AmbientLight(0xb7d2d6, 0.95));
  group.add(new THREE.HemisphereLight(0xe0f5f5, 0x134e4a, 0.8));
  const key = new THREE.DirectionalLight(0xfff5e6, 1.7);
  key.position.set(1, 10, 8);
  group.add(key);
  const fill = new THREE.DirectionalLight(0x7fd6d6, 0.6);
  fill.position.set(-8, 5, 6);
  group.add(fill);
  const rim = new THREE.DirectionalLight(0xffffff, 0.7);
  rim.position.set(0, 7, -6);
  group.add(rim);

  // Dust motes drifting up through the lamplight.
  const dustCount = 140;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = -2.5 + Math.random() * 6;
    dustPos[i * 3 + 1] = 1.3 + Math.random() * 5.9;
    dustPos[i * 3 + 2] = -1.6 + Math.random() * 3.8;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dust = new THREE.Points(
    dustGeo,
    new THREE.PointsMaterial({
      color: 0xfff3d6,
      size: 0.06,
      transparent: true,
      opacity: 0.55,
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
    lampLight,
    lampGlow,
    lampGlowMat,
    lampDiscMat,
    coneMat,
    panelMat,
    railMat,
    alarmLight,
    screen: { canvas: screenCanvas, texture: screenTexture, ctx: screenCanvas.getContext("2d") },
    ivBag,
    tray,
    dust,
    fontFamily,
  };
}

// ── Mood ─────────────────────────────────────────────────────────────────────

/** Resting colours and what each becomes under the alarm (Mastery's critical patient). */
const WARM = {
  light: new THREE.Color(0xfff1d6),
  glow: new THREE.Color(0xfff1c9),
  disc: new THREE.Color(0xfff6dc),
  cone: new THREE.Color(0xfff0c8),
  panel: new THREE.Color(0x38bdf8),
  rail: new THREE.Color(0x0f766e),
};
const ALARM = {
  light: new THREE.Color(0xff9e8a),
  glow: new THREE.Color(0xff8f7a),
  disc: new THREE.Color(0xffb3a0),
  cone: new THREE.Color(0xff9f8c),
  red: new THREE.Color(0xef4444),
};
const clamp01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * Lamp breathing, saline sway, drifting dust — and the alarm. `alarm` (0..1)
 * blends the room from its warm resting light to the critical mood: the lamp
 * turns red and sullen, the X-ray panels and dado rail flash red, and the
 * alarm light behind the table pulses like a siren.
 */
export function updateTheatre(theatre: Theatre, time: number, dt: number, alarm = 0): void {
  const a = clamp01(alarm);
  const pulse = 0.5 + 0.5 * Math.sin(time * 7.5);
  const k = 0.96 + 0.04 * Math.sin(time * 9.1) * Math.sin(time * 5.3);
  theatre.lampGlowMat.color.copy(WARM.glow).lerp(ALARM.glow, a);
  theatre.lampGlowMat.opacity = 0.5 * k * (1 - 0.25 * a);
  theatre.lampLight.color.copy(WARM.light).lerp(ALARM.light, a);
  theatre.lampLight.intensity = 70 * (0.97 + 0.03 * Math.sin(time * 7.7)) * (1 - 0.3 * a * (0.6 + 0.4 * pulse));
  theatre.lampDiscMat.color.copy(WARM.disc).lerp(ALARM.disc, a);
  theatre.coneMat.color.copy(WARM.cone).lerp(ALARM.cone, a);
  theatre.coneMat.opacity = 0.06 + 0.03 * a * pulse;
  theatre.panelMat.emissive.copy(WARM.panel).lerp(ALARM.red, a);
  theatre.panelMat.emissiveIntensity = 0.55 + a * (0.35 + 0.35 * pulse);
  theatre.railMat.emissive.copy(WARM.rail).lerp(ALARM.red, a);
  theatre.railMat.emissiveIntensity = 0.25 + a * 0.6 * pulse;
  theatre.alarmLight.intensity = a * (26 + 14 * pulse);
  theatre.ivBag.rotation.z = Math.sin(time * 0.9) * 0.05;
  const attr = theatre.dust.geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = attr.array as Float32Array;
  for (let i = 0; i < arr.length / 3; i++) {
    arr[i * 3 + 1] += dt * (0.05 + (i % 5) * 0.012);
    arr[i * 3] += Math.sin(time * 0.5 + i) * dt * 0.03;
    if (arr[i * 3 + 1] > 7.2) arr[i * 3 + 1] = 1.3;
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
