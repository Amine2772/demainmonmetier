import { useEffect, useRef } from 'react';

type DissolveState = 'idle' | 'dissolving' | 'dissolved' | 'waiting' | 'reforming';

interface VoxelParticle {
  hx: number; // home 3D coordinates (ix, iy, iz)
  hy: number;
  hz: number;
  size: number;
  ox: number; // burst offset in 3D when scattered
  oy: number;
  oz: number;
  stagger: number; // 0..0.14 for organic peel
  colors: [string, string, string]; // [top, right, left]
}

interface WorkerConfig {
  skin: [string, string, string];
  hair: [string, string, string];
  shirt: [string, string, string];
  pants: [string, string, string];
  hat: 'none' | 'cap' | 'chef' | 'headset' | 'beanie' | 'bun' | 'hardhat';
  hatColor: [string, string, string];
  hasGlasses: boolean;
  deskProp: 'plant' | 'tall-plant' | 'mug' | 'books' | 'none';
  propColor: string;
  deskTone: 'light' | 'medium' | 'warm';
  // True 3D particle cloud sampled directly from the worker silhouette
  particles: VoxelParticle[];
  // Hover dissolve state machine (100% static at rest)
  state: DissolveState;
  animTime: number; // 0..1 normalized progress within current phase
  waitRemaining: number; // 1.4s empty-chair pause after mouse leaves
}

const DISSOLVE_DURATION = 0.45; // 450 ms burst outward + rise + shrink + fade
const REFORM_DELAY_SECONDS = 1.4; // 1.4 s pause with empty chair
const REFORM_DURATION = 0.75; // 750 ms cloud flies back and reassembles

const SKIN_PALETTES: Array<[string, string, string]> = [
  ['#fde2c8', '#f2cba7', '#dba980'],
  ['#f4cba7', '#e5b389', '#c99368'],
  ['#dfa679', '#ce9264', '#ad7246'],
  ['#b77b51', '#a0663f', '#804c2b'],
  ['#fbe4d2', '#edc9ae', '#d4a988'],
  ['#8d5837', '#78482b', '#5d341c'],
];

const HAIR_PALETTES: Array<[string, string, string]> = [
  ['#3b3532', '#2b2624', '#1c1817'],
  ['#61432d', '#4f3522', '#3a2516'],
  ['#9b6b3e', '#855830', '#694322'],
  ['#d4ab6a', '#bd9455', '#9d763d'],
  ['#2e3340', '#212530', '#161922'],
  ['#7d4a30', '#663a24', '#4d2a19'],
  ['#b0b5bd', '#949aa3', '#737982'],
];

const SHIRT_PALETTES: Array<[string, string, string]> = [
  ['#f26d6d', '#e04f4f', '#b93434'],
  ['#fb9c4c', '#ea812c', '#c36217'],
  ['#f7d052', '#e4b72e', '#bd9219'],
  ['#4fd17b', '#2eb85c', '#1e8e44'],
  ['#48cfc1', '#2ab2a4', '#1a877c'],
  ['#5b9cf6', '#357de6', '#2159b3'],
  ['#7f88f8', '#5e66ea', '#4047bd'],
  ['#f272b6', '#de4f9a', '#b13375'],
  ['#9ba3af', '#7d8591', '#5c636e'],
  ['#b382f8', '#965ee8', '#703dbe'],
  ['#62c6f0', '#38a8d8', '#227da6'],
  ['#6a7078', '#4f545c', '#363a40'],
];

const HAT_PALETTES: Array<[string, string, string]> = [
  ['#ef5350', '#d83835', '#b02422'],
  ['#3b82f6', '#2563eb', '#1d4ed8'],
  ['#3f3f46', '#27272a', '#18181b'],
  ['#fbbf24', '#eab308', '#ca8a04'],
  ['#2dd4bf', '#14b8a6', '#0f766e'],
  ['#f472b6', '#ec4899', '#be185d'],
];

