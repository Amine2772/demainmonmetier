import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import type { JobEntry } from '../types/job';
import { getVoxelJobProfile } from '../utils/voxelJobProfiles';
import {
  buildDioramaVoxels,
  buildPercentVoxels,
  buildWorkerVoxels,
  type DustVoxel,
  type PercentVoxel,
} from '../utils/voxelGeometryBuilder';

export interface VoxelWorker3DProps {
  pct: number;
  job: JobEntry;
  replayKey?: number;
}

interface AmbientParticle {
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

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function easeOutCubic(t: number): number {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutCubic(t: number): number {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

function sampleUniqueColors(colors: string[], limit = 14): string[] {
  const set = new Set<string>();
  for (const c of colors) {
    if (c && c.startsWith('#')) set.add(c);
    if (set.size >= limit) break;
  }
  return Array.from(set);
}

export function VoxelWorker3D({ pct, job, replayKey = 0 }: VoxelWorker3DProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const [webglFailed, setWebglFailed] = useState(false);

  const pctRef = useRef(pct);
  const triggerPctUpdateRef = useRef<((nextPct: number, isReplay: boolean) => void) | null>(null);
  const lastReplayRef = useRef(replayKey);

  // Sync pct changes smoothly without tearing down the diorama/worker WebGL context
  useEffect(() => {
    const isReplay = replayKey !== lastReplayRef.current;
    lastReplayRef.current = replayKey;
    pctRef.current = pct;
    triggerPctUpdateRef.current?.(pct, isReplay);
  }, [pct, replayKey]);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const profile = getVoxelJobProfile(job);
    const reduced = prefersReducedMotion();

    let renderer: THREE.WebGLRenderer;
    try {
      renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
    } catch {
      setWebglFailed(true);
      return;
    }

    const width = container.clientWidth || 840;
    const height = container.clientHeight || 350;

    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    renderer.setSize(width, height);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.setClearColor(0x000000, 0);
    renderer.domElement.style.display = 'block';
    renderer.domElement.style.width = '100%';
    renderer.domElement.style.height = '100%';

    let cleanedUp = false;
    let disposed = false;
    let rafId = 0;
    let isInView = true;
    let ro: ResizeObserver | null = null;
    let io: IntersectionObserver | null = null;
    let onVisibilityChange: (() => void) | null = null;
    let onPointerMove: ((e: PointerEvent) => void) | null = null;
    let onPointerLeave: (() => void) | null = null;

    const teardown = (contextAlreadyLost = false) => {
      if (cleanedUp) return;
      cleanedUp = true;
      disposed = true;
      triggerPctUpdateRef.current = null;
      cancelAnimationFrame(rafId);
      rafId = 0;
      if (onVisibilityChange) {
        document.removeEventListener('visibilitychange', onVisibilityChange);
      }
      ro?.disconnect();
      io?.disconnect();
      if (onPointerMove) container.removeEventListener('pointermove', onPointerMove);
      if (onPointerLeave) container.removeEventListener('pointerleave', onPointerLeave);
      renderer.domElement.removeEventListener('webglcontextlost', onContextLost, false);
      disposePercentMeshes();
      dioramaMesh.dispose();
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
      if (!contextAlreadyLost) {
        renderer.forceContextLoss();
      }
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };

    const onContextLost = (event: Event) => {
      event.preventDefault();
      teardown(true);
      setWebglFailed(true);
    };
    renderer.domElement.addEventListener('webglcontextlost', onContextLost, false);

    container.innerHTML = '';
    container.appendChild(renderer.domElement);

    const scene = new THREE.Scene();

    // Wide unified stage framing left worker diorama (-5.5..-0.4) and right XX% (0.7..7.9)
    const camera = new THREE.PerspectiveCamera(24, width / height, 0.1, 120);
    const lookTarget = new THREE.Vector3(1.15, 2.65, 0.0);
    const baseAzimuth = -0.22; // crisp 3/4 view showing worker profile & chunky readable 3D XX%
    const baseElevation = 0.2;

    const computeCameraRadius = (w: number, h: number): number => {
      const aspect = Math.max(0.75, w / Math.max(1, h));
      const vFovRad = (24 * Math.PI) / 180;
      const halfSpan = 7.95;
      const neededForWidth = halfSpan / (Math.tan(vFovRad / 2) * aspect);
      const neededForHeight = 4.35 / Math.tan(vFovRad / 2);
      return Math.max(neededForWidth, neededForHeight, 18.8);
    };
    let baseRadius = computeCameraRadius(width, height);

    // Studio warm-daylight lighting
    const hemi = new THREE.HemisphereLight('#FFFBF2', '#D8D1C4', 1.28);
    scene.add(hemi);

    const dirLight = new THREE.DirectionalLight('#FFFFFF', 1.38);
    dirLight.position.set(8, 15, 10);
    dirLight.castShadow = true;
    dirLight.shadow.mapSize.set(2048, 1024);
    dirLight.shadow.camera.near = 2;
    dirLight.shadow.camera.far = 45;
    dirLight.shadow.camera.left = -10;
    dirLight.shadow.camera.right = 11;
    dirLight.shadow.camera.top = 9;
    dirLight.shadow.camera.bottom = -5;
    dirLight.shadow.bias = -0.0004;
    scene.add(dirLight);

    const rimLight = new THREE.DirectionalLight('#C7DCFF', 0.42);
    rimLight.position.set(-9, 6, -7);
    scene.add(rimLight);

    // Wide shadow catcher ground plane at y = 0
    const floorGeo = new THREE.PlaneGeometry(42, 24);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.15 });
    const floor = new THREE.Mesh(floorGeo, floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.position.y = -0.005;
    floor.receiveShadow = true;
    scene.add(floor);

    // Shared unit cube geometry & matte MagicaVoxel material
    const boxGeo = new THREE.BoxGeometry(1, 1, 1);
    const boxMat = new THREE.MeshStandardMaterial({
      roughness: 0.72,
      metalness: 0.03,
    });

    const dummy = new THREE.Object3D();
    const scratchColor = new THREE.Color();
    const scratchStart = new THREE.Color();
    const scratchTarget = new THREE.Color();
    const charcoalColor = new THREE.Color('#201F28');

    // 1. Static job diorama InstancedMesh
    const dioramaVoxels = buildDioramaVoxels(profile);
    const dioramaMesh = new THREE.InstancedMesh(boxGeo, boxMat, dioramaVoxels.length);
    dioramaMesh.castShadow = true;
    dioramaMesh.receiveShadow = true;
    dioramaVoxels.forEach((v, i) => {
      dummy.position.set(v.x, v.y, v.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(v.s, v.s, v.s);
      dummy.updateMatrix();
      dioramaMesh.setMatrixAt(i, dummy.matrix);
      scratchColor.set(v.color);
      dioramaMesh.setColorAt(i, scratchColor);
    });
    dioramaMesh.instanceMatrix.needsUpdate = true;
    if (dioramaMesh.instanceColor) dioramaMesh.instanceColor.needsUpdate = true;
    scene.add(dioramaMesh);

    // 2. Dynamic job worker InstancedMesh
    const bodyVoxels = buildWorkerVoxels(profile);
    const workerColors = bodyVoxels.map((v) => new THREE.Color(v.color));
    // Track per-voxel color state to avoid redundant setColorAt / GPU uploads
    // 0 = unset, 1 = base color, 2+ = animated/eroded (always update)
    const workerColorState = new Uint8Array(bodyVoxels.length);
    const sampledPalette = sampleUniqueColors(bodyVoxels.map((v) => v.color));
    const workerMesh = new THREE.InstancedMesh(boxGeo, boxMat, bodyVoxels.length);
    workerMesh.castShadow = true;
    workerMesh.receiveShadow = true;
    workerColors.forEach((c, i) => {
      workerMesh.setColorAt(i, c);
      workerColorState[i] = 1;
    });
    if (workerMesh.instanceColor) workerMesh.instanceColor.needsUpdate = true;
    scene.add(workerMesh);

    // 3 & 4. Giant 3D XX% + floor dust meshes (rebuilt cleanly on pct change)
    let digitVoxels: PercentVoxel[] = [];
    let digitStartColors: THREE.Color[] = [];
    let digitTargetColors: THREE.Color[] = [];
    let dustVoxels: DustVoxel[] = [];
    let percentMesh: THREE.InstancedMesh | null = null;
    let dustMesh: THREE.InstancedMesh | null = null;

    const disposePercentMeshes = () => {
      if (percentMesh) {
        scene.remove(percentMesh);
        percentMesh.dispose();
        percentMesh = null;
      }
      if (dustMesh) {
        scene.remove(dustMesh);
        dustMesh.dispose();
        dustMesh = null;
      }
    };

    const rebuildPercentMeshes = (value: number) => {
      disposePercentMeshes();
      const built = buildPercentVoxels(value, sampledPalette);
      digitVoxels = built.digitVoxels;
      dustVoxels = built.dustVoxels;
      digitStartColors = digitVoxels.map((v) => new THREE.Color(v.startColor));
      digitTargetColors = digitVoxels.map((v) => new THREE.Color(v.targetColor));

      if (digitVoxels.length > 0) {
        percentMesh = new THREE.InstancedMesh(boxGeo, boxMat, digitVoxels.length);
        percentMesh.castShadow = true;
        percentMesh.receiveShadow = true;
        digitTargetColors.forEach((c, i) => {
          percentMesh!.setColorAt(i, c);
        });
        if (percentMesh.instanceColor) percentMesh.instanceColor.needsUpdate = true;
        scene.add(percentMesh);
      }

      if (dustVoxels.length > 0) {
        dustMesh = new THREE.InstancedMesh(boxGeo, boxMat, dustVoxels.length);
        dustMesh.castShadow = true;
        dustMesh.receiveShadow = true;
        dustVoxels.forEach((d, i) => {
          scratchColor.set(d.color);
          dustMesh!.setColorAt(i, scratchColor);
        });
        if (dustMesh.instanceColor) dustMesh.instanceColor.needsUpdate = true;
        scene.add(dustMesh);
      }
    };

    rebuildPercentMeshes(pctRef.current);

    // 5. Subtle ambient drifting micro-motes trickling gently off the eroded edge
    const AMBIENT_COUNT = 18;
    const ambientMesh = new THREE.InstancedMesh(boxGeo, boxMat, AMBIENT_COUNT);
    ambientMesh.castShadow = false;
    ambientMesh.receiveShadow = false;
    const ambientPool: AmbientParticle[] = Array.from({ length: AMBIENT_COUNT }, (_, i) => {
      const src = bodyVoxels[(i * 37) % Math.max(1, bodyVoxels.length)];
      return {
        x: Math.min(-0.6, Math.max(-1.6, src?.hx ?? -1.0)),
        y: Math.min(3.8, Math.max(1.2, src?.hy ?? 2.5)),
        z: src?.hz ?? 0,
        vx: 1.8 + hashSeed(i * 19) * 1.8,
        vy: (hashSeed(i * 29) - 0.5) * 0.7,
        vz: (hashSeed(i * 37) - 0.5) * 1.0,
        spinX: (hashSeed(i * 11) - 0.5) * 4,
        spinY: (hashSeed(i * 13) - 0.5) * 4,
        spinZ: (hashSeed(i * 17) - 0.5) * 4,
        size: 0.085 + hashSeed(i * 7) * 0.045,
        color: i % 3 === 0 ? (src?.color ?? '#201F28') : '#222129',
        age: hashSeed(i * 31) * 2.4,
        life: 1.8 + hashSeed(i * 47) * 1.2,
      };
    });
    ambientPool.forEach((p, i) => {
      scratchColor.set(p.color);
      ambientMesh.setColorAt(i, scratchColor);
    });
    if (ambientMesh.instanceColor) ambientMesh.instanceColor.needsUpdate = true;
    scene.add(ambientMesh);

    // Animation timeline state
    let animFromPct = 0;
    let animToPct = pctRef.current;
    let animStartTime = performance.now();
    let holdDuration = 350;
    let sweepDuration = 2900; // cinematic Thanos-snap -> XX% sweep
    let percentStartDelay = 450;
    let percentDuration = 3000;
    let currentWorkerPct = reduced ? pctRef.current : 0;
    let currentPercentProgress = reduced ? 1 : 0;
    let hasPercentColorSettled = false;
    let hasPercentSettled = false;
    let hasDustSettled = false;

    const startTransition = (nextPct: number, isFirstOrReplay: boolean) => {
      if (disposed) return;
      const now = performance.now();
      rebuildPercentMeshes(nextPct);
      hasPercentColorSettled = false;
      hasPercentSettled = false;
      hasDustSettled = false;

      if (reduced) {
        animFromPct = nextPct;
        animToPct = nextPct;
        currentWorkerPct = nextPct;
        currentPercentProgress = 1;
        renderFrame(now);
        return;
      }

      if (isFirstOrReplay) {
        animFromPct = 0;
        animToPct = nextPct;
        animStartTime = now;
        holdDuration = 380;
        sweepDuration = 2700;
        percentStartDelay = 460;
        percentDuration = 2950;
      } else {
        animFromPct = currentWorkerPct;
        animToPct = nextPct;
        animStartTime = now;
        holdDuration = 0;
        sweepDuration = 1200;
        percentStartDelay = 60;
        percentDuration = 1550;
      }
      if (!rafId && !document.hidden && isInView) {
        lastTime = performance.now();
        rafId = requestAnimationFrame(animate);
      }
    };

    triggerPctUpdateRef.current = (nextPct: number, isReplay: boolean) => {
      startTransition(nextPct, isReplay);
    };

    // Subtle interactive pointer camera tilt (±7° azimuth, ±3° elevation)
    let targetMouseX = 0;
    let targetMouseY = 0;
    let smoothMouseX = 0;
    let smoothMouseY = 0;

    onPointerMove = (e: PointerEvent) => {
      if (reduced || disposed) return;
      const rect = container.getBoundingClientRect();
      targetMouseX = Math.max(-1, Math.min(1, ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1));
      targetMouseY = Math.max(-1, Math.min(1, ((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 - 1));
    };
    onPointerLeave = () => {
      targetMouseX = 0;
      targetMouseY = 0;
    };
    container.addEventListener('pointermove', onPointerMove);
    container.addEventListener('pointerleave', onPointerLeave);

    const onResize = () => {
      if (disposed) return;
      const w = container.clientWidth || 840;
      const h = container.clientHeight || 350;
      camera.aspect = w / h;
      baseRadius = computeCameraRadius(w, h);
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
      if (reduced) renderFrame(performance.now());
    };
    ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(onResize) : null;
    ro?.observe(container);

    let lastTime = performance.now();

    const renderFrame = (now: number) => {
      const dt = Math.min(0.05, (now - lastTime) / 1000);
      lastTime = now;
      const tSec = now * 0.001;

      smoothMouseX += (targetMouseX - smoothMouseX) * 0.07;
      smoothMouseY += (targetMouseY - smoothMouseY) * 0.07;
      const az = baseAzimuth + smoothMouseX * 0.13;
      const el = baseElevation + smoothMouseY * 0.05;
      camera.position.set(
        lookTarget.x + Math.sin(az) * Math.cos(el) * baseRadius,
        lookTarget.y + Math.sin(el) * baseRadius,
        lookTarget.z + Math.cos(az) * Math.cos(el) * baseRadius
      );
      camera.lookAt(lookTarget);

      // Timeline progress
      if (reduced) {
        currentWorkerPct = animToPct;
        currentPercentProgress = 1;
      } else {
        const elapsed = now - animStartTime;
        const wProg = elapsed <= holdDuration ? 0 : clamp01((elapsed - holdDuration) / Math.max(1, sweepDuration));
        currentWorkerPct = animFromPct + (animToPct - animFromPct) * easeInOutCubic(wProg);
        currentPercentProgress =
          elapsed <= percentStartDelay
            ? 0
            : clamp01((elapsed - percentStartDelay) / Math.max(1, percentDuration));
      }

      const breathe = reduced ? 0 : Math.sin(tSec * 2.1) * 0.022;
      const workBob = reduced ? 0 : Math.sin(tSec * 6.5) * 0.016;

      // Update worker micro-voxels (right-to-left organic peel into rising swirling vortex)
      let workerColorDirty = false;
      for (let i = 0; i < bodyVoxels.length; i++) {
        const v = bodyVoxels[i];
        const rawProgress = (currentWorkerPct - v.threshold) / 11.5;
        const prog = clamp01(rawProgress);

        if (prog <= 0.001) {
          let yOff = 0;
          if (v.part === 'torso' || v.part === 'head' || v.part === 'hair' || v.part === 'hat' || v.part === 'eye' || v.part === 'glasses') {
            yOff = breathe;
          } else if (v.part === 'arm') {
            yOff = workBob * (i % 2 === 0 ? 1 : -1);
          }
          dummy.position.set(v.hx, v.hy + yOff, v.hz);
          dummy.rotation.set(0, 0, 0);
          dummy.scale.set(v.s, v.s, v.s);
          if (workerColorState[i] !== 1) {
            workerMesh.setColorAt(i, workerColors[i]);
            workerColorState[i] = 1;
            workerColorDirty = true;
          }
        } else if (prog >= 0.999) {
          if (v.isEdgeKeeper && animToPct >= 16 && v.threshold >= animToPct - 18) {
            // Detached jagged voxel motes hovering near eroded silhouette
            const drift = reduced ? 0 : Math.sin(tSec * 1.8 + v.phase) * 0.14;
            dummy.position.set(v.hx + 0.5 + (i % 3) * 0.25, v.hy + drift, v.hz + Math.cos(tSec * 1.4 + v.phase) * 0.08);
            dummy.rotation.set(tSec * 0.5 + v.phase, tSec * 0.4 + v.phase, v.phase);
            const sc = v.s * 0.72;
            dummy.scale.set(sc, sc, sc);
            if (workerColorState[i] !== 2) {
              scratchColor.copy(workerColors[i]).lerp(charcoalColor, 0.35);
              workerMesh.setColorAt(i, scratchColor);
              workerColorState[i] = 2;
              workerColorDirty = true;
            }
          } else {
            dummy.scale.set(0, 0, 0);
          }
        } else {
          // Sweeping upward-rightward turbulent vortex peel
          const e = easeOutCubic(prog);
          const swirlY = Math.sin(prog * Math.PI * 2 + v.phase) * 0.35;
          const swirlZ = Math.cos(prog * Math.PI * 1.5 + v.phase) * 0.42;
          const sc = Math.max(0, v.s * (1 - Math.pow(prog, 2.1)));
          dummy.position.set(
            v.hx + v.vx * e * 1.05,
            v.hy + v.vy * e * 0.95 + swirlY,
            v.hz + v.vz * e + swirlZ
          );
          dummy.rotation.set(v.spinX * e, v.spinY * e, v.spinZ * e);
          dummy.scale.set(sc, sc, sc);
          scratchColor.copy(workerColors[i]).lerp(charcoalColor, Math.min(1, prog * 1.25));
          workerMesh.setColorAt(i, scratchColor);
          workerColorState[i] = 3;
          workerColorDirty = true;
        }
        dummy.updateMatrix();
        workerMesh.setMatrixAt(i, dummy.matrix);
      }
      workerMesh.instanceMatrix.needsUpdate = true;
      if (workerColorDirty && workerMesh.instanceColor) {
        workerMesh.instanceColor.needsUpdate = true;
      }

      // Update giant 3D XX% micro-voxels (magnetic left-to-right Bezier swirl formation)
      if (percentMesh && digitVoxels.length > 0 && !hasPercentSettled) {
        const shouldUpdateColors = currentPercentProgress < 0.999 || !hasPercentColorSettled;
        const pWindow = 0.34;
        for (let i = 0; i < digitVoxels.length; i++) {
          const d = digitVoxels[i];
          const localRaw = (currentPercentProgress - d.order * (1 - pWindow)) / pWindow;
          const t = clamp01(localRaw);

          if (t <= 0.001) {
            dummy.scale.set(0, 0, 0);
          } else if (t >= 0.999) {
            dummy.position.set(d.tx, d.ty, d.tz);
            dummy.rotation.set(0, 0, 0);
            dummy.scale.set(d.s, d.s, d.s);
            if (shouldUpdateColors) {
              percentMesh.setColorAt(i, digitTargetColors[i]);
            }
          } else {
            const e = easeOutCubic(t);
            const inv = 1 - e;
            // Cubic Bezier arc from swirling cloud behind worker into target digit slot
            const x = inv * inv * inv * d.ox + 3 * inv * inv * e * d.c1x + 3 * inv * e * e * d.c2x + e * e * e * d.tx;
            const y = inv * inv * inv * d.oy + 3 * inv * inv * e * d.c1y + 3 * inv * e * e * d.c2y + e * e * e * d.ty;
            const z = inv * inv * inv * d.oz + 3 * inv * inv * e * d.c1z + 3 * inv * e * e * d.c2z + e * e * e * d.tz;
            const sc = d.s * (0.45 + 0.55 * e);
            dummy.position.set(x, y, z);
            dummy.rotation.set(d.spinX * inv, d.spinY * inv, d.spinZ * inv);
            dummy.scale.set(sc, sc, sc);
            if (shouldUpdateColors) {
              scratchStart.copy(digitStartColors[i]);
              scratchTarget.copy(digitTargetColors[i]);
              scratchStart.lerp(scratchTarget, Math.min(1, e * 1.15));
              percentMesh.setColorAt(i, scratchStart);
            }
          }
          dummy.updateMatrix();
          percentMesh.setMatrixAt(i, dummy.matrix);
        }
        percentMesh.instanceMatrix.needsUpdate = true;
        if (shouldUpdateColors && percentMesh.instanceColor) {
          percentMesh.instanceColor.needsUpdate = true;
          if (currentPercentProgress >= 0.999) hasPercentColorSettled = true;
        }
        if (currentPercentProgress >= 1) {
          hasPercentSettled = true;
        }
      }

      // Update scattered charcoal floor dust cubes raining down onto y = 0
      if (dustMesh && dustVoxels.length > 0 && !hasDustSettled) {
        for (let i = 0; i < dustVoxels.length; i++) {
          const d = dustVoxels[i];
          const localRaw = (currentPercentProgress - d.order * 0.62) / 0.36;
          const t = clamp01(localRaw);
          if (t <= 0.001) {
            dummy.scale.set(0, 0, 0);
          } else {
            const e = easeOutCubic(t);
            const y = d.ty + (1 - e) * d.dropHeight;
            dummy.position.set(d.tx, y, d.tz);
            dummy.rotation.set(0, d.spin * (1 - e), d.spin * 0.5 * (1 - e));
            dummy.scale.set(d.s, d.s, d.s);
          }
          dummy.updateMatrix();
          dustMesh.setMatrixAt(i, dummy.matrix);
        }
        dustMesh.instanceMatrix.needsUpdate = true;
        if (currentPercentProgress >= 1) {
          hasDustSettled = true;
        }
      }

      // Update subtle ambient drifting motes once settled
      const showAmbient = !reduced && animToPct >= 10 && currentPercentProgress > 0.6;
      for (let i = 0; i < ambientPool.length; i++) {
        const p = ambientPool[i];
        if (!showAmbient) {
          dummy.scale.set(0, 0, 0);
          dummy.updateMatrix();
          ambientMesh.setMatrixAt(i, dummy.matrix);
          continue;
        }
        p.age += dt;
        if (p.age >= p.life) {
          p.age = 0;
          const src = bodyVoxels[Math.floor(Math.random() * bodyVoxels.length)];
          p.x = Math.min(-0.6, Math.max(-1.6, src?.hx ?? -1.0));
          p.y = Math.min(3.8, Math.max(1.2, src?.hy ?? 2.4));
          p.z = src?.hz ?? 0;
        }
        const prog = p.age / p.life;
        const fade = prog < 0.7 ? 1 : Math.max(0, (1 - prog) / 0.3);
        const sc = p.size * fade;
        dummy.position.set(
          p.x + p.vx * prog,
          p.y + p.vy * prog + Math.sin(prog * Math.PI * 2 + i) * 0.22,
          p.z + p.vz * prog
        );
        dummy.rotation.set(p.spinX * prog * 2, p.spinY * prog * 2, p.spinZ * prog * 2);
        dummy.scale.set(sc, sc, sc);
        dummy.updateMatrix();
        ambientMesh.setMatrixAt(i, dummy.matrix);
      }
      ambientMesh.instanceMatrix.needsUpdate = true;

      renderer.render(scene, camera);
    };

    const animate = (now: number) => {
      if (disposed) return;
      renderFrame(now);
      if (!reduced && !document.hidden && isInView) {
        rafId = requestAnimationFrame(animate);
      } else {
        rafId = 0;
      }
    };

    const resumeLoop = () => {
      if (reduced || disposed || document.hidden || !isInView || rafId) return;
      lastTime = performance.now();
      rafId = requestAnimationFrame(animate);
    };

    onVisibilityChange = () => {
      if (reduced || disposed) return;
      if (document.hidden) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      } else {
        resumeLoop();
      }
    };
    document.addEventListener('visibilitychange', onVisibilityChange);

    if (typeof IntersectionObserver !== 'undefined') {
      io = new IntersectionObserver(
        (entries) => {
          const entry = entries[0];
          if (!entry || disposed) return;
          isInView = entry.isIntersecting;
          if (!isInView) {
            cancelAnimationFrame(rafId);
            rafId = 0;
          } else {
            resumeLoop();
          }
        },
        { threshold: 0 }
      );
      io.observe(container);
    }

    if (reduced) {
      renderFrame(performance.now());
    } else {
      rafId = requestAnimationFrame(animate);
    }

    return () => {
      teardown(false);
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

  const profileLabel = getVoxelJobProfile(job).label;

  return (
    <div
      ref={containerRef}
      className="obs-result-worker-3d"
      role="img"
      aria-label={`Scène 3D voxel : ${profileLabel}, ${pct} % désintégré vers le chiffre ${pct} %`}
    />
  );
}
