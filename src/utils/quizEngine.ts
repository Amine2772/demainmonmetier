import { getSectorLabel } from '../data';
import type { JobEntry, SectorId } from '../types/job';

export type WorkModeAnswer = 'screen' | 'hybrid' | 'human' | 'field';
export type RepetitivenessAnswer = 'low' | 'medium' | 'high' | 'very-high';
export type EducationAnswer = 'sans-bac-plus-3' | 'bac-plus-3' | 'bac-plus-5' | 'any';
export type SalaryBracketAnswer = 'under-30k' | '30k-42k' | '42k-60k' | 'over-60k';
export type SuperpowerAnswer = 'empathy' | 'hands' | 'strategy' | 'creative';

export type QuizQuestionKey =
  | 'workMode'
  | 'repetitiveness'
  | 'education'
  | 'salaryBracket'
  | 'superpower';

export type QuizArchetypeTone = 'safe' | 'moderate' | 'warn' | 'critical';

export type QuizOptionIconKey =
  | 'monitor'
  | 'layers'
  | 'users'
  | 'wrench'
  | 'spark'
  | 'shuffle'
  | 'repeat'
  | 'cpu'
  | 'tool'
  | 'award'
  | 'graduation'
  | 'compass'
  | 'coins-1'
  | 'coins-2'
  | 'coins-3'
  | 'coins-4'
  | 'heart'
  | 'precision'
  | 'target'
  | 'blueprint';

export interface QuizAnswers {
  workMode: WorkModeAnswer;
  repetitiveness: RepetitivenessAnswer;
  education: EducationAnswer;
  salaryBracket: SalaryBracketAnswer;
  superpower: SuperpowerAnswer;
}

export interface QuizOption<V extends string = string> {
  value: V;
  label: string;
  hint: string;
  icon: QuizOptionIconKey;
}

export interface QuizQuestion {
  key: QuizQuestionKey;
  stepNumber: number;
  prompt: string;
  subtitle: string;
  options: QuizOption[];
}

export interface QuizRecommendedJob {
  job: JobEntry;
  whyMatch: string;
  salaryDeltaAnnual: number;
}

export interface QuizResult {
  answers: QuizAnswers;
  personalScore2027: number;
  personalScore2035: number;
  archetype: string;
  tone: QuizArchetypeTone;
  tagline: string;
  advice: string;
  userSalaryMidpoint: number;
  recommendedJobs: QuizRecommendedJob[];
}

