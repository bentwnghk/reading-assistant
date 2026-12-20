/**
 * Shared procedural helpers for the Three.js grammar games (Grammar Galaxy,
 * Grammar Duel boss battle, Error Surgery operating theatre).
 *
 * Pure canvas / math / rig utilities with no game state, so every 3D grammar
 * scene draws its text cards and glows the same way and builds its characters
 * from the same material-tracking base. Anything game-specific (scene layout,
 * pacing, scoring) stays in the game's own modules.
 */
import * as THREE from "three";

export const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

export const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

export const easeOutBack = (t: number): number => {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};

/** Frame-rate independent exponential approach (Three.js lerp with an exp factor). */
export const damp = (current: number, target: number, lambda: number, dt: number): number =>
  THREE.MathUtils.lerp(current, target, 1 - Math.exp(-lambda * dt));

export function roundRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

/** Word-wrap `text` so every line fits `maxWidth` (measured with the context's current font). */
export function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string[] {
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

/** Procedural soft radial glow used for nebula / engine / torch / charge sprites. */
export function makeGlowTexture(): THREE.CanvasTexture {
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

/**
 * Shrink the font until `text` fits `maxLines` lines inside `maxW × maxH`.
 * Returns the fitted font size, the wrapped lines (capped at `maxLines`) and
 * the line height to use. Never goes below `minSize`.
 */
export function fitText(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxHeight: number,
  maxLines: number,
  startSize: number,
  minSize: number,
  weight: string,
  fontFamily: string,
): { size: number; lines: string[]; lineH: number } {
  let size = startSize;
  let lines: string[] = [text];
  let lineH = size * 1.12;
  for (; size >= minSize; size -= 2) {
    ctx.font = `${weight} ${size}px ${fontFamily}`;
    lines = wrapLines(ctx, text, maxWidth);
    lineH = size * 1.12;
    if (lines.length <= maxLines && lines.length * lineH <= maxHeight) break;
  }
  if (size < minSize) size = minSize;
  ctx.font = `${weight} ${size}px ${fontFamily}`;
  lines = wrapLines(ctx, text, maxWidth).slice(0, maxLines);
  lineH = size * 1.12;
  return { size, lines, lineH };
}

/** A rounded rectangle centred on the origin, ready for `ExtrudeGeometry`. */
export function roundedRect(w: number, h: number, r: number): THREE.Shape {
  const s = new THREE.Shape();
  const x = -w / 2;
  const y = -h / 2;
  s.moveTo(x + r, y);
  s.lineTo(x + w - r, y);
  s.quadraticCurveTo(x + w, y, x + w, y + r);
  s.lineTo(x + w, y + h - r);
  s.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  s.lineTo(x + r, y + h);
  s.quadraticCurveTo(x, y + h, x, y + h - r);
  s.lineTo(x, y + r);
  s.quadraticCurveTo(x, y, x + r, y);
  return s;
}

// ── WebGL availability ───────────────────────────────────────────────────────

let webglSupport: boolean | null = null;

/**
 * Whether this device can render the 3D grammar scenes (cached). False in
 * jsdom, on servers and on devices without WebGL — the caller then keeps its
 * 2D layout.
 */
export function canUseWebGL(): boolean {
  if (webglSupport !== null) return webglSupport;
  try {
    if (typeof document === "undefined") return false;
    const canvas = document.createElement("canvas");
    const gl = canvas.getContext("webgl2") || canvas.getContext("webgl");
    if (!gl) {
      webglSupport = false;
      return false;
    }
    // Release the probe context — browsers cap live WebGL contexts per page.
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    webglSupport = true;
  } catch {
    webglSupport = false;
  }
  return webglSupport;
}

// ── Procedural character rigs ────────────────────────────────────────────────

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

/** Accumulates parts and materials so nothing leaks when the rig is disposed. */
export class Rig {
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
