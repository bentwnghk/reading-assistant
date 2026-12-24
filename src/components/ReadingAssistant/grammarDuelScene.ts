/**
 * Grammar Duel 3D — boss battle scene controller (Three.js).
 *
 * A torch-lit stone arena rendered behind the HTML HUD. The player's hero
 * stands on a raised dais at the left, the boss at the right — a giant slime,
 * a goblin brute or an elder dragon, by difficulty — and four spell tablets
 * (one per answer option) float across the front. Picking the right tablet
 * hurls its spell at the boss; the boss winds up an attack of its own while
 * the player thinks.
 *
 * The React component (`GrammarDuel.tsx`) owns every rule (questions, HP,
 * score, the AI opponent's think timer). This class only stages a round and
 * reports one event:
 *   - `onRunePick(index)` when a spell tablet is tapped while the round is
 *     still open (a drag or a long press is never a pick).
 *
 * Public API (optional after construction):
 *   - `setBossTier(tier)` — (re)build the boss for a difficulty.
 *   - `showRunes(options)` — spawn four fresh, open spell tablets.
 *   - `resolveRound(outcome, correct, chosen, lethal)` — play one exchange.
 *   - `setCharge(progress | null)` — boss wind-up (0..1), or hide it.
 *
 * All geometry and textures are procedural (no network assets) and every GPU
 * resource is released in `dispose()`.
 */
import * as THREE from "three";
import { BOSS_TIERS, type BossTier, type BossTierSpec, type DuelOutcome } from "./grammarDuelBoss";
import {
  clamp01,
  damp,
  disposeRig,
  easeOutBack,
  easeOutCubic,
  fitText,
  makeGlowTexture,
  roundRectPath,
  roundedRect,
  type ActorRig,
} from "./grammar3dShared";
import { buildArena, STAGE_Y, updateArena, type Arena } from "./grammarDuelArena";
import { buildBoss, buildHero, poseFace, type BossRig, type HeroRig } from "./grammarDuelRigs";

export interface DuelSceneCallbacks {
  /** A spell tablet was tapped/clicked while the round is still open. */
  onRunePick?: (index: number) => void;
}

// ── Layout ───────────────────────────────────────────────────────────────────

/**
 * Two compositions of the same stage. Wide screens get a long lens with big
 * tablets close to the camera; narrow (portrait phones) screens pull the
 * camera in and tuck the tablets further back so the fighters stay large.
 */
interface Layout {
  cameraZ: number;
  /** Half-width that must stay in frame at the tablet row's depth. */
  fitHalfWidth: number;
  runeZ: number;
  runeX: readonly [number, number, number, number];
  /** Tablet group scale (built 1×, shrunk on narrow screens). */
  runeScale: number;
  heroX: number;
  bossX: number;
  /** Where the dais edge lands: fraction of the half-height below centre. */
  stageNdc: number;
  /** Floor on the boss-driven zoom: a short boss never fills the whole frame. */
  minTan: number;
  /** Gap between the dais edge and the tablet row's top edge (NDC half-heights). */
  runeGapNdc: number;
  /** How far (radians) each fighter is turned from facing the other toward the camera. */
  turn: number;
  /** Extra boss scale on this layout (phones shrink it a little so it fits). */
  bossScale: number;
}

const WIDE: Layout = {
  cameraZ: 12.2,
  fitHalfWidth: 6.3,
  runeZ: 4.4,
  runeX: [-4.5, -1.5, 1.5, 4.5],
  runeScale: 1,
  heroX: -3.7,
  bossX: 3.9,
  stageNdc: 0.36,
  minTan: 0.38,
  runeGapNdc: 0.12,
  turn: 0.5,
  bossScale: 1,
};

const COMPACT: Layout = {
  cameraZ: 9.6,
  fitHalfWidth: 3.8,
  runeZ: 2.6,
  runeX: [-2.9, -0.97, 0.97, 2.9],
  runeScale: 0.63,
  heroX: -2.35,
  bossX: 2.45,
  stageNdc: 0.4,
  minTan: 0.45,
  runeGapNdc: 0.3,
  turn: 0.95,
  bossScale: 0.82,
};

const COMPACT_BELOW_ASPECT = 1.25;
const MAX_TAN = Math.tan(THREE.MathUtils.degToRad(42));
const CAMERA_Y = 4.0;
/** Tablet card size (world units at 1×). */
const RUNE_W = 2.72;
const RUNE_H = 1.25;
/** NDC height the boss may fill above the dais edge (stops short of the HUD). */
const BOSS_FRAME_NDC = 1.1;

const RUNE_COLORS = [0x22d3ee, 0xf472b6, 0xfbbf24, 0xa3e635] as const;
const RUNE_HEX = ["#22d3ee", "#f472b6", "#fbbf24", "#a3e635"] as const;
const RUNE_LETTERS = ["A", "B", "C", "D"] as const;
const CORRECT_HEX = "#4ade80";
const WRONG_HEX = "#ef4444";
const DIM_HEX = "#64748b";
const CAST_HEX = "#fde68a";

const SPELL_COLORS = [0x67e8f9, 0xffffff, 0xfde047];
const POWER_COLORS = [0xfde047, 0xfb923c, 0xffffff];

/**
 * Goblin brute club arm poses (rotation.z raises, rotation.x swings it
 * outward). At rest the club is raised over the shoulder — club head up and
 * behind the head — so a smash is a full overhead arc.
 */
const CLUB_REST = { raise: 3.3, out: 0.35 };
const CLUB_WINDUP = { raise: 3.65, out: 0.6 };
const CLUB_SMASH = { raise: 0.9, out: 0.05 };

const WHITE = new THREE.Color(0xffffff);
const lerp = THREE.MathUtils.lerp;
/** A smooth 0 → 1 → 0 hump starting at `start` and lasting `dur` seconds. */
const bump = (t: number, start: number, dur: number) => {
  const u = (t - start) / dur;
  return u <= 0 || u >= 1 ? 0 : Math.sin(u * Math.PI);
};
/**
 * Hit-reaction envelope: a snappy slap at the start that lingers and then
 * fades — much punchier than a symmetric sine bump.
 */
const flinchEnv = (k: number, dur: number) => {
  const u = clamp01(k / dur);
  return u >= 1 ? 0 : Math.pow(Math.sin(u * Math.PI), 0.55);
};
/** Periodic idle blink (0..1) with an actor-specific phase. */
const blinkPulse = (t: number, phase: number, period = 3.5) => {
  const u = ((t + phase) % period) / 0.13;
  return u < 1 ? Math.sin(u * Math.PI) : 0;
};
/** Fast flinch then squeezed-shut pain, as a 0..1 split of the hit envelope. */
const hitFaces = (k: number, env: number) => {
  const flinchIn = clamp01((k - 0.26) / 0.1);
  return {
    shock: clamp01(env) * (1 - flinchIn),
    pain: clamp01(env) * flinchIn,
  };
};
/** Ease into a victory pose, hold it, ease back out at `dur`. */
const victoryEnv = (k: number, dur: number) => {
  if (k <= 0 || k >= dur) return 0;
  return Math.min(easeOutCubic(clamp01(k / 0.22)), easeOutCubic(clamp01((dur - k) / 0.28)));
};

// ── Types ────────────────────────────────────────────────────────────────────

type RuneState = "idle" | "cast" | "correct" | "wrong" | "shattered" | "dim";

interface Rune {
  group: THREE.Group;
  slabMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  crystalMat: THREE.MeshStandardMaterial;
  crystal: THREE.Mesh;
  haloMat: THREE.SpriteMaterial;
  cardMat: THREE.MeshBasicMaterial;
  cardCanvas: HTMLCanvasElement;
  cardTexture: THREE.CanvasTexture;
  hitMat: THREE.MeshBasicMaterial;
  index: number;
  text: string;
  state: RuneState;
  baseColor: THREE.Color;
  baseHex: string;
  /** Scene time the tablet appeared / started shattering (-1 = not). */
  born: number;
  died: number;
  /** Damped emissive intensity and halo opacity. */
  glow: number;
  halo: number;
}

interface Projectile {
  group: THREE.Group;
  orb: THREE.Mesh;
  rock: THREE.Mesh;
  orbMat: THREE.MeshBasicMaterial;
  rockMat: THREE.MeshStandardMaterial;
  glowMat: THREE.SpriteMaterial;
  active: boolean;
  from: THREE.Vector3;
  ctrl: THREE.Vector3;
  to: THREE.Vector3;
  t: number;
  dur: number;
  size: number;
  color: THREE.Color;
  kind: "orb" | "rock";
  onArrive: (() => void) | null;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  active: boolean;
  ground: boolean;
}

interface Action {
  kind: "cast" | "hit" | "guard" | "ko" | "windup" | "release" | "stagger" | "victory";
  t: number;
  power: number;
}

