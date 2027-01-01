import type { JobEntry, SectorId } from '../types/job';
import { JOBS_PART_1 } from './jobs-part1';
import { JOBS_PART_2 } from './jobs-part2';
import { JOBS_PART_3 } from './jobs-part3';
import { JOBS_PART_4 } from './jobs-part4';
import { OFFICIAL_DATASET_STATS, ROME_OFFICIAL_JOBS } from './jobs-rome-official';
import { applyOfficialCalibration } from './official-calibration';
import { FRANCE_BENCHMARKS, OFFICIAL_SOURCES, POPULAR_JOB_IDS, SECTORS } from './sources';

export const JOBS: JobEntry[] = [
  ...JOBS_PART_1,
  ...JOBS_PART_2,
  ...JOBS_PART_3,
  ...JOBS_PART_4,
]
  .map(applyOfficialCalibration)
  .concat(ROME_OFFICIAL_JOBS);

export { SECTORS, OFFICIAL_SOURCES, FRANCE_BENCHMARKS, POPULAR_JOB_IDS, OFFICIAL_DATASET_STATS };

const SECTOR_LABELS = new Map<SectorId, string>(SECTORS.map((s) => [s.id, s.label]));

const POPULAR_ORDER = new Map<string, number>(POPULAR_JOB_IDS.map((id, i) => [id, i]));
const POPULAR_JOBS: JobEntry[] = JOBS.filter((job) => POPULAR_ORDER.has(job.id)).sort(
  (a, b) => (POPULAR_ORDER.get(a.id) ?? 99) - (POPULAR_ORDER.get(b.id) ?? 99)
);

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

interface SearchIndexEntry {
  job: JobEntry;
  normTitle: string;
  normRome: string;
  normIsco: string;
  normPcs: string;
  normSector: string;
  normAliases: string[];
  haystack: string;
}

const SEARCH_INDEX: SearchIndexEntry[] = JOBS.map((job) => {
  const normTitle = normalize(job.title);
  const normRome = normalize(job.romeCode);
  const normIsco = job.iscoCode ? normalize(job.iscoCode) : '';
  const normPcs = normalize(job.pcsCategory);
  const normSector = normalize(SECTOR_LABELS.get(job.sector) ?? '');
  const normAliases = job.aliases.map(normalize).filter(Boolean);
  const haystack = `${normTitle} ${normAliases.join(' ')} ${normRome} ${normIsco} ${normSector} ${normPcs}`;
  return {
    job,
    normTitle,
    normRome,
    normIsco,
    normPcs,
    normSector,
    normAliases,
    haystack,
  };
});

export function searchJobs(query: string, limit = 7): JobEntry[] {
  const trimmed = normalize(query);
  if (!trimmed) {
    return POPULAR_JOBS.slice(0, limit);
  }

  const tokens = trimmed.split(' ').filter(Boolean);
  const scored: Array<{ job: JobEntry; score: number }> = [];

  for (let i = 0; i < SEARCH_INDEX.length; i++) {
    const entry = SEARCH_INDEX[i];
    let score = 0;

    if (entry.normTitle === trimmed) {
      score = 1000;
    } else if (entry.normTitle.startsWith(trimmed)) {
      score = 700;
    } else if (entry.normAliases.some((a) => a === trimmed)) {
      score = 650;
    } else if (entry.normAliases.some((a) => a.startsWith(trimmed))) {
      score = 520;
    } else if (entry.normRome === trimmed || entry.normRome.startsWith(trimmed)) {
      score = 500;
    } else if (
      entry.normIsco &&
      (entry.normIsco === trimmed || entry.normIsco.startsWith(trimmed))
    ) {
      score = 490;
    } else if (entry.normTitle.includes(trimmed)) {
      score = 400;
    } else if (entry.normAliases.some((a) => a.includes(trimmed))) {
      score = 320;
    } else if (entry.normSector.includes(trimmed) || entry.normPcs.includes(trimmed)) {
      score = 160;
    } else if (tokens.every((token) => entry.haystack.includes(token))) {
      score = 220 + tokens.length * 15;
    }

    if (score > 0) {
      scored.push({ job: entry.job, score });
    }
  }

  return scored
    .sort((a, b) => b.score - a.score || b.job.annualOpenings - a.job.annualOpenings)
    .slice(0, limit)
    .map((entry) => entry.job);
}

export function getSectorLabel(sectorId: SectorId): string {
  return SECTOR_LABELS.get(sectorId) ?? sectorId;
}
