/**
 * Grammar Galaxy 3D — Three.js scene controller (continuous-runner edition).
 *
 * The game never stops: gate walls are spawned far ahead and stream toward
 * the ship; the lane the ship is in when a wall reaches it is the answer.
 *
 * A self-contained neon space scene used by `GrammarGalaxy.tsx`:
 *   - a glowing starship the player steers across 4 lanes,
 *   - gate walls made of 4 holographic gates (ring + disc + billboard answer card),
 *   - a warp starfield, nebula sprites, synthwave grid floor, drifting crystals,
 *     a ringed planet and a small moon,
 *   - particle bursts / shockwaves for answer feedback.
 *
 * The React component owns all game rules (questions, score, pacing, AI cache);
 * this class only renders and reports events:
 *   - `onWallPass(wallId, lane)` when a wall reaches the ship plane,
 *   - `onApproach(wallId, progress)` throttled progress (0..1) of the nearest wall,
 *   - `onGatePick(wallId, index)` when a gate is clicked/tapped.
 *
 * All geometry/textures are procedural (no network assets) and every GPU
 * resource is released in `dispose()`.
 */
import * as THREE from "three";
import { GALAXY_APPROACH_DISTANCE } from "./grammarGalaxyScore";

export interface GalaxySceneCallbacks {
  /** The nearest gate wall reached the ship plane — `lane` is the ship's lane. */
  onWallPass?: (wallId: number, lane: number) => void;
  /** Progress (0..1) of the nearest unpassed wall — invoked on ~1% steps. */
  onApproach?: (wallId: number, progress: number) => void;
  /** A gate was clicked/tapped while its wall is still approaching. */
  onGatePick?: (wallId: number, index: number) => void;
}

const LANE_X = [-4.55, -1.52, 1.52, 4.55] as const;
const GATE_Y = 0.85;
const GATE_CARD_Y = 2.5;
const SHIP_Y = 0.55;
const SHIP_Z = 2.1;
const SPAWN_Z = SHIP_Z - GALAXY_APPROACH_DISTANCE;
const PASS_Z = SHIP_Z;
const REMOVE_AGE_AFTER_PASS = 0.6;
/** Extra world units/s a wall closes once the player hits Launch. */
const LAUNCH_DASH_SPEED = 42;
const START_LANE = 1;

const START_FOV = 50;
const MAX_FOV = 82;
/** World half-width that must stay in frame at the ship plane (portrait fit). */
const FIT_HALF_WIDTH = 5.6;
const CAM_POS = new THREE.Vector3(0, 3.05, 10.0);
const CAM_LOOK = new THREE.Vector3(0, 1.0, -6.0);

const GATE_COLORS = [0x22d3ee, 0xf472b6, 0xfbbf24, 0xa3e635] as const;
const GATE_HEX = ["#22d3ee", "#f472b6", "#fbbf24", "#a3e635"] as const;
const GATE_LETTERS = ["A", "B", "C", "D"] as const;
const CORRECT_HEX = "#4ade80";
const WRONG_HEX = "#ef4444";
const ELIMINATED_HEX = "#94a3b8";

type GateState = "idle" | "selected" | "eliminated" | "correct" | "wrong" | "dim";

interface WallGate {
  group: THREE.Group;
  ring: THREE.Mesh;
  ringMat: THREE.MeshStandardMaterial;
  ring2Mat: THREE.MeshBasicMaterial;
  discMat: THREE.MeshBasicMaterial;
  orbit: THREE.Points;
  orbitMat: THREE.PointsMaterial;
  cardGroup: THREE.Group;
  cardMat: THREE.MeshBasicMaterial;
  cardCanvas: HTMLCanvasElement;
  cardTexture: THREE.CanvasTexture;
  hitDisc: THREE.Mesh;
  hitDiscMat: THREE.MeshBasicMaterial;
  baseColor: THREE.Color;
  baseHex: string;
  index: number;
  state: GateState;
  emissive: number;
  text: string;
}

interface Wall {
  id: number;
  gates: WallGate[];
  z: number;
  age: number;
  passed: boolean;
  passedAge: number;
  passedLane: number;
  resolved: boolean;
  /** True once the player pressed Launch — the wall dashes at the ship. */
  launching: boolean;
}

interface StarLayer {
  points: THREE.Points;
  mat: THREE.PointsMaterial;
  speeds: Float32Array;
  baseOpacity: number;
  phase: number;
}

interface Crystal {
  mesh: THREE.Mesh;
  speed: number;
  spinX: number;
  spinY: number;
}

interface Shockwave {
  mesh: THREE.Mesh;
  mat: THREE.MeshBasicMaterial;
  t: number;
  active: boolean;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
const easeOutBack = (t: number) => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const damp = (current: number, target: number, lambda: number, dt: number) =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));

function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const test = line ? `${line} ${word}` : word;
    if (!line || ctx.measureText(test).width <= maxWidth) {
      line = test;
    } else {
      lines.push(line);
      line = word;
    }
  }
  if (line) lines.push(line);
  return lines.length > 0 ? lines : [text];
}

/** Procedural soft radial glow used for nebula sprites, engine glow and shine. */
function makeGlowTexture(): THREE.CanvasTexture {
  const size = 128;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, "rgba(255,255,255,1)");
  g.addColorStop(0.28, "rgba(255,255,255,0.55)");
  g.addColorStop(0.62, "rgba(255,255,255,0.14)");
  g.addColorStop(1, "rgba(255,255,255,0)");
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

/** Procedural synthwave grid tile (transparent background, glowing lines). */
function makeGridTexture(): THREE.CanvasTexture {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);
  // faint sub-grid
  ctx.strokeStyle = "rgba(120, 220, 255, 0.22)";
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();
  // bright major lines on the tile edges
  ctx.strokeStyle = "rgba(150, 240, 255, 0.95)";
  ctx.lineWidth = 6;
  ctx.shadowColor = "rgba(80, 220, 255, 0.9)";
  ctx.shadowBlur = 12;
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(size, 0);
  ctx.moveTo(0, 0);
  ctx.lineTo(0, size);
  ctx.stroke();
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(26, 26);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  return tex;
}

export class GalaxyScene {
  private container: HTMLElement;
  private callbacks: GalaxySceneCallbacks;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private raycaster = new THREE.Raycaster();
  private pointer = new THREE.Vector2();
  private resizeObserver: ResizeObserver | null = null;
  private raf = 0;
  private disposed = false;
  private lastTime = 0;
  private time = 0;
  private baseFov = START_FOV;

  private fontFamily = "Inter, ui-sans-serif, system-ui, sans-serif";
  private sparkTexture: THREE.CanvasTexture | null = null;

  // ── Gate walls (continuous runner) ────────────────────────────────────────
  private walls: Wall[] = [];
  private sharedGeos: THREE.BufferGeometry[] = [];
  private ringGeo!: THREE.TorusGeometry;
  private ring2Geo!: THREE.TorusGeometry;
  private discGeo!: THREE.CircleGeometry;
  private cardGeo!: THREE.PlaneGeometry;
  private hitGeo!: THREE.CircleGeometry;
  private orbitGeo!: THREE.BufferGeometry;
  private selectedLane: number = START_LANE;

  private targetSpeed = 0;
  private currentSpeed = 0;
  private lastApproachWallId = -1;
  private lastApproachProgress = -1;

