import React, { useMemo, useState } from 'react';
import type { JobEntry } from '../types/job';
import { getRegionalBmoForJob, type RegionalBmoDatum } from '../data/bmo-regions-2026';
import '../styles/france-bmo-map.css';

export interface FranceBmoMapProps {
  job: JobEntry;
}

type MapMetric = 'projects' | 'difficulty';

type TensionLevel = 'forte' | 'moderee' | 'fluide';

function getTensionMeta(diffPct: number): { level: TensionLevel; label: string } {
  if (diffPct >= 60) return { level: 'forte', label: 'Tension forte' };
  if (diffPct >= 40) return { level: 'moderee', label: 'Modérée' };
  return { level: 'fluide', label: 'Fluide' };
}

function formatNumber(n: number): string {
  return n.toLocaleString('fr-FR');
}

// ============================================================================
// Shared-vertex topological map of the 13 metropolitan French regions
// Real [lon, lat] coordinates projected to a balanced 580 × 520 SVG viewBox.
// Sharing exact vertex strings guarantees zero gaps and zero overlaps.
// ============================================================================

type LonLat = readonly [number, number];

function proj([lon, lat]: LonLat): string {
  const x = ((lon + 5.25) * 37.2 + 12).toFixed(1);
  const y = ((51.35 - lat) * 47.6 + 14).toFixed(1);
  return `${x},${y}`;
}

function ringToPath(pts: ReadonlyArray<LonLat>): string {
  return pts.map((p, i) => `${i === 0 ? 'M' : 'L'}${proj(p)}`).join(' ') + ' Z';
}