const PANTS_PALETTES: Array<[string, string, string]> = [
  ['#3f4654', '#2f3542', '#202530'],
  ['#4a5568', '#374151', '#242b38'],
  ['#5c534a', '#463f38', '#302b26'],
];

const DESK_WOOD: Record<WorkerConfig['deskTone'], [string, string, string]> = {
  light: ['#f2d9b6', '#dfbe92', '#be9b6f'],
  medium: ['#eccda2', '#d7b081', '#b48c5f'],
  warm: ['#e6c294', '#ce9f6e', '#aa7c4f'],
};

const MUG_COLORS = ['#ef4444', '#2563eb', '#10b981', '#f59e0b', '#f8fafc', '#8b5cf6'];

function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

function buildWorkerParticles(
  rand: () => number,
  skin: [string, string, string],
  hair: [string, string, string],
  shirt: [string, string, string],
  pants: [string, string, string],
  hat: WorkerConfig['hat'],
  hatColor: [string, string, string]
): VoxelParticle[] {
  const list: VoxelParticle[] = [];

  const pushCube = (
    hx: number,
    hy: number,
    hz: number,
    size: number,
    colors: [string, string, string]
  ) => {
    // Outward 3D scatter vector biased upward above the chair
    const dx = hx - -4;
    const dy = hy;
    const len = Math.max(1, Math.hypot(dx, dy));
    const radial = 10 + rand() * 18;
    const ox = (dx / len) * radial + (rand() - 0.5) * 14;
    const oy = (dy / len) * radial + (rand() - 0.5) * 14;
    const oz = 14 + rand() * 28;
    list.push({
      hx,
      hy,
      hz,
      size,
      ox,
      oy,
      oz,
      stagger: rand() * 0.14,
      colors,
    });
  };

  // Legs / pants (6 cubes)
  pushCube(-7, -5, 4, 4.2, pants);
  pushCube(-2, -5, 4, 4.0, pants);
  pushCube(2, -5, 2, 3.8, ['#27272a', '#18181b', '#09090b']);
  pushCube(-7, 2, 4, 4.2, pants);
  pushCube(-2, 2, 4, 4.0, pants);
  pushCube(2, 2, 2, 3.8, ['#27272a', '#18181b', '#09090b']);

  // Torso / shirt (10 cubes)
  for (const x of [-9.5, -4.5]) {
    for (const y of [-5.5, -0.5, 4.0]) {
      pushCube(x, y, 13.5, 4.5, shirt);
      if (y !== -0.5 || x === -4.5) {
        pushCube(x, y, 21.5, 4.6, shirt);
      }
    }
  }

  // Arms / hands (4 cubes)
  pushCube(0, -8.5, 22, 3.6, shirt);
  pushCube(6.5, -8.5, 22, 3.4, skin);
  pushCube(0, 6.2, 22, 3.6, shirt);
  pushCube(6.5, 6.2, 22, 3.4, skin);

  // Head / skin (8 cubes)
  for (const x of [-9.5, -3.5]) {
    for (const y of [-5.8, 1.5]) {
      pushCube(x, y, 31.5, 4.8, skin);
      pushCube(x, y, 37.5, 4.8, skin);
    }
  }

  // Hair / hat crown (6 cubes with exact worn color)
  const topPalette =
    hat === 'cap' || hat === 'chef' || hat === 'hardhat' || hat === 'beanie' ? hatColor : hair;
  pushCube(-10.5, -5.8, 43.2, 4.6, topPalette);
  pushCube(-5.2, -5.8, 43.5, 4.6, topPalette);
  pushCube(-10.5, 0.2, 43.2, 4.6, topPalette);
  pushCube(-5.2, 0.2, 43.5, 4.6, topPalette);
  pushCube(-1.0, -3.0, 43.0, 4.4, topPalette);
  if (hat === 'chef') {
    pushCube(-6.0, -2.5, 48.0, 5.2, topPalette);
  } else if (hat === 'bun') {
    pushCube(-14.0, -2.0, 43.5, 4.4, hair);
  } else {
    pushCube(-10.8, -2.5, 38.0, 4.2, hair);
  }

  return list;
}