export const QUIZ_QUESTIONS: readonly QuizQuestion[] = [
  {
    key: 'workMode',
    stepNumber: 1,
    prompt: 'Votre quotidien ressemble surtout à…',
    subtitle: 'L’environnement réel où vous passez la majorité de votre semaine.',
    options: [
      {
        value: 'screen',
        label: 'Écran & bureau',
        hint: 'Tableurs, rédaction, code, dossiers numériques',
        icon: 'monitor',
      },
      {
        value: 'hybrid',
        label: 'Mix bureau & terrain',
        hint: 'Coordination, clients, chantiers ou déplacements',
        icon: 'layers',
      },
      {
        value: 'human',
        label: 'Contact humain, soin, conseil',
        hint: 'Accompagnement, pédagogie, relation directe',
        icon: 'users',
      },
      {
        value: 'field',
        label: 'Terrain, technique, manuel',
        hint: 'Interventions physiques, outils, installations',
        icon: 'wrench',
      },
    ],
  },
  {
    key: 'repetitiveness',
    stepNumber: 2,
    prompt: 'Quelle part de vos tâches suit une routine prévisible\u00A0?',
    subtitle: 'Plus une tâche suit des règles stables, plus l’IA l’absorbe rapidement.',
    options: [
      {
        value: 'low',
        label: '< 20\u00A0%',
        hint: 'Imprévus constants, adaptation permanente',
        icon: 'spark',
      },
      {
        value: 'medium',
        label: '20–50\u00A0%',
        hint: 'Un socle structuré et des cas variés',
        icon: 'shuffle',
      },
      {
        value: 'high',
        label: '50–75\u00A0%',
        hint: 'Procédures régulières et modèles récurrents',
        icon: 'repeat',
      },
      {
        value: 'very-high',
        label: '> 75\u00A0%',
        hint: 'Saisie, tri, reporting ou scripts standardisés',
        icon: 'cpu',
      },
    ],
  },
  {
    key: 'education',
    stepNumber: 3,
    prompt: 'Votre niveau de diplôme (actuel ou visé)\u00A0?',
    subtitle: 'Pour cibler des métiers protégés réellement accessibles pour vous.',
    options: [
      {
        value: 'sans-bac-plus-3',
        label: 'Sans Bac+3 / CAP–Bac+2',
        hint: 'CAP, Bac pro, BTS, BUT ou parcours autodidacte',
        icon: 'tool',
      },
      {
        value: 'bac-plus-3',
        label: 'Bac+3 / Licence',
        hint: 'Licence, Bachelor ou diplôme d’État',
        icon: 'award',
      },
      {
        value: 'bac-plus-5',
        label: 'Bac+5 / Master / Ingénieur',
        hint: 'Master, grande école ou doctorat',
        icon: 'graduation',
      },
      {
        value: 'any',
        label: 'Ouvert à une reconversion courte',
        hint: 'Titre pro, CPF ou passerelle de 6 à 12 mois',
        icon: 'compass',
      },
    ],
  },
  {
    key: 'salaryBracket',
    stepNumber: 4,
    prompt: 'Votre salaire brut annuel actuel (ou visé)\u00A0?',
    subtitle: 'Nous comparons les rémunérations brutes pour viser mieux payé.',
    options: [
      {
        value: 'under-30k',
        label: '< 30\u00A0000\u00A0€',
        hint: 'Moins de 1\u00A0950\u00A0€ net / mois',
        icon: 'coins-1',
      },
      {
        value: '30k-42k',
        label: '30\u00A0000–42\u00A0000\u00A0€',
        hint: 'Environ 1\u00A0950 à 2\u00A0730\u00A0€ net / mois',
        icon: 'coins-2',
      },
      {
        value: '42k-60k',
        label: '42\u00A0000–60\u00A0000\u00A0€',
        hint: 'Environ 2\u00A0730 à 3\u00A0900\u00A0€ net / mois',
        icon: 'coins-3',
      },
      {
        value: 'over-60k',
        label: '> 60\u00A0000\u00A0€',
        hint: 'Plus de 3\u00A0900\u00A0€ net / mois',
        icon: 'coins-4',
      },
    ],
  },
  {
    key: 'superpower',
    stepNumber: 5,
    prompt: 'Votre vrai point fort face à une machine\u00A0?',
    subtitle: 'Ce qui fera votre valeur durable dans les 10 prochaines années.',
    options: [
      {
        value: 'empathy',
        label: 'Empathie, soin & pédagogie',
        hint: 'Écoute fine, lien de confiance, accompagnement',
        icon: 'heart',
      },
      {
        value: 'hands',
        label: 'Précision manuelle & dépannage',
        hint: 'Geste sûr, diagnostic terrain, savoir-faire concret',
        icon: 'precision',
      },
      {
        value: 'strategy',
        label: 'Décision, négo & management',
        hint: 'Arbitrage, leadership, responsabilité d’équipe',
        icon: 'target',
      },
      {
        value: 'creative',
        label: 'Conception complexe & sur-mesure',
        hint: 'Ingénierie, création unique, projets d’ensemble',
        icon: 'blueprint',
      },
    ],
  },
];

const WORK_MODE_WEIGHT: Record<WorkModeAnswer, number> = {
  screen: 24,
  hybrid: 10,
  human: -4,
  field: -10,
};

const REPETITIVENESS_WEIGHT: Record<RepetitivenessAnswer, number> = {
  low: -10,
  medium: 4,
  high: 20,
  'very-high': 32,
};

const EDUCATION_WEIGHT: Record<EducationAnswer, number> = {
  'sans-bac-plus-3': -2,
  'bac-plus-3': 4,
  'bac-plus-5': 6,
  any: 0,
};

const SALARY_WEIGHT: Record<SalaryBracketAnswer, number> = {
  'under-30k': 2,
  '30k-42k': 4,
  '42k-60k': 2,
  'over-60k': -2,
};

const SUPERPOWER_WEIGHT: Record<SuperpowerAnswer, number> = {
  empathy: -8,
  hands: -10,
  strategy: -2,
  creative: 2,
};

const WORK_MODE_DRIFT_2035: Record<WorkModeAnswer, number> = {
  screen: 14,
  hybrid: 11,
  human: 8,
  field: 7,
};