// Named vertices (coastal points + inter-regional tripoints)
const V = {
  // Channel / North Sea coast (west -> east)
  BRE_TIP: [-4.77, 48.38] as LonLat,
  BRE_NW: [-4.15, 48.68] as LonLat,
  BRE_STBRIEUC: [-2.75, 48.65] as LonLat,
  BRE_STMALO: [-2.02, 48.65] as LonLat,
  // Tripoint / coastal junction Bretagne - Normandie
  C_BRE_NOR: [-1.52, 48.64] as LonLat,
  NOR_COTENTIN_W: [-1.92, 49.68] as LonLat,
  NOR_CHERBOURG: [-1.25, 49.67] as LonLat,
  NOR_CAEN: [-0.25, 49.30] as LonLat,
  NOR_LEHAVRE: [0.12, 49.55] as LonLat,
  NOR_DIEPPE: [1.08, 49.93] as LonLat,
  C_NOR_HDF: [1.38, 50.07] as LonLat,
  HDF_BAIE: [1.60, 50.35] as LonLat,
  HDF_BOULOGNE: [1.58, 50.73] as LonLat,
  HDF_CALAIS: [1.85, 50.96] as LonLat,
  HDF_DUNKERQUE: [2.52, 51.09] as LonLat,

  // Belgium / Luxembourg / Germany border (north -> east)
  HDF_LILLE: [3.20, 50.76] as LonLat,
  HDF_MAUBEUGE: [4.15, 50.28] as LonLat,
  B_HDF_GES: [4.16, 49.96] as LonLat,
  GES_ARDENNES: [4.80, 50.15] as LonLat,
  GES_LONGWY: [5.80, 49.55] as LonLat,
  GES_METZ: [6.50, 49.18] as LonLat,
  GES_LAUTER: [8.18, 49.02] as LonLat,
  GES_STRAS: [7.78, 48.58] as LonLat,
  GES_MULHOUSE: [7.55, 47.62] as LonLat,
  B_GES_BFC: [7.14, 47.50] as LonLat,

  // Switzerland / Italy border (east -> south)
  BFC_DOUBS: [6.98, 47.20] as LonLat,
  BFC_PONTARLIER: [6.40, 46.75] as LonLat,
  B_BFC_ARA: [6.10, 46.30] as LonLat,
  ARA_GENEVA: [6.80, 46.40] as LonLat,
  ARA_MONTBLANC: [6.92, 45.92] as LonLat,
  ARA_SAVOIE: [7.10, 45.28] as LonLat,
  B_ARA_PAC: [6.82, 44.82] as LonLat,
  PAC_MERCANTOUR: [7.15, 44.18] as LonLat,
  PAC_MENTON: [7.52, 43.78] as LonLat,

  // Mediterranean coast (east -> west)
  PAC_NICE: [7.20, 43.65] as LonLat,
  PAC_STTROPEZ: [6.65, 43.25] as LonLat,
  PAC_TOULON: [5.93, 43.08] as LonLat,
  PAC_MARSEILLE: [5.35, 43.28] as LonLat,
  C_PAC_OCC: [4.25, 43.47] as LonLat,
  OCC_MONTPELLIER: [3.85, 43.55] as LonLat,
  OCC_NARBONNE: [3.05, 43.10] as LonLat,
  OCC_PERPIGNAN: [3.16, 42.44] as LonLat,

  // Spain / Pyrenees border (east -> west)
  OCC_ANDORRA: [1.75, 42.50] as LonLat,
  OCC_GAVARNIE: [0.00, 42.68] as LonLat,
  B_OCC_NAQ: [-0.42, 42.84] as LonLat,
  NAQ_PYR_W: [-1.32, 43.05] as LonLat,
  NAQ_HENDAYE: [-1.78, 43.36] as LonLat,

  // Atlantic coast (south -> north)
  NAQ_ARCACHON: [-1.25, 44.55] as LonLat,
  NAQ_GIRONDE: [-1.12, 45.55] as LonLat,
  NAQ_LAROCHELLE: [-1.22, 46.16] as LonLat,
  C_NAQ_PDL: [-1.20, 46.30] as LonLat,
  PDL_SABLES: [-1.85, 46.50] as LonLat,
  PDL_NOIRMOUTIER: [-2.25, 47.00] as LonLat,
  PDL_NAZAIRE: [-2.22, 47.28] as LonLat,
  C_PDL_BRE: [-2.42, 47.48] as LonLat,
  BRE_VANNES: [-2.95, 47.55] as LonLat,
  BRE_QUIMPER: [-4.40, 47.82] as LonLat,

  // Internal tripoints (exact regional junctions)
  T_BRE_NOR_PDL: [-1.10, 48.46] as LonLat,
  T_NOR_PDL_CVL: [0.80, 48.28] as LonLat,
  T_NOR_CVL_IDF: [1.56, 48.72] as LonLat,
  T_NOR_HDF_IDF: [1.72, 49.28] as LonLat,
  T_HDF_IDF_GES: [3.10, 49.14] as LonLat,
  T_IDF_GES_BFC: [3.55, 48.38] as LonLat,
  T_IDF_CVL_BFC: [2.85, 48.16] as LonLat,
  T_GES_BFC_MID: [4.65, 47.95] as LonLat, // bend along Grand Est / BFC
  T_CVL_PDL_NAQ: [0.05, 47.14] as LonLat,
  T_CVL_NAQ_ARA: [2.15, 46.38] as LonLat,
  T_CVL_BFC_ARA: [3.08, 46.84] as LonLat,
  T_BFC_ARA_MID: [4.25, 46.16] as LonLat, // bend along BFC / ARA
  T_NAQ_ARA_OCC: [2.42, 44.92] as LonLat,
  T_ARA_OCC_PAC: [4.68, 44.30] as LonLat,

  // Extra internal curve points for natural-looking borders
  M_HDF_IDF: [2.35, 49.20] as LonLat,
  M_HDF_GES: [4.08, 49.45] as LonLat,
  M_IDF_GES: [3.42, 48.76] as LonLat,
  M_CVL_NAQ: [1.05, 46.66] as LonLat,
  M_NAQ_OCC_1: [1.45, 44.82] as LonLat,
  M_NAQ_OCC_2: [0.55, 44.20] as LonLat,
  M_NAQ_OCC_3: [-0.22, 43.60] as LonLat,
  M_ARA_OCC: [3.75, 44.78] as LonLat,
  M_ARA_PAC: [5.68, 44.36] as LonLat,
  M_OCC_PAC: [4.60, 43.88] as LonLat,
};

