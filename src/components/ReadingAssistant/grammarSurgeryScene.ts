/**
 * Error Surgery 3D — operating-theatre scene controller (Three.js).
 *
 * The theatre is a bright, clean operating room (a human surgical team — two
 * surgeons working over a patient lying on the operating table under the
 * surgical lamp). The sentence to repair is projected on the back wall behind
 * them as a hologram of word cards — one flat, camera-facing card per word,
 * wrapped over several lines by `grammarSurgeryLayout.ts`. A scanner sweep
 * marks the diagnosed word; four
 * labelled implants then rise from the instrument tray anchored close to the
 * bottom edge of the frame (freeing the height for a close view of the team),
 * and the chosen one flies up to replace the bad card so the sentence
 * re-flows, healed. The vitals monitor races and turns red as the round's time
 * runs out, and the patient and both surgeons play exaggerated one-shot
 * reactions for heal / wrong fix / timeout.
 *
 * The React component (`GrammarErrorSurgery.tsx`) owns every rule (which word
 * is wrong, which fix is right, the timer, scoring). This class only stages a
 * round and reports two events:
 *   - `onWordPick(tokenIndex)` when a word card is tapped while the round is
 *     still open (a drag or a long press is never a pick),
 *   - `onTrayPick(optionIndex)` when an implant is tapped while the tray is open.
 *
 * Public API (optional after construction):
 *   - `showSentence(tokens)` — spawn a fresh sentence hologram (new round).
 *   - `setSelectedSpan(span | null)` — the diagnosed word(s): amber, lifted, scanned.
 *   - `setHover(tokenIndex | null)` — the keyboard scanner's cursor.
 *   - `showTray(options)` / `hideTray()` — the four implants on the tray.
 *   - `setVitals(progress | null)` — time left (1 = full, 0 = none) for the
 *     monitor; null = untimed, steady.
 *   - `setCritical(on)` — Mastery's critical patient: red alarm lighting, an
 *     anxious patient, a monitor that never settles (stays across rounds).
 *   - `resolveRound(outcome, correctSpan, chosenIndex, correctIndex)` — play
 *     the exchange once the round is decided.
 *
 * Nothing here tells the player whether the diagnosed word is the error
 * before the fix is chosen — the component does not know yet either, and
 * every card is drawn identically. All geometry and textures are procedural
 * (no network assets) and every GPU resource is released in `dispose()`.
 */
import * as THREE from "three";
import {
  clamp01,
  damp,
  easeOutBack,
  easeOutCubic,
  fitText,
  makeGlowTexture,
  roundRectPath,
  roundedRect,
} from "./grammar3dShared";
import {
  MOOD_DURATION,
  TABLE_TOP_Y,
  TEAM_SCALE,
  buildPatient,
  buildTheatre,
  drawEkg,
  updateTheatre,
  type PatientRig,
  type Theatre,
} from "./grammarSurgeryRigs";
import { SURGERY_COMPACT_BELOW_ASPECT, fitSentence, surgerySpecFor, type SentenceFit } from "./grammarSurgeryLayout";

export type SurgeryOutcome = "correct" | "wrong" | "timeout";

export interface SurgerySpan {
  start: number;
  end: number;
}

export interface SurgerySceneCallbacks {
  /** A word card was tapped/clicked while the round is still open. */
  onWordPick?: (tokenIndex: number) => void;
  /** An implant was tapped/clicked while the tray is open. */
  onTrayPick?: (optionIndex: number) => void;
}

// ── Layout ───────────────────────────────────────────────────────────────────

/**
 * Two compositions of the same stage. Wide screens get a long lens with big
 * implants close to the camera; narrow (portrait phone) screens pull the
 * camera in and tuck the implant row further back so the patient stays large
 * and the sentence gets more lines of a smaller type.
 */
interface StageLayout {
  cameraZ: number;
  cameraY: number;
  lookY: number;
  /** Half-width that must stay in frame at the implant row's depth. */
  fitHalfWidth: number;
  trayZ: number;
  trayX: readonly [number, number, number, number];
  /** Implant group scale (built 1×, shrunk on narrow screens). */
  trayScale: number;
  /**
   * Target NDC y of the bottom edge of the implant row — anchored close to the
   * bottom of the frame so almost no vertical space is wasted below the four
   * implants (leaving the height for a closer view of the surgical team).
   */
  trayBottomNdc: number;
  /** Depth of the sentence hologram — projected on the back wall behind the patient. */
  holoZ: number;
  /**
   * Vertical band the hologram may occupy (world units at holoZ). Kept in the
   * clear strip above the patient and the surgeons' heads and below the
   * surgical lamp's lip so the wall projection never hides the lamp or the
   * surgical team.
   */
  holoTopY: number;
  holoBottomY: number;
  /** Floor on the lens: a very wide screen never zooms in past this. */
  minTan: number;
  tableX: number;
  tableZ: number;
  patientScale: number;
}

const WIDE: StageLayout = {
  cameraZ: 12.2,
  cameraY: 3.6,
  lookY: 2.9,
  fitHalfWidth: 6.3,
  trayZ: 4.4,
  trayX: [-4.5, -1.5, 1.5, 4.5],
  trayScale: 1,
  trayBottomNdc: -0.93,
  holoZ: -4,
  holoTopY: 8.25,
  holoBottomY: 5.55,
  minTan: 0.42,
  tableX: 0,
  tableZ: 1.4,
  patientScale: 1.03,
};

const COMPACT: StageLayout = {
  cameraZ: 9.6,
  cameraY: 3.4,
  lookY: 2.75,
  fitHalfWidth: 3.8,
  trayZ: 2.6,
  trayX: [-2.9, -0.97, 0.97, 2.9],
  trayScale: 0.63,
  trayBottomNdc: -0.93,
  holoZ: -4,
  holoTopY: 8.35,
  holoBottomY: 4.45,
  minTan: 0.5,
  tableX: 0,
  tableZ: 1.3,
  patientScale: 0.98,
};

/** Where the patient rig sits relative to the table centre (tiny nudge toward camera). */
const PATIENT_SEAT_OFFSET_Z = 0.0;

const MAX_TAN = Math.tan(THREE.MathUtils.degToRad(84));
/** Keep the implant row / tray just above the floor plane (else the floor occludes it). */
const TRAY_MIN_BOTTOM_Y = 0.075;
/** Implant label size (world units at 1×). */
const IMPLANT_W = 2.72;
const IMPLANT_H = 1.25;
/** Reference type size (canvas px) the word cards are measured and drawn at. */
const FONT_PX = 64;

const IMPLANT_COLORS = [0x22d3ee, 0xf472b6, 0xfbbf24, 0xa3e635] as const;
const IMPLANT_HEX = ["#22d3ee", "#f472b6", "#fbbf24", "#a3e635"] as const;
const LETTERS = ["A", "B", "C", "D"] as const;
const CORRECT_HEX = "#16a34a";
const WRONG_HEX = "#dc2626";
const DIM_HEX = "#94a3b8";
const CAST_HEX = "#0d9488";

const COL = {
  teal: 0x2dd4bf,
  amber: 0xfbbf24,
  red: 0xef4444,
  green: 0x4ade80,
  slate: 0x64748b,
  slab: 0x0b2430,
  slabSelected: 0x2b2210,
  slabError: 0x2e0f13,
  slabHealed: 0x0c2a1d,
};

const HEAL_COLORS = [0x4ade80, 0xffffff, 0x5eead4];
const HURT_COLORS = [0xef4444, 0x94a3b8, 0xffffff];
const SCAN_COLORS = [0x67e8f9, 0x2dd4bf, 0xffffff];
const HEART_COLORS = [0xfb7185, 0xf9a8d4, 0xffffff];

const WHITE = new THREE.Color(0xffffff);
/** Room tint: bright cool blue at rest, dark red under the Mastery alarm. */
const ROOM_NORMAL = new THREE.Color(0xd6e8f5);
const ROOM_ALARM = new THREE.Color(0x3a1114);
const ROOM = new THREE.Color();
/** Under the alarm the monitor never settles below this urgency (an amber, racing trace). */
const CRITICAL_TONE = 0.5;
const lerp = THREE.MathUtils.lerp;
const clamp = THREE.MathUtils.clamp;
const sameSpan = (a: SurgerySpan | null, b: SurgerySpan | null): boolean =>
  a === b || (!!a && !!b && a.start === b.start && a.end === b.end);

// ── Types ────────────────────────────────────────────────────────────────────

type WordState = "idle" | "hover" | "selected" | "error" | "replaced" | "dim" | "gone";