// ── Scene ────────────────────────────────────────────────────────────────────

export class DuelScene {
  private container: HTMLElement;
  private callbacks: DuelSceneCallbacks;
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
  private layout: Layout = WIDE;
  private lookY = 2.7;
  private runeY = 1.1;
  private fontFamily = "Inter, ui-sans-serif, system-ui, sans-serif";
  private glowTex: THREE.CanvasTexture;
  /** 1 = full motion; 0.25 under prefers-reduced-motion (shake, zoom, slow-mo). */
  private motion = 1;
  private timeScale = 1;

  private arena: Arena;
  private hero: HeroRig;
  private boss: BossRig | null = null;
  private bossSpec: BossTierSpec = BOSS_TIERS.medium;
  private heroShadow: THREE.Mesh;
  private bossShadow: THREE.Mesh;

  // Boss charge
  private chargeTarget: number | null = null;
  private chargeShown = 0;
  private chargeFlash = 0;
  private chargeGroup = new THREE.Group();
  private ringAMat!: THREE.MeshBasicMaterial;
  private ringBMat!: THREE.MeshBasicMaterial;

  // Actor transients
  private heroKb = 0;
  private bossKb = 0;
  private heroFlash = 0;
  private bossFlash = 0;
  private heroAction: Action | null = null;
  private bossAction: Action | null = null;
  /** Set on a lethal hit — locks the KO pose and stops the charge visuals. */
  private bossDown = false;

  // Spell tablets
  private runes: Rune[] = [];
  private runesOpen = false;
  private slabGeo!: THREE.BufferGeometry;
  private rimGeo!: THREE.BufferGeometry;
  private cardGeo!: THREE.PlaneGeometry;
  private hitGeo!: THREE.PlaneGeometry;
  private crystalGeo!: THREE.BufferGeometry;

  // FX
  private static readonly BURST_MAX = 700;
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
  private inhaleGeo!: THREE.BufferGeometry;
  private inhalePos!: Float32Array;
  private inhaleCol!: Float32Array;
  private inhaleAng = new Float32Array(90);
  private inhaleRad = new Float32Array(90);
  private inhaleY = new Float32Array(90);
  private inhaleLife = new Float32Array(90);
  private inhaleNext = 0;
  private inhaleAcc = 0;
  private timers: { at: number; fn: () => void }[] = [];
  private shake = 0;
  private fovPunch = 0;
  private tapStart: { x: number; y: number; t: number } | null = null;

