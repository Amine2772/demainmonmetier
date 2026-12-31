import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { JobEntry } from '../types/job';

interface VoxelWorker3DProps {
  pct: number;
  job: JobEntry;
}

interface StaticVoxel {
  x: number;
  y: number;
  z: number;
  s: number;
  color: string;
}

interface BodyVoxel {
  hx: number;
  hy: number;
  hz: number;
  s: number;
  color: string;
  threshold: number; // 0..100
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  phase: number;
  isHoverKeeper: boolean;
  part: 'shoe' | 'leg' | 'torso' | 'arm' | 'head' | 'hair' | 'eye';
}

interface AmbientParticle {
  originIdx: number;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  size: number;
  color: string;
  age: number;
  life: number;
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function getSectorOutfit(sector: JobEntry['sector']): {
  shirt: string;
  shirtDark: string;
  shirtLight: string;
  pants: string;
  pantsDark: string;
} {
  switch (sector) {
    case 'sante-medical':
      return {
        shirt: '#0D9488',
        shirtDark: '#0F766E',
        shirtLight: '#14B8A6',
        pants: '#334155',
        pantsDark: '#1E293B',
      };
    case 'btp-artisanat':
    case 'industrie-energie':
      return {
        shirt: '#D97706',
        shirtDark: '#B45309',
        shirtLight: '#F59E0B',
        pants: '#374151',
        pantsDark: '#1F2937',
      };
    case 'finance-assurance':
    case 'juridique-admin-rh':
      return {
        shirt: '#334155',
        shirtDark: '#1E293B',
        shirtLight: '#475569',
        pants: '#1F2937',
        pantsDark: '#111827',
      };
    case 'marketing-com-media':
      return {
        shirt: '#7C3AED',
        shirtDark: '#6D28D9',
        shirtLight: '#8B5CF6',
        pants: '#27272A',
        pantsDark: '#18181B',
      };
    case 'agriculture-environnement':
      return {
        shirt: '#16A34A',
        shirtDark: '#15803D',
        shirtLight: '#22C55E',
        pants: '#57534E',
        pantsDark: '#44403C',
      };
    case 'hotellerie-restauration':
      return {
        shirt: '#DC2626',
        shirtDark: '#B91C1C',
        shirtLight: '#EF4444',
        pants: '#27272A',
        pantsDark: '#18181B',
      };
    default:
      return {
        shirt: '#2563EB',
        shirtDark: '#1D4ED8',
        shirtLight: '#3B82F6',
        pants: '#27272A',
        pantsDark: '#18181B',
      };
  }
}

/* Build crisp desk, props, and ergonomic chair in micro-voxels */
function buildSceneVoxels(): StaticVoxel[] {
  const voxels: StaticVoxel[] = [];
  const step = 0.22;

  const addBox = (
    x0: number,
    y0: number,
    z0: number,
    nx: number,
    ny: number,
    nz: number,
    colorFn: (ix: number, iy: number, iz: number) => string,
    s = step * 0.985
  ) => {
    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          voxels.push({
            x: x0 + ix * step,
            y: y0 + iy * step,
            z: z0 + iz * step,
            s,
            color: colorFn(ix, iy, iz),
          });
        }
      }
    }
  };

  // --- DESK (on the left: x from -3.52 to -0.22, y top at 2.86, z from -1.54 to 1.54) ---
  // Warm oak tabletop (15 x 2 x 14 voxels)
  addBox(-3.52, 2.64, -1.54, 15, 2, 14, (ix, iy, iz) => {
    if (iy === 1) {
      return (ix + iz) % 5 === 0 ? '#E6BC87' : '#E2B478';
    }
    return '#C89254';
  });

  // 4 dark charcoal steel desk legs
  const legColor = () => '#27272A';
  addBox(-3.3, 0.0, -1.32, 1, 12, 1, legColor);
  addBox(-3.3, 0.0, 1.1, 1, 12, 1, legColor);
  addBox(-0.66, 0.0, -1.32, 1, 12, 1, legColor);
  addBox(-0.66, 0.0, 1.1, 1, 12, 1, legColor);
  // Subtle rubber feet
  addBox(-3.3, 0.0, -1.32, 1, 1, 1, () => '#18181B');
  addBox(-3.3, 0.0, 1.1, 1, 1, 1, () => '#18181B');
  addBox(-0.66, 0.0, -1.32, 1, 1, 1, () => '#18181B');
  addBox(-0.66, 0.0, 1.1, 1, 1, 1, () => '#18181B');

  // --- POTTED GREEN PLANT (far left edge of desk) ---
  addBox(-3.3, 3.08, -0.66, 3, 3, 3, (ix, iy) => (iy === 2 ? '#FFFFFF' : ix % 2 === 0 ? '#E5E7EB' : '#F3F4F6'));
  // Soil
  addBox(-3.08, 3.52, -0.44, 1, 1, 1, () => '#5C4033');
  // Bushy multi-layer green foliage
  addBox(-3.52, 3.74, -0.88, 5, 2, 5, (ix, iy, iz) => {
    const corner = (ix === 0 || ix === 4) && (iz === 0 || iz === 4);
    if (corner) return '';
    return (ix + iy + iz) % 2 === 0 ? '#22C55E' : '#16A34A';
  });
  addBox(-3.3, 4.18, -0.66, 3, 2, 3, (ix, iy, iz) => (iy === 1 && (ix + iz) % 2 === 0 ? '#4ADE80' : '#22C55E'));
  addBox(-3.08, 4.62, -0.44, 2, 1, 2, () => '#4ADE80');

  // --- BLACK ARTICULATED DESK LAMP (back-left) ---
  addBox(-2.64, 3.08, -1.32, 3, 1, 3, () => '#18181B');
  addBox(-2.42, 3.3, -1.1, 1, 5, 1, () => '#27272A');
  addBox(-2.2, 4.18, -1.1, 1, 4, 1, () => '#27272A');
  // Curved lamp shade angled toward laptop
  addBox(-2.2, 4.84, -1.32, 3, 2, 3, (_ix, iy) => (iy === 0 ? '#18181B' : '#27272A'));
  addBox(-1.98, 4.78, -1.1, 2, 1, 2, () => '#FEF08A'); // warm bulb glow

  // --- SILVER ALUMINUM LAPTOP (angled facing RIGHT toward worker) ---
  // Base keyboard deck
  addBox(-2.2, 3.08, -0.66, 6, 1, 7, (ix, _iy, iz) => {
    if (ix >= 1 && ix <= 4 && iz >= 1 && iz <= 5) return '#3F3F46'; // dark keys
    return '#D4D4D8';
  });
  // Vertical screen lid on left side (facing +x toward worker)
  addBox(-2.2, 3.3, -0.66, 1, 6, 7, (_ix, iy, iz) => {
    // White glowing logo dot on back
    if (iy === 3 && iz === 3) return '#FFFFFF';
    if (iy === 4 && iz === 3) return '#F4F4F5';
    return '#E4E4E7';
  });
  // Subtle illuminated blue-white inner screen face
  addBox(-2.0, 3.45, -0.52, 1, 5, 6, () => '#DBEAFE', step * 0.65);

  // --- RED CERAMIC COFFEE MUG (front edge of desk) ---
  addBox(-1.32, 3.08, 0.88, 2, 2, 2, () => '#DC2626');
  addBox(-1.32, 3.32, 0.88, 2, 1, 2, () => '#EF4444');
  // Handle
  addBox(-0.88, 3.22, 1.0, 1, 1, 1, () => '#B91C1C', step * 0.65);

  // --- STACK OF BOOKS / NOTEBOOKS (front-right of desk) ---
  addBox(-2.86, 3.08, 0.66, 5, 1, 4, (ix) => (ix === 0 ? '#1D4ED8' : '#3B82F6'));
  addBox(-2.78, 3.3, 0.72, 4, 1, 3, (ix) => (ix === 0 ? '#CBD5E1' : '#F4F4F5'));
  addBox(-2.72, 3.52, 0.78, 3, 1, 3, () => '#64748B');

  // --- ERGONOMIC BLACK OFFICE CHAIR (behind worker at x = 0.6 .. 2.75) ---
  // 5-star caster base
  addBox(0.88, 0.22, -0.11, 8, 1, 1, () => '#27272A');
  addBox(1.54, 0.22, -0.88, 1, 1, 8, () => '#27272A');
  // Casters / wheels
  addBox(0.88, 0.0, -0.11, 1, 1, 1, () => '#18181B');
  addBox(2.42, 0.0, -0.11, 1, 1, 1, () => '#18181B');
  addBox(1.54, 0.0, -0.88, 1, 1, 1, () => '#18181B');
  addBox(1.54, 0.0, 0.66, 1, 1, 1, () => '#18181B');
  // Hydraulic column
  addBox(1.54, 0.44, -0.11, 1, 6, 1, () => '#3F3F46');
  // Seat cushion
  addBox(0.66, 1.76, -0.88, 8, 2, 8, () => '#27272A');
  // Backrest support spine
  addBox(2.42, 1.76, -0.11, 1, 7, 1, () => '#18181B');
  // Tall contoured backrest BEHIND worker's back (x = 2.42..2.64)
  addBox(2.42, 2.42, -0.88, 1, 11, 8, (_ix, iy, iz) => {
    if (iy === 10 && (iz === 0 || iz === 7)) return '';
    return iy % 2 === 0 ? '#27272A' : '#303036';
  });

  return voxels.filter((v) => v.color !== '');
}