const REGION_PATHS: Record<string, string> = {
  // 32 Hauts-de-France
  '32': ringToPath([
    V.C_NOR_HDF,
    V.HDF_BAIE,
    V.HDF_BOULOGNE,
    V.HDF_CALAIS,
    V.HDF_DUNKERQUE,
    V.HDF_LILLE,
    V.HDF_MAUBEUGE,
    V.B_HDF_GES,
    V.M_HDF_GES,
    V.T_HDF_IDF_GES,
    V.M_HDF_IDF,
    V.T_NOR_HDF_IDF,
  ]),
  // 28 Normandie
  '28': ringToPath([
    V.C_BRE_NOR,
    V.NOR_COTENTIN_W,
    V.NOR_CHERBOURG,
    V.NOR_CAEN,
    V.NOR_LEHAVRE,
    V.NOR_DIEPPE,
    V.C_NOR_HDF,
    V.T_NOR_HDF_IDF,
    V.T_NOR_CVL_IDF,
    V.T_NOR_PDL_CVL,
    V.T_BRE_NOR_PDL,
  ]),
  // 53 Bretagne
  '53': ringToPath([
    V.BRE_TIP,
    V.BRE_NW,
    V.BRE_STBRIEUC,
    V.BRE_STMALO,
    V.C_BRE_NOR,
    V.T_BRE_NOR_PDL,
    V.C_PDL_BRE,
    V.BRE_VANNES,
    V.BRE_QUIMPER,
  ]),
  // 52 Pays de la Loire
  '52': ringToPath([
    V.C_PDL_BRE,
    V.T_BRE_NOR_PDL,
    V.T_NOR_PDL_CVL,
    V.T_CVL_PDL_NAQ,
    V.C_NAQ_PDL,
    V.PDL_SABLES,
    V.PDL_NOIRMOUTIER,
    V.PDL_NAZAIRE,
  ]),
  // 11 Île-de-France
  '11': ringToPath([
    V.T_NOR_HDF_IDF,
    V.M_HDF_IDF,
    V.T_HDF_IDF_GES,
    V.M_IDF_GES,
    V.T_IDF_GES_BFC,
    V.T_IDF_CVL_BFC,
    V.T_NOR_CVL_IDF,
  ]),
  // 44 Grand Est
  '44': ringToPath([
    V.B_HDF_GES,
    V.GES_ARDENNES,
    V.GES_LONGWY,
    V.GES_METZ,
    V.GES_LAUTER,
    V.GES_STRAS,
    V.GES_MULHOUSE,
    V.B_GES_BFC,
    V.T_GES_BFC_MID,
    V.T_IDF_GES_BFC,
    V.M_IDF_GES,
    V.T_HDF_IDF_GES,
    V.M_HDF_GES,
  ]),
  // 24 Centre-Val de Loire
  '24': ringToPath([
    V.T_NOR_PDL_CVL,
    V.T_NOR_CVL_IDF,
    V.T_IDF_CVL_BFC,
    V.T_CVL_BFC_ARA,
    V.T_CVL_NAQ_ARA,
    V.M_CVL_NAQ,
    V.T_CVL_PDL_NAQ,
  ]),
  // 27 Bourgogne-Franche-Comté
  '27': ringToPath([
    V.T_IDF_GES_BFC,
    V.T_GES_BFC_MID,
    V.B_GES_BFC,
    V.BFC_DOUBS,
    V.BFC_PONTARLIER,
    V.B_BFC_ARA,
    V.T_BFC_ARA_MID,
    V.T_CVL_BFC_ARA,
    V.T_IDF_CVL_BFC,
  ]),
  // 75 Nouvelle-Aquitaine
  '75': ringToPath([
    V.C_NAQ_PDL,
    V.T_CVL_PDL_NAQ,
    V.M_CVL_NAQ,
    V.T_CVL_NAQ_ARA,
    V.T_NAQ_ARA_OCC,
    V.M_NAQ_OCC_1,
    V.M_NAQ_OCC_2,
    V.M_NAQ_OCC_3,
    V.B_OCC_NAQ,
    V.NAQ_PYR_W,
    V.NAQ_HENDAYE,
    V.NAQ_ARCACHON,
    V.NAQ_GIRONDE,
    V.NAQ_LAROCHELLE,
  ]),
  // 84 Auvergne-Rhône-Alpes
  '84': ringToPath([
    V.T_CVL_BFC_ARA,
    V.T_BFC_ARA_MID,
    V.B_BFC_ARA,
    V.ARA_GENEVA,
    V.ARA_MONTBLANC,
    V.ARA_SAVOIE,
    V.B_ARA_PAC,
    V.M_ARA_PAC,
    V.T_ARA_OCC_PAC,
    V.M_ARA_OCC,
    V.T_NAQ_ARA_OCC,
    V.T_CVL_NAQ_ARA,
  ]),
  // 76 Occitanie
  '76': ringToPath([
    V.B_OCC_NAQ,
    V.M_NAQ_OCC_3,
    V.M_NAQ_OCC_2,
    V.M_NAQ_OCC_1,
    V.T_NAQ_ARA_OCC,
    V.M_ARA_OCC,
    V.T_ARA_OCC_PAC,
    V.M_OCC_PAC,
    V.C_PAC_OCC,
    V.OCC_MONTPELLIER,
    V.OCC_NARBONNE,
    V.OCC_PERPIGNAN,
    V.OCC_ANDORRA,
    V.OCC_GAVARNIE,
  ]),
  // 93 Provence-Alpes-Côte d'Azur
  '93': ringToPath([
    V.C_PAC_OCC,
    V.M_OCC_PAC,
    V.T_ARA_OCC_PAC,
    V.M_ARA_PAC,
    V.B_ARA_PAC,
    V.PAC_MERCANTOUR,
    V.PAC_MENTON,
    V.PAC_NICE,
    V.PAC_STTROPEZ,
    V.PAC_TOULON,
    V.PAC_MARSEILLE,
  ]),
  // 94 Corse (placed cleanly in bottom-right Mediterranean corner)
  '94': 'M529,424 L535,436 L544,458 L542,482 L531,499 L519,491 L512,473 L513,453 L523,438 Z',
};