const REPETITIVENESS_DRIFT_2035: Record<RepetitivenessAnswer, number> = {
  low: 0,
  medium: 1,
  high: 3,
  'very-high': 4,
};

const SALARY_MIDPOINTS: Record<SalaryBracketAnswer, number> = {
  'under-30k': 26000,
  '30k-42k': 36000,
  '42k-60k': 50000,
  'over-60k': 68000,
};

const SUPERPOWER_PRIMARY_SECTORS: Record<SuperpowerAnswer, SectorId[]> = {
  empathy: ['sante-medical', 'enseignement-recherche', 'services-personne', 'juridique-admin-rh'],
  hands: ['btp-artisanat', 'industrie-energie', 'tech-numerique', 'agriculture-environnement'],
  strategy: [
    'btp-artisanat',
    'hotellerie-restauration',
    'juridique-admin-rh',
    'marketing-com-media',
    'enseignement-recherche',
  ],
  creative: [
    'btp-artisanat',
    'marketing-com-media',
    'hotellerie-restauration',
    'agriculture-environnement',
    'tech-numerique',
  ],
};

const SUPERPOWER_SECONDARY_SECTORS: Record<SuperpowerAnswer, SectorId[]> = {
  empathy: ['commerce-vente', 'hotellerie-restauration'],
  hands: ['hotellerie-restauration', 'transport-logistique', 'commerce-vente'],
  strategy: ['industrie-energie', 'agriculture-environnement', 'commerce-vente', 'sante-medical'],
  creative: ['industrie-energie', 'commerce-vente', 'sante-medical'],
};

const SUPERPOWER_KEYWORDS: Record<SuperpowerAnswer, string[]> = {
  empathy: [
    'infirmier',
    'kiné',
    'sage-femme',
    'médecin',
    'psychologue',
    'orthophoniste',
    'ergothérapeute',
    'éducateur',
    'social',
    'enseignant',
    'professeur',
    'soignant',
  ],
  hands: [
    'technicien',
    'électricien',
    'plombier',
    'cvc',
    'mécanicien',
    'maintenance',
    'charpentier',
    'couvreur',
    'menuisier',
    'fibre',
    'datacenter',
    'soudeur',
    'chaudronnier',
  ],
  strategy: [
    'chef',
    'conducteur',
    'directeur',
    'commissaire',
    'ingénieur',
    'proviseur',
    'responsable',
    'diagnostiqueur',
    'technico-commercial',
  ],
  creative: [
    'ingénieur',
    'ébéniste',
    'chef',
    'régisseur',
    'son',
    'événementiel',
    'paysagiste',
    'pâtissier',
    'traiteur',
    'sommelier',
    'boulanger',
    'charpentier',
  ],
};

const SUPERPOWER_WHY_PREFIX: Record<SuperpowerAnswer, string> = {
  empathy: 'Valorise votre sens humain',
  hands: 'Capitalise sur votre maîtrise technique et terrain',
  strategy: 'Exploite votre capacité à décider et piloter',
  creative: 'Met à profit votre sens du sur-mesure et de la conception',
};

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, Math.round(value)));
}

function getArchetypeMeta(score2027: number): {
  archetype: string;
  tone: QuizArchetypeTone;
  tagline: string;
  advice: string;
} {
  if (score2027 <= 24) {
    return {
      archetype: 'Forteresse Humaine',
      tone: 'safe',
      tagline:
        'Votre profil repose sur des atouts physiques ou relationnels très difficiles à automatiser.',
      advice:
        'Capitalisez sur votre présence humaine et utilisez l’IA uniquement pour alléger vos tâches administratives.',
    };
  }
  if (score2027 <= 44) {
    return {
      archetype: 'Hybride Résilient',
      tone: 'moderate',
      tagline:
        'L’IA va transformer vos outils du quotidien, sans menacer le cœur de votre valeur ajoutée.',
      advice:
        'Prenez une longueur d’avance en pilotant les outils IA tout en consolidant votre expertise terrain ou conseil.',
    };
  }
  if (score2027 <= 64) {
    return {
      archetype: 'Zone de Pivot',
      tone: 'warn',
      tagline:
        'Une part importante de vos tâches récurrentes est déjà automatisable à horizon 2027–2028.',
      advice:
        'C’est le moment idéal pour évoluer vers des responsabilités plus humaines, terrain ou mieux protégées.',
    };
  }
  return {
    archetype: 'Haute Exposition IA',
    tone: 'critical',
    tagline:
      'Vos tâches actuelles sont directement exposées aux agents IA et à l’automatisation logicielle.',
    advice:
      'Anticipez sans attendre\u00A0: préparez une passerelle vers un métier protégé qui recrute et paie mieux.',
  };
}

