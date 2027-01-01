import type { JobEntry } from '../types/job';

export type GameMode = 'ia' | 'salary' | 'mixed';
export type RoundMode = 'ia' | 'salary';
export type GameRankTone = 'legend' | 'strong' | 'solid' | 'learning' | 'rookie';

export interface GameRound {
  id: string;
  mode: RoundMode;
  jobA: JobEntry;
  jobB: JobEntry;
  winner: 'a' | 'b';
  metricLabel: string;
  deltaLabel: string;
}

export interface GameRank {
  label: string;
  emoji: string;
  subtitle: string;
  tone: GameRankTone;
}

export interface GameBestStats {
  bestScore: number;
  bestStreak: number;
  gamesPlayed: number;
}

export const GAME_BEST_STORAGE_KEY = 'dmm_hl_best';

const MIN_IA_GAP = 5;
const MIN_SALARY_GAP = 2500;
const FLAGSHIP_OPENINGS_THRESHOLD = 500;

export function getModeQuestion(mode: RoundMode): string {
  return mode === 'ia'
    ? "Lequel est le plus exposé à l'IA en 2027 ?"
    : 'Lequel paie le mieux en brut/an ?';
}

export function getModeLabel(mode: GameMode): string {
  switch (mode) {
    case 'ia':
      return 'IA 2027';
    case 'salary':
      return 'Salaires';
    case 'mixed':
      return 'Mixte';
  }
}

export function getRoundMetricValue(job: JobEntry, mode: RoundMode): number {
  return mode === 'ia' ? job.aiImpactShortTerm : job.salaryBrutAnnual;
}

function formatNumberFr(value: number): string {
  return String(Math.round(value)).replace(/\B(?=(\d{3})+(?!\d))/g, '\u00A0');
}

export function formatRoundMetricValue(value: number, mode: RoundMode): string {
  if (mode === 'ia') {
    return `${Math.round(value)}/100`;
  }
  return `${formatNumberFr(value)}\u00A0€/an`;
}

export function formatRoundDelta(diff: number, mode: RoundMode): string {
  const abs = Math.abs(Math.round(diff));
  if (mode === 'ia') {
    return `+${abs} pts IA`;
  }
  return `+${formatNumberFr(abs)}\u00A0€/an`;
}

export function getRoundGap(jobA: JobEntry, jobB: JobEntry, mode: RoundMode): number {
  return Math.abs(getRoundMetricValue(jobA, mode) - getRoundMetricValue(jobB, mode));
}

function isFlagshipJob(job: JobEntry): boolean {
  return !job.id.startsWith('rome-');
}

function isValidJob(job: JobEntry): boolean {
  return Boolean(
    job &&
      job.id &&
      job.romeCode &&
      job.title &&
      Number.isFinite(job.aiImpactShortTerm) &&
      Number.isFinite(job.salaryBrutAnnual) &&
      job.salaryBrutAnnual > 0
  );
}

function shuffleInPlace<T>(items: T[]): T[] {
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    const tmp = items[i];
    items[i] = items[j];
    items[j] = tmp;
  }
  return items;
}

function pickPairFromPool(
  pool: JobEntry[],
  usedRomeCodes: Set<string>,
  usedIds: Set<string>,
  roundMode: RoundMode,
  minGap: number
): [JobEntry, JobEntry] | null {
  const available = pool.filter(
    (job) => !usedRomeCodes.has(job.romeCode) && !usedIds.has(job.id)
  );
  if (available.length < 2) return null;

  const candidates = shuffleInPlace([...available]);
  for (let i = 0; i < candidates.length; i += 1) {
    const a = candidates[i];
    for (let j = i + 1; j < candidates.length; j += 1) {
      const b = candidates[j];
      if (a.romeCode === b.romeCode) continue;
      if (getRoundGap(a, b, roundMode) >= minGap) {
        return [a, b];
      }
    }
  }
  return null;
}

export function generateGameRounds(
  jobs: JobEntry[],
  mode: GameMode,
  count = 10
): GameRound[] {
  const validJobs = jobs.filter(isValidJob);
  if (validJobs.length < 2 || count <= 0) return [];

  // Priority tiers:
  // 1. Flagship (non-rome-*) + annualOpenings >= 500
  // 2. Flagship (any openings)
  // 3. Any job + annualOpenings >= 500
  // 4. All valid jobs
  const tier1 = validJobs.filter(
    (j) => isFlagshipJob(j) && j.annualOpenings >= FLAGSHIP_OPENINGS_THRESHOLD
  );
  const tier2 = validJobs.filter((j) => isFlagshipJob(j));
  const tier3 = validJobs.filter((j) => j.annualOpenings >= FLAGSHIP_OPENINGS_THRESHOLD);
  const tiers = [tier1, tier2, tier3, validJobs];

  const usedRomeCodes = new Set<string>();
  const usedIds = new Set<string>();
  const rounds: GameRound[] = [];

  for (let idx = 0; idx < count; idx += 1) {
    const roundMode: RoundMode =
      mode === 'mixed' ? (idx % 2 === 0 ? 'ia' : 'salary') : mode;
    const minGap = roundMode === 'ia' ? MIN_IA_GAP : MIN_SALARY_GAP;

    let pair: [JobEntry, JobEntry] | null = null;
    for (const pool of tiers) {
      pair = pickPairFromPool(pool, usedRomeCodes, usedIds, roundMode, minGap);
      if (pair) break;
    }

    // Last-resort fallback if strict gap cannot be met with remaining unique ROME codes
    if (!pair) {
      pair = pickPairFromPool(validJobs, usedRomeCodes, usedIds, roundMode, 1);
    }
    if (!pair) break;

    const [rawA, rawB] = pair;
    // Randomize left/right position
    const swap = Math.random() < 0.5;
    const jobA = swap ? rawB : rawA;
    const jobB = swap ? rawA : rawB;

    usedRomeCodes.add(jobA.romeCode);
    usedRomeCodes.add(jobB.romeCode);
    usedIds.add(jobA.id);
    usedIds.add(jobB.id);

    const valA = getRoundMetricValue(jobA, roundMode);
    const valB = getRoundMetricValue(jobB, roundMode);
    const winner: 'a' | 'b' = valA >= valB ? 'a' : 'b';
    const gap = Math.abs(valA - valB);

    rounds.push({
      id: `${roundMode}-${idx + 1}-${jobA.id}-${jobB.id}`,
      mode: roundMode,
      jobA,
      jobB,
      winner,
      metricLabel: getModeQuestion(roundMode),
      deltaLabel: formatRoundDelta(gap, roundMode),
    });
  }

  return rounds;
}