/* Build sculpted high-resolution worker in micro-voxels */
function buildBodyVoxels(job: JobEntry): BodyVoxel[] {
  const outfit = getSectorOutfit(job.sector);
  const seed = job.title.length * 17 + job.romeCode.charCodeAt(0) * 11;
  const step = 0.22;

  const skin = '#F2C096';
  const skinShade = '#E2AB7F';
  const hairPalette = ['#2B1D17', '#3D271E', '#1F1F23', '#5C3A21'][seed % 4];
  const hairLight = ['#3B2922', '#4E3428', '#2E2E34', '#70492B'][seed % 4];

  const raw: Array<{
    x: number;
    y: number;
    z: number;
    color: string;
    part: BodyVoxel['part'];
    rawPrio: number;
  }> = [];

  const addGrid = (
    x0: number,
    y0: number,
    z0: number,
    nx: number,
    ny: number,
    nz: number,
    part: BodyVoxel['part'],
    colorFn: (ix: number, iy: number, iz: number) => string,
    basePrio: number,
    jitter = 0.24
  ) => {
    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          const c = colorFn(ix, iy, iz);
          if (!c) continue;
          const x = x0 + ix * step;
          const y = y0 + iy * step;
          const z = z0 + iz * step;
          const id = raw.length * 17 + seed;
          // Distance from core torso center (x=1.4, y=3.1, z=0)
          const coreDist = Math.hypot((x - 1.4) * 0.9, (y - 3.1) * 0.75, (z - 0) * 0.65);
          raw.push({
            x,
            y,
            z,
            color: c,
            part,
            rawPrio: basePrio + coreDist * 0.09 + hashSeed(id) * jitter,
          });
        }
      }
    }
  };

  // --- 1. SNEAKERS (white with red heel stripe, planted firmly on floor y=0) ---
  // Left shoe (far z) & Right shoe (near z)
  for (const zOff of [-0.66, 0.22]) {
    addGrid(0.0, 0.0, zOff, 4, 2, 2, 'shoe', (ix, iy) => {
      if (iy === 0) return '#FFFFFF';
      if (ix === 3) return '#DC2626';
      return '#F4F4F5';
    }, 0.85, 0.1);
  }

  // --- 2. LOWER LEGS (vertical anthracite pants rising to knees) ---
  for (const zOff of [-0.66, 0.22]) {
    addGrid(0.22, 0.44, zOff, 2, 7, 2, 'leg', (_ix, iy) => (iy % 2 === 0 ? outfit.pants : outfit.pantsDark), 0.46, 0.22);
  }

  // --- 3. THIGHS (seated horizontal extending back to chair seat) ---
  for (const zOff of [-0.66, 0.22]) {
    addGrid(0.22, 1.98, zOff, 7, 2, 2, 'leg', (ix) => (ix % 2 === 0 ? outfit.pants : outfit.pantsDark), 0.28, 0.26);
  }

  // --- 4. TORSO (core dissolve zone — colored shirt/sweater) ---
  addGrid(1.1, 2.42, -0.88, 5, 9, 8, 'torso', (ix, iy, iz) => {
    // Round shoulder corners slightly
    if (iy === 8 && (iz === 0 || iz === 7)) return '';
    // Collar detail at neck base
    if (iy === 8 && ix <= 1 && iz >= 2 && iz <= 5) return outfit.shirtLight;
    if ((ix + iy + iz) % 3 === 0) return outfit.shirtDark;
    if ((ix + iy) % 4 === 0) return outfit.shirtLight;
    return outfit.shirt;
  }, 0.03, 0.34);

  // --- 5. ARMS & HANDS (reaching LEFT onto the laptop keyboard) ---
  // Far arm (z = -1.10)
  addGrid(0.44, 3.52, -1.10, 4, 2, 2, 'arm', (ix) => (ix === 0 ? outfit.shirtLight : outfit.shirt), 0.38, 0.22);
  addGrid(-0.44, 3.30, -0.88, 4, 1, 2, 'arm', (ix) => (ix === 0 ? skin : outfit.shirtDark), 0.46, 0.2);
  // Hand resting above keyboard
  addGrid(-0.88, 3.22, -0.66, 2, 1, 2, 'arm', () => skin, 0.65, 0.14);

  // Near arm (z = 0.66)
  addGrid(0.44, 3.52, 0.66, 4, 2, 2, 'arm', (ix) => (ix === 0 ? outfit.shirtLight : outfit.shirt), 0.4, 0.22);
  addGrid(-0.44, 3.30, 0.44, 4, 1, 2, 'arm', (ix) => (ix === 0 ? skin : outfit.shirtDark), 0.48, 0.2);
  addGrid(-0.88, 3.22, 0.22, 2, 1, 2, 'arm', () => skin, 0.66, 0.14);

  // --- 6. NECK ---
  addGrid(1.1, 4.4, -0.33, 3, 2, 3, 'head', () => skinShade, 0.72, 0.12);

  // --- 7. SCULPTED HEAD (6 x 6 x 6 grid facing -x toward laptop!) ---
  addGrid(0.44, 4.84, -0.66, 6, 6, 6, 'head', (ix, iy, iz) => {
    // Subtle cheek/jaw rounding
    if (iy === 0 && (iz === 0 || iz === 5)) return '';
    // Ears on left/right sides
    if (ix === 3 && iy === 2 && (iz === 0 || iz === 5)) return skinShade;
    return iy === 0 ? skinShade : skin;
  }, 0.80, 0.16);

  // Small cute voxel nose sticking out on front-left (-x)
  addGrid(0.24, 5.28, -0.11, 1, 1, 1, 'head', () => skinShade, 0.88, 0.05);

  // --- 8. EXPRESSIVE EYES & BROWS (facing -x) ---
  // Left & Right eyes
  addGrid(0.32, 5.38, -0.44, 1, 1, 1, 'eye', () => '#18181B', 0.99, 0);
  addGrid(0.32, 5.38, 0.22, 1, 1, 1, 'eye', () => '#18181B', 0.99, 0);
  // Eyebrows
  addGrid(0.32, 5.66, -0.50, 1, 1, 2, 'eye', () => hairPalette, 0.98, 0);
  addGrid(0.32, 5.66, 0.16, 1, 1, 2, 'eye', () => hairPalette, 0.98, 0);

  // --- 9. VOLUMINOUS SCULPTED HAIR ---
  // Top hair volume (slightly thicker toward front like a modern quiff)
  addGrid(0.22, 6.16, -0.74, 7, 2, 7, 'hair', (ix, iy, iz) => {
    const corner = (ix === 0 || ix === 6) && (iz === 0 || iz === 6);
    if (corner) return '';
    return (ix + iy + iz) % 2 === 0 ? hairPalette : hairLight;
  }, 0.90, 0.12);
  addGrid(0.44, 6.60, -0.52, 5, 1, 5, 'hair', (ix, _iy, iz) => ((ix + iz) % 2 === 0 ? hairLight : hairPalette), 0.92, 0.1);
  // Back hair cap
  addGrid(1.54, 5.06, -0.66, 1, 5, 6, 'hair', () => hairPalette, 0.89, 0.12);
  // Sideburns
  addGrid(1.10, 5.50, -0.72, 2, 3, 1, 'hair', () => hairPalette, 0.90, 0.1);
  addGrid(1.10, 5.50, 0.62, 2, 3, 1, 'hair', () => hairPalette, 0.90, 0.1);

  // Normalize non-eye dissolve thresholds cleanly to [0, 99]
  const sortable = raw
    .map((v, i) => ({ i, p: v.rawPrio, isEye: v.part === 'eye' }))
    .filter((item) => !item.isEye)
    .sort((a, b) => a.p - b.p);

  const thresholdMap = new Map<number, number>();
  const denom = Math.max(1, sortable.length - 1);
  sortable.forEach((item, rank) => {
    thresholdMap.set(item.i, (rank / denom) * 99);
  });

  return raw.map((v, i) => {
    const h1 = hashSeed(i * 23 + seed);
    const h2 = hashSeed(i * 41 + seed);
    const h3 = hashSeed(i * 67 + seed);
    const threshold = v.part === 'eye' ? 99.5 : (thresholdMap.get(i) ?? 50);
    return {
      hx: v.x,
      hy: v.y,
      hz: v.z,
      s: step * 0.985,
      color: v.color,
      threshold,
      vx: 2.2 + h1 * 2.4,
      vy: (h2 - 0.35) * 1.4,
      vz: 1.8 + h3 * 2.0,
      spinX: (h1 - 0.5) * 5.2,
      spinY: (h2 - 0.5) * 6.0,
      spinZ: (h3 - 0.5) * 5.2,
      phase: h1 * Math.PI * 2,
      isHoverKeeper: v.part === 'torso' && i % 11 === 0,
      part: v.part,
    };
  });
}