function formatOpeningsCompact(openings: number): string {
  const formatted = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(
    Math.round(openings)
  );
  return `${formatted}\u00A0recrutements/an`;
}

function buildWhyMatch(job: JobEntry, answers: QuizAnswers, salaryDeltaAnnual: number): string {
  const prefix = SUPERPOWER_WHY_PREFIX[answers.superpower];
  const sectorLabel = getSectorLabel(job.sector);
  const accessNote =
    (answers.education === 'sans-bac-plus-3' || answers.education === 'any') &&
    job.educationLevel === 'sans-bac-plus-3'
      ? `accessible ${job.diplomaLabel.toLowerCase()}`
      : `${job.aiImpactLongTerm}\u00A0% d’exposition IA en 2035`;

  if (salaryDeltaAnnual >= 4000) {
    return `${prefix} dans un secteur porteur (${sectorLabel}), ${accessNote}, avec ${formatOpeningsCompact(job.annualOpenings)}.`;
  }
  return `${prefix} (${sectorLabel})\u00A0: seulement ${job.aiImpactLongTerm}\u00A0% d’exposition en 2035 et ${formatOpeningsCompact(job.annualOpenings)}.`;
}

function scoreCandidateJob(
  job: JobEntry,
  answers: QuizAnswers,
  userMidpoint: number
): number {
  let score = 0;

  // 1. Protection IA (plus c'est bas, mieux c'est)
  score += (30 - job.aiImpactLongTerm) * 1.15;
  score += (20 - job.aiImpactShortTerm) * 0.6;

  // 2. Réalisme diplôme
  const prefersShortTrack =
    answers.education === 'sans-bac-plus-3' || answers.education === 'any';
  if (prefersShortTrack) {
    score += job.educationLevel === 'sans-bac-plus-3' ? 42 : -18;
  } else if (answers.education === 'bac-plus-3') {
    score += job.educationLevel === 'bac-plus-3-et-plus' ? 16 : 6;
  } else {
    // bac-plus-5
    score += job.educationLevel === 'bac-plus-3-et-plus' ? 24 : 2;
  }

  // 3. Alignement point fort (secteur + mots-clés du titre)
  const primarySectors = SUPERPOWER_PRIMARY_SECTORS[answers.superpower];
  const secondarySectors = SUPERPOWER_SECONDARY_SECTORS[answers.superpower];
  if (primarySectors.includes(job.sector)) {
    score += 28;
  } else if (secondarySectors.includes(job.sector)) {
    score += 12;
  }

  const lowerTitle = job.title.toLowerCase();
  const keywords = SUPERPOWER_KEYWORDS[answers.superpower];
  if (keywords.some((kw) => lowerTitle.includes(kw))) {
    score += 15;
  }

  // 4. Salaire attractif (et bonus si supérieur à la tranche de l'utilisateur)
  const salaryScore = Math.min(34, Math.max(0, (job.salaryBrutAnnual - 24000) / 1400));
  score += salaryScore;
  if (job.salaryBrutAnnual >= userMidpoint) {
    score += 14;
  } else if (job.salaryBrutAnnual >= userMidpoint - 3000) {
    score += 5;
  }

  // 5. Volume de recrutements annuels (échelle logarithmique pour ne pas écraser le salaire)
  score += Math.min(20, Math.log10(Math.max(100, job.annualOpenings)) * 4.2);

  // 6. Tendance emploi
  if (job.employmentTrend === 'forte-hausse') score += 8;
  else if (job.employmentTrend === 'hausse') score += 4;

  // 7. Léger bonus cohérence mode de travail pour transition crédible
  if (answers.workMode === 'field' && (job.sector === 'btp-artisanat' || job.sector === 'industrie-energie')) {
    score += 4;
  } else if (answers.workMode === 'human' && (job.sector === 'sante-medical' || job.sector === 'enseignement-recherche')) {
    score += 4;
  }

  // 8. Légère préférence pour les fiches phares et les métiers qui recrutent (>= 500/an)
  if (!job.id.startsWith('rome-')) {
    score += 10;
  }
  if (job.annualOpenings >= 500) {
    score += 6;
  } else {
    score -= 10;
  }

  return score;
}