// Label anchor positions (in SVG viewBox coordinates) for short value/code tags
const REGION_LABEL_POS: Record<string, readonly [number, number]> = {
  '32': [296, 86],
  '28': [214, 128],
  '53': [105, 168],
  '52': [174, 210],
  '11': [296, 140],
  '44': [435, 145],
  '24': [268, 214],
  '27': [392, 224],
  '75': [205, 318],
  '84': [388, 308],
  '76': [298, 396],
  '93': [426, 376],
  '94': [528, 466],
};

function getProjectsColor(projects: number, maxProjects: number): string {
  if (maxProjects <= 0 || projects <= 0) return '#e8edf7';
  const t = Math.pow(Math.min(1, projects / maxProjects), 0.55);
  if (t < 0.2) return '#dbeafe';
  if (t < 0.4) return '#93c5fd';
  if (t < 0.6) return '#60a5fa';
  if (t < 0.8) return '#2563eb';
  return '#1e40af';
}

function getProjectsTextColor(projects: number, maxProjects: number): string {
  if (maxProjects <= 0 || projects <= 0) return '#3f3f46';
  const t = Math.pow(Math.min(1, projects / maxProjects), 0.55);
  return t >= 0.6 ? '#ffffff' : '#18181b';
}

function getDifficultyColor(diffPct: number): string {
  if (diffPct >= 70) return '#b91c1c';
  if (diffPct >= 60) return '#dc2626';
  if (diffPct >= 50) return '#d97706';
  if (diffPct >= 40) return '#f59e0b';
  if (diffPct >= 25) return '#fde68a';
  return '#bbf7d0';
}