function createWorker(col: number, row: number): WorkerConfig {
  const rand = seededRandom(col * 73856093 ^ row * 19349663 ^ 0x517cc1b7);
  const hatRoll = rand();
  let hat: WorkerConfig['hat'] = 'none';
  if (hatRoll < 0.13) hat = 'cap';
  else if (hatRoll < 0.21) hat = 'headset';
  else if (hatRoll < 0.27) hat = 'chef';
  else if (hatRoll < 0.34) hat = 'beanie';
  else if (hatRoll < 0.43) hat = 'bun';
  else if (hatRoll < 0.48) hat = 'hardhat';

  const propRoll = rand();
  let deskProp: WorkerConfig['deskProp'] = 'plant';
  if (propRoll < 0.32) deskProp = 'plant';
  else if (propRoll < 0.50) deskProp = 'tall-plant';
  else if (propRoll < 0.66) deskProp = 'mug';
  else if (propRoll < 0.80) deskProp = 'books';
  else deskProp = 'none';

  const deskToneRoll = rand();
  const deskTone: WorkerConfig['deskTone'] =
    deskToneRoll < 0.34 ? 'light' : deskToneRoll < 0.72 ? 'medium' : 'warm';

  const skin = SKIN_PALETTES[Math.floor(rand() * SKIN_PALETTES.length)];
  const hair = HAIR_PALETTES[Math.floor(rand() * HAIR_PALETTES.length)];
  const shirt = SHIRT_PALETTES[Math.floor(rand() * SHIRT_PALETTES.length)];
  const pants = PANTS_PALETTES[Math.floor(rand() * PANTS_PALETTES.length)];
  const hatColor: [string, string, string] =
    hat === 'chef'
      ? ['#ffffff', '#f1f5f9', '#dce2ea']
      : hat === 'hardhat'
        ? ['#fde047', '#eab308', '#ca8a04']
        : HAT_PALETTES[Math.floor(rand() * HAT_PALETTES.length)];

  return {
    skin,
    hair,
    shirt,
    pants,
    hat,
    hatColor,
    hasGlasses: rand() < 0.22,
    deskProp,
    propColor: MUG_COLORS[Math.floor(rand() * MUG_COLORS.length)],
    deskTone,
    particles: buildWorkerParticles(rand, skin, hair, shirt, pants, hat, hatColor),
    state: 'idle',
    animTime: 0,
    waitRemaining: 0,
  };
}

/** True 3D isometric projection: +ix = down-right, +iy = down-left, +iz = straight up. */
const ISO_X = 0.866;
const ISO_Y = 0.5;

function projX(ix: number, iy: number): number {
  return (ix - iy) * ISO_X;
}

function projY(ix: number, iy: number, iz: number): number {
  return (ix + iy) * ISO_Y - iz;
}

function drawVoxelBox(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number,
  topColor: string,
  rightColor: string,
  leftColor: string
) {
  const x0 = x;
  const x1 = x + dx;
  const y0 = y;
  const y1 = y + dy;
  const z0 = z;
  const z1 = z + dz;

  // Front-left face (+y normal)
  ctx.fillStyle = leftColor;
  ctx.beginPath();
  ctx.moveTo(projX(x0, y1), projY(x0, y1, z1));
  ctx.lineTo(projX(x1, y1), projY(x1, y1, z1));
  ctx.lineTo(projX(x1, y1), projY(x1, y1, z0));
  ctx.lineTo(projX(x0, y1), projY(x0, y1, z0));
  ctx.closePath();
  ctx.fill();

  // Front-right face (+x normal)
  ctx.fillStyle = rightColor;
  ctx.beginPath();
  ctx.moveTo(projX(x1, y0), projY(x1, y0, z1));
  ctx.lineTo(projX(x1, y1), projY(x1, y1, z1));
  ctx.lineTo(projX(x1, y1), projY(x1, y1, z0));
  ctx.lineTo(projX(x1, y0), projY(x1, y0, z0));
  ctx.closePath();
  ctx.fill();

  // Top face (+z normal)
  ctx.fillStyle = topColor;
  ctx.beginPath();
  ctx.moveTo(projX(x0, y0), projY(x0, y0, z1));
  ctx.lineTo(projX(x1, y0), projY(x1, y0, z1));
  ctx.lineTo(projX(x1, y1), projY(x1, y1, z1));
  ctx.lineTo(projX(x0, y1), projY(x0, y1, z1));
  ctx.closePath();
  ctx.fill();
}