interface WordCard {
  /** Stable across a heal's re-flow (original index, or "new" for the replacement card). */
  key: string;
  group: THREE.Group;
  slab: THREE.Mesh;
  rim: THREE.Mesh;
  face: THREE.Mesh;
  hit: THREE.Mesh;
  slabMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  faceMat: THREE.MeshBasicMaterial;
  faceCanvas: HTMLCanvasElement;
  faceTexture: THREE.CanvasTexture;
  hitMat: THREE.MeshBasicMaterial;
  /** Index into the CURRENT token list (changes when the sentence re-flows). */
  index: number;
  text: string;
  w: number;
  h: number;
  textScale: number;
  state: WordState;
  born: number;
  died: number;
  glow: number;
  lift: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  shake: number;
  /** False until the card has been put at its target once (then it only glides). */
  placed: boolean;
}

type ImplantState = "idle" | "cast" | "correct" | "wrong" | "shattered" | "dim";

interface Implant {
  group: THREE.Group;
  slabMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  vialMat: THREE.MeshStandardMaterial;
  vial: THREE.Mesh;
  capMat: THREE.MeshStandardMaterial;
  haloMat: THREE.SpriteMaterial;
  cardMat: THREE.MeshBasicMaterial;
  cardCanvas: HTMLCanvasElement;
  cardTexture: THREE.CanvasTexture;
  hitMat: THREE.MeshBasicMaterial;
  index: number;
  text: string;
  state: ImplantState;
  baseColor: THREE.Color;
  baseHex: string;
  born: number;
  died: number;
  glow: number;
  halo: number;
}

interface Projectile {
  group: THREE.Group;
  orb: THREE.Mesh;
  orbMat: THREE.MeshBasicMaterial;
  glowMat: THREE.SpriteMaterial;
  active: boolean;
  from: THREE.Vector3;
  ctrl: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  size: number;
  color: THREE.Color;
  onArrive: (() => void) | null;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  active: boolean;
}

interface Sweep {
  group: THREE.Group;
  bar: THREE.Mesh;
  barMat: THREE.MeshBasicMaterial;
  glow: THREE.Sprite;
  glowMat: THREE.SpriteMaterial;
  active: boolean;
  t: number;
  x0: number;
  x1: number;
  y: number;
  h: number;
}

type PatientAction = "cheer" | "hurt" | "worry";

// ── Scene ────────────────────────────────────────────────────────────────────

export class SurgeryScene {
  private container: HTMLElement;
  private callbacks: SurgerySceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private resizeObserver: ResizeObserver | null = null;
  private raf = 0;
  private disposed = false;
  private lastTime = 0;
  private time = 0;
  private baseFov = 50;
  private tanHalf = 0.45;
  private layout: StageLayout = WIDE;
  private fontFamily = "Inter, ui-sans-serif, system-ui, sans-serif";
  private glowTex: THREE.CanvasTexture;
  private measure: CanvasRenderingContext2D | null;
  /** 1 = full motion; 0.25 under prefers-reduced-motion (shake, zoom). */
  private motion = 1;

  private theatre: Theatre;
  private patient: PatientRig;

  // Sentence hologram
  private tokens: string[] = [];
  private cardKeys: string[] = [];
  private cardEm: number[] = [];
  private fit: SentenceFit | null = null;
  private cards: WordCard[] = [];
  private sentenceOpen = false;
  private selectedSpan: SurgerySpan | null = null;
  private hoverIndex: number | null = null;
  private holoGlow!: THREE.Sprite;
  private holoGlowMat!: THREE.SpriteMaterial;

  // Implants
  private implants: Implant[] = [];
  private trayOpen = false;
  private roundResolved = false;
  private trayY = 1.1;
  private slabGeo!: THREE.BufferGeometry;
  private rimGeo!: THREE.BufferGeometry;
  private cardGeo!: THREE.PlaneGeometry;
  private hitGeo!: THREE.PlaneGeometry;
  private vialGeo!: THREE.BufferGeometry;
  private capGeo!: THREE.BufferGeometry;

  // Vitals
  private vitalsTarget: number | null = null;
  private vitalsShown = 1;
  private flatlineUntil = -1;
  private alarmUntil = -1;
  private ekgFrame = 0;
  // Mastery: the patient arrived critical. `alarm` eases toward 1 and drives the room tint.
  private critical = false;
  private alarm = 0;
  private tinted = 0;

  // Patient
  private patientAction: PatientAction | null = null;
  private actionT = 0;
  private nextBlink = 2.5;
  private blinkUntil = -1;

  // FX
  private static readonly BURST_MAX = 600;
  private burstGeo!: THREE.BufferGeometry;
  private burstPos!: Float32Array;
  private burstCol!: Float32Array;
  private burstVel!: Float32Array;
  private burstLife!: Float32Array;
  private burstMaxLife!: Float32Array;
  private burstBase!: Float32Array;
  private burstNext = 0;
  private shockwaves: Shockwave[] = [];
  private projectiles: Projectile[] = [];
  private sweep!: Sweep;
  private timers: { at: number; fn: () => void }[] = [];
  private shake = 0;
  private fovPunch = 0;
  private tapStart: { x: number; y: number; t: number } | null = null;