function getDifficultyTextColor(diffPct: number): string {
  return diffPct >= 50 ? '#ffffff' : '#18181b';
}

function formatCompact(n: number): string {
  if (n >= 1000) {
    const k = n / 1000;
    return `${k >= 10 ? Math.round(k) : k.toFixed(1).replace('.', ',')}k`;
  }
  return String(n);
}

export const FranceBmoMap: React.FC<FranceBmoMapProps> = ({ job }) => {
  const bmo = useMemo(() => getRegionalBmoForJob(job), [job]);
  const [metric, setMetric] = useState<MapMetric>('projects');
  const [hoveredCode, setHoveredCode] = useState<string | null>(null);

  const top5 = useMemo(
    () =>
      [...bmo.regions]
        .filter((r) => r.projects > 0)
        .sort((a, b) => b.projects - a.projects)
        .slice(0, 5),
    [bmo]
  );

  const defaultSelectedCode = top5[0]?.code ?? '11';
  const [selectedCode, setSelectedCode] = useState<string>(defaultSelectedCode);

  const activeCode = hoveredCode ?? (bmo.regions.some((r) => r.code === selectedCode) ? selectedCode : defaultSelectedCode);
  const activeRegion: RegionalBmoDatum =
    bmo.regions.find((r) => r.code === activeCode) ?? bmo.regions[0];

  const metroRegions = useMemo(
    () => bmo.regions.filter((r) => r.code !== 'DROM'),
    [bmo]
  );
  const dromRegion = useMemo(
    () => bmo.regions.find((r) => r.code === 'DROM'),
    [bmo]
  );

  const maxProjects = useMemo(
    () => Math.max(...bmo.regions.map((r) => r.projects), 1),
    [bmo]
  );

  const tension = getTensionMeta(activeRegion.diffPct);
  const dromTension = dromRegion ? getTensionMeta(dromRegion.diffPct) : null;

  const handleRegionKeyDown = (e: React.KeyboardEvent, code: string) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setSelectedCode(code);
    }
  };

  return (
    <section className="bmo-map" aria-label="Carte des recrutements par région">
      <div className="bmo-map__head">
        <div className="bmo-map__head-text">
          <span className="bmo-map__kicker">BMO 2026 · France entière</span>
          <h3 className="bmo-map__title">Où ce métier recrute</h3>
        </div>

        <div className="bmo-map__toggle" role="group" aria-label="Indicateur affiché sur la carte">
          <button
            type="button"
            className={`bmo-map__toggle-btn ${metric === 'projects' ? 'bmo-map__toggle-btn--active' : ''}`}
            onClick={() => setMetric('projects')}
            aria-pressed={metric === 'projects'}
          >
            Projets de recrutement
          </button>
          <button
            type="button"
            className={`bmo-map__toggle-btn ${metric === 'difficulty' ? 'bmo-map__toggle-btn--active-tension' : ''}`}
            onClick={() => setMetric('difficulty')}
            aria-pressed={metric === 'difficulty'}
          >
            Tension / Difficulté
          </button>
        </div>
      </div>

      <div className="bmo-map__layout">
        {/* Left column: SVG Map + Legend + DROM bar */}
        <div className="bmo-map__stage">
          <div className="bmo-map__svg-wrap">
            <svg
              viewBox="0 0 580 515"
              className="bmo-map__svg"
              role="img"
              aria-label={`Carte de France métropolitaine des ${metric === 'projects' ? 'projets de recrutement' : 'taux de difficulté de recrutement'} pour ${bmo.bmoName}`}
            >
              {metroRegions.map((reg) => {
                const path = REGION_PATHS[reg.code];
                if (!path) return null;
                const isSelected = activeRegion.code === reg.code;
                const fill =
                  metric === 'projects'
                    ? getProjectsColor(reg.projects, maxProjects)
                    : getDifficultyColor(reg.diffPct);
                const labelColor =
                  metric === 'projects'
                    ? getProjectsTextColor(reg.projects, maxProjects)
                    : getDifficultyTextColor(reg.diffPct);
                const pos = REGION_LABEL_POS[reg.code];
                const labelVal =
                  metric === 'projects' ? formatCompact(reg.projects) : `${reg.diffPct}%`;
                const regTension = getTensionMeta(reg.diffPct);

                return (
                  <g
                    key={reg.code}
                    className={`bmo-map__region ${isSelected ? 'bmo-map__region--active' : ''}`}
                    role="button"
                    tabIndex={0}
                    aria-label={`${reg.name} : ${formatNumber(reg.projects)} projets (${reg.sharePct} %), difficulté ${reg.diffPct} % (${regTension.label})`}
                    aria-pressed={selectedCode === reg.code}
                    onMouseEnter={() => setHoveredCode(reg.code)}
                    onMouseLeave={() => setHoveredCode(null)}
                    onFocus={() => setHoveredCode(reg.code)}
                    onBlur={() => setHoveredCode(null)}
                    onClick={() => setSelectedCode(reg.code)}
                    onKeyDown={(e) => handleRegionKeyDown(e, reg.code)}
                  >
                    <path
                      d={path}
                      fill={fill}
                      className="bmo-map__region-path"
                    />
                    {pos && (
                      <text
                        x={pos[0]}
                        y={pos[1]}
                        textAnchor="middle"
                        dominantBaseline="middle"
                        fill={labelColor}
                        className="bmo-map__region-label"
                        pointerEvents="none"
                      >
                        {labelVal}
                      </text>
                    )}
                  </g>
                );
              })}

              <text x="528" y="510" textAnchor="middle" className="bmo-map__corsica-caption">
                Corse
              </text>
            </svg>
          </div>

          {/* Color legend */}
          <div className="bmo-map__legend" aria-hidden="true">
            {metric === 'projects' ? (
              <>
                <span className="bmo-map__legend-label">Moins</span>
                <div className="bmo-map__legend-scale bmo-map__legend-scale--projects">
                  <span style={{ background: '#dbeafe' }} />
                  <span style={{ background: '#93c5fd' }} />
                  <span style={{ background: '#60a5fa' }} />
                  <span style={{ background: '#2563eb' }} />
                  <span style={{ background: '#1e40af' }} />
                </div>
                <span className="bmo-map__legend-label">Plus de projets</span>
              </>
            ) : (
              <>
                <span className="bmo-map__legend-label">&lt;40 % Fluide</span>
                <div className="bmo-map__legend-scale bmo-map__legend-scale--tension">
                  <span style={{ background: '#bbf7d0' }} />
                  <span style={{ background: '#fde68a' }} />
                  <span style={{ background: '#f59e0b' }} />
                  <span style={{ background: '#dc2626' }} />
                  <span style={{ background: '#b91c1c' }} />
                </div>
                <span className="bmo-map__legend-label">&ge;60 % Tension forte</span>
              </>
            )}
          </div>

          {/* Compact Outre-mer (DROM) bar */}
          {dromRegion && dromTension && (
            <button
              type="button"
              className={`bmo-map__drom ${activeRegion.code === 'DROM' ? 'bmo-map__drom--active' : ''}`}
              onMouseEnter={() => setHoveredCode('DROM')}
              onMouseLeave={() => setHoveredCode(null)}
              onClick={() => setSelectedCode('DROM')}
              aria-pressed={selectedCode === 'DROM'}
              aria-label={`Outre-mer (DROM) : ${formatNumber(dromRegion.projects)} projets (${dromRegion.sharePct} %), difficulté ${dromRegion.diffPct} % (${dromTension.label})`}
            >
              <span
                className="bmo-map__drom-swatch"
                style={{
                  background:
                    metric === 'projects'
                      ? getProjectsColor(dromRegion.projects, maxProjects)
                      : getDifficultyColor(dromRegion.diffPct),
                }}
              />
              <span className="bmo-map__drom-name">Outre-mer (DROM)</span>
              <span className="bmo-map__drom-stats">
                <strong>{formatNumber(dromRegion.projects)}</strong> projets ·{' '}
                <span className={`bmo-map__drom-diff bmo-map__drom-diff--${dromTension.level}`}>
                  {dromRegion.diffPct} % diff.
                </span>
              </span>
            </button>
          )}
        </div>

        {/* Right column: Selected Region Detail Card + Top 5 Bars */}
        <div className="bmo-map__sidebar">
          <div className="bmo-map__detail" aria-live="polite">
            <div className="bmo-map__detail-head">
              <div>
                <span className="bmo-map__detail-kicker">Région sélectionnée</span>
                <h4 className="bmo-map__detail-name">{activeRegion.name}</h4>
              </div>
              <span className={`bmo-map__pill bmo-map__pill--${tension.level}`}>
                {tension.label}
              </span>
            </div>

            <div className="bmo-map__kpis">
              <div className="bmo-map__kpi">
                <span className="bmo-map__kpi-value">{formatNumber(activeRegion.projects)}</span>
                <span className="bmo-map__kpi-label">Projets BMO 2026</span>
              </div>
              <div className="bmo-map__kpi">
                <span className="bmo-map__kpi-value">{activeRegion.sharePct} %</span>
                <span className="bmo-map__kpi-label">Part nationale</span>
              </div>
              <div className="bmo-map__kpi">
                <span className={`bmo-map__kpi-value bmo-map__kpi-value--${tension.level}`}>
                  {activeRegion.diffPct} %
                </span>
                <span className="bmo-map__kpi-label">Projets difficiles</span>
              </div>
            </div>
          </div>

          <div className="bmo-map__top5">
            <h4 className="bmo-map__top5-title">Top 5 régions qui recrutent le plus</h4>
            <ul className="bmo-map__top5-list">
              {top5.map((reg, idx) => {
                const widthPct = maxProjects > 0 ? Math.max(4, Math.round((reg.projects / maxProjects) * 100)) : 0;
                const isSelected = activeRegion.code === reg.code;
                return (
                  <li key={reg.code}>
                    <button
                      type="button"
                      className={`bmo-map__bar-btn ${isSelected ? 'bmo-map__bar-btn--active' : ''}`}
                      onMouseEnter={() => setHoveredCode(reg.code)}
                      onMouseLeave={() => setHoveredCode(null)}
                      onClick={() => setSelectedCode(reg.code)}
                      aria-pressed={selectedCode === reg.code}
                    >
                      <span className="bmo-map__bar-row">
                        <span className="bmo-map__bar-name">
                          <span className="bmo-map__bar-rank">{idx + 1}.</span> {reg.name}
                        </span>
                        <span className="bmo-map__bar-val">
                          {formatNumber(reg.projects)} <span className="bmo-map__bar-share">({reg.sharePct}%)</span>
                        </span>
                      </span>
                      <span className="bmo-map__bar-track">
                        <span
                          className="bmo-map__bar-fill"
                          style={{ width: `${widthPct}%` }}
                        />
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>
      </div>

      <p className="bmo-map__source">
        Source : France Travail · Enquête BMO 2026 · Famille « {bmo.bmoName} » ({formatNumber(bmo.totalProjects)} projets en France, {bmo.nationalDiffPct} % jugés difficiles).
      </p>
    </section>
  );
};