export function VoxelWorker3D({ pct, job }: VoxelWorker3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const targetPctRef = useRef(pct);
  const animRef = useRef<{
    from: number;
    to: number;
    startTime: number;
    duration: number;
    holdUntil: number;
    initialized: boolean;
  }>({
    from: 0,
    to: pct,
    startTime: 0,
    duration: 1450,
    holdUntil: 0,
    initialized: false,
  });

  const currentPctRef = useRef(0);
  const renderOnceRef = useRef<(() => void) | null>(null);

  // Update target pct smoothly when switching horizon or job
  useEffect(() => {
    targetPctRef.current = pct;
    const now = performance.now();
    if (!animRef.current.initialized) {
      // First open: stay 100% intact for 200 ms, then sweep dissolve to pct over 1.45 s
      animRef.current = {
        from: 0,
        to: pct,
        startTime: now + 200,
        duration: 1450,
        holdUntil: now + 200,
        initialized: true,
      };
    } else {
      // Horizon toggle: smoothly animate from current displayed pct to new pct
      animRef.current = {
        from: currentPctRef.current,
        to: pct,
        startTime: now,
        duration: 1000,
        holdUntil: now,
        initialized: true,
      };
    }
    if (prefersReducedMotion()) {
      currentPctRef.current = pct;
      renderOnceRef.current?.();
    }
  }, [pct]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    // Reset wave animation whenever job changes
    const nowInit = performance.now();
    animRef.current = {
      from: 0,
      to: targetPctRef.current,
      startTime: nowInit + 200,
      duration: 1450,
      holdUntil: nowInit + 200,
      initialized: true,
    };

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const reduced = prefersReducedMotion();
    const width = container.clientWidth || 360;
    const height = container.clientHeight || 310;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    const onContextLost = (event: Event) => {
      event.preventDefault();
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Miniature MagicaVoxel perspective camera (low FOV = clean quasi-isometric 3/4)
    const camera = new THREE.PerspectiveCamera(26, width / height, 0.1, 100);
    const lookTarget = new THREE.Vector3(0.55, 3.1, 0.25);
    const baseRadius = 19.2;
    const baseAzimuth = -0.74; // classic 3/4 front-left angle showing face, chest & desk
    const baseElevation = 0.26;

    // Studio lighting
    const hemi = new THREE.HemisphereLight('#FFFBEB', '#D6D3D1', 1.25);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight('#FFFFFF', 1.4);
    dirLight.position.set(6, 13, 8);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(1024, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 35;
    dirLight.shadow.camera.left = -6;
    dirLight.shadow.camera.right = 6;
    dirLight.shadow.camera.top = 8;
    dirLight.shadow.camera.bottom = -4;
    dirLight.shadow.bias = -0.0005;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#BFDBFE', 0.45);
    rimLight.position.set(-7, 5, -6);
    scene.add(rimLight);

    // Transparent floor shadow catcher
    const floorGeo = new THREE.PlaneGeometry(24, 24);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.14 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.01;
    floor.receiveShadow = true;
    scene.add(floor);

    // Shared voxel unit box geometry & material
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const boxMat = new THREE.MeshStandardMaterial({
      roughness: 0.68,
      metalness: 0.04,
    });

    // 1. Static scene InstancedMesh (desk, plant, lamp, laptop, mug, books, chair)
    const staticVoxels = buildSceneVoxels();
    const sceneMesh = new THREE.InstancedMesh(boxGeo, boxMat, staticVoxels.length);
    sceneMesh.castShadow = true;
    sceneMesh.receiveShadow = true;

    const dummy = new THREE.Object3D();
    const tempColor = new THREE.Color();

    staticVoxels.forEach((v, i) => {
      dummy.position.set(v.x, v.y, v.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(v.s, v.s, v.s);
      dummy.updateMatrix();
      sceneMesh.setMatrixAt(i, dummy.matrix);
      tempColor.set(v.color);
      sceneMesh.setColorAt(i, tempColor);
    });
    sceneMesh.instanceMatrix.needsUpdate = true;
    if (sceneMesh.instanceColor) sceneMesh.instanceColor.needsUpdate = true;
    scene.add(sceneMesh);

    // 2. Dynamic worker InstancedMesh (each voxel dissolves/flies/reforms independently)
    const bodyVoxels = buildBodyVoxels(job);
    const workerMesh = new THREE.InstancedMesh(boxGeo, boxMat, bodyVoxels.length);
    workerMesh.castShadow = true;
    workerMesh.receiveShadow = true;

    bodyVoxels.forEach((v, i) => {
      tempColor.set(v.color);
      workerMesh.setColorAt(i, tempColor);
    });
    if (workerMesh.instanceColor) workerMesh.instanceColor.needsUpdate = true;
    scene.add(workerMesh);

    // 3. Ambient continuous floating border cubes streaming toward the %
    const AMBIENT_COUNT = 44;
    const ambientMesh = new THREE.InstancedMesh(boxGeo, boxMat, AMBIENT_COUNT);
    ambientMesh.castShadow = false;
    ambientMesh.receiveShadow = false;

    const borderIndices = bodyVoxels
      .map((v, idx) => ({ idx, dist: Math.abs(v.threshold - targetPctRef.current) }))
      .sort((a, b) => a.dist - b.dist)
      .slice(0, 80)
      .map((x) => x.idx);

    const ambientPool: AmbientParticle[] = Array.from({ length: AMBIENT_COUNT }, (_, i) => {
      const originIdx = borderIndices[i % Math.max(1, borderIndices.length)] ?? 0;
      const src = bodyVoxels[originIdx];
      return {
        originIdx,
        x: src.hx,
        y: src.hy,
        z: src.hz,
        vx: 2.5 + hashSeed(i * 19) * 1.8,
        vy: (hashSeed(i * 29) - 0.42) * 0.9,
        vz: 1.9 + hashSeed(i * 37) * 1.5,
        spinX: src.spinX * 0.65,
        spinY: src.spinY * 0.65,
        spinZ: src.spinZ * 0.65,
        size: src.s * (0.58 + hashSeed(i * 7) * 0.34),
        color: src.color,
        age: hashSeed(i * 31) * 1.9,
        life: 1.45 + hashSeed(i * 47) * 1.15,
      };
    });

    ambientPool.forEach((p, i) => {
      tempColor.set(p.color);
      ambientMesh.setColorAt(i, tempColor);
    });
    if (ambientMesh.instanceColor) ambientMesh.instanceColor.needsUpdate = true;
    scene.add(ambientMesh);

    // Interactive mouse camera tilt (±10° azimuth, ±4° elevation)
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;

    const onPointerMove = (e: PointerEvent) => {
      if (reduced) return;
      const rect = container.getBoundingClientRect();
      const nx = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
      const ny = ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1;
      targetMouseX = Math.max(-1, Math.min(1, nx));
      targetMouseY = Math.max(-1, Math.min(1, ny));
    };

    const onPointerLeave = () => {
      targetMouseX = 0;
      targetMouseY = 0;
    };

    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    // Resize observer
    const onResize = () => {
      const w = container.clientWidth || 360;
      const h = container.clientHeight || 310;
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    };
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    // Precompute cached border pool indices per targetPct (avoids GC churn in RAF)
    let cachedBorderPct = -1;
    let cachedBorderIndices: number[] = [];
    const getBorderIndices = (targetPct: number): number[] => {
      if (cachedBorderPct === targetPct && cachedBorderIndices.length > 0) {
        return cachedBorderIndices;
      }
      cachedBorderPct = targetPct;
      const close: number[] = [];
      for (let i = 0; i < bodyVoxels.length; i++) {
        if (Math.abs(bodyVoxels[i].threshold - targetPct) <= 12) {
          close.push(i);
        }
      }
      cachedBorderIndices = close.length > 0 ? close : borderIndices;
      return cachedBorderIndices;
    };

    let rafId = 0;
    let disposed = false;
    let lastTime = performance.now();

    const animate = (now: number) => {
      if (disposed) return;
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const tSec = now * 0.001;

      // Smoothly lerp camera tilt
      smoothMouseX += (targetMouseX - smoothMouseX) * 0.08;
      smoothMouseY += (targetMouseY - smoothMouseY) * 0.08;
      const az = baseAzimuth + smoothMouseX * 0.18;
      const el = baseElevation + smoothMouseY * 0.08;
      camera.position.set(
        lookTarget.x + Math.sin(az) * Math.cos(el) * baseRadius,
        lookTarget.y + Math.sin(el) * baseRadius,
        lookTarget.z + Math.cos(az) * Math.cos(el) * baseRadius
      );
      camera.lookAt(lookTarget);

      // Compute current animatedPct
      let animatedPct = targetPctRef.current;
      if (!reduced) {
        const a = animRef.current;
        if (now < a.holdUntil) {
          animatedPct = a.from;
        } else {
          const p = Math.min(1, (now - a.startTime) / Math.max(1, a.duration));
          const eased = 1 - Math.pow(1 - p, 3);
          animatedPct = a.from + (a.to - a.from) * eased;
        }
      }
      currentPctRef.current = animatedPct;

      // Subtle living motion on intact voxels
      const breathe = reduced ? 0 : Math.sin(tSec * 2.1) * 0.025;
      const typeBob = reduced ? 0 : Math.sin(tSec * 7.5) * 0.018;

      // Update every body voxel
      for (let i = 0; i < bodyVoxels.length; i++) {
        const v = bodyVoxels[i];
        const rawProgress = (animatedPct - v.threshold) / 8.5;
        const progress = Math.max(0, Math.min(1, rawProgress));

        if (progress <= 0.001) {
          // Intact voxel at exact home position
          let yOffset = 0;
          if (v.part === 'torso' || v.part === 'head' || v.part === 'hair' || v.part === 'eye') {
            yOffset = breathe;
          } else if (v.part === 'arm') {
            yOffset = typeBob * (i % 2 === 0 ? 1 : -1);
          }
          dummy.position.set(v.hx, v.hy + yOffset, v.hz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(v.s, v.s, v.s);
        } else if (progress >= 0.999 && v.isHoverKeeper && targetPctRef.current >= 18) {
          // Persistent levitating suspension cubes drifting toward the % stream
          const floatBob = reduced ? 0 : Math.sin(tSec * 1.9 + v.phase) * 0.16;
          dummy.position.set(
            v.hx + v.vx * 0.38,
            v.hy + v.vy * 0.22 + floatBob,
            v.hz + v.vz * 0.38
          );
          dummy.rotation.set(
            tSec * 0.45 + v.phase,
            tSec * 0.35 + v.phase,
            v.phase
          );
          const sc = v.s * 0.72;
          dummy.scale.set(sc, sc, sc);
        } else {
          // Bursting & tumbling rightward toward the %, shrinking as they enter
          const eased = 1 - Math.pow(1 - progress, 2);
          const sc = Math.max(0, v.s * (1 - Math.pow(progress, 2.2)));
          dummy.position.set(
            v.hx + v.vx * eased * 1.25,
            v.hy + v.vy * eased * 1.05,
            v.hz + v.vz * eased * 1.25
          );
          dummy.rotation.set(
            v.spinX * eased,
            v.spinY * eased,
            v.spinZ * eased
          );
          dummy.scale.set(sc, sc, sc);
        }
        dummy.updateMatrix();
        workerMesh.setMatrixAt(i, dummy.matrix);
      }
      workerMesh.instanceMatrix.needsUpdate = true;

      // Update continuous ambient border cubes
      const showAmbient = !reduced && targetPctRef.current >= 8;
      ambientPool.forEach((p, i) => {
        if (!showAmbient) {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          ambientMesh.setMatrixAt(i, dummy.matrix);
          return;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.age = 0;
          const pool = getBorderIndices(targetPctRef.current);
          const chosen =
            pool.length > 0
              ? bodyVoxels[pool[Math.floor(Math.random() * pool.length)]]
              : bodyVoxels[p.originIdx];
          p.x = chosen.hx;
          p.y = chosen.hy;
          p.z = chosen.hz;
          p.vx = 2.5 + Math.random() * 1.8;
          p.vy = (Math.random() - 0.42) * 0.9;
          p.vz = 1.9 + Math.random() * 1.5;
          p.color = chosen.color;
          tempColor.set(p.color);
          ambientMesh.setColorAt(i, tempColor);
          if (ambientMesh.instanceColor) ambientMesh.instanceColor.needsUpdate = true;
        }
        const prog = p.age / p.life;
        // Stay clearly visible while crossing toward the %, then shrink cleanly as they enter
        const shrink = prog < 0.72 ? 1 - prog * 0.18 : (1 - 0.72 * 0.18) * Math.max(0, (1 - prog) / 0.28);
        const sc = p.size * shrink;
        const waveY = Math.sin(prog * Math.PI * 2 + i) * 0.25;
        dummy.position.set(
          p.x + p.vx * prog * 1.35,
          p.y + p.vy * prog * 1.1 + waveY,
          p.z + p.vz * prog * 1.35
        );
        dummy.rotation.set(
          p.spinX * prog * 3,
          p.spinY * prog * 3,
          p.spinZ * prog * 3
        );
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        ambientMesh.setMatrixAt(i, dummy.matrix);
      });
      ambientMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);

      if (!reduced && !document.hidden) {
        rafId = requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    renderOnceRef.current = () => {
      if (!disposed) animate(performance.now());
    };

    const onVisibilityChange = () => {
      if (reduced || disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else if (!rafId) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    rafId = requestAnimationFrame(animate);

    return () => {
      disposed = true;
      renderOnceRef.current = null;
      cancelAnimationFrame(rafId);
      document.removeEventListener('visibilitychange', onVisibilityChange);
      ro?.disconnect();
      container.removeEventListener('pointermove', onPointerMove);
      container.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      sceneMesh.dispose();
      workerMesh.dispose();
      ambientMesh.dispose();
      boxGeo.dispose();
      boxMat.dispose();
      floorGeo.dispose();
      floorMat.dispose();
      hemi.dispose();
      dirLight.shadow.dispose();
      dirLight.dispose();
      rimLight.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, [job]);

  if (webglFailed) {
    return (
      <div className="obs-result-worker-fallback">
        <span>{pct} %</span>
        <small>Exposition IA</small>
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      className="obs-result-worker-3d"
      role="img"
      aria-label={`Diorama 3D voxel du métier ${job.title} avec ${pct} % de dissolution IA`}
    />
  );
}
