import type { VoxelJobProfile } from './voxelJobProfiles';

export const VOXEL_STEP = 0.155;

export interface StaticVoxel {
  x: number;
  y: number;
  z: number;
  s: number;
  color: string;
}

export interface BodyVoxel {
  hx: number;
  hy: number;
  hz: number;
  s: number;
  color: string;
  threshold: number; // 0..99.5 — right/back peels FIRST, front face/hands LAST
  vx: number;
  vy: number;
  vz: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  phase: number;
  isEdgeKeeper: boolean;
  part: 'shoe' | 'leg' | 'torso' | 'arm' | 'head' | 'hair' | 'hat' | 'eye' | 'glasses';
}

export interface PercentVoxel {
  tx: number;
  ty: number;
  tz: number;
  s: number;
  targetColor: string;
  startColor: string;
  order: number; // 0..1 left-to-right formation order
  ox: number;
  oy: number;
  oz: number;
  c1x: number;
  c1y: number;
  c1z: number;
  c2x: number;
  c2y: number;
  c2z: number;
  spinX: number;
  spinY: number;
  spinZ: number;
  phase: number;
}

export interface DustVoxel {
  tx: number;
  ty: number;
  tz: number;
  s: number;
  color: string;
  dropHeight: number;
  order: number;
  spin: number;
}

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/**
 * Shell-culled box helper: skips strictly buried interior cubes on thick blocks
 * to keep crisp MagicaVoxel micro-resolution at rock-solid 60 FPS.
 */
function addBox(
  target: StaticVoxel[],
  x0: number,
  y0: number,
  z0: number,
  nx: number,
  ny: number,
  nz: number,
  colorFn: (ix: number, iy: number, iz: number) => string,
  step = VOXEL_STEP,
  scaleFactor = 0.985,
  cullInterior = true
) {
  const s = step * scaleFactor;
  for (let ix = 0; ix < nx; ix++) {
    for (let iy = 0; iy < ny; iy++) {
      for (let iz = 0; iz < nz; iz++) {
        if (
          cullInterior &&
          nx >= 4 &&
          ny >= 4 &&
          nz >= 4 &&
          ix > 0 &&
          ix < nx - 1 &&
          iy > 0 &&
          iy < ny - 1 &&
          iz > 0 &&
          iz < nz - 1
        ) {
          continue;
        }
        const color = colorFn(ix, iy, iz);
        if (!color) continue;
        target.push({
          x: x0 + ix * step,
          y: y0 + iy * step,
          z: z0 + iz * step,
          s,
          color,
        });
      }
    }
  }
}

function addChair(out: StaticVoxel[], style: 'ergonomic' | 'leather' | 'studio') {
  const st = VOXEL_STEP;
  const xBase = -2.0;
  const seatColor = style === 'leather' ? '#3B231A' : style === 'studio' ? '#3F3F46' : '#27272A';
  const backColor = style === 'leather' ? '#4A2B20' : style === 'studio' ? '#52525B' : '#2B2B30';

  // 5-star caster base
  addBox(out, xBase, st, -0.08, 10, 1, 1, () => '#27272A');
  addBox(out, xBase + 4 * st, st, -5 * st, 1, 1, 10, () => '#27272A');
  // Wheels
  addBox(out, xBase, 0, -0.08, 1, 1, 1, () => '#18181B');
  addBox(out, xBase + 9 * st, 0, -0.08, 1, 1, 1, () => '#18181B');
  addBox(out, xBase + 4 * st, 0, -5 * st, 1, 1, 1, () => '#18181B');
  addBox(out, xBase + 4 * st, 0, 4 * st, 1, 1, 1, () => '#18181B');
  // Hydraulic column
  addBox(out, xBase + 4 * st, 2 * st, -0.08, 2, 7, 2, () => '#3F3F46');
  // Seat cushion
  addBox(out, xBase - 1 * st, 9 * st, -5 * st, 10, 2, 10, () => seatColor);
  // Spine + contoured backrest behind worker (+x)
  addBox(out, xBase + 9 * st, 9 * st, -0.08, 1, 9, 2, () => '#18181B');
  addBox(out, xBase + 9 * st, 13 * st, -5 * st, 1, style === 'studio' ? 10 : 14, 10, (_ix, iy, iz) => {
    const top = style === 'studio' ? 9 : 13;
    if (iy === top && (iz === 0 || iz === 9)) return '';
    return iy % 2 === 0 ? backColor : seatColor;
  });
  if (style === 'leather') {
    // subtle brass trim on executive chair
    addBox(out, xBase + 9 * st, 15 * st, -4 * st, 1, 1, 8, () => '#6B4226');
  }
}

function addDeskFrame(
  out: StaticVoxel[],
  topColor: string,
  topAlt: string,
  edgeColor: string,
  legColor: string
) {
  const st = VOXEL_STEP;
  const x0 = -5.55;
  const yTop = 14 * st; // ~2.17
  // Tabletop (22 x 2 x 16)
  addBox(out, x0, yTop, -8 * st, 22, 2, 16, (ix, iy, iz) => {
    if (iy === 1) return (ix + iz) % 6 === 0 ? topAlt : topColor;
    return edgeColor;
  });
  // 4 legs
  for (const lx of [x0 + st, x0 + 19 * st]) {
    for (const lz of [-7 * st, 6 * st]) {
      addBox(out, lx, st, lz, 1, 13, 1, () => legColor);
      addBox(out, lx, 0, lz, 1, 1, 1, () => '#18181B');
    }
  }
  return yTop + 2 * st; // top surface y (~2.48)
}