  private ship!: THREE.Group;
  private shipGlow!: THREE.Sprite;
  private engineFlame!: THREE.Mesh;
  private engineFlameMat!: THREE.MeshBasicMaterial;

  private starLayers: StarLayer[] = [];
  private nebulas: THREE.Sprite[] = [];
  private gridMat!: THREE.MeshBasicMaterial;
  private crystals: Crystal[] = [];
  private planetGroup!: THREE.Group;
  private moon!: THREE.Mesh;
  private moonOrbit!: THREE.Group;

  private warp = 0;
  private shake = 0;
  private fovPunch = 0;

  // ── Particle burst pool ────────────────────────────────────────────────────
  private static readonly BURST_MAX = 640;
  private burstGeo!: THREE.BufferGeometry;
  private burstPos!: Float32Array;
  private burstCol!: Float32Array;
  private burstVel!: Float32Array;
  private burstLife!: Float32Array;
  private burstMaxLife!: Float32Array;
  private burstBase!: Float32Array;
  private burstNext = 0;

  // ── Engine trail pool ─────────────────────────────────────────────────────
  private static readonly TRAIL_MAX = 90;
  private trailGeo!: THREE.BufferGeometry;
  private trailPos!: Float32Array;
  private trailCol!: Float32Array;
  private trailLife!: Float32Array;
  private trailMaxLife!: Float32Array;
  private trailVel!: Float32Array;
  private trailNext = 0;
  private trailEmitAcc = 0;

  // ── Shockwave pool ────────────────────────────────────────────────────────
  private shockwaves: Shockwave[] = [];

