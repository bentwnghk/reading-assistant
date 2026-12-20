/**
 * Grammar Duel 3D — the boss arena: a torch-lit stone hall with a raised dais
 * the fighters stand on, built entirely from procedural geometry and canvas
 * textures (no network assets). `buildArena` returns the handles the scene
 * animates each frame (`updateArena`) and the boss light it re-tints per tier.
 */
import * as THREE from "three";
import { makeGlowTexture, roundRectPath } from "./grammar3dShared";

/** Top of the dais — the fighters' feet. */
export const STAGE_Y = 1.1;

export interface Arena {
  group: THREE.Group;
  torchLights: THREE.PointLight[];
  torchFlames: THREE.Sprite[];
  torchFlamesInner: THREE.Sprite[];
  banners: THREE.Mesh[];
  emblem: THREE.Group;
  dust: THREE.Points;
  /** Tinted with the boss's colour and parked above it by the scene. */
  bossLight: THREE.PointLight;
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

/** Dark slate bricks with lighter mortar-free joints. */
function makeBrickTexture(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0f131b";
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
      ctx.fillStyle = `hsl(222 16% ${19 + Math.random() * 9}%)`;
      roundRectPath(ctx, x, y, w, h, 5);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.05)";
      ctx.fillRect(x + 4, y + 4, w - 8, 3);
      ctx.fillStyle = "rgba(0,0,0,0.24)";
      ctx.fillRect(x + 4, y + h - 7, w - 8, 3);
    }
  }
  for (let i = 0; i < 500; i++) {
    ctx.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.1})`;
    ctx.fillRect(Math.random() * size, Math.random() * size, 2, 2);
  }
  return canvas;
}

/** Warm stone slabs for the dais top. */
function makeTileTexture(): HTMLCanvasElement {
  const size = 512;
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.fillStyle = "#0b0908";
  ctx.fillRect(0, 0, size, size);
  const n = 4;
  const cell = size / n;
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      const x = c * cell + 4;
      const y = r * cell + 4;
      const w = cell - 8;
      const h = cell - 8;
      ctx.fillStyle = `hsl(26 12% ${17 + Math.random() * 8}%)`;
      roundRectPath(ctx, x, y, w, h, 6);
      ctx.fill();
      ctx.fillStyle = "rgba(255,255,255,0.06)";
      ctx.fillRect(x + 6, y + 6, w - 12, 3);
      ctx.fillStyle = "rgba(0,0,0,0.28)";
      ctx.fillRect(x + 6, y + h - 9, w - 12, 3);
      // A hairline crack in most slabs.
      if (Math.random() < 0.7) {
        ctx.strokeStyle = "rgba(0,0,0,0.35)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        const sx = x + 10 + Math.random() * (w - 20);
        const sy = y + 8;
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + (Math.random() - 0.5) * 30, sy + h * 0.5);
        ctx.lineTo(sx + (Math.random() - 0.5) * 40, sy + h - 16);
        ctx.stroke();
      }
    }
  }
  return canvas;
}

// ── Build ────────────────────────────────────────────────────────────────────

export function buildArena(): Arena {
  const group = new THREE.Group();

  // Sky dome — a dark gradient with a warm band along the horizon.
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    fog: false,
    uniforms: {
      uTop: { value: new THREE.Color(0x05030a) },
      uMid: { value: new THREE.Color(0x1c1026) },
      uBottom: { value: new THREE.Color(0x030206) },
      uGlow: { value: new THREE.Color(0xb45309) },
      uGlow2: { value: new THREE.Color(0x1e3a8a) },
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
        col += mix(uGlow2, uGlow, side) * band * 0.28;
        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(60, 32, 20), domeMat);
  dome.position.set(0, 4, -12);
  dome.renderOrder = -10;
  group.add(dome);

  // Back wall
  const wallTex = finish(makeBrickTexture(), 5, 2.2);
  const wallMat = new THREE.MeshStandardMaterial({ map: wallTex, roughness: 0.95 });
  const wall = new THREE.Mesh(new THREE.PlaneGeometry(48, 21), wallMat);
  wall.position.set(0, 8.9, -5.6);
  group.add(wall);

  // Columns framing the stage
  const columnMat = new THREE.MeshStandardMaterial({ color: 0x2a3142, roughness: 0.9 });
  const capitalMat = new THREE.MeshStandardMaterial({ color: 0x1b2130, roughness: 0.95 });
  for (const x of [-8.6, 8.6]) {
    const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.62, 0.7, 13, 10), columnMat);
    shaft.position.set(x, 6.5, -3.4);
    group.add(shaft);
    const capital = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.45, 1.7), capitalMat);
    capital.position.set(x, 12.9, -3.4);
    group.add(capital);
    const base = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.5, 1.9), capitalMat);
    base.position.set(x, 0.25, -3.4);
    group.add(base);
  }

  // Dais: tiled top, dark sides, a warm trim along the front edge.
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x1b2130, roughness: 0.95 });
  const topTex = finish(makeTileTexture(), 5, 1.3);
  const topMat = new THREE.MeshStandardMaterial({ map: topTex, roughness: 0.9 });
  const frontTex = finish(makeBrickTexture(), 7, 0.45);
  const frontMat = new THREE.MeshStandardMaterial({ map: frontTex, roughness: 0.95, color: 0xb9c0cf });
  const dais = new THREE.Mesh(new THREE.BoxGeometry(21, STAGE_Y, 5.3), [
    sideMat,
    sideMat,
    topMat,
    sideMat,
    frontMat,
    sideMat,
  ]);
  dais.position.set(0, STAGE_Y / 2, -1.15);
  group.add(dais);
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xfbbf24,
    emissive: 0xb45309,
    emissiveIntensity: 0.6,
    roughness: 0.4,
    metalness: 0.6,
  });
  const trim = new THREE.Mesh(new THREE.BoxGeometry(21, 0.05, 0.06), trimMat);
  trim.position.set(0, STAGE_Y + 0.005, 1.51);
  group.add(trim);

  // Pit floor in front of the dais (the spell tablets hover above it).
  const pitMat = new THREE.MeshBasicMaterial({ color: 0x08070d });
  const pit = new THREE.Mesh(new THREE.PlaneGeometry(48, 18), pitMat);
  pit.rotation.x = -Math.PI / 2;
  pit.position.set(0, 0, 7);
  group.add(pit);

  // Magic circle inlaid in the dais top.
  const emblem = new THREE.Group();
  const lineMat = new THREE.MeshBasicMaterial({
    color: 0x67e8f9,
    transparent: true,
    opacity: 0.32,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  for (const [inner, outer] of [
    [3.2, 3.34],
    [1.9, 1.97],
    [0.5, 0.56],
  ]) {
    const ring = new THREE.Mesh(new THREE.RingGeometry(inner, outer, 72), lineMat);
    ring.rotation.x = -Math.PI / 2;
    emblem.add(ring);
  }
  for (let i = 0; i < 8; i++) {
    const bar = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 0.07), lineMat);
    bar.rotation.x = -Math.PI / 2;
    bar.rotation.z = (i / 8) * Math.PI * 2;
    bar.position.set(Math.cos((i / 8) * Math.PI * 2) * 2.55, 0, Math.sin((i / 8) * Math.PI * 2) * 2.55);
    emblem.add(bar);
  }
  emblem.position.set(0, STAGE_Y + 0.012, -0.6);
  group.add(emblem);

  // Banners — blue for the hero's side, red for the boss's.
  const banners: THREE.Mesh[] = [];
  const bannerCols: [number, number][] = [
    [0x1d4ed8, 0x93c5fd],
    [0xb91c1c, 0xfca5a5],
  ];
  bannerCols.forEach(([col, stripe], i) => {
    const x = i === 0 ? -6.4 : 6.4;
    const mat = new THREE.MeshStandardMaterial({ color: col, roughness: 0.9, side: THREE.DoubleSide });
    const stripeMat = new THREE.MeshStandardMaterial({ color: stripe, roughness: 0.9, side: THREE.DoubleSide });
    const banner = new THREE.Mesh(new THREE.PlaneGeometry(1.7, 3.8), mat);
    banner.position.set(x, 6.0, -5.52);
    const band = new THREE.Mesh(new THREE.PlaneGeometry(0.3, 3.8), stripeMat);
    band.position.set(0, 0, 0.01);
    banner.add(band);
    banner.userData.phase = i * 1.7;
    group.add(banner);
    banners.push(banner);
  });

  // Torches: a bracket, a cup, two flame sprites and a flickering point light.
  const glowTex = makeGlowTexture();
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x1c1c22, metalness: 0.7, roughness: 0.5 });
  const cupMat = new THREE.MeshStandardMaterial({ color: 0x92400e, metalness: 0.6, roughness: 0.4 });
  const torchLights: THREE.PointLight[] = [];
  const torchFlames: THREE.Sprite[] = [];
  const torchFlamesInner: THREE.Sprite[] = [];
  const torchSpots: [number, number, number][] = [
    [-8.6, 5.9, -2.5],
    [8.6, 5.9, -2.5],
    [-12.6, 6.3, -5.4],
    [12.6, 6.3, -5.4],
  ];
  torchSpots.forEach(([x, y, z], i) => {
    const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.55, 0.1), ironMat);
    bracket.position.set(x, y - 0.35, z);
    group.add(bracket);
    const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.1, 0.22, 8), cupMat);
    cup.position.set(x, y - 0.05, z);
    group.add(cup);
    const flame = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xffa247,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    flame.position.set(x, y + 0.32, z);
    flame.scale.set(1.1, 1.6, 1);
    flame.userData.phase = i * 2.3;
    group.add(flame);
    torchFlames.push(flame);
    const inner = new THREE.Sprite(
      new THREE.SpriteMaterial({
        map: glowTex,
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.9,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        fog: false,
      }),
    );
    inner.position.set(x, y + 0.24, z + 0.02);
    inner.scale.set(0.5, 0.85, 1);
    inner.userData.phase = i * 1.9;
    group.add(inner);
    torchFlamesInner.push(inner);
    const light = new THREE.PointLight(0xffa24d, 30, 13, 2);
    light.position.set(x, y + 0.4, z + 0.4);
    light.userData.phase = i * 3.1;
    group.add(light);
    torchLights.push(light);
  });

  // Lights
  group.add(new THREE.AmbientLight(0x8794b3, 0.9));
  group.add(new THREE.HemisphereLight(0x9db4ff, 0x4a2c17, 1.1));
  const key = new THREE.DirectionalLight(0xfff2dc, 2.2);
  key.position.set(-5, 10, 9);
  group.add(key);
  const fill = new THREE.DirectionalLight(0x86a9ff, 0.7);
  fill.position.set(7, 5, 7);
  group.add(fill);
  const rim = new THREE.DirectionalLight(0xff9a5c, 1.6);
  rim.position.set(0, 6, -5);
  group.add(rim);
  const bossLight = new THREE.PointLight(0xffffff, 30, 9, 2);
  bossLight.position.set(3.9, STAGE_Y + 4.2, 1.2);
  group.add(bossLight);

  // Dust motes drifting up through the torchlight.
  const dustCount = 150;
  const dustPos = new Float32Array(dustCount * 3);
  for (let i = 0; i < dustCount; i++) {
    dustPos[i * 3] = (Math.random() - 0.5) * 22;
    dustPos[i * 3 + 1] = Math.random() * 9;
    dustPos[i * 3 + 2] = -5 + Math.random() * 9;
  }
  const dustGeo = new THREE.BufferGeometry();
  dustGeo.setAttribute("position", new THREE.BufferAttribute(dustPos, 3));
  const dustMat = new THREE.PointsMaterial({
    color: 0xffd9a8,
    size: 0.07,
    transparent: true,
    opacity: 0.6,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    fog: false,
  });
  const dust = new THREE.Points(dustGeo, dustMat);
  dust.frustumCulled = false;
  group.add(dust);

  return { group, torchLights, torchFlames, torchFlamesInner, banners, emblem, dust, bossLight };
}

/** Flicker, sway and drift. */
export function updateArena(arena: Arena, time: number, dt: number): void {
  arena.torchFlames.forEach((flame, i) => {
    const phase = flame.userData.phase as number;
    const k = 0.88 + 0.12 * Math.sin(time * 13 + phase) * Math.sin(time * 7.3 + phase * 1.7);
    flame.scale.set(1.1 * k, 1.6 * (0.94 + 0.06 * Math.sin(time * 17 + phase)), 1);
    (flame.material as THREE.SpriteMaterial).opacity = 0.82 + 0.13 * k;
    const light = arena.torchLights[i];
    light.intensity = 30 * (0.84 + 0.16 * Math.sin(time * 11 + (light.userData.phase as number)));
    const inner = arena.torchFlamesInner[i];
    inner.scale.set(0.5 * k, 0.85 * (0.9 + 0.1 * Math.sin(time * 21 + phase)), 1);
  });
  arena.banners.forEach((banner) => {
    banner.rotation.x = Math.sin(time * 0.9 + (banner.userData.phase as number)) * 0.05;
    banner.rotation.z = Math.sin(time * 0.6 + (banner.userData.phase as number)) * 0.015;
  });
  arena.emblem.rotation.y += dt * 0.05;
  const attr = arena.dust.geometry.getAttribute("position") as THREE.BufferAttribute;
  const arr = attr.array as Float32Array;
  for (let i = 0; i < arr.length / 3; i++) {
    arr[i * 3 + 1] += dt * (0.06 + (i % 5) * 0.012);
    arr[i * 3] += Math.sin(time * 0.5 + i) * dt * 0.04;
    if (arr[i * 3 + 1] > 9.5) arr[i * 3 + 1] = 0;
  }
  attr.needsUpdate = true;
}