function drawRightFaceQuad(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  z: number,
  dy: number,
  dz: number,
  color: string
) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(projX(x, y), projY(x, y, z + dz));
  ctx.lineTo(projX(x, y + dy), projY(x, y + dy, z + dz));
  ctx.lineTo(projX(x, y + dy), projY(x, y + dy, z));
  ctx.lineTo(projX(x, y), projY(x, y, z));
  ctx.closePath();
  ctx.fill();
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeOutBackSubtle(t: number): number {
  const c1 = 0.85;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
}

function drawSolidWorker(ctx: CanvasRenderingContext2D, w: WorkerConfig) {
  // Legs & shoes
  drawVoxelBox(ctx, -8, -5.5, 2, 12, 4.5, 8, w.pants[0], w.pants[1], w.pants[2]);
  drawVoxelBox(ctx, -8, 1, 2, 12, 4.5, 8, w.pants[0], w.pants[1], w.pants[2]);
  drawVoxelBox(ctx, 2, -5.5, 0, 5, 4.5, 2.5, '#27272a', '#18181b', '#09090b');
  drawVoxelBox(ctx, 2, 1, 0, 5, 4.5, 2.5, '#27272a', '#18181b', '#09090b');

  // Torso
  drawVoxelBox(ctx, -11, -6.5, 12, 11, 13, 16, w.shirt[0], w.shirt[1], w.shirt[2]);

  // Arms & hands
  drawVoxelBox(ctx, -3, -9.2, 22, 12, 3.2, 3.8, w.shirt[0], w.shirt[1], w.shirt[2]);
  drawVoxelBox(ctx, -3, 6, 22, 12, 3.2, 3.8, w.shirt[0], w.shirt[1], w.shirt[2]);
  drawVoxelBox(ctx, 8.5, -9, 22, 3.2, 3, 3, w.skin[0], w.skin[1], w.skin[2]);
  drawVoxelBox(ctx, 8.5, 6, 22, 3.2, 3, 3, w.skin[0], w.skin[1], w.skin[2]);

  // Neck & head
  drawVoxelBox(ctx, -8, -2.5, 28, 5, 5, 2.5, w.skin[0], w.skin[1], w.skin[2]);
  const hz = 30;
  drawVoxelBox(ctx, -11.5, -7.2, hz, 13.5, 14.4, 14, w.skin[0], w.skin[1], w.skin[2]);

  // Eyes
  drawRightFaceQuad(ctx, 2.02, -4.4, hz + 5.8, 2.1, 2.5, '#18181b');
  drawRightFaceQuad(ctx, 2.02, 2.2, hz + 5.8, 2.1, 2.5, '#18181b');

  if (w.hasGlasses) {
    drawRightFaceQuad(ctx, 2.12, -5.6, hz + 8.3, 4.3, 0.9, '#18181b');
    drawRightFaceQuad(ctx, 2.12, 1.1, hz + 8.3, 4.3, 0.9, '#18181b');
    drawRightFaceQuad(ctx, 2.12, -1.4, hz + 7.2, 2.6, 0.8, '#18181b');
  }

  // Hair / Hat
  if (w.hat === 'chef') {
    drawVoxelBox(ctx, -12, -7.5, hz + 12.5, 14.5, 15, 5.5, '#ffffff', '#edf2f7', '#d8e0e8');
    drawVoxelBox(ctx, -10.5, -6, hz + 18, 11.5, 12, 6, '#ffffff', '#f4f7fa', '#dce3eb');
  } else if (w.hat === 'cap') {
    drawVoxelBox(ctx, -12, -7.6, hz + 11.5, 14.5, 15.2, 4.5, w.hatColor[0], w.hatColor[1], w.hatColor[2]);
    drawVoxelBox(ctx, 1.5, -6.5, hz + 11.2, 6.2, 13, 1.8, w.hatColor[0], w.hatColor[1], w.hatColor[2]);
  } else if (w.hat === 'hardhat') {
    drawVoxelBox(ctx, -12.5, -8, hz + 11.5, 15.5, 16, 5.2, w.hatColor[0], w.hatColor[1], w.hatColor[2]);
    drawVoxelBox(ctx, -13, -8.5, hz + 10.6, 17.5, 17, 1.6, w.hatColor[0], w.hatColor[1], w.hatColor[2]);
  } else if (w.hat === 'beanie') {
    drawVoxelBox(ctx, -12.2, -7.8, hz + 11, 14.8, 15.6, 5.8, w.hatColor[0], w.hatColor[1], w.hatColor[2]);
    drawVoxelBox(ctx, -9.5, -5, hz + 16.5, 9.5, 10, 2.5, w.hatColor[0], w.hatColor[1], w.hatColor[2]);
  } else if (w.hat === 'headset') {
    drawVoxelBox(ctx, -12, -7.6, hz + 11.8, 14.2, 15.2, 3.8, w.hair[0], w.hair[1], w.hair[2]);
    drawVoxelBox(ctx, -6, -8.4, hz + 14.8, 3, 16.8, 2, '#3f3f46', '#27272a', '#18181b');
    drawVoxelBox(ctx, -6, 6.6, hz + 4.5, 4.2, 2.4, 5.5, '#3f3f46', '#27272a', '#18181b');
    drawVoxelBox(ctx, -6, -9, hz + 4.5, 4.2, 2.4, 5.5, '#3f3f46', '#27272a', '#18181b');
  } else if (w.hat === 'bun') {
    drawVoxelBox(ctx, -12, -7.6, hz + 11.5, 14.2, 15.2, 4.2, w.hair[0], w.hair[1], w.hair[2]);
    drawVoxelBox(ctx, -12.5, -7.6, hz + 5.5, 3, 15.2, 7, w.hair[0], w.hair[1], w.hair[2]);
    drawVoxelBox(ctx, -15.5, -3.2, hz + 12.5, 5.5, 6.4, 6, w.hair[0], w.hair[1], w.hair[2]);
  } else {
    drawVoxelBox(ctx, -12, -7.6, hz + 11.2, 14.4, 15.2, 4.5, w.hair[0], w.hair[1], w.hair[2]);
    drawVoxelBox(ctx, -12.2, -7.6, hz + 5.2, 3.2, 15.2, 7, w.hair[0], w.hair[1], w.hair[2]);
  }
}