function pickTopRecommendedJobs(
  answers: QuizAnswers,
  allJobs: JobEntry[],
  userMidpoint: number
): QuizRecommendedJob[] {
  const strictlyProtected = allJobs.filter((job) => job.aiImpactLongTerm <= 28);
  const basePool =
    strictlyProtected.length >= 3
      ? strictlyProtected
      : allJobs.filter((job) => job.aiImpactLongTerm <= 35);
  const pool = basePool.length >= 3 ? basePool : allJobs;

  const ranked = pool
    .map((job) => ({
      job,
      rankScore: scoreCandidateJob(job, answers, userMidpoint),
    }))
    .sort((a, b) => {
      if (b.rankScore !== a.rankScore) return b.rankScore - a.rankScore;
      if (b.job.salaryBrutAnnual !== a.job.salaryBrutAnnual) {
        return b.job.salaryBrutAnnual - a.job.salaryBrutAnnual;
      }
      return b.job.annualOpenings - a.job.annualOpenings;
    });

  const selected: JobEntry[] = [];
  const usedIds = new Set<string>();
  const usedRomeCodes = new Set<string>();
  const usedIscoPrefixes = new Set<string>();
  const sectorCounts = new Map<SectorId, number>();

  // Premier passage : dédoublonnage ROME/ISCO-4 + max 2 métiers d'un même secteur
  for (const item of ranked) {
    if (selected.length >= 3) break;
    if (usedIds.has(item.job.id)) continue;
    const romeKey = item.job.romeCode.trim().toUpperCase();
    const iscoKey = item.job.iscoCode ? item.job.iscoCode.trim().slice(0, 4) : '';
    if (romeKey && usedRomeCodes.has(romeKey)) continue;
    if (iscoKey && usedIscoPrefixes.has(iscoKey)) continue;
    const count = sectorCounts.get(item.job.sector) ?? 0;
    if (count >= 2) continue;

    selected.push(item.job);
    usedIds.add(item.job.id);
    if (romeKey) usedRomeCodes.add(romeKey);
    if (iscoKey) usedIscoPrefixes.add(iscoKey);
    sectorCounts.set(item.job.sector, count + 1);
  }

  // Complément si moins de 3 métiers sélectionnés
  for (const item of ranked) {
    if (selected.length >= 3) break;
    if (usedIds.has(item.job.id)) continue;
    selected.push(item.job);
    usedIds.add(item.job.id);
  }

  return selected.map((job) => {
    const salaryDeltaAnnual = Math.round(job.salaryBrutAnnual - userMidpoint);
    return {
      job,
      whyMatch: buildWhyMatch(job, answers, salaryDeltaAnnual),
      salaryDeltaAnnual,
    };
  });
}

export function evaluateQuiz(answers: QuizAnswers, allJobs: JobEntry[]): QuizResult {
  let raw2027 =
    18 +
    WORK_MODE_WEIGHT[answers.workMode] +
    REPETITIVENESS_WEIGHT[answers.repetitiveness] +
    EDUCATION_WEIGHT[answers.education] +
    SALARY_WEIGHT[answers.salaryBracket] +
    SUPERPOWER_WEIGHT[answers.superpower];

  if (
    answers.workMode === 'screen' &&
    (answers.repetitiveness === 'high' || answers.repetitiveness === 'very-high')
  ) {
    raw2027 += 12;
  }

  if (answers.workMode === 'field' && answers.superpower === 'hands') {
    raw2027 -= 4;
  }

  const personalScore2027 = clamp(raw2027, 6, 90);
  const drift2035 =
    WORK_MODE_DRIFT_2035[answers.workMode] +
    REPETITIVENESS_DRIFT_2035[answers.repetitiveness];
  const personalScore2035 = clamp(
    personalScore2027 + drift2035,
    personalScore2027 + 5,
    95
  );

  const meta = getArchetypeMeta(personalScore2027);
  const userSalaryMidpoint = SALARY_MIDPOINTS[answers.salaryBracket];
  const recommendedJobs = pickTopRecommendedJobs(answers, allJobs, userSalaryMidpoint);

  return {
    answers,
    personalScore2027,
    personalScore2035,
    archetype: meta.archetype,
    tone: meta.tone,
    tagline: meta.tagline,
    advice: meta.advice,
    userSalaryMidpoint,
    recommendedJobs,
  };
}