  constructor(container: HTMLElement, callbacks: SurgerySceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    try {
      const computed = getComputedStyle(document.body).fontFamily;
      if (computed) this.fontFamily = computed;
    } catch {
      /* jsdom / no body — keep fallback */
    }
    try {
      if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) this.motion = 0.25;
    } catch {
      /* no matchMedia — full motion */
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0xd6e8f5, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.0;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "manipulation";
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(this.renderer.domElement);

    this.scene.fog = new THREE.FogExp2(0xd6e8f5, 0.0055);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
    this.glowTex = makeGlowTexture();
    this.measure = document.createElement("canvas").getContext("2d");

    this.theatre = buildTheatre(this.fontFamily);
    this.scene.add(this.theatre.group);
    this.patient = buildPatient();
    this.scene.add(this.patient.root);

    this.buildHoloGlow();
    this.buildImplantGeos();
    this.buildBursts();
    this.buildShockwaves();
    this.buildProjectiles();
    this.buildSweep();

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
    this.renderer.domElement.addEventListener("pointermove", this.onPointerMove);
    this.renderer.domElement.addEventListener("pointerleave", this.onPointerLeave);
    document.addEventListener("visibilitychange", this.onVisibility);
    if (typeof ResizeObserver !== "undefined") {
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(container);
    }
    window.addEventListener("resize", this.onWindowResize);
    this.resize();

    this.lastTime = performance.now();
    this.raf = requestAnimationFrame(this.tick);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /** Spawn a fresh sentence hologram — one card per token (a new round). */
  showSentence(tokens: string[]): void {
    this.clearCards();
    this.clearImplants();
    this.timers = [];
    this.sentenceOpen = true;
    this.roundResolved = false;
    this.trayOpen = false;
    this.selectedSpan = null;
    this.hoverIndex = null;
    this.flatlineUntil = -1;
    this.alarmUntil = -1;
    this.patientAction = null;
    this.theatre.mood = null;
    this.theatre.moodT = 0;
    this.fovPunch = 0;
    this.shake = 0;
    this.sweep.active = false;
    this.sweep.group.visible = false;
    this.tokens = tokens;
    this.cardKeys = tokens.map((_t, i) => `${i}`);
    this.cardEm = tokens.map((t) => this.measureEm(t));
    this.computeFit();
    this.syncCards((i) => this.time + i * 0.035);
  }

  /** The diagnosed word(s): amber, lifted, with a scanner sweep. Null clears it. */
  setSelectedSpan(span: SurgerySpan | null): void {
    if (sameSpan(span, this.selectedSpan)) return;
    this.selectedSpan = span;
    for (const card of this.cards) {
      const inSpan = !!span && card.index >= span.start && card.index <= span.end;
      if (inSpan) card.state = "selected";
      else if (card.state === "selected") card.state = "idle";
    }
    if (span) this.playSweep(span);
  }

  /** The keyboard scanner's cursor (highlights a card like a mouse hover). */
  setHover(tokenIndex: number | null): void {
    this.hoverIndex = this.sentenceOpen ? tokenIndex : null;
  }

  /** Four fresh, open implants on the tray — one per fix option. */
  showTray(options: string[]): void {
    this.clearImplants();
    for (let i = 0; i < 4; i++) {
      this.implants.push(this.createImplant(i, options[i] ?? "", this.time + i * 0.05));
    }
    this.trayOpen = true;
  }

  /** Take the implants away. Ignored once the round is resolved — `resolveRound` owns them then. */
  hideTray(): void {
    if (this.roundResolved) return;
    this.clearImplants();
    this.trayOpen = false;
  }

  /** Time left for the round (1 = full, 0 = none) driving the monitor; null = untimed, steady. */
  setVitals(progress: number | null): void {
    this.vitalsTarget = progress == null ? null : clamp01(progress);
  }

  /**
   * Mastery's critical patient: the lamp, wall lightbox and room turn red under
   * a pulsing alarm light, the patient waits anxious (glancing around, frowning,
   * blinking fast) and the monitor never settles below a racing trace. Stays
   * across rounds until switched off.
   */
  setCritical(critical: boolean): void {
    this.critical = critical;
  }

  /**
   * Stage one resolved round. `correctSpan` is where the error really was,
   * `chosenIndex` the implant the player picked (null = none), and
   * `correctIndex` the right implant (null when the tray never opened).
   */
  resolveRound(
    outcome: SurgeryOutcome,
    correctSpan: SurgerySpan | null,
    chosenIndex: number | null,
    correctIndex: number | null,
  ): void {
    if (this.roundResolved) return;
    this.roundResolved = true;
    this.sentenceOpen = false;
    this.trayOpen = false;
    this.hoverIndex = null;
    this.sweep.active = false;
    this.sweep.group.visible = false;
    this.renderer.domElement.style.cursor = "default";

    const revealCorrect = () => {
      const r = this.implants[correctIndex ?? -1];
      if (r && (r.state === "idle" || r.state === "cast")) this.setImplantState(r, "correct");
    };
    for (const r of this.implants) {
      if (r.index !== chosenIndex && r.index !== correctIndex && r.state === "idle") this.setImplantState(r, "dim");
    }

    if (outcome === "correct") {
      const chosen = this.implants[chosenIndex ?? -1];
      if (chosen) this.setImplantState(chosen, "cast");
      const span = correctSpan ?? this.selectedSpan;
      this.later(0.18, () =>
        this.launch(this.implantTop(chosenIndex ?? -1), this.spanCentre(span), HEAL_COLORS, 0.62, 0.3, () =>
          this.heal(span, correctIndex),
        ),
      );
      this.later(1.08, revealCorrect);
      return;
    }

    revealCorrect();
    if (outcome === "wrong") {
      const wrong = this.implants[chosenIndex ?? -1];
      if (wrong) {
        this.setImplantState(wrong, "wrong");
        this.later(0.16, () => {
          this.spawnBurst(this.implantTop(wrong.index), HURT_COLORS, 60, 6);
          wrong.died = this.time;
          this.setImplantState(wrong, "shattered");
        });
      }
      this.alarmUntil = this.time + 0.9;
      this.setPatientAction("hurt");
      this.addShake(0.24);
      this.fovPunch = Math.max(this.fovPunch, 3.4);
      this.later(0.16, () => this.addShake(0.1));
    } else {
      this.flatlineUntil = this.time + MOOD_DURATION.worry;
      this.setPatientAction("worry");
      this.addShake(0.12);
      this.fovPunch = Math.max(this.fovPunch, 2.2);
    }
    this.markError(correctSpan);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    const el = this.renderer.domElement;
    el.removeEventListener("pointerdown", this.onPointerDown);
    el.removeEventListener("pointerup", this.onPointerUp);
    el.removeEventListener("pointermove", this.onPointerMove);
    el.removeEventListener("pointerleave", this.onPointerLeave);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("resize", this.onWindowResize);
    this.resizeObserver?.disconnect();
    this.timers = [];

    this.clearCards();
    this.clearImplants();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => this.disposeMaterial(m));
      else if (mat) this.disposeMaterial(mat);
    });
    for (const geo of [this.slabGeo, this.rimGeo, this.cardGeo, this.hitGeo, this.vialGeo, this.capGeo]) geo.dispose();
    this.glowTex.dispose();
    this.renderer.dispose();
    if (el.parentElement === this.container) this.container.removeChild(el);
  }

  // ── Construction ──────────────────────────────────────────────────────────

  private disposeMaterial(mat: THREE.Material): void {
    (mat as THREE.Material & { map?: THREE.Texture | null }).map?.dispose();
    mat.dispose();
  }

  private buildHoloGlow(): void {
    this.holoGlowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: COL.teal,
      transparent: true,
      opacity: 0.13,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.holoGlow = new THREE.Sprite(this.holoGlowMat);
    this.holoGlow.position.set(0, 6, WIDE.holoZ - 0.5);
    this.holoGlow.scale.set(12, 5, 1);
    this.scene.add(this.holoGlow);
  }

  /** Shared geometries for every implant (materials / label textures are per implant). */
  private buildImplantGeos(): void {
    this.slabGeo = new THREE.ExtrudeGeometry(roundedRect(IMPLANT_W, IMPLANT_H, 0.18), {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
      curveSegments: 8,
    });
    this.slabGeo.translate(0, 0, -0.08);
    this.rimGeo = new THREE.ExtrudeGeometry(roundedRect(IMPLANT_W + 0.16, IMPLANT_H + 0.16, 0.24), {
      depth: 0.1,
      bevelEnabled: false,
      curveSegments: 8,
    });
    this.rimGeo.translate(0, 0, -0.16);
    this.cardGeo = new THREE.PlaneGeometry(IMPLANT_W, IMPLANT_H);
    this.hitGeo = new THREE.PlaneGeometry(IMPLANT_W + 0.5, IMPLANT_H + 0.5);
    this.vialGeo = new THREE.CylinderGeometry(0.09, 0.09, 0.34, 10);
    this.capGeo = new THREE.CylinderGeometry(0.06, 0.06, 0.08, 10);
  }

  private createImplant(index: number, text: string, born: number): Implant {
    const baseColor = new THREE.Color(IMPLANT_COLORS[index]);
    const group = new THREE.Group();
    group.userData.kind = "implant";
    group.userData.index = index;

    // A white cartridge with a coloured rim and a vial standing on top.
    const slabMat = new THREE.MeshStandardMaterial({ color: 0xf1f7f8, roughness: 0.5, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    const vialMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 1.3,
      roughness: 0.3,
    });
    const slab = new THREE.Mesh(this.slabGeo, slabMat);
    group.add(slab);
    group.add(new THREE.Mesh(this.rimGeo, rimMat));
    const vial = new THREE.Mesh(this.vialGeo, vialMat);
    vial.position.set(0, IMPLANT_H / 2 + 0.2, 0.05);
    group.add(vial);
    const capMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.6 });
    const cap = new THREE.Mesh(this.capGeo, capMat);
    cap.position.set(0, IMPLANT_H / 2 + 0.41, 0.05);
    group.add(cap);

    const cardCanvas = document.createElement("canvas");
    cardCanvas.width = 768;
    cardCanvas.height = 352;
    const cardTexture = new THREE.CanvasTexture(cardCanvas);
    cardTexture.colorSpace = THREE.SRGBColorSpace;
    cardTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const cardMat = new THREE.MeshBasicMaterial({
      map: cardTexture,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const card = new THREE.Mesh(this.cardGeo, cardMat);
    card.position.z = 0.13;
    group.add(card);

    const haloMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: baseColor,
      transparent: true,
      opacity: 0.35,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const halo = new THREE.Sprite(haloMat);
    halo.scale.set(4.1, 2.6, 1);
    halo.position.z = -0.25;
    group.add(halo);

    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const hit = new THREE.Mesh(this.hitGeo, hitMat);
    hit.position.z = 0.25;
    group.add(hit);

    group.traverse((obj) => {
      obj.userData.kind = "implant";
      obj.userData.index = index;
    });
    this.scene.add(group);

    const implant: Implant = {
      group,
      slabMat,
      rimMat,
      vialMat,
      vial,
      capMat,
      haloMat,
      cardMat,
      cardCanvas,
      cardTexture,
      hitMat,
      index,
      text,
      state: "idle",
      baseColor,
      baseHex: IMPLANT_HEX[index],
      born,
      died: -1,
      glow: 0.9,
      halo: 0.35,
    };
    this.drawImplantCard(implant);
    return implant;
  }

  private clearImplants(): void {
    for (const r of this.implants) {
      this.scene.remove(r.group);
      r.cardTexture.dispose();
      r.slabMat.dispose();
      r.rimMat.dispose();
      r.vialMat.dispose();
      r.capMat.dispose();
      r.cardMat.dispose();
      r.haloMat.dispose();
      r.hitMat.dispose();
    }
    this.implants = [];
    this.trayOpen = false;
  }

  /** A word card: an extruded slab with a glowing rim, a canvas face and a generous hit area. */
  private createCard(key: string, index: number, text: string, born: number): WordCard {
    const group = new THREE.Group();
    const slabMat = new THREE.MeshStandardMaterial({ color: COL.slab, roughness: 0.6, metalness: 0.1 });
    const rimMat = new THREE.MeshStandardMaterial({
      color: COL.teal,
      emissive: COL.teal,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    const faceCanvas = document.createElement("canvas");
    faceCanvas.width = 8;
    faceCanvas.height = 8;
    const faceTexture = new THREE.CanvasTexture(faceCanvas);
    faceTexture.colorSpace = THREE.SRGBColorSpace;
    faceTexture.anisotropy = Math.min(8, this.renderer.capabilities.getMaxAnisotropy());
    const faceMat = new THREE.MeshBasicMaterial({
      map: faceTexture,
      transparent: true,
      depthWrite: false,
      fog: false,
    });
    const hitMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });

    const slab = new THREE.Mesh(new THREE.BufferGeometry(), slabMat);
    const rim = new THREE.Mesh(new THREE.BufferGeometry(), rimMat);
    rim.position.z = -0.045;
    const face = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), faceMat);
    face.position.z = 0.035;
    const hit = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), hitMat);
    hit.position.z = 0.12;
    for (const mesh of [slab, rim, face, hit]) {
      mesh.userData.kind = "word";
      mesh.userData.index = index;
      group.add(mesh);
    }
    this.scene.add(group);

    return {
      key,
      group,
      slab,
      rim,
      face,
      hit,
      slabMat,
      rimMat,
      faceMat,
      faceCanvas,
      faceTexture,
      hitMat,
      index,
      text,
      w: 0,
      h: 0,
      textScale: 1,
      state: "idle",
      born,
      died: -1,
      glow: 0.9,
      lift: 0,
      x: 0,
      y: 0,
      tx: 0,
      ty: 0,
      shake: 0,
      placed: false,
    };
  }

  private removeCard(card: WordCard): void {
    this.scene.remove(card.group);
    for (const mesh of [card.slab, card.rim, card.face, card.hit]) mesh.geometry.dispose();
    card.faceTexture.dispose();
    card.slabMat.dispose();
    card.rimMat.dispose();
    card.faceMat.dispose();
    card.hitMat.dispose();
  }

  private clearCards(): void {
    for (const card of this.cards) this.removeCard(card);
    this.cards = [];
    this.tokens = [];
    this.cardKeys = [];
    this.cardEm = [];
    this.fit = null;
    this.sentenceOpen = false;
    this.selectedSpan = null;
    this.hoverIndex = null;
  }

  /** (Re)compute the hologram layout for the current tokens at the current lens. */
  private computeFit(): void {
    if (this.tokens.length === 0) {
      this.fit = null;
      return;
    }
    const L = this.layout;
    const depth = L.cameraZ - L.holoZ;
    const visibleWidth = 2 * depth * this.tanHalf * this.camera.aspect;
    this.fit = fitSentence(this.cardEm, surgerySpecFor(this.camera.aspect), visibleWidth, L.holoTopY - L.holoBottomY);
  }

  /**
   * Bring the card list in step with `cardKeys`: spawn what is missing (with
   * `bornFor`), drop what is gone, and move / resize everything to its place
   * in the current fit. Existing cards glide; new ones pop in where they belong.
   */
  private syncCards(bornFor: (index: number) => number): void {
    const fit = this.fit;
    if (!fit) return;
    const keys = new Set(this.cardKeys);
    this.cards = this.cards.filter((card) => {
      if (keys.has(card.key)) return true;
      this.removeCard(card);
      return false;
    });
    this.cardKeys.forEach((key, i) => {
      let card = this.cards.find((c) => c.key === key);
      if (!card) {
        card = this.createCard(key, i, this.tokens[i], bornFor(i));
        this.cards.push(card);
      }
      card.index = i;
      // Every mesh of the card is a raycast target — keep them all pointing at the current token.
      card.group.traverse((obj) => {
        obj.userData.index = i;
      });
      const laid = fit.cards[i];
      if (!laid) return;
      card.tx = laid.x;
      card.ty = this.layout.holoTopY - laid.y - fit.cardH / 2;
      this.resizeCard(card, laid.w, fit.cardH, fit.textScale[i] ?? 1);
      if (!card.placed) {
        card.x = card.tx;
        card.y = card.ty;
        card.placed = true;
      }
    });
    this.cards.sort((a, b) => a.index - b.index);
    this.holoGlow.position.set(0, this.layout.holoTopY - fit.height / 2, this.layout.holoZ - 0.5);
    this.holoGlow.scale.set(fit.width * 1.1 + 2, fit.height * 1.5 + 1, 1);
  }

  /** Rebuild a card's geometry for a new size (the fit changed — a resize or a heal's re-flow). */
  private resizeCard(card: WordCard, w: number, h: number, textScale: number): void {
    if (card.w === w && card.h === h && card.textScale === textScale) return;
    card.w = w;
    card.h = h;
    card.textScale = textScale;
    const r = Math.min(0.22, h * 0.22);
    card.slab.geometry.dispose();
    card.slab.geometry = new THREE.ExtrudeGeometry(roundedRect(w, h, r), {
      depth: 0.05,
      bevelEnabled: false,
      curveSegments: 6,
    });
    card.slab.geometry.translate(0, 0, -0.025);
    card.rim.geometry.dispose();
    card.rim.geometry = new THREE.ExtrudeGeometry(roundedRect(w + 0.08, h + 0.08, r + 0.04), {
      depth: 0.04,
      bevelEnabled: false,
      curveSegments: 6,
    });
    card.rim.geometry.translate(0, 0, -0.045);
    card.face.geometry.dispose();
    card.face.geometry = new THREE.PlaneGeometry(w, h);
    card.hit.geometry.dispose();
    card.hit.geometry = new THREE.PlaneGeometry(w + 0.24, h + 0.24);
    this.drawWordFace(card);
  }

  /** The word, white on transparent, shrunk to fit a card that had to be clamped. */
  private drawWordFace(card: WordCard): void {
    const font = this.fit?.font ?? 0.5;
    const canvas = card.faceCanvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const wpx = Math.max(8, Math.round((card.w / font) * FONT_PX));
    const hpx = Math.max(8, Math.round((card.h / font) * FONT_PX));
    canvas.width = wpx;
    canvas.height = hpx;
    ctx.clearRect(0, 0, wpx, hpx);
    let size = FONT_PX * card.textScale;
    ctx.font = `700 ${size}px ${this.fontFamily}`;
    while (size > 10 && ctx.measureText(card.text).width > wpx * 0.9) {
      size -= 2;
      ctx.font = `700 ${size}px ${this.fontFamily}`;
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = "#f2feff";
    ctx.shadowColor = "rgba(0, 0, 0, 0.55)";
    ctx.shadowBlur = 6;
    ctx.fillText(card.text, wpx / 2, hpx / 2 + size * 0.04);
    card.faceTexture.needsUpdate = true;
  }

  /** A medicine label: letter badge, the fix in dark type, state-coloured border. */
  private drawImplantCard(implant: Implant): void {
    const ctx = implant.cardCanvas.getContext("2d");
    if (!ctx) return;
    const W = implant.cardCanvas.width;
    const H = implant.cardCanvas.height;
    ctx.clearRect(0, 0, W, H);

    let borderHex = implant.baseHex;
    let textHex = "#0f172a";
    let body = "rgba(255,255,255,0.95)";
    if (implant.state === "correct") borderHex = CORRECT_HEX;
    else if (implant.state === "wrong" || implant.state === "shattered") borderHex = WRONG_HEX;
    else if (implant.state === "cast") borderHex = CAST_HEX;
    else if (implant.state === "dim") {
      borderHex = DIM_HEX;
      textHex = "rgba(71,85,105,0.6)";
      body = "rgba(226,232,240,0.8)";
    }

    roundRectPath(ctx, 14, 14, W - 28, H - 28, 34);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = borderHex;
    ctx.shadowColor = borderHex;
    ctx.shadowBlur = 18;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(78, H / 2, 40, 0, Math.PI * 2);
    ctx.fillStyle = borderHex;
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.font = `900 50px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(LETTERS[implant.index] ?? "?", 78, H / 2 + 3);

    const fit = fitText(ctx, implant.text, W - 186, H - 70, 3, 92, 34, "800", this.fontFamily);
    ctx.fillStyle = textHex;
    const cx = W / 2 + 30;
    const startY = H / 2 - ((fit.lines.length - 1) * fit.lineH) / 2;
    fit.lines.forEach((line, i) => ctx.fillText(line, cx, startY + i * fit.lineH));

    if (implant.state === "wrong" || implant.state === "shattered") {
      ctx.strokeStyle = "rgba(220,38,38,0.9)";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(140, 60);
      ctx.lineTo(W - 60, H - 60);
      ctx.moveTo(W - 60, 60);
      ctx.lineTo(140, H - 60);
      ctx.stroke();
    }
    implant.cardTexture.needsUpdate = true;
  }

  private setImplantState(implant: Implant | undefined, state: ImplantState): void {
    if (!implant) return;
    implant.state = state;
    this.drawImplantCard(implant);
  }

  private measureEm(text: string): number {
    if (!this.measure) return text.length * 0.6;
    this.measure.font = `700 ${FONT_PX}px ${this.fontFamily}`;
    return this.measure.measureText(text).width / FONT_PX;
  }

  private buildBursts(): void {
    const n = SurgeryScene.BURST_MAX;
    this.burstPos = new Float32Array(n * 3);
    this.burstCol = new Float32Array(n * 3);
    this.burstVel = new Float32Array(n * 3);
    this.burstLife = new Float32Array(n);
    this.burstMaxLife = new Float32Array(n);
    this.burstBase = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.burstPos[i * 3 + 1] = -999;
    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute("position", new THREE.BufferAttribute(this.burstPos, 3));
    this.burstGeo.setAttribute("color", new THREE.BufferAttribute(this.burstCol, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.24,
      map: this.glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 1,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(this.burstGeo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  private buildShockwaves(): void {
    const geo = new THREE.RingGeometry(0.82, 1.0, 56);
    for (let i = 0; i < 4; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0,
        side: THREE.DoubleSide,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.visible = false;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, t: 0, active: false });
    }
  }

  private buildProjectiles(): void {
    const orbGeo = new THREE.SphereGeometry(1, 14, 10);
    for (let i = 0; i < 2; i++) {
      const group = new THREE.Group();
      const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const glowMat = new THREE.SpriteMaterial({
        map: this.glowTex,
        color: 0xffffff,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const glow = new THREE.Sprite(glowMat);
      glow.scale.set(2.6, 2.6, 1);
      group.add(orb, glow);
      group.visible = false;
      this.scene.add(group);
      this.projectiles.push({
        group,
        orb,
        orbMat,
        glowMat,
        active: false,
        from: new THREE.Vector3(),
        ctrl: new THREE.Vector3(),
        to: new THREE.Vector3(),
        t: 0,
        dur: 0.4,
        size: 0.3,
        color: new THREE.Color(),
        onArrive: null,
      });
    }
  }

  /** The scanner: a bright bar that sweeps across the diagnosed word(s). */
  private buildSweep(): void {
    const group = new THREE.Group();
    const barMat = new THREE.MeshBasicMaterial({
      color: 0x9ff7fb,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
      side: THREE.DoubleSide,
    });
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), barMat);
    group.add(bar);
    const glowMat = new THREE.SpriteMaterial({
      map: this.glowTex,
      color: COL.teal,
      transparent: true,
      opacity: 0,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const glow = new THREE.Sprite(glowMat);
    group.add(glow);
    group.visible = false;
    this.scene.add(group);
    this.sweep = { group, bar, barMat, glow, glowMat, active: false, t: 0, x0: 0, x1: 0, y: 0, h: 1 };
  }

  // ── Round choreography ────────────────────────────────────────────────────

  /** Runs `fn` on the scene clock `delay` seconds from now (dropped on dispose / new round). */
  private later(delay: number, fn: () => void): void {
    this.timers.push({ at: this.time + delay, fn });
  }

  private spanCards(span: SurgerySpan | null): WordCard[] {
    if (!span) return [];
    return this.cards.filter((c) => c.index >= span.start && c.index <= span.end);
  }

  private spanCentre(span: SurgerySpan | null): THREE.Vector3 {
    const cards = this.spanCards(span);
    const L = this.layout;
    if (cards.length === 0) {
      return new THREE.Vector3(0, L.holoTopY - 1, L.holoZ + 0.1);
    }
    const x = cards.reduce((sum, c) => sum + c.x, 0) / cards.length;
    return new THREE.Vector3(x, cards[0].y, L.holoZ + 0.1);
  }

  private implantTop(index: number): THREE.Vector3 {
    const r = this.implants[index];
    const L = this.layout;
    if (!r) return new THREE.Vector3(L.trayX[index] ?? 0, this.trayY, L.trayZ);
    r.group.updateMatrixWorld();
    return r.group.localToWorld(new THREE.Vector3(0, IMPLANT_H / 2 + 0.2, 0.05));
  }

  private playSweep(span: SurgerySpan): void {
    const cards = this.spanCards(span);
    if (cards.length === 0) return;
    const s = this.sweep;
    s.active = true;
    s.t = 0;
    s.x0 = Math.min(...cards.map((c) => c.x - c.w / 2)) - 0.12;
    s.x1 = Math.max(...cards.map((c) => c.x + c.w / 2)) + 0.12;
    s.y = cards[0].y;
    s.h = cards[0].h * 1.35;
    s.group.visible = true;
    s.group.position.set(s.x0, s.y, this.layout.holoZ + 0.2);
    s.bar.scale.set(0.09, s.h, 1);
    s.glow.position.set((s.x1 - s.x0) / 2, 0, 0);
    s.glow.scale.set((s.x1 - s.x0) * 1.4 + 1, s.h * 1.8, 1);
    this.spawnBurst(this.spanCentre(span), SCAN_COLORS, 26, 3.5);
  }

  /** The true error lights up red (and shakes); whatever was merely selected goes back to normal. */
  private markError(span: SurgerySpan | null): void {
    for (const card of this.cards) {
      const inSpan = !!span && card.index >= span.start && card.index <= span.end;
      if (inSpan && card.state !== "gone") {
        card.state = "error";
        card.shake = 1;
        this.spawnBurst(new THREE.Vector3(card.x, card.y, this.layout.holoZ + 0.1), HURT_COLORS, 24, 4);
      } else if (card.state === "selected") {
        card.state = "idle";
      }
    }
  }

  /** The implant lands: the bad cards dissolve, the replacement is born, then the sentence re-flows. */
  private heal(span: SurgerySpan | null, correctIndex: number | null): void {
    const L = this.layout;
    const cards = this.spanCards(span);
    const centre = this.spanCentre(span);
    for (const card of cards) {
      this.spawnBurst(new THREE.Vector3(card.x, card.y, L.holoZ + 0.1), HEAL_COLORS, 60, 7);
      card.state = "gone";
      card.died = this.time;
    }
    this.spawnShockwave(centre, COL.green);
    this.addShake(0.13);
    this.fovPunch = Math.min(this.fovPunch, -2.6);

    const text = this.implants[correctIndex ?? -1]?.text ?? "";
    const start = span?.start ?? 0;
    const font = this.fit?.font ?? 0.5;
    const spec = surgerySpecFor(this.camera.aspect);
    const card = this.createCard("new", start, text, this.time);
    card.state = "replaced";
    card.x = centre.x;
    card.y = centre.y;
    card.tx = centre.x;
    card.ty = centre.y;
    card.placed = true;
    this.resizeCard(card, Math.max(spec.minWEm, this.measureEm(text) + spec.padXEm * 2) * font, this.fit?.cardH ?? font * spec.cardHEm, 1);
    this.cards.splice(start, 0, card);

    // The patient perks up: head lifts, hand rises, hearts; the surgeons relax.
    this.setPatientAction("cheer");
    this.patient.root.updateMatrixWorld();
    const heartPos = this.patient.heart.getWorldPosition(new THREE.Vector3());
    this.spawnBurst(heartPos, HEART_COLORS, 58, 4.2);
    this.later(0.3, () => {
      this.patient.root.updateMatrixWorld();
      this.spawnBurst(this.patient.heart.getWorldPosition(new THREE.Vector3()), HEART_COLORS, 42, 3.4);
    });
    this.later(0.55, () => {
      this.patient.root.updateMatrixWorld();
      this.spawnBurst(this.patient.heart.getWorldPosition(new THREE.Vector3()), HEAL_COLORS, 26, 3.0);
    });

    // Once the replacement has popped in, lay the healed sentence out again — every card glides to its new place.
    this.later(0.38, () => {
      if (!span) return;
      this.tokens = [...this.tokens.slice(0, span.start), text, ...this.tokens.slice(span.end + 1)];
      this.cardKeys = [...this.cardKeys.slice(0, span.start), "new", ...this.cardKeys.slice(span.end + 1)];
      this.cardEm = this.tokens.map((t) => this.measureEm(t));
      this.computeFit();
      this.syncCards(() => this.time - 1);
    });
  }

  /** Shared one-shot reaction for the patient and both surgeons. */
  private setPatientAction(action: PatientAction): void {
    this.patientAction = action;
    this.actionT = 0;
    this.theatre.mood = action;
    this.theatre.moodT = 0;
  }

  private addShake(amount: number): void {
    this.shake = Math.max(this.shake, amount * this.motion);
  }

  // ── FX spawners ───────────────────────────────────────────────────────────

  private launch(
    from: THREE.Vector3,
    to: THREE.Vector3,
    colors: number[],
    dur: number,
    size: number,
    onArrive: (() => void) | null,
  ): void {
    const p = this.projectiles.find((x) => !x.active);
    if (!p) return;
    p.active = true;
    p.from.copy(from);
    p.to.copy(to);
    p.ctrl.copy(from).add(to).multiplyScalar(0.5);
    p.ctrl.z += 1.6;
    p.t = 0;
    p.dur = dur;
    p.size = size;
    p.color.setHex(colors[0] ?? 0xffffff);
    p.onArrive = onArrive;
    p.orbMat.color.copy(p.color).lerp(WHITE, 0.45);
    p.glowMat.color.copy(p.color);
    p.group.position.copy(from);
    p.group.scale.setScalar(size);
    p.group.visible = true;
  }

  private spawnBurst(center: THREE.Vector3, colors: number[], count: number, speed: number): void {
    const tmp = new THREE.Color();
    for (let n = 0; n < count; n++) {
      const i = this.burstNext;
      this.burstNext = (this.burstNext + 1) % SurgeryScene.BURST_MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const dx = Math.sin(phi) * Math.cos(theta);
      const dy = Math.cos(phi);
      const dz = Math.sin(phi) * Math.sin(theta);
      const v = speed * (0.3 + Math.random() * 0.85);
      this.burstPos[i * 3] = center.x + dx * 0.15;
      this.burstPos[i * 3 + 1] = center.y + dy * 0.15;
      this.burstPos[i * 3 + 2] = center.z + dz * 0.15;
      this.burstVel[i * 3] = dx * v;
      this.burstVel[i * 3 + 1] = dy * v + 1.4;
      this.burstVel[i * 3 + 2] = dz * v + 1.2;
      tmp.setHex(colors[Math.floor(Math.random() * colors.length)] ?? 0xffffff);
      const boost = 0.9 + Math.random() * 0.7;
      this.burstBase[i * 3] = tmp.r * boost;
      this.burstBase[i * 3 + 1] = tmp.g * boost;
      this.burstBase[i * 3 + 2] = tmp.b * boost;
      const life = 0.6 + Math.random() * 0.7;
      this.burstLife[i] = life;
      this.burstMaxLife[i] = life;
    }
  }

  /** A short-lived spark left along a projectile's path. */
  private emitTrail(pos: THREE.Vector3, color: THREE.Color): void {
    const i = this.burstNext;
    this.burstNext = (this.burstNext + 1) % SurgeryScene.BURST_MAX;
    this.burstPos[i * 3] = pos.x + (Math.random() - 0.5) * 0.12;
    this.burstPos[i * 3 + 1] = pos.y + (Math.random() - 0.5) * 0.12;
    this.burstPos[i * 3 + 2] = pos.z + (Math.random() - 0.5) * 0.12;
    this.burstVel[i * 3] = (Math.random() - 0.5) * 0.6;
    this.burstVel[i * 3 + 1] = (Math.random() - 0.5) * 0.6 + 0.3;
    this.burstVel[i * 3 + 2] = (Math.random() - 0.5) * 0.6;
    this.burstBase[i * 3] = color.r;
    this.burstBase[i * 3 + 1] = color.g;
    this.burstBase[i * 3 + 2] = color.b;
    this.burstLife[i] = 0.32;
    this.burstMaxLife[i] = 0.32;
  }

  private spawnShockwave(pos: THREE.Vector3, color: number): void {
    const sw = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    sw.active = true;
    sw.t = 0;
    sw.mesh.visible = true;
    sw.mesh.position.copy(pos);
    sw.mesh.position.z += 0.2;
    sw.mesh.scale.setScalar(1.1);
    sw.mat.color.setHex(color);
    sw.mat.opacity = 0.95;
  }

  // ── Events ────────────────────────────────────────────────────────────────

  private onPointerDown = (ev: PointerEvent) => {
    this.tapStart = { x: ev.clientX, y: ev.clientY, t: performance.now() };
  };

  /** A tap (not a drag, scroll or long press) on a word card scans it; on an implant, picks it. */
  private onPointerUp = (ev: PointerEvent) => {
    const start = this.tapStart;
    this.tapStart = null;
    if (!start) return;
    if (performance.now() - start.t > 500) return;
    if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 12) return;
    const hit = this.pickAt(ev);
    if (!hit) return;
    if (hit.kind === "implant") {
      const implant = this.implants[hit.index];
      if (this.trayOpen && implant && implant.state === "idle") this.callbacks.onTrayPick?.(hit.index);
    } else if (this.sentenceOpen) {
      this.callbacks.onWordPick?.(hit.index);
    }
  };

  /** Mouse only: lift the card under the cursor and show a pointer. */
  private onPointerMove = (ev: PointerEvent) => {
    if (ev.pointerType !== "mouse") return;
    const hit = this.pickAt(ev);
    const word = hit?.kind === "word" && this.sentenceOpen ? hit.index : null;
    if (word !== this.hoverIndex) this.hoverIndex = word;
    const implantable =
      hit?.kind === "implant" && this.trayOpen && this.implants[hit.index]?.state === "idle";
    this.renderer.domElement.style.cursor = word != null || implantable ? "pointer" : "default";
  };

  private onPointerLeave = () => {
    this.hoverIndex = null;
    this.renderer.domElement.style.cursor = "default";
  };

  /** What is under the pointer: the nearest open implant or word card. */
  private pickAt(ev: PointerEvent): { kind: "word" | "implant"; index: number } | null {
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return null;
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const roots: THREE.Object3D[] = [];
    if (this.trayOpen) for (const r of this.implants) roots.push(r.group);
    if (this.sentenceOpen) for (const c of this.cards) if (c.state !== "gone") roots.push(c.group);
    if (roots.length === 0) return null;

    const hits = this.raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      const kind = hit.object.userData.kind;
      const index = hit.object.userData.index;
      if (typeof index !== "number") continue;
      if (kind === "implant" && this.implants[index]) return { kind, index };
      if (kind === "word" && this.cards[index] && this.cards[index].key === this.cardKeys[index]) {
        return { kind, index };
      }
    }
    return null;
  }

  private onVisibility = () => {
    // Avoid a huge dt jump after a background tab resumes.
    this.lastTime = performance.now();
  };

  private onWindowResize = () => this.resize();

  private resize(): void {
    const width = this.container.clientWidth || 640;
    const height = this.container.clientHeight || 420;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    const aspect = width / height;
    this.layout = aspect < SURGERY_COMPACT_BELOW_ASPECT ? COMPACT : WIDE;
    const L = this.layout;

    // Fit the implant row horizontally, then zoom in no further than the floor allows.
    const depthTray = L.cameraZ - L.trayZ;
    const fitTan = L.fitHalfWidth / (depthTray * Math.max(aspect, 0.25));
    this.tanHalf = clamp(Math.max(fitTan, L.minTan), L.minTan, MAX_TAN);
    this.baseFov = THREE.MathUtils.radToDeg(2 * Math.atan(this.tanHalf));
    // Anchor the bottom of the implant row near the frame's bottom edge: the
    // freed vertical space lets the camera show the patient and surgical team
    // much larger without crowding the word hologram above them.
    const trayCenterY = L.cameraY + (L.lookY - L.cameraY) * (depthTray / L.cameraZ);
    const trayHalfH = depthTray * this.tanHalf;
    const trayBottomY = Math.max(trayCenterY + L.trayBottomNdc * trayHalfH, TRAY_MIN_BOTTOM_Y);
    this.trayY = trayBottomY + (IMPLANT_H / 2) * L.trayScale;
    this.camera.aspect = aspect;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();

    this.theatre.table.position.set(L.tableX, 0, L.tableZ);
    const trayHalf = L.trayX[3] + (IMPLANT_W / 2 + 0.25) * L.trayScale;
    this.theatre.tray.scale.set(trayHalf * 2, L.trayScale, L.trayScale);
    this.theatre.tray.position.set(0, this.trayY - (IMPLANT_H / 2) * L.trayScale - 0.16 * L.trayScale, L.trayZ + 0.1);

    this.computeFit();
    this.syncCards(() => this.time - 1);
  }

  // ── Frame loop ────────────────────────────────────────────────────────────

  private tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const dt = Math.min(0.05, Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0.016);
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number): void {
    this.time += dt;
    const t = this.time;

    for (let i = this.timers.length - 1; i >= 0; i--) {
      const timer = this.timers[i];
      if (timer.at <= t) {
        this.timers.splice(i, 1);
        timer.fn();
      }
    }

    this.alarm = damp(this.alarm, this.critical ? 1 : 0, 3, dt);
    this.applyRoomTint();
    updateTheatre(this.theatre, t, dt, this.alarm);
    this.updateCards(t, dt);
    this.updateImplants(t, dt);
    this.updatePatient(t, dt);
    this.updateVitals(t, dt);
    this.updateProjectiles(dt);
    this.updateShockwaves(dt);
    this.updateBursts(dt);
    this.updateSweep(dt);
    this.updateCamera(t, dt);
  }

  /** The room's clear colour / fog follow the alarm (warm teal → dark red). */
  private applyRoomTint(): void {
    if (Math.abs(this.alarm - this.tinted) < 0.01) return;
    this.tinted = this.alarm;
    ROOM.copy(ROOM_NORMAL).lerp(ROOM_ALARM, this.alarm);
    this.renderer.setClearColor(ROOM, 1);
    const fog = this.scene.fog as THREE.FogExp2 | null;
    if (fog) fog.color.copy(ROOM);
  }

  private updateCards(t: number, dt: number): void {
    const L = this.layout;
    for (let i = this.cards.length - 1; i >= 0; i--) {
      const card = this.cards[i];
      const age = t - card.born;
      let s = age < 0 ? 0 : easeOutBack(clamp01(age / 0.42));
      if (card.state === "gone") {
        const fade = clamp01((t - card.died) / 0.3);
        s *= 1 - fade;
        card.faceMat.opacity = 1 - fade;
        if (fade >= 1) {
          this.removeCard(card);
          this.cards.splice(i, 1);
          continue;
        }
      } else {
        card.faceMat.opacity = 1;
      }
      card.group.visible = s > 0.001;
      if (!card.group.visible) continue;

      // The mouse / keyboard scanner lifts a card like a hover, without changing its state.
      const hovered =
        this.sentenceOpen && this.hoverIndex === card.index && (card.state === "idle" || card.state === "hover");
      const view: WordState = hovered ? "hover" : card.state;
      const liftTarget = view === "selected" ? 1 : view === "hover" ? 0.55 : 0;
      card.lift = damp(card.lift, liftTarget, 10, dt);
      card.shake = Math.max(0, card.shake - dt * 2.2);
      const wob = card.shake > 0 ? Math.sin(t * 46 + card.index) * 0.07 * card.shake : 0;
      const bob = Math.sin(t * 1.6 + card.index * 0.7) * 0.025;
      card.x = damp(card.x, card.tx, 7, dt);
      card.y = damp(card.y, card.ty, 7, dt);
      card.group.position.set(card.x + wob, card.y + bob + card.lift * 0.08, L.holoZ + card.lift * 0.22);
      const pulse =
        view === "selected"
          ? 1 + Math.sin(t * 6) * 0.015
          : view === "replaced" || view === "error"
            ? 1 + Math.sin(t * 8) * 0.02
            : 1;
      card.group.scale.setScalar(Math.max(0.001, s * pulse * (1 + card.lift * 0.04)));
      card.group.quaternion.copy(this.camera.quaternion);

      let rim: number = COL.teal;
      let glow = 0.85;
      let slab: number = COL.slab;
      let face = WHITE;
      switch (view) {
        case "hover":
          glow = 1.6;
          break;
        case "selected":
          rim = COL.amber;
          glow = 2.0;
          slab = COL.slabSelected;
          face = new THREE.Color(0xfff7d6);
          break;
        case "error":
          rim = COL.red;
          glow = 1.9 + Math.sin(t * 10) * 0.5;
          slab = COL.slabError;
          face = new THREE.Color(0xffe4e6);
          break;
        case "replaced":
          rim = COL.green;
          glow = 2.2 + Math.sin(t * 9) * 0.4;
          slab = COL.slabHealed;
          face = new THREE.Color(0xecfdf5);
          break;
        case "dim":
          rim = COL.slate;
          glow = 0.2;
          slab = 0x151d23;
          face = new THREE.Color(0x8b9aa6);
          break;
        default:
          break;
      }
      card.glow = damp(card.glow, glow, 10, dt);
      const k = 1 - Math.exp(-10 * dt);
      card.rimMat.color.setHex(rim);
      card.rimMat.emissive.setHex(rim);
      card.rimMat.emissiveIntensity = card.glow;
      card.slabMat.color.lerp(new THREE.Color(slab), k);
      card.faceMat.color.lerp(face, k);
    }
  }

  private updateImplants(t: number, dt: number): void {
    const L = this.layout;
    for (const r of this.implants) {
      const age = t - r.born;
      let s = age < 0 ? 0 : easeOutBack(clamp01(age / 0.45));
      let drop = 0;
      if (r.state === "shattered") {
        const u = clamp01((t - r.died) / 0.35);
        s *= 1 - u;
        drop = u * u * 2.2;
      }
      r.group.visible = s > 0.001;
      if (!r.group.visible) continue;
      const pulse =
        r.state === "idle" && this.trayOpen
          ? 1 + Math.sin(t * 4.2 + r.index) * 0.025
          : r.state === "cast"
            ? 1 + Math.sin(t * 18) * 0.06
            : 1;
      r.group.scale.setScalar(Math.max(0.001, s * pulse * L.trayScale));
      r.group.position.set(
        L.trayX[r.index],
        this.trayY + Math.sin(t * 1.3 + r.index * 0.9) * 0.05 - drop,
        L.trayZ,
      );
      r.group.quaternion.copy(this.camera.quaternion);
      r.vial.rotation.y += dt * 1.6;
      r.vial.position.y = IMPLANT_H / 2 + 0.2 + Math.sin(t * 2.2 + r.index) * 0.04;

      let glow = 0.9;
      let halo = 0.35;
      let color = r.baseColor;
      if (r.state === "idle" && this.trayOpen) {
        glow = 1.0 + Math.sin(t * 4.2 + r.index) * 0.3;
        halo = 0.38 + Math.sin(t * 4.2 + r.index) * 0.1;
      } else if (r.state === "cast") {
        glow = 2.6;
        halo = 0.95;
        color = r.baseColor.clone().lerp(WHITE, 0.5);
      } else if (r.state === "correct") {
        glow = 2.3;
        halo = 0.85;
        color = new THREE.Color(COL.green);
      } else if (r.state === "wrong" || r.state === "shattered") {
        glow = 1.7;
        halo = 0.6;
        color = new THREE.Color(COL.red);
      } else if (r.state === "dim") {
        glow = 0.18;
        halo = 0.04;
        color = r.baseColor.clone().multiplyScalar(0.35);
      }
      r.glow = damp(r.glow, glow, 10, dt);
      r.halo = damp(r.halo, halo, 10, dt);
      r.rimMat.color.copy(color);
      r.rimMat.emissive.copy(color);
      r.rimMat.emissiveIntensity = r.glow;
      r.vialMat.color.copy(color);
      r.vialMat.emissive.copy(color);
      r.vialMat.emissiveIntensity = r.glow * 1.3;
      r.haloMat.color.copy(color);
      r.haloMat.opacity = r.halo;
    }
  }

  private updatePatient(t: number, dt: number): void {
    const p = this.patient;
    const L = this.layout;
    if (this.patientAction) {
      this.actionT += dt;
      if (this.actionT > MOOD_DURATION[this.patientAction]) this.patientAction = null;
    }
    const a = this.patientAction;
    const k = this.actionT;

    // Idle: breathing; a critical patient shivers.
    p.torso.scale.set(1, 1 + Math.sin(t * 2.2) * 0.012, 1 + Math.sin(t * 2.2) * 0.005);
    let torsoX = Math.sin(t * 0.5) * 0.0015 + Math.sin(t * 21) * 0.004 * this.alarm;
    let torsoY = 0;
    let torsoRoll = 0;
    let headX = Math.sin(t * 0.5) * 0.015;
    let headY = Math.sin(t * 0.42) * 0.035;
    const headZ = Math.sin(t * 0.7) * 0.02;
    let headLift = 0;
    let armLift = 0;
    let armLiftL = 0;
    let armY = 0;
    let eyeScale = 1;
    let smile = true;
    let worried = this.critical ? 0.55 : 0;
    let happy = 0;
    let mouthX = 1;
    let mouthY = 1;

    if (t > this.nextBlink) {
      this.blinkUntil = t + 0.12;
      this.nextBlink = t + (this.critical ? 1.1 + Math.random() * 0.9 : 2.4 + Math.random() * 2.2);
    }
    const blink = t < this.blinkUntil ? 0.12 : 1;

    if (a === "cheer") {
      // Relief: sits up with a bounce, grins and throws a hand up to wave.
      const u = clamp01(k / MOOD_DURATION.cheer);
      const rise = easeOutCubic(clamp01(k / 0.28));
      const settle = u > 0.82 ? 1 - clamp01((u - 0.82) / 0.18) : 1;
      const s = rise * settle;
      const bounce = Math.abs(Math.sin(k * 8.5));
      torsoY = 0.1 * s + bounce * 0.04 * s;
      torsoRoll = Math.sin(k * 8.5) * 0.065 * s;
      headLift = 0.58 * s + Math.sin(k * 12) * 0.06 * s;
      headY += Math.sin(k * 10) * 0.15 * s;
      headX -= 0.09 * s;
      armLift = (-1.45 - 0.25 * Math.sin(k * 12)) * s;
      armLiftL = (-1.15 - 0.2 * Math.sin(k * 12 + 1.5)) * s;
      armY = 0.35 * s;
      eyeScale = 1.06;
      worried = 0;
      happy = s;
      smile = true;
      mouthX = 1 + 0.32 * s;
      mouthY = 1 + 0.18 * s;
    } else if (a === "hurt") {
      // A wrong fix jolts the patient: head snaps up and writhes, body flinches.
      const u = clamp01(k / MOOD_DURATION.hurt);
      const s = Math.sin(Math.PI * u);
      const jolt = k < 0.34 ? Math.sin(Math.PI * (k / 0.34)) : 0;
      torsoX = Math.sin(k * 36) * 0.018 * s;
      torsoY = 0.065 * s + 0.025 * jolt;
      torsoRoll = Math.sin(k * 28) * 0.062 * s;
      headLift = 0.28 * s + 0.09 * jolt;
      headY = Math.sin(k * 38) * 0.45 * s;
      headX = 0.24 * s;
      armLift = -0.95 * jolt - 0.8 * s + 0.14 * Math.sin(k * 26) * s;
      armLiftL = -0.7 * jolt - 0.62 * s - 0.12 * Math.sin(k * 25 + 1) * s;
      armY = 0.5 * s;
      smile = false;
      eyeScale = 0.68;
      worried = 0.95;
      mouthX = 0.95;
      mouthY = 1.25;
    } else if (a === "worry") {
      // Timeout: the patient lifts their head and glances around in panic,
      // trembling and reaching up while the monitor flatlines.
      const u = clamp01(k / MOOD_DURATION.worry);
      const s = Math.min(1, 1.2 * Math.sin(Math.PI * u));
      torsoX = Math.sin(t * 31) * 0.008 * s;
      torsoY = 0.07 * s + Math.sin(t * 12) * 0.014 * s;
      torsoRoll = Math.sin(t * 3.5) * 0.035 * s;
      headLift = 0.38 * s;
      headY = Math.sin(k * 6.2) * 0.36 * s;
      headX = -0.06 * s + Math.sin(k * 4.5) * 0.09 * s;
      armLift = (-1.15 + 0.16 * Math.sin(k * 15)) * s;
      armLiftL = (-0.8 + 0.12 * Math.sin(k * 14 + 1.2)) * s;
      armY = 0.4 * s;
      smile = false;
      eyeScale = 1.12;
      worried = 0.95;
      mouthX = 0.9;
      mouthY = 1.22;
    }
    // A critical patient never smiles until the sentence is healed — anxious,
    // shivering, glancing around and blinking fast.
    if (this.critical && a !== "cheer") {
      smile = false;
      worried = Math.max(worried, 0.75);
      headY += Math.sin(t * 2.4) * 0.1 * this.alarm;
      eyeScale *= 0.92;
    }

    p.torso.position.set(torsoX, torsoY, 0);
    p.torso.rotation.z = torsoRoll;
    p.head.rotation.set(headX, headY, headLift + headZ);
    p.armR.rotation.set(0, armY + Math.sin(k * 9) * 0.08 * (a ? 1 : 0), armLift + Math.sin(t * 1.5) * 0.012);
    p.armL.rotation.set(0, armY * 0.7, armLiftL + Math.sin(t * 1.5 + 1) * 0.01);
    p.mouth.rotation.z = smile ? Math.PI : 0;
    p.mouth.scale.set(mouthX, mouthY, 1);
    p.browL.rotation.z = 0.3 * worried - 0.14 * happy;
    p.browR.rotation.z = -0.3 * worried + 0.14 * happy;
    p.browL.position.y = 0.076 + 0.012 * happy + 0.005 * worried;
    p.browR.position.y = 0.076 + 0.012 * happy + 0.005 * worried;
    for (const e of p.eyes) e.scale.set(eyeScale, eyeScale * blink, 1);
    p.root.position.set(L.tableX, TABLE_TOP_Y, L.tableZ + PATIENT_SEAT_OFFSET_Z);
    // The patient is enlarged with the team along x/y; z stays shallow so the
    // drape's skirt still spills over the table's front edge.
    p.root.scale.set(L.patientScale * TEAM_SCALE, L.patientScale * TEAM_SCALE, L.patientScale);
    p.root.updateMatrixWorld();
  }

  private updateVitals(t: number, dt: number): void {
    this.vitalsShown = damp(this.vitalsShown, this.vitalsTarget ?? 1, 5, dt);
    const urgent = this.vitalsTarget == null ? 0 : clamp01(1 - this.vitalsShown);
    const tone = Math.max(urgent, CRITICAL_TONE * this.alarm);
    const flatline = t < this.flatlineUntil;
    // The trace is redrawn every other frame — plenty smooth for a 256px screen.
    if (++this.ekgFrame % 2 === 0) drawEkg(this.theatre, t, t < this.alarmUntil ? 1 : tone, flatline);
  }

  private updateProjectiles(dt: number): void {
    const pos = new THREE.Vector3();
    for (const p of this.projectiles) {
      if (!p.active) continue;
      p.t += dt;
      const u = clamp01(p.t / p.dur);
      const v = 1 - u;
      // Quadratic Bézier along from → ctrl → to.
      pos.set(0, 0, 0)
        .addScaledVector(p.from, v * v)
        .addScaledVector(p.ctrl, 2 * v * u)
        .addScaledVector(p.to, u * u);
      p.group.position.copy(pos);
      p.group.scale.setScalar(p.size * (0.6 + 0.4 * Math.min(1, u * 4)));
      p.orb.scale.setScalar(1 + Math.sin(p.t * 40) * 0.12);
      this.emitTrail(pos, p.color);
      this.emitTrail(pos, p.color);
      if (u >= 1) {
        p.active = false;
        p.group.visible = false;
        p.onArrive?.();
        p.onArrive = null;
      }
    }
  }

  private updateShockwaves(dt: number): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.t += dt;
      const p = sw.t / 0.55;
      if (p >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      sw.mesh.scale.setScalar(1.1 + easeOutCubic(p) * 3.0);
      sw.mat.opacity = (1 - p) * 0.9;
      sw.mesh.quaternion.copy(this.camera.quaternion);
    }
  }

  private updateSweep(dt: number): void {
    const s = this.sweep;
    if (!s.active) return;
    s.t += dt / 0.45;
    if (s.t >= 1) {
      s.active = false;
      s.group.visible = false;
      return;
    }
    const u = easeOutCubic(s.t);
    s.group.position.x = lerp(s.x0, s.x1, u);
    // The bar travels with the group; the glow stays over the middle of the span.
    s.glow.position.x = (s.x0 + s.x1) / 2 - s.group.position.x;
    s.barMat.opacity = Math.sin(s.t * Math.PI) * 0.95;
    s.glowMat.opacity = (1 - s.t) * 0.55;
    s.group.quaternion.copy(this.camera.quaternion);
  }

  private updateBursts(dt: number): void {
    let dirty = false;
    for (let i = 0; i < SurgeryScene.BURST_MAX; i++) {
      if (this.burstLife[i] <= 0) continue;
      dirty = true;
      this.burstLife[i] -= dt;
      const drag = Math.exp(-1.4 * dt);
      this.burstVel[i * 3] *= drag;
      this.burstVel[i * 3 + 1] = this.burstVel[i * 3 + 1] * drag - 1.6 * dt;
      this.burstVel[i * 3 + 2] *= drag;
      this.burstPos[i * 3] += this.burstVel[i * 3] * dt;
      this.burstPos[i * 3 + 1] += this.burstVel[i * 3 + 1] * dt;
      this.burstPos[i * 3 + 2] += this.burstVel[i * 3 + 2] * dt;
      const k = Math.max(0, this.burstLife[i] / this.burstMaxLife[i]);
      const f = k * k;
      this.burstCol[i * 3] = this.burstBase[i * 3] * f;
      this.burstCol[i * 3 + 1] = this.burstBase[i * 3 + 1] * f;
      this.burstCol[i * 3 + 2] = this.burstBase[i * 3 + 2] * f;
      if (this.burstLife[i] <= 0) {
        this.burstPos[i * 3 + 1] = -999;
        this.burstCol[i * 3] = this.burstCol[i * 3 + 1] = this.burstCol[i * 3 + 2] = 0;
      }
    }
    if (dirty) {
      (this.burstGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      (this.burstGeo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private updateCamera(t: number, dt: number): void {
    const L = this.layout;
    this.fovPunch = damp(this.fovPunch, 0, 5, dt);
    const targetFov = this.baseFov + this.fovPunch;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = damp(this.camera.fov, targetFov, 16, dt);
      this.camera.updateProjectionMatrix();
    }
    this.shake = Math.max(0, this.shake - dt * 1.1);
    const sx = (Math.random() - 0.5) * 2 * this.shake;
    const sy = (Math.random() - 0.5) * 2 * this.shake;
    const sway = Math.sin(t * 0.3) * 0.08;
    this.camera.position.set(sway + sx, L.cameraY + Math.sin(t * 0.7) * 0.03 + sy, L.cameraZ);
    this.camera.lookAt(sway * 0.4, L.lookY, 0);
  }
}