function drawParticleCloud(
  ctx: CanvasRenderingContext2D,
  w: WorkerConfig,
  mode: 'dissolving' | 'reforming',
  animTime: number
) {
  // Draw back-to-front by approximate painter depth (x + y - z * 0.25)
  const items: Array<{
    depth: number;
    x: number;
    y: number;
    z: number;
    s: number;
    alpha: number;
    colors: [string, string, string];
  }> = [];

  for (const p of w.particles) {
    // Apply slight per-cube stagger so the burst/reassembly feels crisp & volumetric
    const localT = Math.max(0, Math.min(1, (animTime - p.stagger) / (1 - p.stagger)));

    if (mode === 'dissolving') {
      // Ease-out burst outward & upward while shrinking and fading out
      const eased = easeOutCubic(localT);
      const scale = Math.max(0.15, 1 - eased * 0.85);
      const alpha = Math.max(0, 1 - Math.pow(localT, 1.55));
      if (alpha <= 0.02) continue;
      const x = p.hx + p.ox * eased;
      const y = p.hy + p.oy * eased;
      const z = p.hz + p.oz * eased;
      items.push({ depth: x + y - z * 0.2, x, y, z, s: p.size * scale, alpha, colors: p.colors });
    } else {
      // Reforming: cubes start scattered in the cloud and fly inward to exact home coordinates
      const inv = 1 - easeOutBackSubtle(localT);
      const clampedScale = Math.min(1, 0.35 + easeOutCubic(localT) * 0.65);
      const alpha = Math.min(1, easeOutCubic(Math.min(1, localT * 1.45)));
      if (alpha <= 0.02) continue;
      const x = p.hx + p.ox * inv;
      const y = p.hy + p.oy * inv;
      const z = p.hz + p.oz * inv;
      items.push({ depth: x + y - z * 0.2, x, y, z, s: p.size * clampedScale, alpha, colors: p.colors });
    }
  }

  items.sort((a, b) => a.depth - b.depth);

  for (const item of items) {
    ctx.globalAlpha = item.alpha;
    drawVoxelBox(
      ctx,
      item.x,
      item.y,
      item.z,
      item.s,
      item.s,
      item.s,
      item.colors[0],
      item.colors[1],
      item.colors[2]
    );
  }
  ctx.globalAlpha = 1;
}

