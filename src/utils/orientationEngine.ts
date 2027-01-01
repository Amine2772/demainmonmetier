import { getSectorLabel } from '../data';
import type { EmploymentTrend, JobEntry, SectorId } from '../types/job';

export type DiplomaTierId =
  | 'sans-diplome'
  | 'cap-bep'
  | 'bac'
  | 'bac-2'
  | 'bac-3'
  | 'bac-5';

export type OrientationSortKey = 'score' | 'salary' | 'safe' | 'openings';

export interface DiplomaTierInfo {
  id: DiplomaTierId;
  label: string;
  shortLabel: string;
  subtitle: string;
  eqLevel: string;
}

export const DIPLOMA_TIERS: DiplomaTierInfo[] = [
  {
    id: 'sans-diplome',
    label: 'Sans diplôme',
    shortLabel: 'Sans diplôme',
    subtitle: 'Accès direct, formation terrain ou apprentissage',
    eqLevel: 'Entrée directe',
  },
  {
    id: 'cap-bep',
    label: 'CAP / BEP',
    shortLabel: 'CAP / BEP',
    subtitle: 'Métiers manuels, techniques et CQP',
    eqLevel: 'Niveau 3',
  },
  {
    id: 'bac',
    label: 'Bac / Bac Pro',
    shortLabel: 'Bac / Bac Pro',
    subtitle: 'Baccalauréat professionnel, BP ou équivalent',
    eqLevel: 'Niveau 4',
  },
  {
    id: 'bac-2',
    label: 'BTS / BUT / Bac+2',
    shortLabel: 'Bac+2',
    subtitle: 'Parcours courts techniques et professionnalisants',
    eqLevel: 'Niveau 5',
  },
  {
    id: 'bac-3',
    label: 'Licence / Bachelor / Bac+3',
    shortLabel: 'Bac+3',
    subtitle: 'Licences pro, Bachelors et Diplômes d’État',
    eqLevel: 'Niveau 6',
  },
  {
    id: 'bac-5',
    label: 'Master / Ingénieur / Bac+5+',
    shortLabel: 'Bac+5+',
    subtitle: 'Masters, écoles d’ingénieurs et doctorats',
    eqLevel: 'Niveau 7–8',
  },
];

export interface ScoreBreakdown {
  total: number;
  aiProtection: number;
  salaryScore: number;
  hiringScore: number;
}

export interface OrientationJobItem {
  job: JobEntry;
  tier: DiplomaTierId;
  score: number;
  breakdown: ScoreBreakdown;
}

export interface TierKpis {
  jobCount: number;
  medianSalaryBrut: number;
  meanAi2027: number;
  topProtectedSectorId: SectorId | null;
  topProtectedSectorLabel: string;
  topProtectedSectorAi: number;
  safeCount: number;
}

export interface OrientationFilterOptions {
  tier: DiplomaTierId;
  sector?: SectorId | 'all';
  safeOnly?: boolean;
  sort?: OrientationSortKey;
}

const MIN_SALARY_BRUT = 22768; // SMIC brut annuel 2027
const MAX_SALARY_BRUT = 95000;