function addPlant(out: StaticVoxel[], px: number, py: number, pz: number, tall = false) {
  const st = VOXEL_STEP;
  // White ceramic pot
  addBox(out, px, py, pz, 4, 4, 4, (_ix, iy) => (iy === 3 ? '#FFFFFF' : '#E5E7EB'));
  addBox(out, px + st, py + 3 * st, pz + st, 2, 1, 2, () => '#5C4033');
  // Foliage
  const h = tall ? 6 : 4;
  addBox(out, px - st, py + 4 * st, pz - st, 6, 3, 6, (ix, iy, iz) => {
    if ((ix === 0 || ix === 5) && (iz === 0 || iz === 5)) return '';
    return (ix + iy + iz) % 2 === 0 ? '#22C55E' : '#16A34A';
  });
  addBox(out, px, py + (4 + (tall ? 3 : 2)) * st, pz, 4, h - 2, 4, (ix, iy, iz) =>
    (ix + iy + iz) % 2 === 0 ? '#4ADE80' : '#22C55E'
  );
  addBox(out, px + st, py + (tall ? 9 : 7) * st, pz + st, 2, 1, 2, () => '#4ADE80');
}

export function buildDioramaVoxels(profile: VoxelJobProfile): StaticVoxel[] {
  const out: StaticVoxel[] = [];
  const st = VOXEL_STEP;

  switch (profile.archetype) {
    case 'dev-tech': {
      const y = addDeskFrame(out, '#E3B67A', '#E9C492', '#C58E4F', '#27272A');
      addPlant(out, -5.35, y, -4 * st, true);
      // Black articulated desk lamp
      addBox(out, -4.45, y, -6.5 * st, 3, 1, 3, () => '#18181B');
      addBox(out, -4.3, y + st, -5.5 * st, 1, 6, 1, () => '#27272A');
      addBox(out, -4.0, y + 6 * st, -5.5 * st, 1, 5, 1, () => '#27272A');
      addBox(out, -4.0, y + 10 * st, -6.5 * st, 3, 2, 3, () => '#18181B');
      addBox(out, -3.7, y + 9.4 * st, -5.5 * st, 2, 1, 2, () => '#FEF08A');
      // Silver aluminum laptop facing worker (+x)
      addBox(out, -3.75, y, -3.5 * st, 7, 1, 8, (ix, _iy, iz) =>
        ix >= 1 && ix <= 5 && iz >= 1 && iz <= 6 ? '#3F3F46' : '#D4D4D8'
      );
      addBox(out, -3.75, y + st, -3.5 * st, 1, 7, 8, (_ix, iy, iz) =>
        iy === 3 && iz === 3 ? '#FFFFFF' : '#E4E4E7'
      );
      addBox(out, -3.62, y + 2 * st, -2.5 * st, 1, 5, 6, (_ix, iy, iz) =>
        iy === 4 && iz >= 1 && iz <= 3 ? '#60A5FA' : iy === 2 && iz >= 2 && iz <= 4 ? '#34D399' : '#DBEAFE',
        st,
        0.72
      );
      // Red coffee mug
      addBox(out, -2.9, y, 4.5 * st, 2, 3, 2, (_ix, iy) => (iy === 2 ? '#EF4444' : '#DC2626'));
      // Stacked books
      addBox(out, -4.75, y, 3.5 * st, 5, 1, 4, (ix) => (ix === 0 ? '#1D4ED8' : '#3B82F6'));
      addBox(out, -4.65, y + st, 3.8 * st, 4, 1, 3, () => '#F4F4F5');
      addChair(out, 'ergonomic');
      break;
    }

    case 'comptable-finance': {
      const y = addDeskFrame(out, '#6B442A', '#7C5236', '#4E301D', '#1F2937');
      // Dual spreadsheet monitor facing worker (+x)
      addBox(out, -4.55, y, -4.5 * st, 3, 1, 9, () => '#18181B');
      addBox(out, -4.4, y + st, -0.5 * st, 1, 3, 2, () => '#27272A');
      addBox(out, -4.45, y + 4 * st, -6.5 * st, 1, 8, 13, () => '#18181B');
      // Illuminated spreadsheet + green/blue chart screen on +x face
      addBox(out, -4.28, y + 4.8 * st, -5.6 * st, 1, 6.2, 11, (_ix, iy, iz) => {
        const z = Math.round(iz);
        const yI = Math.round(iy);
        if (z === 2 && yI <= 3) return '#16A34A';
        if (z === 4 && yI <= 5) return '#2563EB';
        if (z === 6 && yI <= 4) return '#0EA5E9';
        if (z >= 8 && yI % 2 === 0) return '#CBD5E1';
        return '#F8FAFC';
      }, st, 0.72);
      // Chunky calculator
      addBox(out, -3.1, y, 2.5 * st, 4, 1, 3, (ix, _iy, iz) =>
        ix === 0 ? '#0F172A' : (ix + iz) % 2 === 0 ? '#64748B' : '#94A3B8'
      );
      // Tall stacked accounting binders (burgundy, beige, navy)
      addBox(out, -5.15, y, 3.0 * st, 6, 2, 4, () => '#7F1D1D');
      addBox(out, -5.05, y + 2 * st, 3.2 * st, 5, 2, 4, () => '#E7D8C1');
      addBox(out, -4.95, y + 4 * st, 3.4 * st, 5, 2, 4, () => '#1E3A8A');
      // White porcelain mug
      addBox(out, -3.0, y, -5.0 * st, 2, 3, 2, () => '#F8FAFC');
      addChair(out, 'leather');
      break;
    }

    case 'electricien-btp': {
      if (profile.propVariant === 'electrical-panel') {
        // Industrial steel frame stand resting on floor
        addBox(out, -4.95, 0, -5 * st, 2, 14, 10, () => '#475569');
        // Electrical cabinet body (steel gray)
        addBox(out, -5.05, 11 * st, -6 * st, 6, 15, 12, (ix, iy, iz) => {
          if (ix === 5 && iy >= 1 && iy <= 13 && iz >= 1 && iz <= 10) return '#1E293B'; // recessed interior
          return '#94A3B8';
        });
        // Colorful circuit breakers inside +x face
        addBox(out, -4.15, 13 * st, -4 * st, 1, 9, 8, (_ix, iy, iz) => {
          if (iy === 2 || iy === 5 || iy === 8) {
            if (iz === 1 || iz === 2) return '#EF4444';
            if (iz === 3 || iz === 4) return '#3B82F6';
            if (iz === 5 || iz === 6) return '#22C55E';
            return '#FACC15';
          }
          return '#334155';
        }, st, 0.85);
        // High-voltage yellow warning badge on open door
        addBox(out, -4.3, 26 * st, -2 * st, 2, 2, 4, () => '#FACC15');
        // Wiring conduits rising out of top
        addBox(out, -4.75, 26 * st, -4.5 * st, 1, 6, 1, () => '#3B82F6');
        addBox(out, -4.75, 26 * st, 3.0 * st, 1, 6, 1, () => '#EF4444');
        addBox(out, -4.75, 26 * st, 0.0, 1, 6, 1, () => '#EAB308');
        // Open cabinet side door swinging forward
        addBox(out, -4.05, 12 * st, -6.8 * st, 6, 13, 1, () => '#64748B');
        // Red steel toolbox on floor
        addBox(out, -4.05, 0, 5.5 * st, 6, 4, 4, (_ix, iy) => (iy === 3 ? '#18181B' : '#DC2626'));
        addBox(out, -3.7, 4 * st, 7 * st, 2, 1, 1, () => '#E4E4E7');
      } else {
        // Workshop workbench + tools + safety cone
        const y = addDeskFrame(out, '#B08968', '#C69F7D', '#7F5539', '#374151');
        // Red steel toolbox on bench
        addBox(out, -5.0, y, -5 * st, 7, 4, 5, (_ix, iy) => (iy === 3 ? '#991B1B' : '#DC2626'));
        addBox(out, -4.5, y + 4 * st, -3 * st, 3, 1, 1, () => '#CBD5E1');
        // Copper pipes & silver wrench
        addBox(out, -3.6, y, 2 * st, 7, 1, 1, () => '#EA580C');
        addBox(out, -3.6, y, 4 * st, 6, 1, 1, () => '#94A3B8');
        // Orange safety cone on floor
        addBox(out, -3.2, 0, 8 * st, 4, 1, 4, () => '#EA580C');
        addBox(out, -3.05, st, 8.2 * st, 3, 3, 3, (_ix, iy) => (iy === 1 ? '#F8FAFC' : '#F97316'));
        addBox(out, -2.9, 4 * st, 8.4 * st, 2, 3, 2, () => '#F97316');
      }
      break;
    }

    case 'sante-medical': {
      // Rolling white/teal medical cart
      addBox(out, -4.9, 0, -4.5 * st, 1, 1, 1, () => '#18181B');
      addBox(out, -3.3, 0, -4.5 * st, 1, 1, 1, () => '#18181B');
      addBox(out, -4.9, 0, 3.5 * st, 1, 1, 1, () => '#18181B');
      addBox(out, -3.3, 0, 3.5 * st, 1, 1, 1, () => '#18181B');
      addBox(out, -5.0, st, -5 * st, 12, 13, 10, (_ix, iy) =>
        iy === 12 || iy === 6 ? '#0D9488' : '#F8FAFC'
      );
      // ECG monitor pole + dark screen facing worker (+x)
      addBox(out, -4.3, 14 * st, -2.5 * st, 2, 5, 2, () => '#94A3B8');
      addBox(out, -4.6, 19 * st, -5.5 * st, 3, 9, 9, () => '#1E293B');
      // Bright green ECG heartbeat spike on +x face
      addBox(out, -4.08, 20 * st, -4.5 * st, 1, 7, 7, (_ix, iy, iz) => {
        const yI = Math.round(iy);
        const zI = Math.round(iz);
        if (yI === 3 && (zI === 0 || zI === 1 || zI === 5 || zI === 6)) return '#4ADE80';
        if (zI === 2 && yI === 5) return '#4ADE80';
        if (zI === 3 && yI === 1) return '#4ADE80';
        if (zI === 4 && yI === 6) return '#4ADE80';
        return '#064E3B';
      }, st, 0.78);
      // First-aid kit with crisp red cross
      addBox(out, -3.6, 14 * st, 2.0 * st, 4, 3, 4, () => '#FFFFFF');
      addBox(out, -2.95, 15 * st, 3.2 * st, 1, 1, 2, () => '#DC2626', st, 0.9);
      addBox(out, -2.95, 14.5 * st, 3.7 * st, 1, 2, 1, () => '#DC2626', st, 0.9);
      break;
    }

    case 'juridique': {
      const y = addDeskFrame(out, '#5B2C1B', '#6E3722', '#3F1D11', '#2B150D');
      // Classic green banker lamp
      addBox(out, -4.55, y, -5.5 * st, 3, 1, 3, () => '#B45309');
      addBox(out, -4.4, y + st, -4.5 * st, 1, 6, 1, () => '#D97706');
      addBox(out, -4.6, y + 6 * st, -6.0 * st, 4, 2, 5, () => '#15803D');
      // Tall stack of burgundy law books (Code Civil)
      addBox(out, -5.0, y, 1.5 * st, 6, 2, 5, () => '#7F1D1D');
      addBox(out, -4.9, y + 2 * st, 1.8 * st, 5, 2, 4, () => '#991B1B');
      addBox(out, -4.8, y + 4 * st, 2.0 * st, 5, 2, 4, () => '#7F1D1D');
      addBox(out, -4.8, y + 6 * st, 2.2 * st, 4, 1, 3, () => '#E5E7EB');
      // Brass balance scale
      addBox(out, -3.1, y, -2.5 * st, 3, 1, 3, () => '#B45309');
      addBox(out, -2.95, y + st, -1.5 * st, 1, 6, 1, () => '#D97706');
      addBox(out, -3.3, y + 6 * st, -3.5 * st, 1, 1, 5, () => '#F59E0B');
      addChair(out, 'leather');
      break;
    }

    case 'cuisine-resto': {
      // Stainless steel kitchen prep/stove counter
      addBox(out, -5.4, 0, -7 * st, 18, 14, 14, (_ix, iy) =>
        iy === 13 ? '#E2E8F0' : iy % 5 === 0 ? '#94A3B8' : '#CBD5E1'
      );
      const y = 14 * st;
      // Black burner grates
      addBox(out, -4.9, y, -4.5 * st, 5, 1, 5, () => '#18181B');
      // Copper/black frying pan
      addBox(out, -4.8, y + st, -4.5 * st, 5, 2, 5, () => '#1F2937');
      addBox(out, -4.0, y + 2 * st, 0.5 * st, 1, 1, 4, () => '#92400E');
      // Warm orange flame + white steam wisps
      addBox(out, -4.5, y + 3 * st, -3.5 * st, 3, 1, 3, (ix, _iy, iz) =>
        (ix + iz) % 2 === 0 ? '#F97316' : '#FACC15'
      );
      addBox(out, -4.3, y + 5 * st, -3.0 * st, 2, 2, 2, () => '#FFFFFF', st, 0.65);
      addBox(out, -4.0, y + 8 * st, -2.8 * st, 1, 2, 1, () => '#F1F5F9', st, 0.55);
      // Wooden cutting board + carrot + greens
      addBox(out, -3.9, y, 2.0 * st, 6, 1, 5, () => '#C89254');
      addBox(out, -3.6, y + st, 3.0 * st, 3, 1, 1, () => '#EA580C');
      addBox(out, -3.5, y + st, 4.5 * st, 2, 1, 2, () => '#16A34A');
      break;
    }

    case 'creatif-media': {
      const y = addDeskFrame(out, '#F1DEC4', '#F6E8D4', '#D4BA96', '#F8FAFC');
      // Wide color-calibrated design display
      addBox(out, -4.5, y, -3.0 * st, 2, 2, 6, () => '#CBD5E1');
      addBox(out, -4.45, y + 2 * st, -7.0 * st, 1, 10, 14, () => '#18181B');
      addBox(out, -4.28, y + 2.8 * st, -6.1 * st, 1, 8.2, 12, (_ix, iy, iz) => {
        if (iz < 4) return '#7C3AED';
        if (iy < 4) return '#F59E0B';
        if (iz > 8) return '#EC4899';
        return '#38BDF8';
      }, st, 0.76);
      // Drawing tablet
      addBox(out, -3.1, y, -2.5 * st, 5, 1, 6, () => '#27272A');
      addPlant(out, -5.2, y, 4.0 * st, false);
      addChair(out, 'studio');
      break;
    }

    case 'enseignement': {
      // Classic green chalkboard on wooden frame
      addBox(out, -5.0, 0, -6.5 * st, 1, 28, 1, () => '#78350F');
      addBox(out, -5.0, 0, 6.5 * st, 1, 28, 1, () => '#78350F');
      addBox(out, -5.0, 9 * st, -6.5 * st, 2, 18, 14, (_ix, iy, iz) => {
        if (iy === 0 || iy === 17 || iz === 0 || iz === 13) return '#92400E';
        if ((iy === 13 && iz >= 2 && iz <= 9) || (iy === 9 && iz >= 2 && iz <= 6)) return '#F8FAFC';
        if (iy === 5 && iz >= 3 && iz <= 10 && iz % 2 === 0) return '#FEF08A';
        return '#14532D';
      });
      // Teacher desk podium + red apple
      addBox(out, -3.85, 0, -3.5 * st, 7, 12, 7, () => '#B45309');
      addBox(out, -3.6, 12 * st, -1.5 * st, 3, 2, 3, () => '#E5E7EB');
      addBox(out, -3.4, 14 * st, 0.5 * st, 2, 2, 2, () => '#DC2626');
      addBox(out, -3.3, 16 * st, 0.7 * st, 1, 1, 1, () => '#16A34A', st, 0.65);
      break;
    }

    case 'transport-logistique': {
      // Wooden shipping pallet
      addBox(out, -5.4, 0, -6 * st, 16, 2, 12, (_ix, iy, iz) =>
        iy === 0 && iz % 3 === 1 ? '' : '#B08968'
      );
      // Stacked kraft cardboard parcels with tape & white labels
      addBox(out, -5.2, 2 * st, -5.5 * st, 8, 8, 8, (_ix, iy, iz) => {
        if (iz === 3 || iz === 4) return '#92400E';
        if (iy === 5 && iz === 6) return '#F8FAFC';
        return '#D4A373';
      });
      addBox(out, -4.9, 10 * st, -4.5 * st, 6, 6, 6, (_ix, _iy, iz) =>
        iz === 2 ? '#92400E' : '#E0B589'
      );
      addBox(out, -3.9, 2 * st, 2.5 * st, 6, 6, 5, (_ix, _iy, iz) =>
        iz === 2 ? '#92400E' : '#C89254'
      );
      // Orange safety cone
      addBox(out, -3.0, 0, 7.5 * st, 4, 1, 4, () => '#EA580C');
      addBox(out, -2.85, st, 7.7 * st, 3, 4, 3, (_ix, iy) => (iy === 2 ? '#F8FAFC' : '#F97316'));
      break;
    }

    case 'industrie-energie': {
      // Heavy industrial steel control console with hazard stripes
      addBox(out, -5.2, 0, -6.5 * st, 13, 15, 13, (_ix, iy, iz) => {
        if (iy <= 1) return (ixHash(iy, iz) ? '#FACC15' : '#18181B');
        return '#475569';
      });
      // Glowing status LEDs & analog dial gauges on +x face
      addBox(out, -3.15, 10 * st, -5.0 * st, 1, 7, 10, (_ix, iy, iz) => {
        if (iy === 5 && iz === 1) return '#22C55E';
        if (iy === 5 && iz === 3) return '#FACC15';
        if (iy === 5 && iz === 5) return '#EF4444';
        if (iy >= 1 && iy <= 3 && iz >= 2 && iz <= 7) return '#E2E8F0';
        return '#1E293B';
      }, st, 0.85);
      // Steel pressure pipe rising behind
      addBox(out, -5.0, 15 * st, -4.5 * st, 2, 11, 2, () => '#64748B');
      addBox(out, -5.0, 22 * st, -4.5 * st, 4, 2, 2, () => '#EA580C');
      break;
    }

    case 'agriculture-env': {
      // Grassy miniature soil patch
      addBox(out, -5.4, 0, -6 * st, 15, 2, 12, (_ix, iy, iz) =>
        iy === 1 ? ((ixHash(iy, iz) ? '#22C55E' : '#16A34A')) : '#78350F'
      );
      // Wooden harvest crate filled with colorful produce
      addBox(out, -4.8, 2 * st, -2.5 * st, 9, 6, 8, (_ix, iy) =>
        iy === 5 ? '#D4A373' : '#92400E'
      );
      addBox(out, -4.5, 7 * st, -1.8 * st, 6, 2, 6, (ix, _iy, iz) =>
        (ix + iz) % 3 === 0 ? '#EA580C' : (ix + iz) % 3 === 1 ? '#DC2626' : '#22C55E'
      );
      // Sapling shrub
      addBox(out, -4.6, 2 * st, -5.5 * st, 2, 8, 2, () => '#78350F');
      addBox(out, -5.2, 9 * st, -6.5 * st, 6, 5, 6, (ix, iy, iz) =>
        (ix + iy + iz) % 2 === 0 ? '#22C55E' : '#15803D'
      );
      // Metal watering can
      addBox(out, -3.5, 2 * st, 5.0 * st, 3, 4, 3, () => '#64748B');
      break;
    }

    case 'commerce-services':
    default: {
      const y = addDeskFrame(out, '#E6D8C3', '#EFE3D1', '#C8B89F', '#27272A');
      // Presentation board showing ascending emerald bar chart
      addBox(out, -4.9, y, -5.5 * st, 2, 11, 11, (_ix, iy, iz) => {
        if (iz === 2 && iy <= 3) return '#10B981';
        if (iz === 5 && iy <= 6) return '#059669';
        if (iz === 8 && iy <= 9) return '#2563EB';
        return '#F8FAFC';
      });
      addPlant(out, -3.2, y, 4.0 * st, false);
      addChair(out, 'ergonomic');
      break;
    }
  }

  return out;
}

