import { getSectorLabel } from '../data/index';
import type { JobEntry, SectorId } from '../types/job';

export type ReconversionEnvironment = 'tous' | 'bureau' | 'terrain' | 'humain';
export type ReconversionMaxTraining = '6m' | '1an' | '2ans' | 'libre';
export type ReconversionBadge = 'Passerelle directe' | 'Haute sécurité IA';

export interface ReconversionParams {
  sourceJob: JobEntry | null;
  environment: ReconversionEnvironment;
  maxTraining: ReconversionMaxTraining;
  minSalaryBrut: number;
  maxAiExposure?: number;
  limit?: number;
}

export interface ReconversionRecommendation {
  job: JobEntry;
  compatibilityScore: number;
  badge: ReconversionBadge;
  brutDelta: number;
  netMonthlyDelta: number;
  aiGainPts: number;
  trainingBucket: Exclude<ReconversionMaxTraining, 'libre'> | 'long';
  trainingEstimate: string;
  transferableSkills: string[];
  environment: Exclude<ReconversionEnvironment, 'tous'>;
  sectorLabel: string;
  isFlagship: boolean;
}

const DEFAULT_MAX_AI_EXPOSURE = 25;
const DEFAULT_LIMIT = 6;
const MIN_PREFERRED_OPENINGS = 500;