  constructor(container: HTMLElement, callbacks: DuelSceneCallbacks = {}) {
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
    this.renderer.setClearColor(0x05030a, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "manipulation";
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(this.renderer.domElement);

    this.scene.fog = new THREE.FogExp2(0x06040c, 0.018);
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 140);
    this.glowTex = makeGlowTexture();

    this.arena = buildArena();
    this.scene.add(this.arena.group);
    this.hero = buildHero();
    this.hero.root.rotation.y = -WIDE.turn;
    this.hero.root.scale.setScalar(1.05);
    this.scene.add(this.hero.root);

    this.heroShadow = this.buildShadow(1.9);
    this.bossShadow = this.buildShadow(3.4);
    this.buildChargeRing();
    this.buildRuneGeos();
    this.buildBursts();
    this.buildShockwaves();
    this.buildProjectiles();
    this.buildInhale();
    this.setBossTier("medium");

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.addEventListener("pointerup", this.onPointerUp);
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

  /** World scale of the boss model: the tier's size, adjusted by the layout. */
  private bossScale(): number {
    return this.bossSpec.scale * this.layout.bossScale;
  }

  /** (Re)build the boss a difficulty fields. */
  setBossTier(tier: BossTier): void {
    this.bossSpec = BOSS_TIERS[tier];
    if (this.boss) {
      this.scene.remove(this.boss.root);
      disposeRig(this.boss);
    }
    this.boss = buildBoss(tier);
    this.boss.root.rotation.y = Math.PI + this.layout.turn;
    this.boss.root.scale.setScalar(this.bossScale());
    this.scene.add(this.boss.root);
    this.bossDown = false;
    this.bossAction = null;
    this.bossKb = 0;
    this.bossFlash = 0;
    this.arena.bossLight.color.setHex(this.bossSpec.projectile);
    this.bossShadow.scale.setScalar(3.4 * this.bossScale());
    this.resize();
  }

  /** Spawn four fresh, open spell tablets — one per answer option. */
  showRunes(options: string[]): void {
    this.clearRunes();
    for (let i = 0; i < 4; i++) {
      this.runes.push(this.createRune(i, options[i] ?? "", this.time + i * 0.05));
    }
    this.runesOpen = true;
  }

  /**
   * Stage one resolved round. `chosenIndex` is null when the boss struck
   * before the player answered; `lethal` when this exchange ends the fight.
   */
  resolveRound(outcome: DuelOutcome, correctIndex: number, chosenIndex: number | null, lethal: boolean): void {
    this.runesOpen = false;
    for (const rune of this.runes) {
      if (rune.state !== "idle" && rune.state !== "cast") continue;
      if (rune.index === correctIndex || rune.index === chosenIndex) continue;
      rune.state = "dim";
      this.drawRuneCard(rune);
    }
    this.stageRound(outcome, correctIndex, chosenIndex, lethal);
  }

  /** Boss wind-up (0..1) for the HTML charge bar's twin in the scene, or null to hide. */
  setCharge(progress: number | null): void {
    this.chargeTarget = progress == null ? null : clamp01(progress);
    // A new question starts charging: cut the boss's gloating short.
    if (progress != null && this.bossAction?.kind === "victory") this.bossAction = null;
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    this.renderer.domElement.removeEventListener("pointerup", this.onPointerUp);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("resize", this.onWindowResize);
    this.resizeObserver?.disconnect();
    this.timers = [];

    this.clearRunes();
    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      mesh.geometry?.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => this.disposeMaterial(m));
      else if (mat) this.disposeMaterial(mat);
    });
    for (const geo of [this.slabGeo, this.rimGeo, this.cardGeo, this.hitGeo, this.crystalGeo]) geo.dispose();
    this.glowTex.dispose();
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ── Construction ──────────────────────────────────────────────────────────

  private disposeMaterial(mat: THREE.Material): void {
    (mat as THREE.Material & { map?: THREE.Texture | null }).map?.dispose();
    mat.dispose();
  }

  /** A soft dark blob standing in for a shadow (cheaper than shadow maps on tablets). */
  private buildShadow(size: number): THREE.Mesh {
    const mat = new THREE.MeshBasicMaterial({
      map: this.glowTex,
      color: 0x000000,
      transparent: true,
      opacity: 0.6,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.scale.set(size, size * 0.55, 1);
    mesh.position.y = STAGE_Y + 0.01;
    this.scene.add(mesh);
    return mesh;
  }

  private buildChargeRing(): void {
    const make = (inner: number, outer: number, color: number) => {
      const mat = new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: 0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        fog: false,
      });
      const mesh = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 72), mat);
      mesh.rotation.x = -Math.PI / 2;
      this.chargeGroup.add(mesh);
      return { mesh, mat };
    };
    const a = make(2.0, 2.2, 0xfbbf24);
    const b = make(1.3, 1.42, 0xfb923c);
    this.ringAMat = a.mat;
    this.ringBMat = b.mat;
    this.chargeGroup.position.y = STAGE_Y + 0.025;
    this.chargeGroup.visible = false;
    this.scene.add(this.chargeGroup);
    this.chargeGroup.userData.ringA = a.mesh;
    this.chargeGroup.userData.ringB = b.mesh;
  }

  private buildRuneGeos(): void {
    this.slabGeo = new THREE.ExtrudeGeometry(roundedRect(RUNE_W, RUNE_H, 0.18), {
      depth: 0.16,
      bevelEnabled: true,
      bevelThickness: 0.03,
      bevelSize: 0.03,
      bevelSegments: 2,
      curveSegments: 8,
    });
    this.slabGeo.translate(0, 0, -0.08);
    this.rimGeo = new THREE.ExtrudeGeometry(roundedRect(RUNE_W + 0.16, RUNE_H + 0.16, 0.24), {
      depth: 0.1,
      bevelEnabled: false,
      curveSegments: 8,
    });
    this.rimGeo.translate(0, 0, -0.16);
    this.cardGeo = new THREE.PlaneGeometry(RUNE_W, RUNE_H);
    this.hitGeo = new THREE.PlaneGeometry(RUNE_W + 0.5, RUNE_H + 0.5);
    this.crystalGeo = new THREE.OctahedronGeometry(0.17, 0);
  }

  private createRune(index: number, text: string, born: number): Rune {
    const group = new THREE.Group();
    const baseColor = new THREE.Color(RUNE_COLORS[index]);
    const slabMat = new THREE.MeshStandardMaterial({ color: 0x1b2233, roughness: 0.8, metalness: 0.15 });
    group.add(new THREE.Mesh(this.slabGeo, slabMat));

    const rimMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 0.9,
      roughness: 0.4,
    });
    group.add(new THREE.Mesh(this.rimGeo, rimMat));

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

    const crystalMat = new THREE.MeshStandardMaterial({
      color: baseColor,
      emissive: baseColor,
      emissiveIntensity: 1.3,
      roughness: 0.3,
      flatShading: true,
    });
    const crystal = new THREE.Mesh(this.crystalGeo, crystalMat);
    crystal.position.set(0, 0.88, 0.05);
    group.add(crystal);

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
    hit.userData.runeIndex = index;
    group.add(hit);

    this.scene.add(group);
    const rune: Rune = {
      group,
      slabMat,
      rimMat,
      crystalMat,
      crystal,
      haloMat,
      cardMat,
      cardCanvas,
      cardTexture,
      hitMat,
      index,
      text,
      state: "idle",
      baseColor,
      baseHex: RUNE_HEX[index],
      born,
      died: -1,
      glow: 0.9,
      halo: 0.35,
    };
    this.drawRuneCard(rune);
    return rune;
  }

  private clearRunes(): void {
    for (const rune of this.runes) {
      this.scene.remove(rune.group);
      rune.cardTexture.dispose();
      rune.slabMat.dispose();
      rune.rimMat.dispose();
      rune.cardMat.dispose();
      rune.crystalMat.dispose();
      rune.haloMat.dispose();
      rune.hitMat.dispose();
    }
    this.runes = [];
    this.runesOpen = false;
  }

  private buildBursts(): void {
    const n = DuelScene.BURST_MAX;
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
      size: 0.26,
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
    const camGeo = new THREE.RingGeometry(0.82, 1.0, 56);
    const groundGeo = new THREE.RingGeometry(0.86, 1.0, 56);
    const add = (geo: THREE.BufferGeometry, ground: boolean) => {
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
      if (ground) mesh.rotation.x = -Math.PI / 2;
      this.scene.add(mesh);
      this.shockwaves.push({ mesh, mat, t: 0, active: false, ground });
    };
    for (let i = 0; i < 4; i++) add(camGeo, false);
    for (let i = 0; i < 3; i++) add(groundGeo, true);
  }

  private buildProjectiles(): void {
    const orbGeo = new THREE.SphereGeometry(1, 14, 10);
    const rockGeo = new THREE.DodecahedronGeometry(1, 0);
    for (let i = 0; i < 6; i++) {
      const group = new THREE.Group();
      const orbMat = new THREE.MeshBasicMaterial({ color: 0xffffff, fog: false });
      const orb = new THREE.Mesh(orbGeo, orbMat);
      const rockMat = new THREE.MeshStandardMaterial({ color: 0x78350f, roughness: 0.9, flatShading: true });
      const rock = new THREE.Mesh(rockGeo, rockMat);
      rock.visible = false;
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
      group.add(orb, rock, glow);
      group.visible = false;
      this.scene.add(group);
      this.projectiles.push({
        group,
        orb,
        rock,
        orbMat,
        rockMat,
        glowMat,
        active: false,
        from: new THREE.Vector3(),
        ctrl: new THREE.Vector3(),
        to: new THREE.Vector3(),
        t: 0,
        dur: 0.4,
        size: 0.3,
        color: new THREE.Color(),
        kind: "orb",
        onArrive: null,
      });
    }
  }

  private buildInhale(): void {
    const n = this.inhaleAng.length;
    this.inhalePos = new Float32Array(n * 3);
    this.inhaleCol = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.inhalePos[i * 3 + 1] = -999;
    this.inhaleGeo = new THREE.BufferGeometry();
    this.inhaleGeo.setAttribute("position", new THREE.BufferAttribute(this.inhalePos, 3));
    this.inhaleGeo.setAttribute("color", new THREE.BufferAttribute(this.inhaleCol, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.2,
      map: this.glowTex,
      vertexColors: true,
      transparent: true,
      opacity: 0.95,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(this.inhaleGeo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  // ── Tablet card texture ───────────────────────────────────────────────────

  private drawRuneCard(rune: Rune): void {
    const ctx = rune.cardCanvas.getContext("2d");
    if (!ctx) return;
    const W = rune.cardCanvas.width;
    const H = rune.cardCanvas.height;
    ctx.clearRect(0, 0, W, H);

    let borderHex = rune.baseHex;
    let textHex = "#f8fafc";
    let body = "rgba(8,10,24,0.92)";
    if (rune.state === "correct") borderHex = CORRECT_HEX;
    else if (rune.state === "wrong" || rune.state === "shattered") borderHex = WRONG_HEX;
    else if (rune.state === "cast") borderHex = CAST_HEX;
    else if (rune.state === "dim") {
      borderHex = DIM_HEX;
      textHex = "rgba(203,213,225,0.55)";
      body = "rgba(8,10,24,0.72)";
    }

    roundRectPath(ctx, 14, 14, W - 28, H - 28, 34);
    ctx.fillStyle = body;
    ctx.fill();
    ctx.lineWidth = 8;
    ctx.strokeStyle = borderHex;
    ctx.shadowColor = borderHex;
    ctx.shadowBlur = 22;
    ctx.stroke();
    ctx.shadowBlur = 0;

    ctx.beginPath();
    ctx.arc(78, H / 2, 40, 0, Math.PI * 2);
    ctx.fillStyle = borderHex;
    ctx.fill();
    ctx.fillStyle = "#050514";
    ctx.font = `900 50px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(RUNE_LETTERS[rune.index] ?? "?", 78, H / 2 + 3);

    const fit = fitText(ctx, rune.text, W - 186, H - 70, 3, 92, 34, "800", this.fontFamily);
    ctx.fillStyle = textHex;
    const cx = W / 2 + 30;
    const startY = H / 2 - ((fit.lines.length - 1) * fit.lineH) / 2;
    fit.lines.forEach((line, i) => ctx.fillText(line, cx, startY + i * fit.lineH));

    if (rune.state === "wrong" || rune.state === "shattered") {
      ctx.strokeStyle = "rgba(239,68,68,0.9)";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(140, 60);
      ctx.lineTo(W - 60, H - 60);
      ctx.moveTo(W - 60, 60);
      ctx.lineTo(140, H - 60);
      ctx.stroke();
    }
    rune.cardTexture.needsUpdate = true;
  }

  private setRuneState(rune: Rune | undefined, state: RuneState): void {
    if (!rune) return;
    rune.state = state;
    this.drawRuneCard(rune);
  }

  // ── Round choreography ────────────────────────────────────────────────────

  /** Runs `fn` on the scene clock `delay` seconds from now (dropped on dispose). */
  private later(delay: number, fn: () => void): void {
    this.timers.push({ at: this.time + delay, fn });
  }

  private heroHitPoint(): THREE.Vector3 {
    this.hero.root.updateMatrixWorld();
    return this.hero.root.localToWorld(new THREE.Vector3(0.1, 1.55, 0));
  }

  private bossHitPoint(): THREE.Vector3 {
    const b = this.boss;
    if (!b) return new THREE.Vector3(this.layout.bossX, STAGE_Y + 2, 0);
    b.root.updateMatrixWorld();
    return b.root.localToWorld(new THREE.Vector3(0.35, this.bossSpec.hitHeight, 0));
  }

  private bossMouthPoint(): THREE.Vector3 {
    const b = this.boss;
    if (!b) return new THREE.Vector3(this.layout.bossX, STAGE_Y + 2, 0);
    b.root.updateMatrixWorld();
    return b.root.localToWorld(new THREE.Vector3(this.bossSpec.mouthForward, this.bossSpec.mouthHeight, 0));
  }

  private runeCrystalWorld(index: number): THREE.Vector3 {
    const rune = this.runes[index];
    if (!rune) return new THREE.Vector3(this.layout.runeX[index] ?? 0, this.runeY, this.layout.runeZ);
    rune.group.updateMatrixWorld();
    return rune.group.localToWorld(new THREE.Vector3(0, 0.88, 0.05));
  }

  private stageRound(outcome: DuelOutcome, correctIndex: number, chosenIndex: number | null, lethal: boolean): void {
    const revealCorrect = () => {
      const r = this.runes[correctIndex];
      if (r && (r.state === "idle" || r.state === "cast")) this.setRuneState(r, "correct");
    };

    switch (outcome) {
      case "hero-hit":
      case "hero-power": {
        const power = outcome === "hero-power";
        this.setRuneState(this.runes[correctIndex], "cast");
        this.heroAction = { kind: "cast", t: 0, power: power ? 1 : 0 };
        if (power) {
          // A volley: two quick spells, then the ultimate.
          [0.2, 0.34, 0.48].forEach((delay, i) => {
            const last = i === 2;
            this.later(delay, () =>
              this.launch(
                "orb",
                this.runeCrystalWorld(correctIndex),
                this.bossHitPoint(),
                last ? POWER_COLORS : SPELL_COLORS,
                0.4,
                last ? 0.44 : 0.27,
                last ? () => this.smashBoss(true, lethal) : () => this.smashBoss(false, false),
              ),
            );
          });
          this.later(1.1, revealCorrect);
        } else {
          this.later(0.22, () =>
            this.launch("orb", this.runeCrystalWorld(correctIndex), this.bossHitPoint(), SPELL_COLORS, 0.44, 0.3, () =>
              this.smashBoss(false, lethal),
            ),
          );
          this.later(0.95, revealCorrect);
        }
        // Once the cast recovers, the hero basks in a self-satisfied victory pose.
        this.later(1.0, () => {
          if (!this.heroAction || this.heroAction.kind === "cast") {
            this.heroAction = { kind: "victory", t: 0, power: power ? 1 : 0 };
          }
        });
        break;
      }
      case "boss-hit": {
        revealCorrect();
        const wrong = chosenIndex == null ? undefined : this.runes[chosenIndex];
        this.setRuneState(wrong, "wrong");
        this.later(0.16, () => {
          if (!wrong) return;
          this.spawnBurst(this.runeCrystalWorld(wrong.index), [0xef4444, 0x94a3b8, 0xffffff], 60, 6);
          wrong.died = this.time;
          this.setRuneState(wrong, "shattered");
        });
        this.bossAction = { kind: "windup", t: 0, power: 0 };
        this.later(0.36, () => {
          this.bossAction = { kind: "release", t: 0, power: 0 };
          this.launchBossAttack(0.44, () => this.smashHero(1, lethal));
        });
        // After its smash finishes, the boss gloats over the damage it dealt.
        this.later(1.28, () => {
          if (!this.bossDown && (!this.bossAction || this.bossAction.kind === "release")) {
            this.bossAction = { kind: "victory", t: 0, power: lethal ? 1 : 0 };
          }
        });
        break;
      }
      case "boss-overtake": {
        revealCorrect();
        this.chargeFlash = 1;
        this.bossAction = { kind: "release", t: 0, power: 1 };
        this.heroAction = { kind: "guard", t: 0, power: 0 };
        this.later(0.2, () => this.launchBossAttack(0.4, () => this.smashHero(1.6, lethal)));
        // Overtaking the player deserves a bigger, smugger celebration.
        this.later(0.95, () => {
          if (!this.bossDown && (!this.bossAction || this.bossAction.kind === "release")) {
            this.bossAction = { kind: "victory", t: 0, power: lethal ? 1 : 0.85 };
          }
        });
        break;
      }
      case "boss-miss": {
        revealCorrect();
        this.chargeFlash = 1;
        this.bossAction = { kind: "release", t: 0, power: 0.6 };
        this.heroAction = { kind: "guard", t: 0, power: 0 };
        // The attack sputters in the boss's face and it staggers.
        this.later(0.3, () => {
          this.spawnBurst(this.bossMouthPoint(), [this.bossSpec.projectile, 0x64748b, 0xffffff], 50, 4);
          this.bossAction = { kind: "stagger", t: 0, power: 0 };
          this.bossFlash = 1;
          this.bossKb = Math.max(this.bossKb, 0.55);
          this.addShake(0.09);
          this.spawnGroundRing(this.bossHitPoint(), this.bossSpec.projectile);
        });
        this.later(1.15, () => {
          if (!lethal) return;
          this.bossAction = { kind: "ko", t: 0, power: 0 };
          this.bossKO();
        });
        break;
      }
    }
  }

  private launchBossAttack(dur: number, onArrive: () => void): void {
    const kind: Projectile["kind"] = this.boss?.arm ? "rock" : "orb";
    this.launch(kind, this.bossMouthPoint(), this.heroHitPoint(), [this.bossSpec.projectile, this.bossSpec.accent, 0xffffff], dur, kind === "rock" ? 0.36 : 0.34, onArrive);
  }

  private smashBoss(power: boolean, lethal: boolean): void {
    const p = this.bossHitPoint();
    if (power) {
      this.spawnBurst(p, POWER_COLORS, 240, 13);
      this.spawnShockwave(p, 0xfde047);
      this.spawnGroundRing(p, 0xfde047);
      this.later(0.08, () => this.spawnShockwave(p, 0xffffff));
      this.addShake(0.24);
      this.fovPunch = Math.max(this.fovPunch, 12 * this.motion);
      if (this.motion === 1) this.timeScale = 0.45;
    } else {
      this.spawnBurst(p, SPELL_COLORS, 130, 9);
      this.spawnShockwave(p, 0x67e8f9);
      this.addShake(0.09);
      this.fovPunch = Math.max(this.fovPunch, 4 * this.motion);
    }
    this.bossFlash = 1;
    this.bossKb = Math.max(this.bossKb, power ? 1.1 : 0.5);
    this.bossAction = { kind: lethal ? "ko" : "hit", t: 0, power: power ? 1 : 0 };
    if (lethal) this.bossKO();
  }

  private smashHero(strength: number, lethal: boolean): void {
    const p = this.heroHitPoint();
    this.spawnBurst(p, [this.bossSpec.projectile, 0xef4444, 0xffffff], 90 + strength * 40, 7 + strength * 2);
    this.spawnShockwave(p, 0xef4444);
    this.spawnGroundRing(p, 0xef4444);
    this.addShake(0.18 * strength);
    this.fovPunch = Math.max(this.fovPunch, (strength > 1.2 ? 7 : 4.5) * this.motion);
    this.heroFlash = 1;
    this.heroKb = Math.max(this.heroKb, 0.55 * strength);
    this.heroAction = { kind: lethal ? "ko" : "hit", t: 0, power: strength };
  }

  private bossKO(): void {
    this.bossDown = true;
    this.chargeTarget = null;
    const p = this.bossHitPoint();
    this.spawnBurst(p, [this.bossSpec.projectile, this.bossSpec.accent, 0xffffff], 220, 12);
    this.spawnShockwave(p, 0xffffff);
    this.addShake(0.2);
    this.fovPunch = Math.max(this.fovPunch, 9 * this.motion);
    this.later(0.9, () => this.spawnBurst(this.bossHitPoint(), [0xffffff, this.bossSpec.projectile], 120, 6));
  }

  private addShake(amount: number): void {
    this.shake = Math.max(this.shake, amount * this.motion);
  }

  // ── FX spawners ───────────────────────────────────────────────────────────

  private launch(
    kind: Projectile["kind"],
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
    p.kind = kind;
    p.from.copy(from);
    p.to.copy(to);
    p.ctrl.copy(from).add(to).multiplyScalar(0.5);
    p.ctrl.y += 1.0 + from.distanceTo(to) * 0.1;
    p.t = 0;
    p.dur = dur;
    p.size = size;
    p.color.setHex(colors[0] ?? 0xffffff);
    p.onArrive = onArrive;
    p.orb.visible = kind === "orb";
    p.rock.visible = kind === "rock";
    p.orbMat.color.copy(p.color).lerp(WHITE, 0.45);
    p.rockMat.color.setHex(colors[0] ?? 0x78350f);
    p.glowMat.color.copy(p.color);
    p.group.position.copy(from);
    p.group.scale.setScalar(size);
    p.group.visible = true;
  }

  private spawnBurst(center: THREE.Vector3, colors: number[], count: number, speed: number): void {
    const tmp = new THREE.Color();
    for (let n = 0; n < count; n++) {
      const i = this.burstNext;
      this.burstNext = (this.burstNext + 1) % DuelScene.BURST_MAX;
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
      this.burstVel[i * 3 + 2] = dz * v;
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
    this.burstNext = (this.burstNext + 1) % DuelScene.BURST_MAX;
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
    const sw = this.shockwaves.find((s) => !s.active && !s.ground) ?? this.shockwaves[0];
    this.fireRing(sw, pos, color);
  }

  private spawnGroundRing(pos: THREE.Vector3, color: number): void {
    const sw = this.shockwaves.find((s) => !s.active && s.ground);
    if (!sw) return;
    const p = pos.clone();
    p.y = STAGE_Y + 0.03;
    this.fireRing(sw, p, color);
  }

  private fireRing(sw: Shockwave, pos: THREE.Vector3, color: number): void {
    sw.active = true;
    sw.t = 0;
    sw.mesh.visible = true;
    sw.mesh.position.copy(pos);
    sw.mesh.scale.setScalar(1.1);
    sw.mat.color.setHex(color);
    sw.mat.opacity = 0.95;
  }

  // ── Events ────────────────────────────────────────────────────────────────

  private onPointerDown = (ev: PointerEvent) => {
    this.tapStart = { x: ev.clientX, y: ev.clientY, t: performance.now() };
  };

  /** A tap (not a drag, scroll or long press) on a tablet answers with it. */
  private onPointerUp = (ev: PointerEvent) => {
    const start = this.tapStart;
    this.tapStart = null;
    if (!start || !this.runesOpen || this.runes.length === 0) return;
    if (performance.now() - start.t > 500) return;
    if (Math.hypot(ev.clientX - start.x, ev.clientY - start.y) > 12) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);
    const hits = this.raycaster.intersectObjects(this.runes.map((r) => r.group), true);
    for (const hit of hits) {
      const index = hit.object.userData.runeIndex;
      if (typeof index !== "number") continue;
      const rune = this.runes[index];
      if (!rune || rune.state !== "idle") return;
      this.callbacks.onRunePick?.(index);
      return;
    }
  };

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
    this.layout = aspect < COMPACT_BELOW_ASPECT ? COMPACT : WIDE;
    const L = this.layout;
    const depth = L.cameraZ - L.runeZ;
    // Fit the tablet row horizontally…
    const fitTan = L.fitHalfWidth / (depth * Math.max(aspect, 0.25));
    // …and zoom in no further than the boss allows: its top must stop below
    // the HUD. A short boss keeps a wider lens than a tall one, so the dragon
    // still looms over a slime.
    const bossTop = this.bossSpec.height * this.bossScale();
    const bossTan = THREE.MathUtils.clamp(bossTop / (BOSS_FRAME_NDC * L.cameraZ), L.minTan, MAX_TAN);
    const tanHalf = THREE.MathUtils.clamp(Math.max(fitTan, bossTan), L.minTan, MAX_TAN);
    this.baseFov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalf));
    // Tilt so the dais edge lands where the layout wants it, then drop the
    // tablet row just below that edge.
    const stageAngle = Math.atan((CAMERA_Y - STAGE_Y) / L.cameraZ);
    const tilt = stageAngle - Math.atan(L.stageNdc * tanHalf);
    this.lookY = CAMERA_Y - L.cameraZ * Math.tan(tilt);
    this.runeY =
      CAMERA_Y - (RUNE_H / 2) * L.runeScale - depth * Math.tan(stageAngle + Math.atan(L.runeGapNdc * tanHalf));
    this.camera.aspect = aspect;
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
    const turn = L.turn;
    this.hero.root.rotation.y = -turn;
    if (this.boss) {
      this.boss.root.rotation.y = Math.PI + turn;
      this.boss.root.scale.setScalar(this.bossScale());
      this.bossShadow.scale.setScalar(3.4 * this.bossScale());
    }
  }

  // ── Frame loop ────────────────────────────────────────────────────────────

  private tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const rawDt = (now - this.lastTime) / 1000;
    this.lastTime = now;
    const real = Math.min(0.05, Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0.016);
    this.timeScale = damp(this.timeScale, 1, 3.2, real);
    this.update(real * this.timeScale);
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

    updateArena(this.arena, t, dt);
    this.updateHero(t, dt);
    this.updateBoss(t, dt);
    this.updateCharge(t, dt);
    this.updateRunes(t, dt);
    this.updateProjectiles(dt);
    this.updateInhale(t, dt);
    this.updateShockwaves(dt);
    this.updateBursts(dt);
    this.updateCamera(t, dt);
  }

  private applyFlash(rig: ActorRig, flash: number): void {
    rig.mats.forEach((m, i) => {
      m.emissive.copy(rig.baseEmissive[i] ?? WHITE).lerp(WHITE, flash);
      m.emissiveIntensity = (rig.baseIntensity[i] ?? 1) + flash * 1.8;
    });
  }

  private updateHero(t: number, dt: number): void {
    const h = this.hero;
    const f = h.face;
    const a = this.heroAction;
    if (a) a.t += dt;
    const L = this.layout;
    this.heroKb = damp(this.heroKb, 0, 6, dt);
    const baseX = L.heroX;
    const baseY = STAGE_Y + Math.sin(t * 2.0) * 0.025;
    h.root.position.set(baseX - this.heroKb * 0.9, baseY, 0);

    let sword = 0.35 + Math.sin(t * 2.0) * 0.04;
    let shield = 0.55 + Math.sin(t * 1.7) * 0.03;
    let tilt = 0; // root lean (pivot at the boots)
    let bodyTilt = 0; // hip bend — the upper body exaggerates the recoil
    let bodyDrop = 0; // knees buckle without sinking the boots
    let rootSink = 0;
    let rootLift = 0;
    let lunge = 0;
    let capeWhip = 0;
    let swordTwist = 0;
    let headPitch = 0;
    let headRoll = Math.sin(t * 0.8) * 0.03;
    let headYaw = Math.sin(t * 0.55) * 0.06;
    let shock = 0;
    let anger = 0;
    let pain = 0;
    let mouthOpen = 0;
    let dizzy = 0;
    let smug = 0;
    let blink = blinkPulse(t, 0.4);

    if (a) {
      const k = a.t;
      if (a.kind === "cast") {
        if (k < 0.18) sword = lerp(0.35, 2.3, easeOutCubic(k / 0.18));
        else if (k < 0.3) sword = 2.3;
        else if (k < 0.46) sword = lerp(2.3, 0.6, easeOutCubic((k - 0.3) / 0.16));
        else sword = lerp(0.6, 0.35, clamp01((k - 0.46) / 0.44));
        const thrust = bump(k, 0.14, 0.7);
        lunge = thrust * (a.power ? 0.7 : 0.4);
        shield = 0.25;
        capeWhip = thrust * 0.55;
        bodyTilt = -thrust * (a.power ? 0.3 : 0.18);
        anger = 0.55 + (a.power ? 0.25 : 0);
        mouthOpen = bump(k, 0.1, 0.36) * (a.power ? 0.85 : 0.45);
        headPitch = thrust * 0.12;
        headYaw = 0;
        blink = 0;
        if (k > 1.0) this.heroAction = null;
      } else if (a.kind === "hit") {
        const power = Math.max(0.6, a.power || 1);
        const dur = 0.7 + 0.14 * Math.min(1.4, power);
        const e = flinchEnv(k, dur);
        const impact = e * (0.85 + 0.2 * Math.min(1.6, power));
        const shake = Math.sin(k * 42) * e;
        tilt = impact * 0.3;
        bodyTilt = impact * (0.42 + 0.1 * shake);
        bodyDrop = impact * 0.15;
        sword = 0.35 - impact * 1.2 + Math.sin(k * 26) * e * 0.22;
        shield = 0.55 - impact * 0.95 + Math.sin(k * 23 + 1) * e * 0.15;
        swordTwist = Math.sin(k * 28) * e * 0.3;
        headPitch = impact * 0.55 + shake * 0.08;
        headRoll = shake * 0.24 + Math.sin(k * 19) * e * 0.08;
        headYaw = Math.sin(k * 22) * e * 0.14;
        capeWhip = impact * 0.85 + Math.sin(k * 30) * e * 0.3;
        const faces = hitFaces(k, impact);
        shock = faces.shock;
        pain = faces.pain;
        mouthOpen = clamp01(impact * 1.1);
        blink = 0;
        if (k > dur) this.heroAction = null;
      } else if (a.kind === "guard") {
        const crouch = bump(k, 0, 0.85);
        shield = k < 0.35 ? lerp(0.55, 1.15, easeOutCubic(k / 0.35)) : lerp(1.15, 0.55, clamp01((k - 0.35) / 0.45));
        bodyDrop = crouch * 0.08;
        anger = 0.5 * crouch;
        headPitch = -crouch * 0.06;
        headYaw = 0;
        blink = 0;
        if (k > 0.8) this.heroAction = null;
      } else if (a.kind === "victory") {
        // Spell landed: chest out, chin up, sword hoisted in a smug salute.
        const power = a.power ?? 0;
        const dur = 1.55 + power * 0.35;
        const e = victoryEnv(k, dur);
        const pump = Math.sin(k * (power ? 9 : 6));
        smug = e * (0.85 + power * 0.15);
        mouthOpen = e * (0.28 + power * 0.14) * (0.82 + 0.18 * Math.abs(pump));
        tilt = e * 0.05;
        bodyTilt = e * 0.1; // puffed chest, leaning back
        bodyDrop = -Math.abs(Math.sin(k * 5)) * e * 0.02;
        rootLift = power * Math.sin(clamp01(k / 0.45) * Math.PI) * 0.16;
        sword = 0.35 + e * (power ? 2.15 : 1.9) + e * pump * 0.1;
        shield = 0.55 + e * (power ? 1.65 : 0.35) + e * Math.sin(k * (power ? 9 : 5) + 1) * 0.12;
        swordTwist = e * Math.sin(k * 10) * (power ? 0.45 : 0.22);
        headPitch = e * 0.24 - e * 0.04 * Math.abs(pump);
        headRoll = e * 0.15; // cocky head tilt
        headYaw = -e * 0.12;
        capeWhip = e * 0.25 + e * Math.sin(k * 6) * 0.18;
        blink = 0;
        if (k > dur) this.heroAction = null;
      } else {
        // KO: flies onto their back and stays down, dazed.
        const e = easeOutCubic(clamp01(k / 0.8));
        tilt = e * 1.5;
        bodyTilt = -e * 0.22;
        rootSink = e * 0.12;
        sword = lerp(0.35, -0.35, e);
        shield = lerp(0.55, -0.1, e);
        swordTwist = e * 0.6;
        capeWhip = e * 0.45;
        headPitch = -e * 0.18;
        headRoll = e * 0.15;
        headYaw = 0;
        const d = clamp01((k - 0.25) / 0.5);
        pain = (1 - d) * 0.75;
        dizzy = d;
        mouthOpen = 0.6;
        blink = 0;
      }
    }

    h.body.rotation.z = bodyTilt;
    h.body.position.y = 1.1 - bodyDrop;
    h.swordArm.rotation.z = sword;
    h.shieldArm.rotation.z = shield;
    h.sword.rotation.z = 0.8 + swordTwist;
    h.cape.rotation.z = -0.1 + Math.sin(t * 2.3) * 0.06 + capeWhip;
    h.root.rotation.z = tilt;
    h.root.position.x += lunge;
    h.root.position.y = baseY - rootSink + rootLift;
    h.face.head.rotation.set(headRoll, headYaw, headPitch);
    poseFace(f, {
      shock,
      anger,
      pain,
      mouth: mouthOpen,
      dizzy,
      smug,
      blink,
      time: t,
    });
    this.applyFlash(h, this.heroFlash);
    this.heroFlash = Math.max(0, this.heroFlash - dt * 3.5);
    this.heroShadow.position.x = L.heroX - this.heroKb * 0.7 - lunge * 0.5;
    h.root.updateMatrixWorld();
  }

  private updateBoss(t: number, dt: number): void {
    const b = this.boss;
    if (!b) return;
    const a = this.bossAction;
    if (a) a.t += dt;
    const k = a ? a.t : 0;
    const L = this.layout;
    const isSlime = !b.arm && !b.neck;
    const isBrute = !isSlime && !b.neck;
    const c = this.chargeTarget != null ? this.chargeShown : 0;
    const charge = clamp01(c);
    this.bossKb = damp(this.bossKb, 0, 6, dt);

    // Resting expression; the charge turns the boss progressively angrier.
    let blink = blinkPulse(t, isSlime ? 0.2 : isBrute ? 1.1 : 2.4);
    let shock = 0;
    let anger = charge * (isSlime ? 0.55 : 0.8);
    let pain = 0;
    let dizzy = 0;
    let smug = 0;
    let mouthOpen = (isSlime ? 0 : isBrute ? 0.04 : 0.08) + charge * (isSlime ? 0.3 : isBrute ? 0.25 : 0.35);

    let sx = 1;
    let sy = 1;
    let sz = 1;
    let tilt = 0;
    let sink = 0;
    let yOffset = Math.sin(t * 1.4 + 1) * 0.03;
    const bodyRotX = 0;
    let bodyRotY = 0;
    let bodyRotZ = 0;
    let headPitch = 0;
    let headRoll = isSlime ? 0 : Math.sin(t * 0.6 + (isBrute ? 0.9 : 1.7)) * 0.03;
    let headYaw = isSlime ? 0 : Math.sin(t * 0.45 + 2.0) * 0.06;
    let neck = -0.7 + Math.sin(t * 0.9) * 0.04 - charge * 0.3;
    let neckRoll = Math.sin(t * 0.7) * 0.025;
    // The club is held up and out to the camera side (clear of the face); a
    // smash swings it down into the forward plane.
    let arm = CLUB_REST.raise + Math.sin(t * 1.4) * 0.08;
    let armX = CLUB_REST.out;
    let offArm = 0.15 + Math.sin(t * 1.6) * 0.06;
    const offArmX = 0;
    let wingFlare = 0;
    let wingKO: number | null = null;
    let tailLash = 0;
    let tailLashAmp = 0;
    let tailLiftAmp = 0;
    let tailLimp = 0;

    // Idle
    if (isSlime) {
      sx *= 1 + Math.sin(t * 3.1) * 0.04;
      sz *= 1 - Math.sin(t * 3.1) * 0.04;
      sy *= 1 + Math.sin(t * 6.2) * 0.03;
    }
    // Charge: crouch and coil
    sy *= 1 - 0.1 * charge;
    sx *= 1 + 0.05 * charge;
    sz *= 1 + 0.05 * charge;

    if (a) {
      const power = a.kind === "hit" ? (a.power ?? 0) : 0;
      if (a.kind === "windup") {
        const u = easeOutCubic(clamp01(k / 0.28));
        arm = lerp(CLUB_REST.raise, CLUB_WINDUP.raise, u);
        armX = lerp(CLUB_REST.out, CLUB_WINDUP.out, u);
        neck = lerp(-0.7, -1.1, u);
        sy *= lerp(1, 0.82, u);
        sx *= lerp(1, 1.1, u);
        sz *= lerp(1, 1.08, u);
        anger = 0.35 + 0.55 * u;
        mouthOpen = (isSlime ? 0.05 : 0.1) + 0.35 * u;
        blink = 0;
        headPitch = -0.1 * u;
        offArm = 0.15 - 0.35 * u;
        if (isSlime) {
          const q = Math.sin(k * 44) * 0.02 * u;
          sx *= 1 + q;
          sz *= 1 - q;
        }
      } else if (a.kind === "release") {
        const u = easeOutCubic(clamp01(k / 0.18));
        arm = lerp(CLUB_WINDUP.raise, CLUB_SMASH.raise, u);
        armX = lerp(CLUB_WINDUP.out, CLUB_SMASH.out, u);
        neck = lerp(-1.1, -0.15, u);
        sy *= lerp(0.82, 1.28, u);
        sx *= lerp(1.1, 0.9, u);
        sz *= lerp(1.08, 0.96, u);
        anger = 1;
        mouthOpen = lerp(0.35, a.power ? 0.96 : 0.88, u);
        blink = 0;
        headPitch = 0.22 * u;
        offArm = 0.15 - 0.55 * u;
        wingFlare = 0.5 * u;
        if (k > 0.9) this.bossAction = null;
      } else if (a.kind === "hit") {
        const dur = 0.7 + 0.16 * power;
        const e = flinchEnv(k, dur);
        const impact = e * (1 + power * 0.22);
        const shake = Math.sin(k * 40 + power * 6) * e;
        const faces = hitFaces(k, impact);
        shock = faces.shock;
        pain = faces.pain;
        anger = 0;
        mouthOpen = clamp01(impact * 1.08);
        blink = 0;
        if (isSlime) {
          // Jelly quake: squash / stretch alternates while the whole blob hops.
          const wob = Math.sin(k * 32) * e;
          sx *= 1 + impact * 0.3 + wob * 0.22;
          sz *= 1 + impact * 0.3 - wob * 0.22;
          sy *= 1 - impact * 0.22 + wob * 0.09;
          tilt = Math.sin(k * 19) * e * (0.22 + power * 0.12);
          yOffset += Math.sin(clamp01(k / 0.3) * Math.PI) * (0.28 + power * 0.12);
          sink += e * 0.1;
        } else if (isBrute) {
          // Knocked back off its heels, bent double, arms and club flailing.
          tilt = impact * 0.38 + shake * 0.04;
          sink = impact * 0.15;
          sy *= 1 - impact * 0.1;
          sx *= 1 + impact * 0.09;
          sz *= 1 + impact * 0.09;
          bodyRotZ = impact * 0.12;
          arm = CLUB_REST.raise + impact * 0.85 + Math.sin(k * 28) * e * 0.28;
          armX = CLUB_REST.out + impact * 0.75 + Math.sin(k * 24 + 1) * e * 0.22;
          offArm = 0.15 + impact * 1.8 + Math.sin(k * 26 + 1.2) * e * 0.35;
          headPitch = impact * 0.62 + shake * 0.1;
          headRoll = shake * 0.24;
          headYaw = Math.sin(k * 18) * e * 0.1;
        } else {
          // Dragon: neck whips back, wings flare, tail lashes, maw gapes.
          tilt = impact * 0.32 + shake * 0.04;
          sink = impact * 0.11;
          sy *= 1 - impact * 0.07;
          sx *= 1 + impact * 0.07;
          sz *= 1 + impact * 0.06;
          bodyRotY = shake * 0.05;
          neck = -0.7 + Math.sin(t * 0.9) * 0.04 - charge * 0.3 + impact * 0.48 + shake * 0.08;
          neckRoll = Math.sin(k * 25) * e * 0.22;
          headPitch = impact * 0.32 + shake * 0.1;
          headRoll = shake * 0.22;
          headYaw = Math.sin(k * 17) * e * 0.08;
          wingFlare = impact * 0.85 + Math.sin(k * 30) * e * 0.25;
          tailLash = impact * 0.55;
          tailLashAmp = 1;
          tailLiftAmp = impact * 0.24;
        }
        if (k > dur) this.bossAction = null;
      } else if (a.kind === "stagger") {
        // Own attack backfires: shock, then dizzy swaying and flailing limbs.
        const dur = 1.25;
        const e = flinchEnv(k, dur);
        const wob = Math.sin(k * 22) * e;
        const flinchIn = clamp01((k - 0.06) / 0.1);
        const dizzyIn = clamp01((k - 0.2) / 0.25);
        shock = clamp01(e) * (1 - flinchIn);
        pain = clamp01(e) * flinchIn * (1 - dizzyIn);
        dizzy = clamp01(e) * dizzyIn;
        anger = 0;
        mouthOpen = clamp01(e * 0.78);
        blink = 0;
        tilt = e * 0.42 + wob * 0.05;
        sink = e * 0.16;
        if (isSlime) {
          sx *= 1 + e * 0.22 + wob * 0.18;
          sz *= 1 + e * 0.22 - wob * 0.18;
          sy *= 1 - e * 0.16;
          tilt = Math.sin(k * 15) * e * 0.2;
          yOffset += Math.sin(clamp01(k / 0.4) * Math.PI) * 0.18;
        } else if (isBrute) {
          bodyRotY = wob * 0.12;
          arm = CLUB_REST.raise - e * 0.9 + Math.sin(k * 22) * e * 0.35;
          armX = CLUB_REST.out + e * 0.5 + Math.sin(k * 18) * e * 0.25;
          offArm = 0.15 + e * 1.5 + Math.sin(k * 20 + 1) * e * 0.4;
          headPitch = e * 0.28 + wob * 0.12;
          headRoll = wob * 0.28;
          headYaw = Math.sin(k * 16) * e * 0.22;
        } else {
          bodyRotY = wob * 0.07;
          neck = -0.7 + Math.sin(t * 0.9) * 0.04 - charge * 0.3 + e * 0.32 + wob * 0.18;
          neckRoll = wob * 0.2;
          headPitch = e * 0.2 + wob * 0.12;
          headRoll = wob * 0.25;
          headYaw = Math.sin(k * 14) * e * 0.2;
          wingFlare = e * 0.45 + wob * 0.25;
          tailLash = e * 0.3;
          tailLashAmp = 1;
          tailLiftAmp = e * 0.12;
        }
        if (k > dur) this.bossAction = null;
      } else if (a.kind === "victory") {
        // Its attack landed: the boss gloats, puffs up and laughs at the hero.
        const vPower = a.power ?? 0;
        const dur = 1.55 + vPower * 0.35;
        const e = victoryEnv(k, dur);
        const laugh = Math.abs(Math.sin(k * (isSlime ? 9 : 7)));
        smug = e * (0.85 + vPower * 0.15);
        mouthOpen = e * (0.34 + vPower * 0.14) + e * laugh * (isSlime ? 0.14 : 0.1);
        anger = 0;
        shock = 0;
        pain = 0;
        dizzy = 0;
        blink = 0;
        if (isSlime) {
          // A gleeful, bouncy jelly jiggle.
          yOffset += e * laugh * (0.16 + vPower * 0.08);
          const wob = Math.sin(k * 9) * e;
          sx *= 1 + e * 0.1 + wob * 0.08;
          sz *= 1 + e * 0.1 - wob * 0.08;
          sy *= 1 - e * 0.08 + wob * 0.05;
          tilt = Math.sin(k * 5) * e * 0.12;
        } else if (isBrute) {
          // Belly laugh: chest puffed, head thrown back, fist and club pumping.
          tilt = e * 0.1 + Math.sin(k * 6) * e * 0.025;
          sy *= 1 + e * 0.07 + laugh * e * 0.03;
          sx *= 1 - e * 0.03;
          sz *= 1 + e * 0.02;
          bodyRotZ = e * 0.04;
          arm = CLUB_REST.raise + e * 0.18 + Math.sin(k * 7) * e * 0.16;
          armX = CLUB_REST.out + e * 0.2;
          offArm = 0.15 + e * (1.35 + 0.4 * laugh) + vPower * 0.2;
          headPitch = e * 0.36 + Math.sin(k * 7) * e * 0.06;
          headRoll = e * 0.14 * Math.sin(k * 3.5);
          headYaw = -e * 0.08;
        } else {
          // The dragon rises tall, puffs its chest, and laughs with wings and tail.
          tilt = e * 0.08 + Math.sin(k * 5) * e * 0.02;
          sx *= 1 + e * 0.05;
          sy *= 1 + e * 0.04 + laugh * e * 0.02;
          sz *= 1 + e * 0.03;
          neck = -0.7 + Math.sin(t * 0.9) * 0.04 - charge * 0.3 + e * 0.48 + Math.sin(k * 6) * e * 0.06;
          neckRoll = Math.sin(k * 4) * e * 0.08;
          headPitch = e * 0.34 + Math.sin(k * 7) * e * 0.05;
          headRoll = e * 0.12;
          headYaw = -e * 0.08;
          wingFlare = e * (0.32 + 0.14 * Math.sin(k * 5));
          tailLash = e * 0.25;
          tailLashAmp = 1;
          tailLiftAmp = e * 0.1;
        }
        if (k > dur) this.bossAction = null;
      } else {
        // KO — flattened slime, or the brute/dragon toppling with a slack jaw.
        const e = easeOutCubic(clamp01(k / 1.0));
        anger = 0;
        shock = 0;
        pain = 0;
        dizzy = clamp01(e * 1.15);
        mouthOpen = isSlime ? 0.5 : 0.78;
        blink = 0;
        if (isSlime) {
          const ripple = Math.sin(k * 14) * 0.04 * e;
          sy *= lerp(1, 0.22, e) + ripple;
          sx *= lerp(1, 1.7, e) - ripple;
          sz *= lerp(1, 1.7, e) - ripple;
          sink = e * 0.25;
          tilt = Math.sin(k * 11) * 0.06 * e * (1 - clamp01(k));
        } else if (isBrute) {
          tilt = -e * 1.35;
          sink = e * 0.2;
          bodyRotZ = -e * 0.12;
          arm = lerp(CLUB_REST.raise, 0.3, e);
          armX = lerp(CLUB_REST.out, 0.3, e);
          offArm = lerp(0.15, 2.1, e);
          headPitch = -e * 0.35;
          headRoll = e * 0.22;
        } else {
          tilt = -e * 1.35;
          sink = e * 0.2;
          neck = lerp(-0.7, -0.1, e);
          neckRoll = e * 0.12;
          headPitch = -e * 0.3;
          headRoll = e * 0.1;
          wingKO = e;
          tailLimp = e;
        }
      }
    }

    b.body.scale.set(sx, sy, sz);
    b.body.rotation.set(bodyRotX, bodyRotY, bodyRotZ);
    if (b.arm) {
      b.arm.rotation.z = arm;
      b.arm.rotation.x = armX;
    }
    if (b.offArm) {
      b.offArm.rotation.z = offArm;
      b.offArm.rotation.x = offArmX;
    }
    if (b.neck) {
      b.neck.rotation.z = neck;
      b.neck.rotation.x = neckRoll;
    }
    if (!isSlime) {
      b.face.head.rotation.set(
        b.face.headRest.x + headRoll,
        b.face.headRest.y + headYaw,
        b.face.headRest.z + headPitch,
      );
    }
    b.wings.forEach((w, i) => {
      const side = i === 0 ? -1 : 1;
      const rest = 0.18 + Math.sin(t * 1.3) * 0.26 + charge * 0.55;
      w.rotation.x = side * (wingKO != null ? lerp(rest, 1.25, wingKO) : rest + wingFlare);
    });
    b.tail.forEach((seg, i) => {
      seg.rotation.y =
        Math.sin(t * 1.1 - i * 0.6) * 0.18 * (1 - tailLimp) + tailLash * tailLashAmp * Math.sin(k * 24 - i * 0.85);
      seg.rotation.z = tailLiftAmp * Math.cos(k * 21 - i * 0.7);
    });
    b.root.rotation.z = tilt;
    b.root.position.set(L.bossX + this.bossKb * 0.9, STAGE_Y + yOffset - sink, 0);
    poseFace(b.face, {
      shock,
      anger,
      pain,
      mouth: mouthOpen,
      dizzy,
      smug,
      blink,
      time: t,
    });

    b.mats.forEach((m, i) => {
      m.emissive.copy(b.baseEmissive[i] ?? WHITE).lerp(WHITE, this.bossFlash);
      m.emissiveIntensity = (b.baseIntensity[i] ?? 1) + c * 1.4 + this.bossFlash * 1.8;
    });
    b.eyeMats.forEach((m) => {
      m.emissiveIntensity = (this.bossDown ? 0.3 : 1.8) + c * 3 + this.chargeFlash * 2;
    });
    this.bossFlash = Math.max(0, this.bossFlash - dt * 3.5);
    b.root.updateMatrixWorld();

    this.bossShadow.position.x = L.bossX + this.bossKb * 0.5;
    const hp = this.bossHitPoint();
    this.arena.bossLight.position.set(hp.x + 0.6, hp.y + 1.3, 1.4);
    this.arena.bossLight.intensity = this.bossDown ? 6 : 30 + c * 40;
  }

  private updateCharge(t: number, dt: number): void {
    this.chargeShown = damp(this.chargeShown, this.chargeTarget ?? 0, this.chargeTarget != null ? 5 : 9, dt);
    this.chargeFlash = Math.max(0, this.chargeFlash - dt * 2.2);
    const c = this.chargeShown;
    const show = c > 0.01 && !this.bossDown;
    this.chargeGroup.visible = show;
    if (!show) return;
    const L = this.layout;
    this.chargeGroup.position.x = L.bossX + this.bossKb * 0.5;
    this.chargeGroup.scale.setScalar(this.bossScale() * 1.1);
    (this.chargeGroup.userData.ringA as THREE.Object3D).rotation.z += dt * (0.5 + c * 2.4);
    (this.chargeGroup.userData.ringB as THREE.Object3D).rotation.z -= dt * (0.8 + c * 2.0);
    this.ringAMat.color.setHex(0xfbbf24).lerp(new THREE.Color(0xef4444), c);
    this.ringBMat.color.copy(this.ringAMat.color);
    const pulse = c > 0.98 ? 0.25 * Math.sin(t * 16) : 0;
    this.ringAMat.opacity = c * (0.7 + 0.2 * Math.sin(t * 6)) + this.chargeFlash * 0.5;
    this.ringBMat.opacity = c * (0.55 + pulse) + this.chargeFlash * 0.5;
    // A faint rumble as the charge nears its deadline.
    if (this.chargeTarget != null) this.shake = Math.max(this.shake, c * c * c * 0.012 * this.motion);
  }

  private updateRunes(t: number, dt: number): void {
    const L = this.layout;
    for (const rune of this.runes) {
      const age = t - rune.born;
      let s = easeOutBack(clamp01(age / 0.45));
      if (rune.state === "shattered") s *= 1 - clamp01((t - rune.died) / 0.3);
      rune.group.visible = s > 0.001;
      if (!rune.group.visible) continue;
      const i = rune.index;
      const pulse =
        rune.state === "idle" && this.runesOpen
          ? 1 + Math.sin(t * 4.2 + i) * 0.025
          : rune.state === "cast"
            ? 1 + Math.sin(t * 18) * 0.06
            : 1;
      rune.group.scale.setScalar(Math.max(0.001, s * pulse * L.runeScale));
      rune.group.position.set(L.runeX[i], this.runeY + Math.sin(t * 1.3 + i * 0.9) * 0.05, L.runeZ);
      rune.group.quaternion.copy(this.camera.quaternion);
      rune.crystal.rotation.y += dt * 1.6;
      rune.crystal.position.y = 0.88 + Math.sin(t * 2.2 + i) * 0.04;

      let glow = 0.9;
      let halo = 0.35;
      let color = rune.baseColor;
      if (rune.state === "idle" && this.runesOpen) {
        glow = 1.0 + Math.sin(t * 4.2 + i) * 0.3;
        halo = 0.38 + Math.sin(t * 4.2 + i) * 0.1;
      } else if (rune.state === "cast") {
        glow = 2.6;
        halo = 0.95;
        color = rune.baseColor.clone().lerp(WHITE, 0.5);
      } else if (rune.state === "correct") {
        glow = 2.3;
        halo = 0.85;
        color = new THREE.Color(0x4ade80);
      } else if (rune.state === "wrong" || rune.state === "shattered") {
        glow = 1.7;
        halo = 0.6;
        color = new THREE.Color(0xef4444);
      } else if (rune.state === "dim") {
        glow = 0.18;
        halo = 0.04;
        color = rune.baseColor.clone().multiplyScalar(0.35);
      }
      rune.glow = damp(rune.glow, glow, 10, dt);
      rune.halo = damp(rune.halo, halo, 10, dt);
      rune.rimMat.color.copy(color);
      rune.rimMat.emissive.copy(color);
      rune.rimMat.emissiveIntensity = rune.glow;
      rune.crystalMat.color.copy(color);
      rune.crystalMat.emissive.copy(color);
      rune.crystalMat.emissiveIntensity = rune.glow * 1.3;
      rune.haloMat.color.copy(color);
      rune.haloMat.opacity = rune.halo;
    }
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
      if (p.kind === "rock") {
        p.rock.rotation.x += dt * 9;
        p.rock.rotation.y += dt * 7;
      } else {
        p.orb.scale.setScalar(1 + Math.sin(p.t * 40) * 0.12);
      }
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

  private updateInhale(t: number, dt: number): void {
    const n = this.inhaleAng.length;
    const charging = this.chargeTarget != null && !this.bossDown;
    const c = this.chargeShown;
    if (charging) {
      const s = this.bossScale();
      this.inhaleAcc += dt * (6 + c * 40);
      while (this.inhaleAcc >= 1) {
        this.inhaleAcc -= 1;
        const i = this.inhaleNext;
        this.inhaleNext = (this.inhaleNext + 1) % n;
        this.inhaleAng[i] = Math.random() * Math.PI * 2;
        this.inhaleRad[i] = (2.4 + Math.random() * 0.8) * s;
        this.inhaleY[i] = STAGE_Y + Math.random() * this.bossSpec.hitHeight * s;
        this.inhaleLife[i] = 0.75;
      }
    }
    const col = new THREE.Color(this.bossSpec.projectile);
    let dirty = false;
    for (let i = 0; i < n; i++) {
      if (this.inhaleLife[i] <= 0) continue;
      dirty = true;
      this.inhaleLife[i] -= dt;
      const k = Math.max(0, this.inhaleLife[i] / 0.75);
      this.inhaleAng[i] += dt * 3.4;
      this.inhaleRad[i] *= Math.exp(-3.2 * dt);
      const L = this.layout;
      const tx = L.bossX + this.bossKb * 0.5 - 0.2 * this.bossScale();
      this.inhalePos[i * 3] = tx + Math.cos(this.inhaleAng[i]) * this.inhaleRad[i];
      this.inhalePos[i * 3 + 2] = Math.sin(this.inhaleAng[i]) * this.inhaleRad[i] * 0.45;
      this.inhalePos[i * 3 + 1] = STAGE_Y + (this.inhaleY[i] - STAGE_Y) * k + this.bossSpec.hitHeight * this.bossScale() * (1 - k);
      const f = (1 - k) * Math.min(1, (1 - k) * 3 + 0.2);
      this.inhaleCol[i * 3] = col.r * f;
      this.inhaleCol[i * 3 + 1] = col.g * f;
      this.inhaleCol[i * 3 + 2] = col.b * f;
      if (this.inhaleLife[i] <= 0) {
        this.inhalePos[i * 3 + 1] = -999;
        this.inhaleCol[i * 3] = this.inhaleCol[i * 3 + 1] = this.inhaleCol[i * 3 + 2] = 0;
      }
    }
    if (dirty || charging) {
      (this.inhaleGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
      (this.inhaleGeo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
    }
  }

  private updateShockwaves(dt: number): void {
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.t += dt;
      const p = sw.t / (sw.ground ? 0.7 : 0.55);
      if (p >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const e = easeOutCubic(p);
      sw.mesh.scale.setScalar(1.1 + e * (sw.ground ? 4.0 : 3.0));
      sw.mat.opacity = (1 - p) * 0.9;
      if (!sw.ground) sw.mesh.quaternion.copy(this.camera.quaternion);
    }
  }

  private updateBursts(dt: number): void {
    let dirty = false;
    for (let i = 0; i < DuelScene.BURST_MAX; i++) {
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
    this.camera.position.set(sway + sx, CAMERA_Y + Math.sin(t * 0.7) * 0.03 + sy, L.cameraZ);
    this.camera.lookAt(sway * 0.4, this.lookY, 0);
  }
}