function ixHash(a: number, b: number): boolean {
  return ((a * 31 + b * 17) & 1) === 0;
}

export function buildWorkerVoxels(profile: VoxelJobProfile): BodyVoxel[] {
  const st = VOXEL_STEP;
  const { outfit, appearance, pose, headgear } = profile;
  const seed = profile.archetype.length * 37 + profile.propVariant.length * 13;

  const raw: Array<{
    x: number;
    y: number;
    z: number;
    color: string;
    part: BodyVoxel['part'];
    frontProtect?: boolean;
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
    cullInterior = true,
    frontProtect = false
  ) => {
    for (let ix = 0; ix < nx; ix++) {
      for (let iy = 0; iy < ny; iy++) {
        for (let iz = 0; iz < nz; iz++) {
          if (
            cullInterior &&
            nx >= 4 &&
            ny >= 4 &&
            nz >= 4 &&
            ix > 0 &&
            ix < nx - 1 &&
            iy > 0 &&
            iy < ny - 1 &&
            iz > 0 &&
            iz < nz - 1
          ) {
            continue;
          }
          const c = colorFn(ix, iy, iz);
          if (!c) continue;
          raw.push({
            x: x0 + ix * st,
            y: y0 + iy * st,
            z: z0 + iz * st,
            color: c,
            part,
            frontProtect,
          });
        }
      }
    }
  };

  // Shift seated vs standing slightly so worker faces workstation on LEFT (-x)
  const baseX = pose === 'seated' ? -1.45 : -2.15;
  const hipY = pose === 'seated' ? 11 * st : 12 * st;

  if (pose === 'seated') {
    // Sneakers / dress shoes on floor
    for (const zOff of [-4 * st, 1.5 * st]) {
      addGrid(baseX - 6 * st, 0, zOff, 5, 2, 3, 'shoe', (ix, iy) => {
        if (iy === 0) return outfit.shoes;
        if (ix === 4) return outfit.shoeAccent;
        return outfit.shoes;
      });
      // Vertical lower legs
      addGrid(baseX - 4 * st, 2 * st, zOff, 3, 9, 3, 'leg', (_ix, iy) =>
        iy % 2 === 0 ? outfit.pants : outfit.pantsDark
      );
      // Horizontal thighs to chair seat
      addGrid(baseX - 4 * st, hipY, zOff, 9, 3, 3, 'leg', (ix) =>
        ix % 2 === 0 ? outfit.pants : outfit.pantsDark
      );
    }
  } else {
    // Standing boots / shoes planted firmly on y = 0
    for (const zOff of [-3.8 * st, 1.2 * st]) {
      addGrid(baseX - 3 * st, 0, zOff, 6, 2, 3, 'shoe', (_ix, iy) =>
        iy === 0 ? outfit.shoeAccent : outfit.shoes
      );
      // Full standing legs
      addGrid(baseX - 1.5 * st, 2 * st, zOff, 4, 11, 3, 'leg', (_ix, iy) =>
        iy % 2 === 0 ? outfit.pants : outfit.pantsDark
      );
    }
  }

  const torsoX = baseX + (pose === 'seated' ? 1 * st : -2 * st);
  const torsoY = hipY + (pose === 'seated' ? 2 * st : 1 * st);
  const torsoH = 12;

  // Torso with rich job-specific outfit details
  addGrid(torsoX, torsoY, -4.5 * st, 6, torsoH, 9, 'torso', (ix, iy, iz) => {
    if (iy === torsoH - 1 && (iz === 0 || iz === 8)) return '';
    // Tool belt at waist
    if (outfit.hasToolBelt && iy === 1) {
      if (ix === 0 && (iz === 1 || iz === 7)) return '#D97706';
      return '#5C3A21';
    }
    // White apron front
    if (outfit.hasApron && ix === 0 && iy <= 8 && iz >= 1 && iz <= 7) {
      return '#1F2937';
    }
    // Chef neckerchief
    if (outfit.hasApron && iy === torsoH - 2 && ix === 0 && iz >= 2 && iz <= 6) {
      return outfit.accent;
    }
    // White chef jacket double buttons
    if (outfit.hasApron && ix === 0 && (iz === 3 || iz === 5) && iy % 3 === 1 && iy >= 8) {
      return '#18181B';
    }
    // Hi-vis safety vest with silver reflective bands
    if (outfit.hasVest) {
      if (iy === 3 || iy === 7) return '#E2E8F0';
      if (iy >= 2 && iy <= 10 && !(ix === 0 && iz === 4 && iy >= 8)) {
        return outfit.accent;
      }
    }
    // White lab coat over teal scrubs
    if (outfit.hasLabCoat) {
      if (ix === 0 && iz >= 3 && iz <= 5 && iy >= 5) return outfit.top; // teal scrub V
      return '#F8FAFC';
    }
    // Lawyer robe white jabot
    if (outfit.hasRobeJabot && ix === 0 && iz >= 3 && iz <= 5 && iy >= 7) {
      return '#F8FAFC';
    }
    // White shirt V + colored tie
    if (outfit.hasTie && ix === 0 && iy >= 6) {
      if (iz === 4) return outfit.accent;
      if (iz === 3 || iz === 5) return '#F8FAFC';
    }
    // Flannel subtle plaid
    if (outfit.hasFlannel && (iy % 3 === 0 || iz % 3 === 0)) {
      return outfit.topDark;
    }
    if ((ix + iy + iz) % 4 === 0) return outfit.topDark;
    if ((ix + iy) % 5 === 0) return outfit.topLight;
    return outfit.top;
  });

  // Stethoscope dark loop around neck for medical jobs
  if (outfit.hasStethoscope) {
    addGrid(torsoX - 0.5 * st, torsoY + 6 * st, -2.5 * st, 1, 5, 1, 'torso', () => '#18181B', false, true);
    addGrid(torsoX - 0.5 * st, torsoY + 6 * st, 1.5 * st, 1, 5, 1, 'torso', () => '#18181B', false, true);
    addGrid(torsoX - 0.7 * st, torsoY + 5 * st, -2.5 * st, 1, 1, 1, 'torso', () => '#CBD5E1', false, true);
  }

  // Arms reaching forward/left toward workstation
  const armBaseY = torsoY + 7 * st;
  const reachX = pose === 'seated' ? torsoX - 11 * st : torsoX - 9 * st;
  for (const zSide of [-6.0 * st, 4.5 * st]) {
    addGrid(torsoX - 4 * st, armBaseY, zSide, 5, 2, 2, 'arm', (ix) =>
      outfit.hasLabCoat ? '#F8FAFC' : ix === 0 ? outfit.topLight : outfit.top
    );
    addGrid(reachX, armBaseY - 2 * st, zSide + (zSide < 0 ? st : -st), 7, 2, 2, 'arm', (ix) =>
      ix <= 1 ? appearance.skin : outfit.hasLabCoat ? '#E2E8F0' : outfit.topDark
    );
    // Hand reaching equipment/laptop
    addGrid(reachX - 2 * st, armBaseY - 2 * st, zSide + (zSide < 0 ? st : -st), 2, 2, 2, 'arm', () => appearance.skin, false, true);
  }

  // Neck
  const neckY = torsoY + torsoH * st;
  addGrid(torsoX + 1 * st, neckY, -1.5 * st, 3, 2, 3, 'head', () => appearance.skinShade, false);

  // Sculpted SOLID head facing LEFT (-x) so eroding back never shows a hollow shell
  const headX = torsoX - 2 * st;
  const headY = neckY + 2 * st;
  addGrid(headX, headY, -4 * st, 8, 8, 8, 'head', (ix, iy, iz) => {
    if (iy === 0 && (iz === 0 || iz === 7)) return '';
    if (ix === 4 && iy === 3 && (iz === 0 || iz === 7)) return appearance.skinShade;
    return iy === 0 ? appearance.skinShade : appearance.skin;
  }, false, false);

  // Cute voxel nose sticking out on front-left (-x)
  addGrid(headX - st, headY + 3 * st, -0.5 * st, 1, 1, 1, 'head', () => appearance.skinShade, false, true);

  // Expressive eyes & eyebrows on -x face
  addGrid(headX - 0.5 * st, headY + 4 * st, -2.5 * st, 1, 1, 1, 'eye', () => '#18181B', false, true);
  addGrid(headX - 0.5 * st, headY + 4 * st, 1.5 * st, 1, 1, 1, 'eye', () => '#18181B', false, true);
  addGrid(headX - 0.5 * st, headY + 5.5 * st, -3.0 * st, 1, 1, 2, 'eye', () => appearance.hair, false, true);
  addGrid(headX - 0.5 * st, headY + 5.5 * st, 1.2 * st, 1, 1, 2, 'eye', () => appearance.hair, false, true);

  // Sleek dark-framed glasses hugging the face
  if (appearance.hasGlasses) {
    addGrid(headX - 0.6 * st, headY + 4.1 * st, -3.3 * st, 1, 1, 7, 'glasses', () => '#18181B', false, true);
  }

  // Hair volume (varies by job hash)
  const hairTopY = headY + 8 * st;
  if (headgear !== 'hardhat-yellow' && headgear !== 'hardhat-white' && headgear !== 'chef-toque' && headgear !== 'straw-hat') {
    addGrid(headX - 0.5 * st, hairTopY, -4.2 * st, 9, 2, 8, 'hair', (ix, iy, iz) => {
      if ((ix === 0 || ix === 8) && (iz === 0 || iz === 7)) return '';
      return (ix + iy + iz) % 2 === 0 ? appearance.hair : appearance.hairLight;
    });
    if (appearance.hairStyle === 'quiff' || appearance.hairStyle === 'wavy') {
      addGrid(headX + st, hairTopY + 2 * st, -3 * st, 6, 1, 6, 'hair', (ix, _iy, iz) =>
        (ix + iz) % 2 === 0 ? appearance.hairLight : appearance.hair
      );
    }
    if (appearance.hairStyle === 'bun') {
      addGrid(headX + 8 * st, headY + 4 * st, -1.5 * st, 2, 3, 3, 'hair', () => appearance.hair);
    }
  }
  // Back hair & sideburns
  addGrid(headX + 7 * st, headY + 2 * st, -4 * st, 1, 6, 8, 'hair', () => appearance.hair);
  addGrid(headX + 4 * st, headY + 4 * st, -4.4 * st, 2, 3, 1, 'hair', () => appearance.hair);
  addGrid(headX + 4 * st, headY + 4 * st, 3.8 * st, 2, 3, 1, 'hair', () => appearance.hair);

  // Archetype headgear
  if (headgear === 'hardhat-yellow' || headgear === 'hardhat-white') {
    const hatCol = headgear === 'hardhat-yellow' ? '#FACC15' : '#F8FAFC';
    const hatTop = headgear === 'hardhat-yellow' ? '#FDE047' : '#FFFFFF';
    const hatRim = headgear === 'hardhat-yellow' ? '#EAB308' : '#CBD5E1';
    // Wide brim extending slightly forward (-x)
    addGrid(headX - 2.2 * st, headY + 7.2 * st, -4.5 * st, 11, 1, 9, 'hat', () => hatRim);
    // Dome + center ridge
    addGrid(headX - 0.5 * st, headY + 8.2 * st, -4 * st, 9, 3, 8, 'hat', (ix, iy, iz) => {
      if (iy === 2 && (ix === 0 || ix === 8 || iz === 0 || iz === 7)) return '';
      return iy === 2 ? hatTop : hatCol;
    });
    addGrid(headX + st, headY + 11 * st, -1 * st, 6, 1, 2, 'hat', () => hatTop);
  } else if (headgear === 'chef-toque') {
    addGrid(headX - 0.5 * st, headY + 7.5 * st, -4 * st, 9, 2, 8, 'hat', () => '#E2E8F0');
    addGrid(headX - 1 * st, headY + 9.5 * st, -4.5 * st, 10, 5, 9, 'hat', (ix, iy, iz) =>
      iy === 4 && (ix === 0 || ix === 9) && (iz === 0 || iz === 8) ? '' : '#FFFFFF'
    );
  } else if (headgear === 'cap') {
    addGrid(headX - 3 * st, headY + 7.2 * st, -3.5 * st, 5, 1, 7, 'hat', () => '#1E3A8A');
    addGrid(headX - 0.5 * st, headY + 7.8 * st, -4 * st, 9, 3, 8, 'hat', () => '#1D4ED8');
  } else if (headgear === 'straw-hat') {
    addGrid(headX - 2.8 * st, headY + 7.2 * st, -5.5 * st, 13, 1, 11, 'hat', () => '#EAB308');
    addGrid(headX, headY + 8.2 * st, -3.5 * st, 8, 3, 7, 'hat', (_ix, iy) => (iy === 0 ? '#DC2626' : '#FACC15'));
  } else if (headgear === 'headphones') {
    addGrid(headX + 3.5 * st, headY + 2.5 * st, -5.0 * st, 3, 3, 1, 'hat', () => '#18181B', false, true);
    addGrid(headX + 3.5 * st, headY + 2.5 * st, 4.2 * st, 3, 3, 1, 'hat', () => '#18181B', false, true);
    addGrid(headX + 4 * st, headY + 10 * st, -4.5 * st, 2, 1, 9, 'hat', () => '#27272A', false);
  }

  // Right-to-left organic peel threshold (matching reference video!)
  // Highest x (back/right facing the giant %) peels FIRST; lowest x (front face & hands) peels LAST.
  let minX = Infinity;
  let maxX = -Infinity;
  for (const v of raw) {
    if (v.x < minX) minX = v.x;
    if (v.x > maxX) maxX = v.x;
  }
  const spanX = Math.max(0.5, maxX - minX);

  const ranked = raw.map((v, i) => {
    const xNormRightToLeft = (maxX - v.x) / spanX; // 0 = rightmost/back, 1 = leftmost/front
    // Organic ragged tooth noise across Y/Z
    const wave =
      Math.sin(v.y * 2.9 + seed * 0.2) * 0.06 +
      Math.cos(v.z * 3.1 + seed * 0.13) * 0.05 +
      (hashSeed(i * 19 + seed) - 0.5) * 0.16;
    const protectBoost = v.frontProtect ? 0.36 : 0;
    return {
      idx: i,
      prio: xNormRightToLeft * 0.84 + wave + protectBoost,
    };
  });

  ranked.sort((a, b) => a.prio - b.prio);
  const thresholdMap = new Map<number, number>();
  const denom = Math.max(1, ranked.length - 1);
  ranked.forEach((item, rank) => {
    thresholdMap.set(item.idx, (rank / denom) * 99.2);
  });

  return raw.map((v, i) => {
    const h1 = hashSeed(i * 23 + seed);
    const h2 = hashSeed(i * 41 + seed);
    const h3 = hashSeed(i * 67 + seed);
    return {
      hx: v.x,
      hy: v.y,
      hz: v.z,
      s: st * 0.985,
      color: v.color,
      threshold: thresholdMap.get(i) ?? 50,
      vx: 2.8 + h1 * 3.2,
      vy: 0.25 + (h2 - 0.35) * 1.9,
      vz: (h3 - 0.45) * 1.9,
      spinX: (h1 - 0.5) * 7.5,
      spinY: (h2 - 0.5) * 8.0,
      spinZ: (h3 - 0.5) * 7.5,
      phase: h1 * Math.PI * 2,
      isEdgeKeeper: i % 19 === 0,
      part: v.part,
    };
  });
}

