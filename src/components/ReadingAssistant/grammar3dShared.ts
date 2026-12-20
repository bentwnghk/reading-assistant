/**
 * Shared procedural helpers for the Three.js grammar games (Grammar Galaxy,
 * Grammar Duel boss battle).
 *
 * Pure canvas / math utilities with no game state, so every 3D grammar scene
 * draws its text cards and glows the same way. Anything game-specific (scene
 * layout, pacing, scoring) stays in the game's own modules.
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