export function getGameRank(score: number): GameRank {
  if (score >= 9) {
    return {
      label: 'Oracle du marché',
      emoji: '🔮',
      subtitle: 'Vous anticipez 2027 mieux que les rapports officiels.',
      tone: 'legend',
    };
  }
  if (score >= 7) {
    return {
      label: 'Stratège 2035',
      emoji: '🧠',
      subtitle: 'Solide instinct sur les salaires et le risque IA.',
      tone: 'strong',
    };
  }
  if (score >= 5) {
    return {
      label: 'Fin observateur',
      emoji: '👀',
      subtitle: 'Vous repérez déjà les grandes tendances du marché.',
      tone: 'solid',
    };
  }
  if (score >= 3) {
    return {
      label: 'Apprenti analyste',
      emoji: '📊',
      subtitle: 'Encore quelques surprises avant de maîtriser les écarts.',
      tone: 'learning',
    };
  }
  return {
    label: 'Touriste du marché',
    emoji: '🧭',
    subtitle: 'Le marché de l’emploi réserve décidément de gros twists.',
    tone: 'rookie',
  };
}

export function pickCraziestDuel(
  rounds: GameRound[],
  answers: Array<boolean | null>
): GameRound | null {
  if (rounds.length === 0) return null;

  // Prefer the biggest relative surprise (or largest normalized gap)
  let bestRound = rounds[0];
  let bestScore = -1;

  for (let i = 0; i < rounds.length; i += 1) {
    const r = rounds[i];
    const gap = getRoundGap(r.jobA, r.jobB, r.mode);
    const normalized = r.mode === 'ia' ? gap / 60 : gap / 40000;
    // Slightly boost rounds the player missed for storytelling spice
    const surpriseBoost = answers[i] === false ? 0.35 : 0;
    const total = normalized + surpriseBoost;
    if (total > bestScore) {
      bestScore = total;
      bestRound = r;
    }
  }

  return bestRound;
}

const DEFAULT_BEST_STATS: GameBestStats = {
  bestScore: 0,
  bestStreak: 0,
  gamesPlayed: 0,
};

export function readGameBest(): GameBestStats {
  if (typeof window === 'undefined') return { ...DEFAULT_BEST_STATS };
  try {
    const raw = window.localStorage.getItem(GAME_BEST_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BEST_STATS };
    const parsed = JSON.parse(raw) as Partial<GameBestStats>;
    return {
      bestScore:
        typeof parsed.bestScore === 'number' && Number.isFinite(parsed.bestScore)
          ? Math.max(0, Math.round(parsed.bestScore))
          : 0,
      bestStreak:
        typeof parsed.bestStreak === 'number' && Number.isFinite(parsed.bestStreak)
          ? Math.max(0, Math.round(parsed.bestStreak))
          : 0,
      gamesPlayed:
        typeof parsed.gamesPlayed === 'number' && Number.isFinite(parsed.gamesPlayed)
          ? Math.max(0, Math.round(parsed.gamesPlayed))
          : 0,
    };
  } catch {
    return { ...DEFAULT_BEST_STATS };
  }
}

export function saveGameBest(
  score: number,
  maxStreak: number
): { stats: GameBestStats; isNewBestScore: boolean; isNewBestStreak: boolean } {
  const prev = readGameBest();
  const safeScore = Math.max(0, Math.round(score));
  const safeStreak = Math.max(0, Math.round(maxStreak));

  const isNewBestScore = safeScore > prev.bestScore;
  const isNewBestStreak = safeStreak > prev.bestStreak;

  const stats: GameBestStats = {
    bestScore: Math.max(prev.bestScore, safeScore),
    bestStreak: Math.max(prev.bestStreak, safeStreak),
    gamesPlayed: prev.gamesPlayed + 1,
  };

  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(GAME_BEST_STORAGE_KEY, JSON.stringify(stats));
    } catch {
      // Ignore storage quota or privacy-mode errors safely.
    }
  }

  return { stats, isNewBestScore, isNewBestStreak };
}