function drawScene(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  scale: number,
  w: WorkerConfig,
  reducedMotion: boolean
) {
  ctx.save();
  ctx.translate(cx, cy);
  ctx.scale(scale, scale);

  // 1. Soft isometric floor shadow (stays intact)
  ctx.fillStyle = 'rgba(130, 114, 90, 0.13)';
  ctx.beginPath();
  ctx.ellipse(projX(8, 2), projY(8, 2, -1) + 4, 38, 17, -0.06, 0, Math.PI * 2);
  ctx.fill();

  // 2. Office chair (stays intact and empty while worker is dissolved)
  drawVoxelBox(ctx, -12, -2, 0, 4, 4, 9, '#52525b', '#3f3f46', '#27272a');
  drawVoxelBox(ctx, -17, -7, 0, 14, 2, 2.2, '#52525b', '#3f3f46', '#27272a');
  drawVoxelBox(ctx, -11, -1, 0, 2, 14, 2.2, '#52525b', '#3f3f46', '#27272a');
  drawVoxelBox(ctx, -17, -8, 9, 13, 16, 3, '#4b5563', '#374151', '#1f2937');
  drawVoxelBox(ctx, -19, -7, 12, 3, 14, 15, '#525b68', '#374151', '#1f2937');

  // 3. Worker: solid when idle, true 3D cube cloud when dissolving/reforming, empty when dissolved/waiting
  if (w.state === 'idle') {
    drawSolidWorker(ctx, w);
  } else if (reducedMotion) {
    // Simple opacity fade under prefers-reduced-motion
    let alpha = 0;
    if (w.state === 'dissolving') alpha = 1 - w.animTime;
    else if (w.state === 'reforming') alpha = w.animTime;
    if (alpha > 0.02) {
      ctx.globalAlpha = alpha;
      drawSolidWorker(ctx, w);
      ctx.globalAlpha = 1;
    }
  } else if (w.state === 'dissolving') {
    drawParticleCloud(ctx, w, 'dissolving', w.animTime);
  } else if (w.state === 'reforming') {
    drawParticleCloud(ctx, w, 'reforming', w.animTime);
  }

  // 4. Desk legs (always intact)
  const wood = DESK_WOOD[w.deskTone];
  drawVoxelBox(ctx, 5, -19, 0, 2.8, 2.8, 20.5, '#c49d70', '#a67f54', '#896640');
  drawVoxelBox(ctx, 5, 16.2, 0, 2.8, 2.8, 20.5, '#c49d70', '#a67f54', '#896640');
  drawVoxelBox(ctx, 22, -19, 0, 2.8, 2.8, 20.5, '#c49d70', '#a67f54', '#896640');
  drawVoxelBox(ctx, 22, 16.2, 0, 2.8, 2.8, 20.5, '#c49d70', '#a67f54', '#896640');

  // 5. Wooden desk tabletop
  drawVoxelBox(ctx, 3.5, -21, 20.5, 22.5, 42, 3.6, wood[0], wood[1], wood[2]);

  // 6. Silver laptop
  drawVoxelBox(ctx, 8.5, -7.5, 24.1, 10, 15, 1.3, '#e2e8f0', '#cbd5e1', '#94a3b8');
  drawVoxelBox(ctx, 17, -7.5, 25.4, 1.6, 15, 10.5, '#f8fafc', '#cbd5e1', '#94a3b8');
  drawRightFaceQuad(ctx, 18.62, -1.1, 29.5, 2.2, 2.2, '#e2e8f0');

  // 7. Desk prop
  if (w.deskProp === 'plant' || w.deskProp === 'tall-plant') {
    drawVoxelBox(ctx, 10.5, 11.5, 24.1, 5.5, 5.5, 5, '#d97706', '#b45309', '#92400e');
    drawVoxelBox(ctx, 9.8, 10.8, 29.1, 7, 7, 5.5, '#4ade80', '#22c55e', '#15803d');
    if (w.deskProp === 'tall-plant') {
      drawVoxelBox(ctx, 11.2, 12.2, 34.6, 4.2, 4.2, 4.5, '#86efac', '#22c55e', '#166534');
    }
  } else if (w.deskProp === 'mug') {
    drawVoxelBox(ctx, 12, 12.5, 24.1, 3.8, 3.8, 4.6, '#ffffff', w.propColor, '#475569');
  } else if (w.deskProp === 'books') {
    drawVoxelBox(ctx, 9.5, 10.5, 24.1, 8.5, 6.5, 2, '#60a5fa', '#2563eb', '#1e40af');
    drawVoxelBox(ctx, 10, 11, 26.1, 7.5, 5.5, 1.8, '#fde047', '#eab308', '#ca8a04');
  }

  ctx.restore();
}