  constructor(container: HTMLElement, callbacks: GalaxySceneCallbacks = {}) {
    this.container = container;
    this.callbacks = callbacks;
    try {
      const computed = getComputedStyle(document.body).fontFamily;
      if (computed) this.fontFamily = computed;
    } catch {
      /* jsdom / no body — keep fallback */
    }

    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      alpha: false,
      powerPreference: "high-performance",
    });
    this.renderer.setClearColor(0x04010f, 1);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 0.98;
    this.renderer.domElement.style.display = "block";
    this.renderer.domElement.style.width = "100%";
    this.renderer.domElement.style.height = "100%";
    this.renderer.domElement.style.touchAction = "manipulation";
    this.renderer.domElement.setAttribute("aria-hidden", "true");
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.FogExp2(0x050214, 0.0095);
    this.camera = new THREE.PerspectiveCamera(START_FOV, 1, 0.1, 420);
    this.camera.position.copy(CAM_POS);
    this.camera.lookAt(CAM_LOOK);

    this.buildLights();
    this.buildDome();
    this.buildStars();
    this.buildNebulas();
    this.buildGrid();
    this.buildPlanets();
    this.buildCrystals();
    this.buildShip();
    this.buildGateSharedGeos();
    this.sparkTexture = makeGlowTexture();
    this.buildBursts();
    this.buildTrail();
    this.buildShockwaves();

    this.renderer.domElement.addEventListener("pointerdown", this.onPointerDown);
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

  /** Target wall speed in world units per second (smoothed toward in update). */
  setSpeed(speed: number): void {
    this.targetSpeed = Math.max(0, speed);
    if (this.currentSpeed === 0) this.currentSpeed = this.targetSpeed;
  }

  /**
   * Spawn a new 4-gate answer wall far ahead of the ship. `offset` pushes it
   * further back (world units) so the next wall can be queued in the distance.
   */
  spawnWall(id: number, options: string[], offset = 0): void {
    const wall: Wall = {
      id,
      gates: [],
      z: SPAWN_Z - Math.max(0, offset),
      age: 0,
      passed: false,
      passedAge: 0,
      passedLane: this.selectedLane,
      resolved: false,
      launching: false,
    };
    for (let i = 0; i < 4; i++) {
      wall.gates.push(this.createGate(wall.id, i, options[i] ?? ""));
    }
    this.walls.push(wall);
    // Restart approach reporting for the new wall
    if (this.lastApproachWallId === id) {
      this.lastApproachWallId = -1;
      this.lastApproachProgress = -1;
    }
  }

  /** Move the ship to a lane (0–3) and highlight that gate on approaching walls. */
  setSelectedLane(index: number): void {
    const clamped = Math.max(0, Math.min(3, Math.round(index)));
    this.selectedLane = clamped;
    for (const wall of this.walls) {
      if (wall.passed) continue;
      wall.gates.forEach((gate, i) => {
        if (gate.state === "idle" || gate.state === "selected") {
          const next: GateState = i === clamped ? "selected" : "idle";
          if (gate.state !== next) {
            gate.state = next;
            this.drawGateCard(gate);
            this.applyGateMaterials(gate);
          }
        }
      });
    }
  }

  /**
   * Player pressed Launch — warp the wall through the ship: an engine burst,
   * a shockwave on the selected gate and a dash so the remaining distance
   * closes in a fraction of a second. Returns false if the wall already
   * passed or is already dashing.
   */
  launchWall(wallId: number): boolean {
    const wall = this.walls.find((w) => w.id === wallId && !w.passed && !w.launching);
    if (!wall) return false;
    wall.launching = true;
    this.warp = Math.max(this.warp, 2.6);
    this.fovPunch = Math.max(this.fovPunch, 14);
    this.shake = Math.max(this.shake, 0.07);
    if (this.ship) {
      this.spawnBurst(
        new THREE.Vector3(this.ship.position.x, this.ship.position.y, this.ship.position.z + 0.9),
        [0x38bdf8, 0xa5f3fc, 0xffffff],
        70,
        5.5,
      );
    }
    if (wall.gates[this.selectedLane]) {
      this.spawnShockwave(
        new THREE.Vector3(LANE_X[this.selectedLane], GATE_Y + 0.3, wall.z),
        GATE_COLORS[this.selectedLane],
      );
    }
    return true;
  }

  /** Grey out one gate on the approaching wall (Scanner hint). */
  eliminateGate(wallId: number, index: number): void {
    const wall = this.walls.find((w) => w.id === wallId);
    if (!wall || wall.passed) return;
    const gate = wall.gates[index];
    if (!gate || gate.state === "eliminated" || gate.state === "correct" || gate.state === "wrong") return;
    gate.state = "eliminated";
    this.drawGateCard(gate);
    this.applyGateMaterials(gate);
  }

  /** Answer feedback for a wall that just reached the ship. */
  resolveWall(wallId: number, correct: boolean, correctIndex: number): void {
    const wall = this.walls.find((w) => w.id === wallId);
    if (!wall || wall.resolved) return;
    wall.resolved = true;
    const lane = wall.passedLane;
    const passedGate = wall.gates[lane];
    const pos = new THREE.Vector3(LANE_X[lane], GATE_Y + 0.3, wall.z);

    if (correct) {
      this.spawnBurst(pos, [GATE_COLORS[lane], 0xffffff, 0xfde047], 170, 11);
      this.spawnShockwave(pos, GATE_COLORS[lane]);
      if (passedGate) {
        passedGate.group.visible = false;
        passedGate.state = "dim";
      }
      wall.gates.forEach((g, i) => {
        if (i !== lane && g.state !== "dim") {
          g.state = "dim";
          this.drawGateCard(g);
          this.applyGateMaterials(g);
        }
      });
      this.warp = Math.max(this.warp, 1.6);
      this.fovPunch = 8;
      this.shake = Math.max(this.shake, 0.08);
    } else {
      if (passedGate) {
        passedGate.state = "wrong";
        this.drawGateCard(passedGate);
        this.applyGateMaterials(passedGate);
      }
      this.spawnBurst(pos, [0xef4444, 0xf97316, 0x7f1d1d], 70, 6.5);
      this.shake = Math.max(this.shake, 0.24);

      const rightGate = wall.gates[correctIndex];
      if (rightGate) {
        rightGate.state = "correct";
        this.drawGateCard(rightGate);
        this.applyGateMaterials(rightGate);
        const rightPos = new THREE.Vector3(LANE_X[correctIndex], GATE_Y + 0.3, wall.z);
        this.spawnBurst(rightPos, [0x4ade80, 0x86efac, 0xffffff], 90, 8.5);
        this.spawnShockwave(rightPos, 0x4ade80);
      }
      wall.gates.forEach((g, i) => {
        if (i !== lane && i !== correctIndex && g.state !== "dim") {
          g.state = "dim";
          this.drawGateCard(g);
          this.applyGateMaterials(g);
        }
      });
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    this.renderer.domElement.removeEventListener("pointerdown", this.onPointerDown);
    document.removeEventListener("visibilitychange", this.onVisibility);
    window.removeEventListener("resize", this.onWindowResize);
    this.resizeObserver?.disconnect();

    for (const wall of [...this.walls]) this.disposeWall(wall);
    this.walls = [];

    this.scene.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) mesh.geometry.dispose();
      const mat = (mesh as unknown as { material?: THREE.Material | THREE.Material[] }).material;
      if (Array.isArray(mat)) mat.forEach((m) => this.disposeMaterial(m));
      else if (mat) this.disposeMaterial(mat);
    });
    for (const geo of this.sharedGeos) geo.dispose();
    this.sharedGeos = [];
    this.renderer.dispose();
    if (this.renderer.domElement.parentElement === this.container) {
      this.container.removeChild(this.renderer.domElement);
    }
  }

  // ── Scene construction ────────────────────────────────────────────────────

  private disposeMaterial(mat: THREE.Material) {
    const anyMat = mat as THREE.Material & { map?: THREE.Texture | null };
    anyMat.map?.dispose();
    mat.dispose();
  }

  private disposeWall(wall: Wall) {
    for (const gate of wall.gates) {
      this.scene.remove(gate.group);
      gate.cardTexture.dispose();
      gate.ringMat.dispose();
      gate.ring2Mat.dispose();
      gate.discMat.dispose();
      gate.orbitMat.dispose();
      gate.cardMat.dispose();
      gate.hitDiscMat.dispose();
    }
  }

  private buildLights() {
    this.scene.add(new THREE.AmbientLight(0x8f9bff, 0.85));
    const key = new THREE.DirectionalLight(0xd6f2ff, 2.1);
    key.position.set(5, 9, 8);
    this.scene.add(key);
    const rim = new THREE.DirectionalLight(0xff5fd0, 1.25);
    rim.position.set(-8, -3, 5);
    this.scene.add(rim);
    const fill = new THREE.DirectionalLight(0x38bdf8, 0.7);
    fill.position.set(0, 3, -6);
    this.scene.add(fill);
  }

  private buildDome() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        uTop: { value: new THREE.Color(0x060218) },
        uMid: { value: new THREE.Color(0x1d0a45) },
        uBottom: { value: new THREE.Color(0x02000a) },
        uGlow: { value: new THREE.Color(0xb03b8f) },
        uGlow2: { value: new THREE.Color(0x0e7490) },
      },
      vertexShader: `
        varying vec3 vDir;
        void main() {
          vDir = normalize(position);
          gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
        }
      `,
      fragmentShader: `
        uniform vec3 uTop;
        uniform vec3 uMid;
        uniform vec3 uBottom;
        uniform vec3 uGlow;
        uniform vec3 uGlow2;
        varying vec3 vDir;
        void main() {
          float h = normalize(vDir).y;
          vec3 col = mix(uBottom, uMid, smoothstep(-0.35, 0.12, h));
          col = mix(col, uTop, smoothstep(0.12, 0.85, h));
          float band = exp(-pow((h + 0.03) / 0.15, 2.0));
          float side = smoothstep(0.25, 1.0, abs(normalize(vDir).x));
          col += mix(uGlow2, uGlow, side) * band * 0.34;
          gl_FragColor = vec4(col, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }
      `,
    });
    const dome = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), mat);
    dome.position.set(0, 0, -24);
    dome.renderOrder = -10;
    this.scene.add(dome);
  }

  private buildStars() {
    const palettes = [
      new THREE.Color(0xffffff),
      new THREE.Color(0xa5f3fc),
      new THREE.Color(0xf0abfc),
      new THREE.Color(0xfde68a),
      new THREE.Color(0xc7d2fe),
    ];
    const layers: Array<{ count: number; size: number; opacity: number; zMin: number; zMax: number; speedMin: number; speedMax: number }> = [
      { count: 1100, size: 0.34, opacity: 0.95, zMin: -130, zMax: 14, speedMin: 6, speedMax: 18 },
      { count: 1500, size: 0.22, opacity: 0.75, zMin: -150, zMax: 16, speedMin: 3, speedMax: 10 },
    ];
    for (const cfg of layers) {
      const geo = new THREE.BufferGeometry();
      const pos = new Float32Array(cfg.count * 3);
      const col = new Float32Array(cfg.count * 3);
      const speeds = new Float32Array(cfg.count);
      for (let i = 0; i < cfg.count; i++) {
        pos[i * 3] = (Math.random() - 0.5) * 130;
        pos[i * 3 + 1] = -26 + Math.random() * 62;
        pos[i * 3 + 2] = cfg.zMin + Math.random() * (cfg.zMax - cfg.zMin);
        const c = palettes[Math.floor(Math.random() * palettes.length)];
        const shade = 0.55 + Math.random() * 0.45;
        col[i * 3] = c.r * shade;
        col[i * 3 + 1] = c.g * shade;
        col[i * 3 + 2] = c.b * shade;
        speeds[i] = cfg.speedMin + Math.random() * (cfg.speedMax - cfg.speedMin);
      }
      geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
      geo.setAttribute("color", new THREE.BufferAttribute(col, 3));
      const mat = new THREE.PointsMaterial({
        size: cfg.size,
        vertexColors: true,
        transparent: true,
        opacity: cfg.opacity,
        sizeAttenuation: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const points = new THREE.Points(geo, mat);
      this.scene.add(points);
      this.starLayers.push({
        points,
        mat,
        speeds,
        baseOpacity: cfg.opacity,
        phase: Math.random() * Math.PI * 2,
      });
    }
  }

  private buildNebulas() {
    const glowTex = makeGlowTexture();
    const colors = [0x7c3aed, 0xec4899, 0x06b6d4, 0x8b5cf6, 0xf97316, 0xec4899, 0x22d3ee, 0x6366f1];
    for (let i = 0; i < colors.length; i++) {
      const mat = new THREE.SpriteMaterial({
        map: glowTex,
        color: colors[i],
        transparent: true,
        opacity: 0.2,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      });
      const sprite = new THREE.Sprite(mat);
      const side = i % 2 === 0 ? -1 : 1;
      sprite.position.set(
        side * (16 + Math.random() * 34),
        -8 + Math.random() * 26,
        -95 + Math.random() * 45,
      );
      const s = 26 + Math.random() * 26;
      sprite.scale.set(s, s, 1);
      sprite.userData.baseOpacity = 0.075 + Math.random() * 0.075;
      sprite.userData.baseX = sprite.position.x;
      sprite.userData.baseY = sprite.position.y;
      sprite.userData.phase = Math.random() * Math.PI * 2;
      this.scene.add(sprite);
      this.nebulas.push(sprite);
    }
  }

  private buildGrid() {
    const tex = makeGridTexture();
    const geo = new THREE.PlaneGeometry(180, 180);
    this.gridMat = new THREE.MeshBasicMaterial({
      map: tex,
      color: 0x67e8f9,
      transparent: true,
      opacity: 0.6,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: true,
      side: THREE.DoubleSide,
    });
    const grid = new THREE.Mesh(geo, this.gridMat);
    grid.rotation.x = -Math.PI / 2;
    grid.position.set(0, -2.5, -52);
    this.scene.add(grid);
  }

  private buildPlanets() {
    // Ringed violet planet, upper left.
    this.planetGroup = new THREE.Group();
    const planetMat = new THREE.MeshStandardMaterial({
      color: 0x8b5cf6,
      emissive: 0x3b0764,
      emissiveIntensity: 0.55,
      roughness: 0.55,
      metalness: 0.2,
      flatShading: true,
    });
    const planet = new THREE.Mesh(new THREE.IcosahedronGeometry(5.4, 2), planetMat);
    this.planetGroup.add(planet);
    const ringMat = new THREE.MeshBasicMaterial({
      color: 0xf0abfc,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const ring = new THREE.Mesh(new THREE.RingGeometry(7.2, 10.4, 72), ringMat);
    ring.rotation.x = Math.PI / 2.35;
    ring.rotation.y = 0.35;
    this.planetGroup.add(ring);
    this.planetGroup.position.set(-26, 13, -74);
    this.scene.add(this.planetGroup);

    // Cyan ice giant, right side.
    const iceMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      emissive: 0x0c4a6e,
      emissiveIntensity: 0.75,
      roughness: 0.5,
      metalness: 0.25,
      flatShading: true,
    });
    const ice = new THREE.Mesh(new THREE.IcosahedronGeometry(4.2, 2), iceMat);
    ice.position.set(29, 9, -86);
    this.scene.add(ice);

    // Small pink moon orbiting the ice giant.
    this.moonOrbit = new THREE.Group();
    this.moonOrbit.position.copy(ice.position);
    const moonMat = new THREE.MeshStandardMaterial({
      color: 0xf9a8d4,
      emissive: 0x9d174d,
      emissiveIntensity: 0.7,
      flatShading: true,
      roughness: 0.6,
    });
    this.moon = new THREE.Mesh(new THREE.IcosahedronGeometry(1.1, 1), moonMat);
    this.moon.position.set(7.5, 2.2, 0);
    this.moonOrbit.add(this.moon);
    this.scene.add(this.moonOrbit);

    // Warm orange ember far low-left for colour contrast.
    const emberMat = new THREE.MeshStandardMaterial({
      color: 0xfb923c,
      emissive: 0x9a3412,
      emissiveIntensity: 1.05,
      roughness: 0.55,
      flatShading: true,
    });
    const ember = new THREE.Mesh(new THREE.IcosahedronGeometry(2.6, 1), emberMat);
    ember.position.set(-30, -4.5, -58);
    this.scene.add(ember);
  }

  private buildCrystals() {
    const geo = new THREE.OctahedronGeometry(0.55, 0);
    const colors = [0x22d3ee, 0xf472b6, 0xfbbf24, 0xa3e635, 0x818cf8];
    for (let i = 0; i < 14; i++) {
      const color = colors[i % colors.length];
      const mat = new THREE.MeshStandardMaterial({
        color,
        emissive: color,
        emissiveIntensity: 0.75,
        roughness: 0.35,
        metalness: 0.3,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(geo, mat);
      const side = i % 2 === 0 ? -1 : 1;
      mesh.position.set(
        side * (9.6 + Math.random() * 7),
        -1.8 + Math.random() * 6.4,
        -46 + Math.random() * 43,
      );
      mesh.rotation.set(Math.random() * 3, Math.random() * 3, Math.random() * 3);
      const s = 0.55 + Math.random() * 0.8;
      mesh.scale.setScalar(s);
      this.scene.add(mesh);
      this.crystals.push({
        mesh,
        speed: 0.7 + Math.random() * 1.6,
        spinX: (Math.random() - 0.5) * 0.9,
        spinY: (Math.random() - 0.5) * 0.9,
      });
    }
  }

  private buildShip() {
    const ship = new THREE.Group();

    const hullMat = new THREE.MeshStandardMaterial({
      color: 0xe0f2ff,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.45,
      metalness: 0.6,
      roughness: 0.24,
      flatShading: true,
    });
    const hull = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.55, 4), hullMat);
    hull.rotation.x = -Math.PI / 2;
    ship.add(hull);

    // Cockpit
    const cockpitMat = new THREE.MeshStandardMaterial({
      color: 0x082f49,
      emissive: 0x22d3ee,
      emissiveIntensity: 1.6,
      metalness: 0.4,
      roughness: 0.15,
    });
    const cockpit = new THREE.Mesh(new THREE.SphereGeometry(0.2, 16, 12), cockpitMat);
    cockpit.scale.set(0.85, 0.55, 1.75);
    cockpit.position.set(0, 0.19, -0.12);
    ship.add(cockpit);

    // Swept wings
    const wingMat = new THREE.MeshStandardMaterial({
      color: 0x93c5fd,
      emissive: 0x3b82f6,
      emissiveIntensity: 0.55,
      metalness: 0.5,
      roughness: 0.35,
      flatShading: true,
    });
    const wingGeo = new THREE.BoxGeometry(1.08, 0.07, 0.48);
    const leftWing = new THREE.Mesh(wingGeo, wingMat);
    leftWing.position.set(-0.58, -0.03, 0.3);
    leftWing.rotation.z = -0.16;
    leftWing.rotation.y = 0.24;
    ship.add(leftWing);
    const rightWing = new THREE.Mesh(wingGeo, wingMat);
    rightWing.position.set(0.58, -0.03, 0.3);
    rightWing.rotation.z = 0.16;
    rightWing.rotation.y = -0.24;
    ship.add(rightWing);

    // Tail fin
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.42, 0.46), wingMat);
    fin.position.set(0, 0.3, 0.48);
    fin.rotation.x = -0.18;
    ship.add(fin);

    // Wing-tip lights
    const tipMat = new THREE.MeshBasicMaterial({ color: 0xf472b6 });
    const tipGeo = new THREE.SphereGeometry(0.07, 10, 8);
    const tipL = new THREE.Mesh(tipGeo, tipMat);
    tipL.position.set(-1.06, 0.08, 0.43);
    ship.add(tipL);
    const tipR = new THREE.Mesh(tipGeo, tipMat);
    tipR.position.set(1.06, 0.08, 0.43);
    ship.add(tipR);

    // Engine housing
    const engineMat = new THREE.MeshStandardMaterial({
      color: 0x1e293b,
      emissive: 0x0e7490,
      emissiveIntensity: 0.9,
      metalness: 0.7,
      roughness: 0.3,
    });
    const engine = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.27, 0.32, 14), engineMat);
    engine.rotation.x = Math.PI / 2;
    engine.position.set(0, 0, 0.86);
    ship.add(engine);

    // Exhaust flame (additive cone pointing backwards)
    this.engineFlameMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.engineFlame = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.95, 12), this.engineFlameMat);
    this.engineFlame.rotation.x = Math.PI / 2;
    this.engineFlame.position.set(0, 0, 1.45);
    ship.add(this.engineFlame);

    // Engine glow sprite
    const glowMat = new THREE.SpriteMaterial({
      map: makeGlowTexture(),
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.85,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    this.shipGlow = new THREE.Sprite(glowMat);
    this.shipGlow.scale.set(1.7, 1.7, 1);
    this.shipGlow.position.set(0, 0, 1.0);
    ship.add(this.shipGlow);

    ship.position.set(LANE_X[START_LANE], SHIP_Y, SHIP_Z);
    ship.scale.setScalar(1.12);
    this.scene.add(ship);
    this.ship = ship;
  }

  /** Shared geometries for every gate of every wall (materials/textures are per-gate). */
  private buildGateSharedGeos() {
    this.ringGeo = new THREE.TorusGeometry(1.16, 0.085, 14, 56);
    this.ring2Geo = new THREE.TorusGeometry(1.4, 0.018, 8, 56);
    this.discGeo = new THREE.CircleGeometry(1.1, 40);
    this.cardGeo = new THREE.PlaneGeometry(2.9, 1.33);
    this.hitGeo = new THREE.CircleGeometry(1.5, 20);

    const orbitPos = new Float32Array(5 * 3);
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * Math.PI * 2;
      orbitPos[k * 3] = Math.cos(a) * 1.32;
      orbitPos[k * 3 + 1] = Math.sin(a) * 1.32;
      orbitPos[k * 3 + 2] = 0.02;
    }
    this.orbitGeo = new THREE.BufferGeometry();
    this.orbitGeo.setAttribute("position", new THREE.BufferAttribute(orbitPos, 3));
    this.sharedGeos = [this.ringGeo, this.ring2Geo, this.discGeo, this.cardGeo, this.hitGeo, this.orbitGeo];
  }

  private createGate(wallId: number, i: number, text: string): WallGate {
    const color = new THREE.Color(GATE_COLORS[i]);
    const group = new THREE.Group();
    group.position.set(LANE_X[i], GATE_Y, SPAWN_Z);
    group.userData.wallId = wallId;
    group.userData.gateIndex = i;

    const ringMat = new THREE.MeshStandardMaterial({
      color,
      emissive: color,
      emissiveIntensity: 0.9,
      metalness: 0.45,
      roughness: 0.25,
    });
    const ring = new THREE.Mesh(this.ringGeo, ringMat);
    ring.userData.wallId = wallId;
    ring.userData.gateIndex = i;
    group.add(ring);

    const ring2Mat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.7,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    group.add(new THREE.Mesh(this.ring2Geo, ring2Mat));

    const discMat = new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    group.add(new THREE.Mesh(this.discGeo, discMat));

    const orbitMat = new THREE.PointsMaterial({
      color,
      size: 0.15,
      sizeAttenuation: true,
      transparent: true,
      opacity: 0.95,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const orbit = new THREE.Points(this.orbitGeo, orbitMat);
    group.add(orbit);

    const hitDiscMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, depthWrite: false });
    const hitDisc = new THREE.Mesh(this.hitGeo, hitDiscMat);
    hitDisc.userData.wallId = wallId;
    hitDisc.userData.gateIndex = i;
    group.add(hitDisc);

    // Answer hologram card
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
      side: THREE.FrontSide,
    });
    const card = new THREE.Mesh(this.cardGeo, cardMat);
    card.userData.wallId = wallId;
    card.userData.gateIndex = i;
    const cardGroup = new THREE.Group();
    cardGroup.position.set(0, GATE_CARD_Y, 0.05);
    cardGroup.add(card);
    group.add(cardGroup);

    this.scene.add(group);

    const gate: WallGate = {
      group,
      ring,
      ringMat,
      ring2Mat,
      discMat,
      orbit,
      orbitMat,
      cardGroup,
      cardMat,
      cardCanvas,
      cardTexture,
      hitDisc,
      hitDiscMat,
      baseColor: color,
      baseHex: GATE_HEX[i],
      index: i,
      state: i === this.selectedLane ? "selected" : "idle",
      emissive: 0.8,
      text,
    };
    this.drawGateCard(gate);
    this.applyGateMaterials(gate);
    return gate;
  }

  private buildBursts() {
    const n = GalaxyScene.BURST_MAX;
    this.burstPos = new Float32Array(n * 3);
    this.burstCol = new Float32Array(n * 3);
    this.burstVel = new Float32Array(n * 3);
    this.burstLife = new Float32Array(n);
    this.burstMaxLife = new Float32Array(n);
    this.burstBase = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) {
      this.burstPos[i * 3 + 1] = -999;
    }
    this.burstGeo = new THREE.BufferGeometry();
    this.burstGeo.setAttribute("position", new THREE.BufferAttribute(this.burstPos, 3));
    this.burstGeo.setAttribute("color", new THREE.BufferAttribute(this.burstCol, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.3,
      map: this.sparkTexture,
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

  private buildTrail() {
    const n = GalaxyScene.TRAIL_MAX;
    this.trailPos = new Float32Array(n * 3);
    this.trailCol = new Float32Array(n * 3);
    this.trailLife = new Float32Array(n);
    this.trailMaxLife = new Float32Array(n);
    this.trailVel = new Float32Array(n * 3);
    for (let i = 0; i < n; i++) this.trailPos[i * 3 + 1] = -999;
    this.trailGeo = new THREE.BufferGeometry();
    this.trailGeo.setAttribute("position", new THREE.BufferAttribute(this.trailPos, 3));
    this.trailGeo.setAttribute("color", new THREE.BufferAttribute(this.trailCol, 3));
    const mat = new THREE.PointsMaterial({
      size: 0.22,
      map: this.sparkTexture,
      vertexColors: true,
      transparent: true,
      opacity: 0.9,
      sizeAttenuation: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      fog: false,
    });
    const points = new THREE.Points(this.trailGeo, mat);
    points.frustumCulled = false;
    this.scene.add(points);
  }

  private buildShockwaves() {
    const geo = new THREE.RingGeometry(0.86, 1.0, 56);
    for (let i = 0; i < 3; i++) {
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

  // ── Gate card texture ─────────────────────────────────────────────────────

  private drawGateCard(gate: WallGate) {
    const canvas = gate.cardCanvas;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const W = canvas.width;
    const H = canvas.height;
    const text = gate.text;
    ctx.clearRect(0, 0, W, H);

    let borderHex = gate.baseHex;
    if (gate.state === "correct") borderHex = CORRECT_HEX;
    else if (gate.state === "wrong") borderHex = WRONG_HEX;
    else if (gate.state === "eliminated") borderHex = ELIMINATED_HEX;

    // Card body
    roundRectPath(ctx, 10, 10, W - 20, H - 20, 44);
    ctx.fillStyle = "rgba(5, 8, 26, 0.9)";
    ctx.fill();
    ctx.lineWidth = 9;
    ctx.strokeStyle = borderHex;
    ctx.shadowColor = borderHex;
    ctx.shadowBlur = 26;
    ctx.stroke();
    ctx.shadowBlur = 0;

    // Inner sheen line
    roundRectPath(ctx, 24, 24, W - 48, H - 48, 34);
    ctx.lineWidth = 2;
    ctx.strokeStyle = "rgba(255,255,255,0.14)";
    ctx.stroke();

    // Letter badge
    ctx.beginPath();
    ctx.arc(76, 80, 38, 0, Math.PI * 2);
    ctx.fillStyle = borderHex;
    ctx.fill();
    ctx.fillStyle = "#050014";
    ctx.font = `900 48px ${this.fontFamily}`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(GATE_LETTERS[gate.index] ?? "?", 76, 83);

    // Fit the option text
    const maxW = W - 178;
    const maxH = H - 86;
    let size = 96;
    let lines: string[] = [text];
    let lineH = size * 1.12;
    for (; size >= 32; size -= 2) {
      ctx.font = `800 ${size}px ${this.fontFamily}`;
      lines = wrapLines(ctx, text, maxW);
      lineH = size * 1.12;
      if (lines.length <= 3 && lines.length * lineH <= maxH) break;
    }
    if (size < 32) size = 32;
    ctx.font = `800 ${size}px ${this.fontFamily}`;
    lines = wrapLines(ctx, text, maxW).slice(0, 3);
    lineH = size * 1.12;
    ctx.fillStyle = gate.state === "eliminated" ? "rgba(203,213,225,0.65)" : "#f8fafc";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    const cx = W / 2 + 28;
    const startY = H / 2 - ((lines.length - 1) * lineH) / 2;
    lines.forEach((line, i) => {
      ctx.fillText(line, cx, startY + i * lineH);
    });

    if (gate.state === "eliminated") {
      ctx.strokeStyle = "rgba(148,163,184,0.85)";
      ctx.lineWidth = 14;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(120, 90);
      ctx.lineTo(W - 70, H - 80);
      ctx.moveTo(W - 70, 90);
      ctx.lineTo(120, H - 80);
      ctx.stroke();
    }

    gate.cardTexture.needsUpdate = true;
  }

  private applyGateMaterials(gate: WallGate) {
    const { state } = gate;
    if (state === "correct") {
      gate.ringMat.color.setHex(0x4ade80);
      gate.ringMat.emissive.setHex(0x4ade80);
      gate.ring2Mat.color.setHex(0x4ade80);
      gate.discMat.color.setHex(0x4ade80);
      gate.orbitMat.color.setHex(0x4ade80);
      gate.emissive = 2.2;
      gate.cardMat.color.set(0xffffff);
      gate.ring2Mat.opacity = 0.95;
      gate.discMat.opacity = 0.24;
    } else if (state === "wrong") {
      gate.ringMat.color.setHex(0xef4444);
      gate.ringMat.emissive.setHex(0xef4444);
      gate.ring2Mat.color.setHex(0xef4444);
      gate.discMat.color.setHex(0xef4444);
      gate.orbitMat.color.setHex(0xef4444);
      gate.emissive = 1.7;
      gate.cardMat.color.set(0xffffff);
      gate.ring2Mat.opacity = 0.9;
      gate.discMat.opacity = 0.22;
    } else if (state === "eliminated") {
      gate.ringMat.color.copy(gate.baseColor).multiplyScalar(0.25);
      gate.ringMat.emissive.copy(gate.baseColor).multiplyScalar(0.2);
      gate.ring2Mat.color.setHex(0x64748b);
      gate.discMat.color.setHex(0x334155);
      gate.orbitMat.color.setHex(0x64748b);
      gate.emissive = 0.12;
      gate.cardMat.color.set(0x777788);
      gate.ring2Mat.opacity = 0.25;
      gate.discMat.opacity = 0.06;
    } else if (state === "dim") {
      gate.ringMat.color.copy(gate.baseColor).multiplyScalar(0.4);
      gate.ringMat.emissive.copy(gate.baseColor).multiplyScalar(0.3);
      gate.ring2Mat.color.copy(gate.baseColor);
      gate.discMat.color.copy(gate.baseColor);
      gate.orbitMat.color.copy(gate.baseColor);
      gate.emissive = 0.25;
      gate.cardMat.color.set(0x5b5b6e);
      gate.ring2Mat.opacity = 0.25;
      gate.discMat.opacity = 0.05;
    } else if (state === "selected") {
      gate.ringMat.color.copy(gate.baseColor);
      gate.ringMat.emissive.copy(gate.baseColor);
      gate.ring2Mat.color.copy(gate.baseColor);
      gate.discMat.color.copy(gate.baseColor);
      gate.orbitMat.color.copy(gate.baseColor);
      gate.emissive = 1.9;
      gate.cardMat.color.set(0xffffff);
      gate.ring2Mat.opacity = 0.95;
      gate.discMat.opacity = 0.2;
    } else {
      gate.ringMat.color.copy(gate.baseColor);
      gate.ringMat.emissive.copy(gate.baseColor);
      gate.ring2Mat.color.copy(gate.baseColor);
      gate.discMat.color.copy(gate.baseColor);
      gate.orbitMat.color.copy(gate.baseColor);
      gate.emissive = 0.8;
      gate.cardMat.color.set(0xffffff);
      gate.ring2Mat.opacity = 0.65;
      gate.discMat.opacity = 0.12;
    }
  }

  // ── FX spawners ───────────────────────────────────────────────────────────

  private spawnBurst(center: THREE.Vector3, colors: number[], count: number, speed: number) {
    const tmp = new THREE.Color();
    for (let n = 0; n < count; n++) {
      const i = this.burstNext;
      this.burstNext = (this.burstNext + 1) % GalaxyScene.BURST_MAX;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.acos(2 * Math.random() - 1);
      const dir = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta),
        Math.cos(phi),
        Math.sin(phi) * Math.sin(theta),
      );
      const v = speed * (0.3 + Math.random() * 0.85);
      this.burstPos[i * 3] = center.x + dir.x * 0.2;
      this.burstPos[i * 3 + 1] = center.y + dir.y * 0.2;
      this.burstPos[i * 3 + 2] = center.z + dir.z * 0.2;
      this.burstVel[i * 3] = dir.x * v;
      this.burstVel[i * 3 + 1] = dir.y * v + 1.2;
      this.burstVel[i * 3 + 2] = dir.z * v + 2.2;
      tmp.setHex(colors[Math.floor(Math.random() * colors.length)]);
      const boost = 0.9 + Math.random() * 0.7;
      this.burstBase[i * 3] = tmp.r * boost;
      this.burstBase[i * 3 + 1] = tmp.g * boost;
      this.burstBase[i * 3 + 2] = tmp.b * boost;
      const life = 0.65 + Math.random() * 0.75;
      this.burstLife[i] = life;
      this.burstMaxLife[i] = life;
    }
  }

  private spawnShockwave(pos: THREE.Vector3, color: number) {
    const sw = this.shockwaves.find((s) => !s.active) ?? this.shockwaves[0];
    sw.active = true;
    sw.t = 0;
    sw.mesh.visible = true;
    sw.mesh.position.copy(pos);
    sw.mesh.position.z += 0.1;
    sw.mesh.scale.setScalar(1.2);
    sw.mat.color.setHex(color);
    sw.mat.opacity = 0.95;
  }

  // ── Events ────────────────────────────────────────────────────────────────

  private onPointerDown = (ev: PointerEvent) => {
    if (this.walls.length === 0) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    this.pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointer, this.camera);

    const roots: THREE.Object3D[] = [];
    for (const wall of this.walls) {
      if (wall.passed) continue;
      for (const gate of wall.gates) roots.push(gate.group);
    }
    if (roots.length === 0) return;

    const hits = this.raycaster.intersectObjects(roots, true);
    for (const hit of hits) {
      const gateIndex = hit.object.userData.gateIndex;
      const wallId = hit.object.userData.wallId;
      if (typeof gateIndex !== "number" || typeof wallId !== "number") continue;
      const wall = this.walls.find((w) => w.id === wallId);
      const gate = wall?.gates[gateIndex];
      if (!wall || wall.passed || !gate) return;
      if (gate.state === "eliminated" || gate.state === "dim") return;
      this.callbacks.onGatePick?.(wallId, gateIndex);
      return;
    }
  };

  private onVisibility = () => {
    // Avoid a huge dt jump after a background tab resumes.
    this.lastTime = performance.now();
  };

  private onWindowResize = () => this.resize();

  private resize() {
    const width = this.container.clientWidth || 640;
    const height = this.container.clientHeight || 420;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height, false);
    this.camera.aspect = width / height;

    // Fit the lanes horizontally at the ship plane: widen the FOV on narrow screens.
    const shipDist = Math.abs(CAM_POS.z - SHIP_Z);
    const tanHalfH = FIT_HALF_WIDTH / (shipDist * Math.max(this.camera.aspect, 0.25));
    const neededFov = THREE.MathUtils.radToDeg(2 * Math.atan(tanHalfH));
    this.baseFov = THREE.MathUtils.clamp(neededFov, START_FOV, MAX_FOV);
    this.camera.fov = this.baseFov;
    this.camera.updateProjectionMatrix();
  }

  // ── Frame loop ────────────────────────────────────────────────────────────

  private tick = (now: number) => {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this.tick);
    const rawDt = (now - this.lastTime) / 1000;
    const dt = Math.min(0.05, Number.isFinite(rawDt) && rawDt > 0 ? rawDt : 0.016);
    this.lastTime = now;
    this.update(dt);
    this.renderer.render(this.scene, this.camera);
  };

  private update(dt: number) {
    this.time += dt;
    const t = this.time;
    this.warp = Math.max(0, this.warp - dt * 1.5);
    this.shake = Math.max(0, this.shake - dt * 1.1);
    this.fovPunch = damp(this.fovPunch, 0, 5, dt);
    this.currentSpeed = damp(this.currentSpeed, this.targetSpeed, 2.2, dt);
    const speed = this.currentSpeed;

    // Stars streaking toward the viewer (cruise speed + warp boost)
    for (const layer of this.starLayers) {
      const attr = layer.points.geometry.getAttribute("position") as THREE.BufferAttribute;
      const arr = attr.array as Float32Array;
      const n = layer.speeds.length;
      for (let i = 0; i < n; i++) {
        arr[i * 3 + 2] += (layer.speeds[i] + speed * 1.4 + this.warp * 78) * dt;
        if (arr[i * 3 + 2] > 16) {
          arr[i * 3 + 2] = -150 - Math.random() * 20;
          arr[i * 3] = (Math.random() - 0.5) * 130;
          arr[i * 3 + 1] = -26 + Math.random() * 62;
        }
      }
      attr.needsUpdate = true;
      layer.mat.opacity = layer.baseOpacity * (0.82 + 0.18 * Math.sin(t * 2.3 + layer.phase));
    }

    // Nebulas breathing
    for (const sprite of this.nebulas) {
      const phase = sprite.userData.phase as number;
      const baseX = sprite.userData.baseX as number;
      const baseY = sprite.userData.baseY as number;
      sprite.position.x = baseX + Math.sin(t * 0.11 + phase) * 3.2;
      sprite.position.y = baseY + Math.cos(t * 0.13 + phase) * 2.2;
      (sprite.material as THREE.SpriteMaterial).opacity =
        (sprite.userData.baseOpacity as number) * (0.8 + 0.2 * Math.sin(t * 0.5 + phase));
    }

    // Grid scroll (lines fly toward the camera with the cruise speed)
    if (this.gridMat.map) {
      this.gridMat.map.offset.y -= dt * (0.25 + speed * 0.085 + this.warp * 2.6);
    }

    // Crystals
    for (const c of this.crystals) {
      c.mesh.position.z += (c.speed + speed * 0.35 + this.warp * 8) * dt;
      c.mesh.rotation.x += c.spinX * dt;
      c.mesh.rotation.y += c.spinY * dt;
      if (c.mesh.position.z > 7.5) {
        c.mesh.position.z = -50 - Math.random() * 6;
        const side = Math.random() < 0.5 ? -1 : 1;
        c.mesh.position.x = side * (9.6 + Math.random() * 7);
        c.mesh.position.y = -1.8 + Math.random() * 6.4;
      }
    }

    // Planets
    if (this.planetGroup) this.planetGroup.rotation.y += dt * 0.05;
    if (this.moonOrbit) this.moonOrbit.rotation.y += dt * 0.35;

    // ── Ship (always cruising — no stopping) ────────────────────────────────
    const ship = this.ship;
    if (ship) {
      const targetX = LANE_X[this.selectedLane];
      const dx = targetX - ship.position.x;
      ship.position.x = damp(ship.position.x, targetX, 7.5, dt);
      ship.position.y = SHIP_Y + Math.sin(t * 2.1) * 0.07;
      ship.position.z = SHIP_Z + Math.sin(t * 1.4) * 0.04;
      ship.rotation.z = damp(ship.rotation.z, THREE.MathUtils.clamp(-dx * 0.75, -0.5, 0.5), 9, dt);
      ship.rotation.x = damp(ship.rotation.x, 0.02, 8, dt);
      ship.visible = true;

      if (this.engineFlame) {
        this.engineFlame.scale.set(1, 0.85 + 0.35 * Math.abs(Math.sin(t * 23)), 1);
        this.engineFlameMat.opacity = 0.7 + 0.25 * Math.sin(t * 17);
      }
      if (this.shipGlow) {
        const g = 1.55 + 0.35 * Math.sin(t * 9);
        this.shipGlow.scale.set(g, g, 1);
        (this.shipGlow.material as THREE.SpriteMaterial).opacity =
          0.7 + 0.2 * Math.sin(t * 13);
      }
      // Emit trail particles
      this.trailEmitAcc += dt * (55 + this.warp * 60);
      while (this.trailEmitAcc >= 1) {
        this.trailEmitAcc -= 1;
        this.emitTrail(ship.position.x, ship.position.y, ship.position.z + 0.95);
      }
    }

    // ── Gate walls streaming toward the ship ────────────────────────────────
    for (const wall of [...this.walls]) {
      wall.z += (speed + (wall.launching ? LAUNCH_DASH_SPEED : 0)) * dt;
      wall.age += dt;
      if (wall.passed) wall.passedAge += dt;

      for (let i = 0; i < wall.gates.length; i++) {
        const gate = wall.gates[i];
        if (!gate.group.visible) continue;
        gate.group.position.set(
          LANE_X[i],
          GATE_Y + Math.sin(t * 1.2 + i * 0.9) * 0.09,
          wall.z,
        );
        let scale = easeOutBack(clamp01((wall.age - i * 0.045) / 0.45));
        if (wall.passed) scale *= clamp01(1 - wall.passedAge / 0.45);
        const pulse =
          gate.state === "selected"
            ? 1 + Math.sin(t * 6.2 + i * 0.8) * 0.035
            : gate.state === "correct"
              ? 1.05 + Math.sin(t * 8) * 0.04
              : 1;
        gate.group.scale.setScalar(Math.max(0.001, scale * pulse));
        gate.ring.rotation.z += dt * (0.55 + i * 0.12 + (gate.state === "selected" ? 0.9 : 0));
        gate.orbit.rotation.z -= dt * (0.85 + i * 0.07);
        gate.emissive = damp(
          gate.emissive,
          gate.state === "selected"
            ? 1.7 + Math.sin(t * 6) * 0.35
            : gate.state === "correct"
              ? 2.1 + Math.sin(t * 8) * 0.4
              : gate.state === "wrong"
                ? 1.5
                : gate.state === "dim"
                  ? 0.22
                  : gate.state === "eliminated"
                    ? 0.1
                    : 0.8,
          8,
          dt,
        );
        gate.ringMat.emissiveIntensity = gate.emissive;
        gate.cardGroup.quaternion.copy(this.camera.quaternion);
      }

      if (!wall.passed && wall.z >= PASS_Z) {
        wall.passed = true;
        wall.passedAge = 0;
        wall.passedLane = this.selectedLane;
        this.callbacks.onWallPass?.(wall.id, this.selectedLane);
      }
    }

    // Report progress of the nearest unpassed wall (~1% steps)
    let nearestUnpassed: Wall | null = null;
    for (const wall of this.walls) {
      if (!wall.passed) {
        nearestUnpassed = wall;
        break;
      }
    }
    if (nearestUnpassed) {
      const progress = clamp01((nearestUnpassed.z - SPAWN_Z) / (PASS_Z - SPAWN_Z));
      if (
        nearestUnpassed.id !== this.lastApproachWallId ||
        progress - this.lastApproachProgress >= 0.01
      ) {
        this.lastApproachWallId = nearestUnpassed.id;
        this.lastApproachProgress = progress;
        this.callbacks.onApproach?.(nearestUnpassed.id, progress);
      }
    }

    // Drop walls that have flown past the camera (or finished dissolving)
    for (let i = this.walls.length - 1; i >= 0; i--) {
      const wall = this.walls[i];
      if ((wall.passed && wall.passedAge > REMOVE_AGE_AFTER_PASS) || wall.z > 30) {
        this.disposeWall(wall);
        this.walls.splice(i, 1);
      }
    }

    // ── Shockwaves ──────────────────────────────────────────────────────────
    for (const sw of this.shockwaves) {
      if (!sw.active) continue;
      sw.t += dt;
      const p = sw.t / 0.55;
      if (p >= 1) {
        sw.active = false;
        sw.mesh.visible = false;
        continue;
      }
      const e = easeOutCubic(p);
      sw.mesh.scale.setScalar(1.2 + e * 4.6);
      sw.mat.opacity = (1 - p) * 0.9;
      sw.mesh.quaternion.copy(this.camera.quaternion);
    }

    // ── Burst particles ─────────────────────────────────────────────────────
    {
      let dirty = false;
      for (let i = 0; i < GalaxyScene.BURST_MAX; i++) {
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
          this.burstCol[i * 3] = 0;
          this.burstCol[i * 3 + 1] = 0;
          this.burstCol[i * 3 + 2] = 0;
        }
      }
      if (dirty) {
        (this.burstGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
        (this.burstGeo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // ── Trail particles ─────────────────────────────────────────────────────
    {
      let dirty = false;
      for (let i = 0; i < GalaxyScene.TRAIL_MAX; i++) {
        if (this.trailLife[i] <= 0) continue;
        dirty = true;
        this.trailLife[i] -= dt;
        this.trailPos[i * 3] += this.trailVel[i * 3] * dt;
        this.trailPos[i * 3 + 1] += this.trailVel[i * 3 + 1] * dt;
        this.trailPos[i * 3 + 2] += this.trailVel[i * 3 + 2] * dt;
        const k = Math.max(0, this.trailLife[i] / this.trailMaxLife[i]);
        const f = k * k;
        this.trailCol[i * 3] = 0.35 * f;
        this.trailCol[i * 3 + 1] = 0.85 * f;
        this.trailCol[i * 3 + 2] = 1.0 * f;
        if (this.trailLife[i] <= 0) {
          this.trailPos[i * 3 + 1] = -999;
          this.trailCol[i * 3] = 0;
          this.trailCol[i * 3 + 1] = 0;
          this.trailCol[i * 3 + 2] = 0;
        }
      }
      if (dirty) {
        (this.trailGeo.getAttribute("position") as THREE.BufferAttribute).needsUpdate = true;
        (this.trailGeo.getAttribute("color") as THREE.BufferAttribute).needsUpdate = true;
      }
    }

    // ── Camera ──────────────────────────────────────────────────────────────
    const shipX = ship ? ship.position.x : 0;
    const targetFov = this.baseFov + this.fovPunch;
    if (Math.abs(this.camera.fov - targetFov) > 0.01) {
      this.camera.fov = damp(this.camera.fov, targetFov, 16, dt);
      this.camera.updateProjectionMatrix();
    }
    const shX = (Math.random() - 0.5) * 2 * this.shake;
    const shY = (Math.random() - 0.5) * 2 * this.shake;
    this.camera.position.set(
      shipX * 0.22 + shX,
      CAM_POS.y + Math.sin(t * 0.7) * 0.08 + shY,
      CAM_POS.z,
    );
    this.camera.lookAt(shipX * 0.09, CAM_LOOK.y, CAM_LOOK.z);
  }

  private emitTrail(x: number, y: number, z: number) {
    const i = this.trailNext;
    this.trailNext = (this.trailNext + 1) % GalaxyScene.TRAIL_MAX;
    this.trailPos[i * 3] = x + (Math.random() - 0.5) * 0.28;
    this.trailPos[i * 3 + 1] = y + (Math.random() - 0.5) * 0.22;
    this.trailPos[i * 3 + 2] = z;
    this.trailVel[i * 3] = (Math.random() - 0.5) * 0.5;
    this.trailVel[i * 3 + 1] = (Math.random() - 0.5) * 0.35;
    this.trailVel[i * 3 + 2] = 1.6 + Math.random() * 1.4;
    const life = 0.35 + Math.random() * 0.35;
    this.trailLife[i] = life;
    this.trailMaxLife[i] = life;
    this.trailCol[i * 3] = 0.35;
    this.trailCol[i * 3 + 1] = 0.85;
    this.trailCol[i * 3 + 2] = 1.0;
  }
}