function normalizeText(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isFlagshipJob(job: JobEntry): boolean {
  return !job.sourceNote.startsWith('France Travail ROME 4.0 (v463)');
}

/**
 * Niveau de diplôme ordinal (0 à 5) déduit de diplomaLabel / educationLevel.
 */
function inferDiplomaTier(job: JobEntry): number {
  const label = normalizeText(job.diplomaLabel);

  if (
    label.includes('doctorat') ||
    label.includes('bac 7') ||
    label.includes('bac 8') ||
    label.includes('bac 6') ||
    label.includes('medecin') ||
    label.includes('diplome d etat de docteur') ||
    label.includes('niveau 8')
  ) {
    return 5;
  }
  if (
    label.includes('bac 5') ||
    label.includes('master') ||
    label.includes('ingenieur') ||
    label.includes('niveau 7') ||
    label.includes('ecole de commerce')
  ) {
    return 4;
  }
  if (
    label.includes('bac 3') ||
    label.includes('bac 4') ||
    label.includes('licence') ||
    label.includes('bachelor') ||
    label.includes('niveau 6')
  ) {
    return 3;
  }
  if (
    label.includes('bac 2') ||
    label.includes('bts') ||
    label.includes('but') ||
    label.includes('dut') ||
    label.includes('niveau 5')
  ) {
    return 2;
  }
  if (
    label.includes('bac pro') ||
    label.includes('brevet professionnel') ||
    label.includes('niveau 4') ||
    label.includes('cap') ||
    label.includes('bep') ||
    label.includes('titre professionnel') ||
    label.includes('niveau 3')
  ) {
    return 1;
  }
  if (label.includes('sans diplome') || label.includes('formation terrain')) {
    return 0;
  }

  return job.educationLevel === 'bac-plus-3-et-plus' ? 3 : 1;
}

/**
 * Heuristique d'environnement de travail à partir du secteur, du titre et du code ROME.
 */
export function inferJobEnvironment(
  job: JobEntry
): Exclude<ReconversionEnvironment, 'tous'> {
  const titleNorm = normalizeText(job.title);
  const romePrefix = job.romeCode.charAt(0).toUpperCase();

  // Indices explicites dans le titre
  if (
    /(infirmier|medecin|aide soignant|kine|osteopathe|psychologue|ergotherapeute|orthophoniste|sage femme|educateur|assistant social|formateur|enseignant|professeur|coach|auxiliaire|puericultrice|accompagnant|social|soignant|therapeute|conseiller insertion|mediateur)/.test(
      titleNorm
    )
  ) {
    return 'humain';
  }
  if (
    /(electricien|plombier|chauffagiste|menuisier|macon|charpentier|couvreur|soudeur|mecanicien|technicien maintenance|agriculteur|paysagiste|jardinier|foret|conducteur|chauffeur|cuisinier|boulanger|patissier|boucher|chantier|frigoriste|climaticien|couvreur|peintre batiment|carreleur|serrurier|installateur|depanneur|grutier|cariste|maraicher|eleveur|viticulteur|bucheron)/.test(
      titleNorm
    )
  ) {
    return 'terrain';
  }
  if (
    /(architecte|ingenieur|chef de projet|responsable|directeur|analyste|consultant|charge|gestionnaire|administrateur|controleur|auditeur|juriste|avocat|comptable|developpeur|data|cyber|cloud|strateg)/.test(
      titleNorm
    ) &&
    romePrefix !== 'J' &&
    romePrefix !== 'K'
  ) {
    return 'bureau';
  }

  switch (job.sector) {
    case 'sante-medical':
    case 'services-personne':
    case 'enseignement-recherche':
      return 'humain';
    case 'btp-artisanat':
    case 'industrie-energie':
    case 'transport-logistique':
    case 'agriculture-environnement':
    case 'hotellerie-restauration':
      return 'terrain';
    case 'tech-numerique':
    case 'finance-assurance':
    case 'juridique-admin-rh':
    case 'marketing-com-media':
    case 'commerce-vente':
    default:
      if (romePrefix === 'J' || romePrefix === 'K') return 'humain';
      if (['A', 'B', 'F', 'G', 'H', 'I', 'N'].includes(romePrefix)) return 'terrain';
      return 'bureau';
  }
}

interface TrainingEstimateResult {
  bucket: Exclude<ReconversionMaxTraining, 'libre'> | 'long';
  label: string;
}

const MAX_TRAINING_ORDER: Record<ReconversionMaxTraining, number> = {
  '6m': 1,
  '1an': 2,
  '2ans': 3,
  libre: 4,
};

const BUCKET_ORDER: Record<TrainingEstimateResult['bucket'], number> = {
  '6m': 1,
  '1an': 2,
  '2ans': 3,
  long: 4,
};

/**
 * Estime la durée de reconversion à partir de l'écart de niveau de diplôme,
 * du secteur et de la proximité ROME entre métier source et cible.
 */
function estimateTraining(
  sourceJob: JobEntry | null,
  targetJob: JobEntry,
  isDirectTransition: boolean
): TrainingEstimateResult {
  const targetTier = inferDiplomaTier(targetJob);
  const sourceTier = sourceJob ? inferDiplomaTier(sourceJob) : 2;
  const sameSector = sourceJob ? sourceJob.sector === targetJob.sector : false;
  const sameRomeFamily = sourceJob
    ? sourceJob.romeCode.slice(0, 3) === targetJob.romeCode.slice(0, 3)
    : false;
  const targetTitle = normalizeText(targetJob.title);

  // Professions réglementées longues (santé, droit, médecine)
  const requiresLongDegree =
    /(medecin|chirurgien|dentiste|pharmacien|veterinaire|sage femme|avocat|notaire|magistrat|architecte d etat|pilote de ligne)/.test(
      targetTitle
    );

  if (requiresLongDegree && !sameRomeFamily && targetTier >= 4) {
    return { bucket: 'long', label: '3 à 5 ans+ (diplôme d’État)' };
  }

  const tierGap = targetTier - sourceTier;

  if (isDirectTransition && sameRomeFamily && tierGap <= 0) {
    return { bucket: '6m', label: '3 à 6 mois (CPF / VAE)' };
  }

  if (tierGap <= 0 && (sameSector || isDirectTransition)) {
    return { bucket: '6m', label: '3 à 6 mois (CPF / VAE)' };
  }

  if (tierGap <= 0 && targetTier <= 1) {
    return { bucket: '6m', label: '3 à 6 mois (CPF / titre court)' };
  }

  if (tierGap <= 0 && targetTier === 2) {
    return { bucket: '1an', label: '6 à 12 mois (titre pro)' };
  }

  if (tierGap === 1) {
    return sameSector
      ? { bucket: '1an', label: '6 à 12 mois (titre pro)' }
      : { bucket: '2ans', label: '1 à 2 ans (diplôme)' };
  }

  if (tierGap <= 0 && targetTier >= 3) {
    return { bucket: '1an', label: '6 à 12 mois (spécialisation)' };
  }

  if (tierGap === 2) {
    return { bucket: '2ans', label: '1 à 2 ans (diplôme)' };
  }

  if (targetTier >= 5) {
    return { bucket: 'long', label: '3 ans+ (cursus diplômant)' };
  }

  return { bucket: 'long', label: '2 à 3 ans (diplôme / alternance)' };
}

function isListedInSaferTransitions(sourceJob: JobEntry, targetJob: JobEntry): boolean {
  if (!sourceJob.saferTransitions || sourceJob.saferTransitions.length === 0) {
    return false;
  }
  const targetTitle = normalizeText(targetJob.title);
  const targetShort = normalizeText(targetJob.title.split(' / ')[0]);

  return sourceJob.saferTransitions.some((transition) => {
    const tNorm = normalizeText(transition);
    if (!tNorm) return false;
    if (tNorm === targetTitle || tNorm === targetShort) return true;
    if (targetShort.length >= 6 && tNorm.includes(targetShort)) return true;
    if (tNorm.length >= 6 && targetTitle.includes(tNorm)) return true;
    return false;
  });
}

const SECTOR_BRIDGE_SKILLS: Record<SectorId, string[]> = {
  'tech-numerique': ['Analyse de systèmes', 'Résolution de problèmes', 'Culture numérique'],
  'finance-assurance': ['Rigueur chiffrée', 'Gestion du risque', 'Conformité réglementaire'],
  'juridique-admin-rh': ['Organisation dossiers', 'Maîtrise réglementaire', 'Écoute & médiation'],
  'marketing-com-media': ['Communication claire', 'Compréhension client', 'Créativité éditoriale'],
  'commerce-vente': ['Relation client', 'Négociation terrain', 'Diagnostic des besoins'],
  'sante-medical': ['Empathie & soin', 'Gestion des priorités', 'Rigueur protocolaire'],
  'btp-artisanat': ['Diagnostic technique', 'Sens du concret', 'Respect des normes'],
  'industrie-energie': ['Fiabilité technique', 'Sécurité des systèmes', 'Diagnostic de pannes'],
  'transport-logistique': ['Pilotage de flux', 'Sens du terrain', 'Réactivité opérationnelle'],
  'enseignement-recherche': ['Pédagogie', 'Transmission des savoirs', 'Animation de groupe'],
  'hotellerie-restauration': ['Sens du service', 'Gestion du stress', 'Travail en équipe'],
  'agriculture-environnement': ['Autonomie terrain', 'Adaptation aux aléas', 'Vision durable'],
  'services-personne': ['Accompagnement humain', 'Patience & écoute', 'Fiabilité quotidienne'],
};

function shortenSkillLabel(raw: string): string {
  const cleaned = raw.trim().replace(/\.$/, '');
  if (cleaned.length <= 36) return cleaned;
  const words = cleaned.split(/\s+/);
  let out = '';
  for (const word of words) {
    if ((out + ' ' + word).trim().length > 34) break;
    out = (out + ' ' + word).trim();
  }
  return out || cleaned.slice(0, 34);
}

const STOP_WORDS = new Set([
  'dans',
  'avec',
  'pour',
  'plus',
  'sans',
  'chez',
  'vers',
  'entre',
  'sous',
  'leurs',
  'cette',
  'sens',
  'gestion',
  'relation',
  'mise',
  'prise',
]);

function extractTransferableSkills(
  sourceJob: JobEntry | null,
  targetJob: JobEntry,
  isSameSector: boolean
): string[] {
  const skills: string[] = [];
  const seen = new Set<string>();

  const pushUnique = (label: string) => {
    const short = shortenSkillLabel(label);
    const key = normalizeText(short);
    if (!key || seen.has(key)) return;
    seen.add(key);
    skills.push(short);
  };

  if (sourceJob) {
    // 1. Forces humaines avec chevauchement lexical entre source et cible
    const sourceStrengths = sourceJob.humanStrengths ?? [];
    const targetStrengths = targetJob.humanStrengths ?? [];

    for (const sSkill of sourceStrengths) {
      const sWords = normalizeText(sSkill)
        .split(' ')
        .filter((w) => w.length >= 4 && !STOP_WORDS.has(w));
      const overlaps = targetStrengths.some((tSkill) => {
        const tNorm = normalizeText(tSkill);
        return sWords.some((w) => tNorm.includes(w));
      });
      if (overlaps) {
        pushUnique(sSkill);
        if (skills.length >= 2) break;
      }
    }

    // 2. Compétence passerelle du secteur source
    if (skills.length < 3) {
      const bridgeSource = SECTOR_BRIDGE_SKILLS[sourceJob.sector] ?? [];
      for (const b of bridgeSource) {
        if (skills.length >= (isSameSector ? 2 : 1)) break;
        pushUnique(b);
      }
    }
  }

  // 3. Forces humaines concrètes du métier cible
  for (const tSkill of targetJob.humanStrengths ?? []) {
    if (skills.length >= 3) break;
    pushUnique(tSkill);
  }

  // 4. Complément secteur cible
  for (const b of SECTOR_BRIDGE_SKILLS[targetJob.sector] ?? []) {
    if (skills.length >= 3) break;
    pushUnique(b);
  }

  return skills.slice(0, 3);
}

/**
 * Calcule les meilleures recommandations de reconversion « Plan B ».
 */
export function getReconversionRecommendations(
  jobs: JobEntry[],
  params: ReconversionParams
): ReconversionRecommendation[] {
  const {
    sourceJob,
    environment,
    maxTraining,
    minSalaryBrut,
    maxAiExposure = DEFAULT_MAX_AI_EXPOSURE,
    limit = DEFAULT_LIMIT,
  } = params;

  const sourceEnv = sourceJob ? inferJobEnvironment(sourceJob) : null;
  const sourceRomePrefix1 = sourceJob ? sourceJob.romeCode.charAt(0).toUpperCase() : '';
  const sourceRomePrefix3 = sourceJob ? sourceJob.romeCode.slice(0, 3).toUpperCase() : '';
  const maxAllowedOrder = MAX_TRAINING_ORDER[maxTraining];

  // Étape 1 : Filtrage initial des métiers protégés + salaire + environnement
  const eligible = jobs.filter((job) => {
    if (sourceJob && job.id === sourceJob.id) return false;
    if (job.aiImpactShortTerm > maxAiExposure) return false;
    if (job.salaryBrutAnnual < minSalaryBrut) return false;

    if (environment !== 'tous' && inferJobEnvironment(job) !== environment) {
      return false;
    }
    return true;
  });

  // Étape 2 : Déduplication par code ROME (en privilégiant les fiches phares et >= 500 recrutements)
  const bestByRome = new Map<string, JobEntry>();
  for (const job of eligible) {
    const romeKey = job.romeCode.toUpperCase();
    const existing = bestByRome.get(romeKey);
    if (!existing) {
      bestByRome.set(romeKey, job);
      continue;
    }

    const candFlagship = isFlagshipJob(job);
    const existFlagship = isFlagshipJob(existing);
    const candHealthyOpenings = job.annualOpenings >= MIN_PREFERRED_OPENINGS;
    const existHealthyOpenings = existing.annualOpenings >= MIN_PREFERRED_OPENINGS;

    const candListed = sourceJob ? isListedInSaferTransitions(sourceJob, job) : false;
    const existListed = sourceJob ? isListedInSaferTransitions(sourceJob, existing) : false;

    if (candListed && !existListed) {
      bestByRome.set(romeKey, job);
      continue;
    }
    if (existListed && !candListed) continue;

    if (candFlagship && !existFlagship) {
      bestByRome.set(romeKey, job);
      continue;
    }
    if (existFlagship && !candFlagship) continue;

    if (candHealthyOpenings && !existHealthyOpenings) {
      bestByRome.set(romeKey, job);
      continue;
    }
    if (existHealthyOpenings && !candHealthyOpenings) continue;

    // À qualité égale, préférer moins d'exposition IA puis plus de débouchés
    if (
      job.annualOpenings > existing.annualOpenings ||
      (job.annualOpenings === existing.annualOpenings &&
        job.aiImpactShortTerm < existing.aiImpactShortTerm)
    ) {
      bestByRome.set(romeKey, job);
    }
  }

  // Étape 3 : Scoring + filtrage par durée de formation max
  const scored: ReconversionRecommendation[] = [];
  for (const job of bestByRome.values()) {
    const listedDirect = sourceJob ? isListedInSaferTransitions(sourceJob, job) : false;
    const sameSector = sourceJob ? job.sector === sourceJob.sector : false;
    const sameRome1 = sourceJob
      ? job.romeCode.charAt(0).toUpperCase() === sourceRomePrefix1
      : false;
    const sameRome3 = sourceJob
      ? job.romeCode.slice(0, 3).toUpperCase() === sourceRomePrefix3
      : false;

    const isDirect = listedDirect || sameSector || sameRome3 || sameRome1;
    const training = estimateTraining(sourceJob, job, isDirect);

    if (BUCKET_ORDER[training.bucket] > maxAllowedOrder) {
      continue;
    }

    const targetEnv = inferJobEnvironment(job);
    const flagship = isFlagshipJob(job);

    const brutDelta = sourceJob ? job.salaryBrutAnnual - sourceJob.salaryBrutAnnual : 0;
    const netMonthlyDelta = sourceJob
      ? Math.round((job.salaryNetAnnual - sourceJob.salaryNetAnnual) / 12)
      : 0;
    const aiGainPts = sourceJob ? sourceJob.aiImpactShortTerm - job.aiImpactShortTerm : 0;

    // Score de compatibilité (0–100)
    let score = 52;

    if (listedDirect) score += 26;
    else if (sameRome3) score += 20;
    else if (sameSector) score += 15;
    else if (sameRome1) score += 10;

    if (sourceEnv && sourceEnv === targetEnv) score += 6;
    if (flagship) score += 5;

    // Sécurité IA 2027
    score += Math.max(0, Math.round((maxAiExposure - job.aiImpactShortTerm) * 0.65));

    // Recrutements & tendance
    if (job.annualOpenings >= 5000) score += 8;
    else if (job.annualOpenings >= 1500) score += 5;
    else if (job.annualOpenings >= MIN_PREFERRED_OPENINGS) score += 3;
    else score -= 4;

    if (job.employmentTrend === 'forte-hausse') score += 5;
    else if (job.employmentTrend === 'hausse') score += 3;
    else if (job.employmentTrend === 'baisse') score -= 6;

    // Accessibilité formation
    if (training.bucket === '6m') score += 7;
    else if (training.bucket === '1an') score += 4;
    else if (training.bucket === '2ans') score += 1;
    else score -= 6;

    // Bonus salaire si maintien ou hausse par rapport au métier source
    if (sourceJob) {
      if (brutDelta >= 5000) score += 6;
      else if (brutDelta >= 0) score += 4;
      else if (brutDelta >= -5000) score += 1;
      else score -= 3;
    }

    const compatibilityScore = Math.max(25, Math.min(99, Math.round(score)));
    const badge: ReconversionBadge = isDirect ? 'Passerelle directe' : 'Haute sécurité IA';
    const transferableSkills = extractTransferableSkills(sourceJob, job, sameSector);

    scored.push({
      job,
      compatibilityScore,
      badge,
      brutDelta,
      netMonthlyDelta,
      aiGainPts,
      trainingBucket: training.bucket,
      trainingEstimate: training.label,
      transferableSkills,
      environment: targetEnv,
      sectorLabel: getSectorLabel(job.sector),
      isFlagship: flagship,
    });
  }

  return scored
    .sort((a, b) => {
      // Légère priorité aux métiers avec >= 500 recrutements
      const aHealthy = a.job.annualOpenings >= MIN_PREFERRED_OPENINGS ? 1 : 0;
      const bHealthy = b.job.annualOpenings >= MIN_PREFERRED_OPENINGS ? 1 : 0;
      if (b.compatibilityScore !== a.compatibilityScore) {
        return b.compatibilityScore - a.compatibilityScore;
      }
      if (bHealthy !== aHealthy) return bHealthy - aHealthy;
      if (b.isFlagship !== a.isFlagship) return Number(b.isFlagship) - Number(a.isFlagship);
      if (a.job.aiImpactShortTerm !== b.job.aiImpactShortTerm) {
        return a.job.aiImpactShortTerm - b.job.aiImpactShortTerm;
      }
      return b.job.annualOpenings - a.job.annualOpenings;
    })
    .slice(0, Math.max(1, Math.min(12, limit)));
}