export function VoxelBackground() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const prefersReducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const workerCache = new Map<string, WorkerConfig>();

    const getWorker = (col: number, row: number): WorkerConfig => {
      const key = `${col}:${row}`;
      let w = workerCache.get(key);
      if (!w) {
        w = createWorker(col, row);
        workerCache.set(key, w);
      }
      return w;
    };

    let width = 0;
    let height = 0;
    let dpr = 1;
    let rafId = 0;
    let isRunning = false;
    let lastTime = performance.now();
    let cachedRect: DOMRect | null = null;

    let pointerX: number | null = null;
    let pointerY: number | null = null;

    const updateRect = () => {
      cachedRect = canvas.getBoundingClientRect();
      return cachedRect;
    };

    const resize = () => {
      const rect = updateRect();
      width = rect.width;
      height = rect.height;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const getGrid = () => {
      const scale = width < 640 ? 0.78 : width < 1024 ? 0.92 : 1.02;
      const stepX = 112 * scale;
      const stepY = 82 * scale;
      const cols = Math.ceil(width / stepX) + 3;
      const rows = Math.ceil(height / stepY) + 3;
      return { scale, stepX, stepY, cols, rows };
    };

    const renderFrame = (dt: number): boolean => {
      ctx.clearRect(0, 0, width, height);
      const { scale, stepX, stepY, cols, rows } = getGrid();
      const hitRadius = 38 * scale;
      const hitRadiusSq = hitRadius * hitRadius;
      let needsAnotherFrame = false;

      for (let row = -1; row < rows; row++) {
        const offsetX = row % 2 === 0 ? 0 : stepX * 0.5;
        for (let col = -1; col < cols; col++) {
          const cx = col * stepX + offsetX;
          const cy = row * stepY + 26 * scale;
          const w = getWorker(col, row);

          const centerX = cx - 4 * scale;
          const centerY = cy - 18 * scale;
          let isHovered = false;
          if (pointerX !== null && pointerY !== null) {
            const dx = pointerX - centerX;
            const dy = pointerY - centerY;
            isHovered = dx * dx + dy * dy <= hitRadiusSq;
          }

          if (isHovered) {
            if (w.state === 'idle' || w.state === 'reforming') {
              // Immediately switch to 3D cube burst
              const startFrom = w.state === 'reforming' ? 1 - w.animTime : 0;
              w.state = 'dissolving';
              w.animTime = Math.max(0, startFrom);
              needsAnotherFrame = true;
            } else if (w.state === 'waiting') {
              // Stay completely empty if hovered again during cooldown
              w.state = 'dissolved';
              w.animTime = 1;
            } else if (w.state === 'dissolving') {
              w.animTime = Math.min(1, w.animTime + dt / DISSOLVE_DURATION);
              if (w.animTime >= 1) {
                w.state = 'dissolved';
              } else {
                needsAnotherFrame = true;
              }
            }
          } else {
            if (w.state === 'dissolving' || w.state === 'dissolved') {
              w.state = 'waiting';
              w.waitRemaining = REFORM_DELAY_SECONDS;
              needsAnotherFrame = true;
            } else if (w.state === 'waiting') {
              w.waitRemaining -= dt;
              if (w.waitRemaining <= 0) {
                w.state = 'reforming';
                w.animTime = 0;
              }
              needsAnotherFrame = true;
            } else if (w.state === 'reforming') {
              w.animTime = Math.min(1, w.animTime + dt / REFORM_DURATION);
              if (w.animTime >= 1) {
                w.state = 'idle';
                w.animTime = 0;
              } else {
                needsAnotherFrame = true;
              }
            }
          }

          drawScene(ctx, cx, cy, scale, w, prefersReducedMotion);
        }
      }

      return needsAnotherFrame;
    };

    const startLoop = () => {
      if (isRunning) return;
      isRunning = true;
      lastTime = performance.now();
      const tick = (now: number) => {
        const dt = Math.min(0.05, (now - lastTime) / 1000);
        lastTime = now;
        const keepGoing = renderFrame(dt);
        if (keepGoing) {
          rafId = requestAnimationFrame(tick);
        } else {
          isRunning = false;
        }
      };
      rafId = requestAnimationFrame(tick);
    };

    const handleMouseMove = (e: MouseEvent) => {
      const rect = cachedRect ?? updateRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      if (x >= 0 && x <= rect.width && y >= 0 && y <= rect.height) {
        pointerX = x;
        pointerY = y;
        startLoop();
      } else if (pointerX !== null || pointerY !== null) {
        pointerX = null;
        pointerY = null;
        startLoop();
      }
    };

    const handleMouseLeave = () => {
      if (pointerX !== null || pointerY !== null) {
        pointerX = null;
        pointerY = null;
        startLoop();
      }
    };

    const handleScroll = () => {
      cachedRect = null;
    };

    const handleResize = () => {
      resize();
      renderFrame(0);
    };

    resize();
    renderFrame(0);

    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(handleResize) : null;
    ro?.observe(canvas);

    window.addEventListener('mousemove', handleMouseMove, { passive: true });
    document.documentElement.addEventListener('mouseleave', handleMouseLeave);
    window.addEventListener('scroll', handleScroll, { passive: true });
    window.addEventListener('resize', handleResize);

    return () => {
      cancelAnimationFrame(rafId);
      isRunning = false;
      ro?.disconnect();
      window.removeEventListener('mousemove', handleMouseMove);
      document.documentElement.removeEventListener('mouseleave', handleMouseLeave);
      window.removeEventListener('scroll', handleScroll);
      window.removeEventListener('resize', handleResize);
    };
  }, []);

  return (
    <>
      <canvas ref={canvasRef} className="voxel-canvas-layer" aria-hidden="true" />
      <div className="voxel-vignette" aria-hidden="true" />
    </>
  );
}