const TREND_BONUS: Record<EmploymentTrend, number> = {
  'forte-hausse': 25,
  hausse: 16,
  stable: 8,
  baisse: 0,
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/['’]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Classifies a job into one of 6 Parcoursup / Orientation diploma tiers
 * from its `diplomaLabel` and `educationLevel`.
 */
export function classifyDiplomaTier(
  job: Pick<JobEntry, 'diplomaLabel' | 'educationLevel'>
): DiplomaTierId {
  const label = normalizeText(job.diplomaLabel || '');

  // 1. Explicit "Sans diplôme" entry-level jobs
  if (label.includes('sans diplome') || label.includes('sans qualification')) {
    return 'sans-diplome';
  }

  // 2. Bac+5 / Master / Ingénieur / Doctorat (Niveau 7-8)
  if (
    /niveau\s*[78]\b/.test(label) ||
    /bac\s*\+\s*(?:[5-9]|1[0-2])\b/.test(label) ||
    /\b(?:doctorat|master|ingenieur|mba|capa|dec|dsn|icna|iade|ibode|dno|oenologue|sciences po)\b/.test(
      label
    ) ||
    label.includes('sage-femme') ||
    label.includes('kinesitherapeute') ||
    label.includes('certificat de capacite') ||
    label.includes('grande ecole')
  ) {
    return 'bac-5';
  }

  // 3. Bac+3 / Licence / Bachelor (Niveau 6)
  if (
    /niveau\s*6\b/.test(label) ||
    /bac\s*\+\s*3\b/.test(label) ||
    /\b(?:licence|bachelor|deass|dei|dnmade|dcg|ensm|ergotherapeute|psychomotricien|audioprothesiste)\b/.test(
      label
    ) ||
    label.includes('manipulateur radio')
  ) {
    return 'bac-3';
  }

  // 4. BTS / BUT / Bac+2 (Niveau 5)
  if (
    /niveau\s*5\b/.test(label) ||
    /bac\s*\+\s*2\b/.test(label) ||
    /\b(?:bts|btsa|but|dut|deust|dma)\b/.test(label) ||
    label.includes('titre pro cip') ||
    label.includes('titre pro paie')
  ) {
    return 'bac-2';
  }

  // 5. CAP / BEP / Niveau 3 (checked before lone "BP" so "CAP / BP" artisan trades stay in CAP/BEP)
  if (
    /niveau\s*3\b/.test(label) ||
    /\b(?:cap|bep|capm|cqp|deas|caces|tfp)\b/.test(label)
  ) {
    return 'cap-bep';
  }

  // 6. Bac / Bac Pro / BP / Niveau 4
  if (
    /niveau\s*4\b/.test(label) ||
    /\b(?:bac pro|baccalaureat|bma|bpjeps|bprea|deme|deaes|bp)\b/.test(label) ||
    /\bbac\b/.test(label)
  ) {
    return 'bac';
  }

  // Fallback for "Titre professionnel" without explicit level
  if (label.includes('titre professionnel') || label.includes('titre pro')) {
    return 'cap-bep';
  }

  return job.educationLevel === 'bac-plus-3-et-plus' ? 'bac-3' : 'sans-diplome';
}

/**
 * Transparent Score Avenir 2027 (/100):
 * - 45% IA protection: 100 - (0.6 * aiImpactShortTerm + 0.4 * aiImpactLongTerm)
 * - 30% INSEE gross salary: normalized across [22768, 95000]
 * - 25% hiring volume & trend: annualOpenings (log-scaled up to 75 pts) + employmentTrend bonus (up to 25 pts)
 */
export function computeFutureScoreBreakdown(job: JobEntry): ScoreBreakdown {
  const weightedExposure =
    0.6 * job.aiImpactShortTerm + 0.4 * job.aiImpactLongTerm;
  const aiProtection = clamp(100 - weightedExposure, 0, 100);

  const salaryRatio =
    (job.salaryBrutAnnual - MIN_SALARY_BRUT) /
    (MAX_SALARY_BRUT - MIN_SALARY_BRUT);
  const salaryScore = clamp(salaryRatio * 100, 0, 100);

  // Volume score: 0..75 using log scale so 50..15 000+ openings spread cleanly
  const openingsSafe = Math.max(0, job.annualOpenings);
  const volumeScore = clamp(
    (Math.log10(openingsSafe + 1) / Math.log10(15000 + 1)) * 75,
    0,
    75
  );
  const trendBonus = TREND_BONUS[job.employmentTrend] ?? 8;
  const hiringScore = clamp(volumeScore + trendBonus, 0, 100);

  const total = Math.round(
    clamp(0.45 * aiProtection + 0.3 * salaryScore + 0.25 * hiringScore, 0, 100)
  );

  return {
    total,
    aiProtection: Math.round(aiProtection),
    salaryScore: Math.round(salaryScore),
    hiringScore: Math.round(hiringScore),
  };
}

export function isFlagshipJob(job: JobEntry): boolean {
  return !job.id.startsWith('rome-');
}

function getCandidatePriority(job: JobEntry): number {
  const flagshipBonus = isFlagshipJob(job) ? 10 : 0;
  const openingsBonus = job.annualOpenings >= 500 ? 5 : 0;
  return flagshipBonus + openingsBonus;
}

/**
 * Deduplicates jobs by `romeCode`, preferring flagship non-`rome-*` IDs
 * and jobs with `annualOpenings >= 500` (then higher openings).
 */
export function deduplicateByRome(jobs: JobEntry[]): JobEntry[] {
  const bestByRome = new Map<string, JobEntry>();

  for (const job of jobs) {
    const key = job.romeCode || job.id;
    const existing = bestByRome.get(key);
    if (!existing) {
      bestByRome.set(key, job);
      continue;
    }

    const currentPrio = getCandidatePriority(job);
    const existingPrio = getCandidatePriority(existing);

    if (
      currentPrio > existingPrio ||
      (currentPrio === existingPrio && job.annualOpenings > existing.annualOpenings)
    ) {
      bestByRome.set(key, job);
    }
  }

  return Array.from(bestByRome.values());
}

export function buildOrientationIndex(jobs: JobEntry[]): OrientationJobItem[] {
  const deduped = deduplicateByRome(jobs);
  return deduped.map((job) => {
    const breakdown = computeFutureScoreBreakdown(job);
    return {
      job,
      tier: classifyDiplomaTier(job),
      score: breakdown.total,
      breakdown,
    };
  });
}

export function filterAndSortOrientationJobs(
  items: OrientationJobItem[],
  options: OrientationFilterOptions
): OrientationJobItem[] {
  const { tier, sector = 'all', safeOnly = false, sort = 'score' } = options;

  const filtered = items.filter((item) => {
    if (item.tier !== tier) return false;
    if (sector !== 'all' && item.job.sector !== sector) return false;
    if (safeOnly && item.job.aiImpactShortTerm >= 35) return false;
    return true;
  });

  const sorted = [...filtered];
  sorted.sort((a, b) => {
    if (sort === 'salary') {
      if (b.job.salaryBrutAnnual !== a.job.salaryBrutAnnual) {
        return b.job.salaryBrutAnnual - a.job.salaryBrutAnnual;
      }
      return b.score - a.score;
    }
    if (sort === 'safe') {
      if (a.job.aiImpactShortTerm !== b.job.aiImpactShortTerm) {
        return a.job.aiImpactShortTerm - b.job.aiImpactShortTerm;
      }
      if (a.job.aiImpactLongTerm !== b.job.aiImpactLongTerm) {
        return a.job.aiImpactLongTerm - b.job.aiImpactLongTerm;
      }
      return b.score - a.score;
    }
    if (sort === 'openings') {
      if (b.job.annualOpenings !== a.job.annualOpenings) {
        return b.job.annualOpenings - a.job.annualOpenings;
      }
      return b.score - a.score;
    }
    // Default: 'score'
    if (b.score !== a.score) {
      return b.score - a.score;
    }
    const flagDiff = Number(isFlagshipJob(b.job)) - Number(isFlagshipJob(a.job));
    if (flagDiff !== 0) return flagDiff;
    return b.job.annualOpenings - a.job.annualOpenings;
  });

  return sorted;
}

export function computeTierKpis(items: OrientationJobItem[]): TierKpis {
  if (items.length === 0) {
    return {
      jobCount: 0,
      medianSalaryBrut: 0,
      meanAi2027: 0,
      topProtectedSectorId: null,
      topProtectedSectorLabel: '—',
      topProtectedSectorAi: 0,
      safeCount: 0,
    };
  }

  const salaries = items
    .map((item) => item.job.salaryBrutAnnual)
    .sort((a, b) => a - b);
  const mid = Math.floor(salaries.length / 2);
  const medianSalaryBrut =
    salaries.length % 2 === 1
      ? salaries[mid]
      : Math.round((salaries[mid - 1] + salaries[mid]) / 2);

  let aiSum = 0;
  let safeCount = 0;
  const sectorStats = new Map<SectorId, { sumAi: number; count: number }>();

  for (const item of items) {
    const ai = item.job.aiImpactShortTerm;
    aiSum += ai;
    if (ai < 35) safeCount++;

    const current = sectorStats.get(item.job.sector);
    if (current) {
      current.sumAi += ai;
      current.count += 1;
    } else {
      sectorStats.set(item.job.sector, { sumAi: ai, count: 1 });
    }
  }

  // Pick the sector with the lowest mean AI 2027 exposure (prefer sectors with >= 2 jobs if available)
  const sectorEntries = Array.from(sectorStats.entries()).map(([id, stats]) => ({
    id,
    meanAi: stats.sumAi / stats.count,
    count: stats.count,
  }));
  const meaningful = sectorEntries.filter((s) => s.count >= 2);
  const pool = meaningful.length > 0 ? meaningful : sectorEntries;
  pool.sort((a, b) => a.meanAi - b.meanAi || b.count - a.count);

  const topSector = pool[0] ?? null;

  return {
    jobCount: items.length,
    medianSalaryBrut,
    meanAi2027: Math.round((aiSum / items.length) * 10) / 10,
    topProtectedSectorId: topSector ? topSector.id : null,
    topProtectedSectorLabel: topSector ? getSectorLabel(topSector.id) : '—',
    topProtectedSectorAi: topSector ? Math.round(topSector.meanAi) : 0,
    safeCount,
  };
}

export function getTierCounts(
  items: OrientationJobItem[]
): Record<DiplomaTierId, number> {
  const counts: Record<DiplomaTierId, number> = {
    'sans-diplome': 0,
    'cap-bep': 0,
    bac: 0,
    'bac-2': 0,
    'bac-3': 0,
    'bac-5': 0,
  };

  for (const item of items) {
    counts[item.tier] += 1;
  }

  return counts;
}