const CHARCOAL_SHADES = ['#222129', '#2A2934', '#1B1A22', '#2E2D38'];

export function buildPercentVoxels(
  pct: number,
  sampleColors: string[]
): { digitVoxels: PercentVoxel[]; dustVoxels: DustVoxel[] } {
  const clamped = Math.max(0, Math.min(100, Math.round(pct)));
  const label = `${clamped}%`;

  const canvas = document.createElement('canvas');
  canvas.width = 160;
  canvas.height = 80;
  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return { digitVoxels: [], dustVoxels: [] };
  }

  ctx.clearRect(0, 0, canvas.width, canvas.height);
  ctx.fillStyle = '#000000';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.font = '900 56px "Arial Black", "Plus Jakarta Sans", "Inter", system-ui, sans-serif';
  ctx.fillText(label, canvas.width / 2, canvas.height / 2 + 2);

  const img = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
  const lit: Array<{ px: number; py: number }> = [];
  let minPx = canvas.width;
  let maxPx = 0;
  let minPy = canvas.height;
  let maxPy = 0;

  // Sample grid cleanly for crisp monumental voxel typography
  const sampleStep = 2;
  for (let py = 0; py < canvas.height; py += sampleStep) {
    for (let px = 0; px < canvas.width; px += sampleStep) {
      const alpha = img[(py * canvas.width + px) * 4 + 3];
      if (alpha > 110) {
        lit.push({ px, py });
        if (px < minPx) minPx = px;
        if (px > maxPx) maxPx = px;
        if (py < minPy) minPy = py;
        if (py > maxPy) maxPy = py;
      }
    }
  }

  if (lit.length === 0) {
    return { digitVoxels: [], dustVoxels: [] };
  }

  const rawW = Math.max(1, maxPx - minPx);
  const rawH = Math.max(1, maxPy - minPy);
  const targetHeight = 3.95;
  const vStep = targetHeight / (rawH / sampleStep);

  // Position monumental, chunky XX% cleanly on the right side of the unified stage
  const startX = 0.7;
  const maxWidth = 7.2;
  const wideW = (rawW / sampleStep) * vStep * 1.12;
  const xStep = wideW > maxWidth ? maxWidth / (rawW / sampleStep) : vStep * 1.12;
  const actualScale = Math.max(vStep, xStep) * 0.99;
  const baseY = 0.08 + actualScale * 0.5;

  const digitVoxels: PercentVoxel[] = [];
  const zLayers = [-0.22, 0.0, 0.22];
  const palette = sampleColors.length > 0 ? sampleColors : ['#2563EB', '#F2C096', '#334155'];

  // Skip every other inner pixel on very wide 3-digit numbers (100%) to stay fast
  const stride = label.length >= 4 ? 2 : 1;

  for (let i = 0; i < lit.length; i += stride) {
    const p = lit[i];
    const normX = (p.px - minPx) / rawW; // 0..1 left to right
    const normY = (maxPy - p.py) / rawH; // 0 = bottom, 1 = top
    const tx = startX + ((p.px - minPx) / sampleStep) * xStep;
    const ty = baseY + normY * targetHeight;

    for (let li = 0; li < zLayers.length; li++) {
      // Slightly lighten front/top voxel layer for crisp beveled feel
      const tz = zLayers[li];
      const seed = i * 31 + li * 97 + clamped * 13;
      const h1 = hashSeed(seed);
      const h2 = hashSeed(seed + 17);
      const h3 = hashSeed(seed + 43);

      const targetColor =
        normY > 0.92 && li === 2
          ? '#32313D'
          : CHARCOAL_SHADES[(i + li) % CHARCOAL_SHADES.length];

      // Launch from the dissolving worker's back/right cloud zone
      const ox = -1.6 + h1 * 1.3;
      const oy = 1.2 + h2 * 3.1;
      const oz = -0.6 + h3 * 1.2;

      // Keep swirling Bezier peak tightly inside camera headroom
      const c1x = ox + 1.1 + h2 * 1.8;
      const c1y = Math.min(5.2, oy + 0.7 + h3 * 1.4);
      const c1z = (h1 - 0.5) * 2.4;

      const c2x = tx - 0.8 + (h3 - 0.5) * 1.5;
      const c2y = Math.min(5.4, ty + 0.45 + h1 * 1.0);
      const c2z = (h2 - 0.5) * 1.9;

      const startColor = h1 > 0.35 ? palette[i % palette.length] : '#1E293B';

      // Left-to-right sweep order with organic edge feathering
      const order = Math.max(0, Math.min(1, normX * 0.82 + (1 - normY) * 0.08 + (h2 - 0.5) * 0.14));

      digitVoxels.push({
        tx,
        ty,
        tz,
        s: actualScale * (stride === 2 ? 1.3 : 1.03),
        targetColor,
        startColor,
        order,
        ox,
        oy,
        oz,
        c1x,
        c1y,
        c1z,
        c2x,
        c2y,
        c2z,
        spinX: (h1 - 0.5) * 9,
        spinY: (h2 - 0.5) * 9,
        spinZ: (h3 - 0.5) * 9,
        phase: h1 * Math.PI * 2,
      });
    }
  }

  // Scattered dark dust cubes resting on the floor along the base of XX%
  const dustCount = 115;
  const endX = startX + Math.min(maxWidth, wideW);
  const dustVoxels: DustVoxel[] = Array.from({ length: dustCount }, (_, i) => {
    const h1 = hashSeed(i * 29 + clamped * 7);
    const h2 = hashSeed(i * 53 + clamped * 11);
    const h3 = hashSeed(i * 71 + clamped * 19);
    const s = 0.085 + h2 * 0.06;
    return {
      tx: startX - 0.25 + h1 * (endX - startX + 0.7),
      ty: s * 0.5,
      tz: -0.7 + h3 * 1.9,
      s,
      color: CHARCOAL_SHADES[i % CHARCOAL_SHADES.length],
      dropHeight: 1.8 + h2 * 3.2,
      order: 0.45 + h1 * 0.52,
      spin: (h3 - 0.5) * 8,
    };
  });

  return { digitVoxels, dustVoxels };
}
