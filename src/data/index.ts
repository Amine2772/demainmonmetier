import type { JobEntry, SectorId } from '../types/job';
import { JOBS_PART_1 } from './jobs-part1';
import { JOBS_PART_2 } from './jobs-part2';
import { JOBS_PART_3 } from './jobs-part3';
import { JOBS_PART_4 } from './jobs-part4';
import { FRANCE_BENCHMARKS, OFFICIAL_SOURCES, POPULAR_JOB_IDS, SECTORS } from './sources';

export const JOBS: JobEntry[] = [...JOBS_PART_1, ...JOBS_PART_2, ...JOBS_PART_3, ...JOBS_PART_4];

export { SECTORS, OFFICIAL_SOURCES, FRANCE_BENCHMARKS, POPULAR_JOB_IDS };

const SECTOR_LABELS = new Map<SectorId, string>(SECTORS.map((s) => [s.id, s.label]));

function normalize(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s/-]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function searchJobs(query: string, limit = 7): JobEntry[] {
  const trimmed = normalize(query);
  if (!trimmed) {
    const popularSet = new Map(POPULAR_JOB_IDS.map((id, i) => [id, i]));
    return JOBS.filter((job) => popularSet.has(job.id))
      .sort((a, b) => (popularSet.get(a.id) ?? 99) - (popularSet.get(b.id) ?? 99))
      .slice(0, limit);
  }

  const tokens = trimmed.split(' ').filter(Boolean);
  const scored: Array<{ job: JobEntry; score: number }> = [];

  for (const job of JOBS) {
    const normTitle = normalize(job.title);
    const normRome = normalize(job.romeCode);
    const normPcs = normalize(job.pcsCategory);
    const normSector = normalize(SECTOR_LABELS.get(job.sector) ?? '');
    const normAliases = job.aliases.map(normalize);

    let score = 0;

    if (normTitle === trimmed) {
      score = 1000;
    } else if (normTitle.startsWith(trimmed)) {
      score = 700;
    } else if (normAliases.some((a) => a === trimmed)) {
      score = 650;
    } else if (normAliases.some((a) => a.startsWith(trimmed))) {
      score = 520;
    } else if (normRome === trimmed || normRome.startsWith(trimmed)) {
      score = 500;
    } else if (normTitle.includes(trimmed)) {
      score = 400;
    } else if (normAliases.some((a) => a.includes(trimmed))) {
      score = 320;
    } else if (normSector.includes(trimmed) || normPcs.includes(trimmed)) {
      score = 160;
    } else {
      const haystack = `${normTitle} ${normAliases.join(' ')} ${normRome} ${normSector} ${normPcs}`;
      const matchedTokens = tokens.filter((token) => haystack.includes(token));
      if (matchedTokens.length === tokens.length) {
        score = 220 + matchedTokens.length * 15;
      }
    }

    if (score > 0) {
      scored.push({ job, score });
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
