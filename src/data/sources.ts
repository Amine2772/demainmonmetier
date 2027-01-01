import type { FranceBenchmarks, OfficialSource, SectorInfo } from '../types/job';

export const SECTORS: SectorInfo[] = [
  { id: 'tech-numerique', label: 'Tech & Numérique' },
  { id: 'finance-assurance', label: 'Finance & Assurance' },
  { id: 'juridique-admin-rh', label: 'Juridique, Admin & RH' },
  { id: 'marketing-com-media', label: 'Marketing, Com & Médias' },
  { id: 'commerce-vente', label: 'Commerce & Vente' },
  { id: 'sante-medical', label: 'Santé & Médical' },
  { id: 'btp-artisanat', label: 'BTP & Artisanat' },
  { id: 'industrie-energie', label: 'Industrie & Énergie' },
  { id: 'transport-logistique', label: 'Transport & Logistique' },
  { id: 'enseignement-recherche', label: 'Enseignement & Recherche' },
  { id: 'hotellerie-restauration', label: 'Hôtellerie & Restauration' },
  { id: 'agriculture-environnement', label: 'Agriculture & Environnement' },
  { id: 'services-personne', label: 'Services à la personne' },
];

export const OFFICIAL_SOURCES: OfficialSource[] = [
  {
    id: 'insee-bts-2025',
    name: 'Base Tous Salariés — Salaires du secteur privé (EQTP)',
    institution: 'INSEE',
    year: 2025,
    description:
      'Référence officielle des salaires bruts et nets moyens et médians en équivalent temps plein (EQTP) dans le secteur privé en France.',
    url: 'https://www.insee.fr/fr/statistiques/8275639',
  },
  {
    id: 'smic-2027',
    name: 'Salaire minimum interprofessionnel de croissance (SMIC)',
    institution: 'INSEE / Ministère du Travail',
    year: 2027,
    description:
      'Plancher légal horaire, mensuel et annuel en brut et net sur la base de 35 heures hebdomadaires (en vigueur depuis déc. 2026, inchangé au 1er janv. 2027 : 12,51 €/h brut, 1 897,35 €/mois brut).',
    url: 'https://www.insee.fr/fr/statistiques/1375188',
  },
  {
    id: 'dares-metiers-2030',
    name: 'Les Métiers en 2030',
    institution: 'DARES & France Stratégie',
    year: 2022,
    description:
      'Projections nationales de l’emploi et des besoins de recrutement annuels (760 000 postes/an en moyenne, dont 2/3 liés aux départs en retraite).',
    url: 'https://dares.travail-emploi.gouv.fr/publication/les-metiers-en-2030',
  },
  {
    id: 'france-travail-bmo-2025',
    name: 'Enquête Besoins en Main-d’Œuvre (BMO)',
    institution: 'France Travail & CRÉDOC',
    year: 2025,
    description:
      'Recensement annuel des projets de recrutement, tensions de main-d’œuvre et difficultés anticipées par métier et par bassin d’emploi.',
    url: 'https://statistiques.francetravail.org/bmo',
  },
  {
    id: 'comite-ia-2024',
    name: 'IA : Notre ambition pour la France',
    institution: 'Comité de l’intelligence artificielle générative',
    year: 2024,
    description:
      'Rapport national évaluant les gains de productivité, les transformations de compétences et les leviers d’adoption de l’IA générative en France.',
    url: 'https://www.economie.gouv.fr/comite-de-lintelligence-artificielle-generative',
  },
  {
    id: 'fmi-gen-ai-2024',
    name: 'Gen-AI: Artificial Intelligence and the Future of Work',
    institution: 'FMI (IMF)',
    year: 2024,
    description:
      'Étude macroéconomique estimant que près de 60 % des emplois dans les économies avancées sont exposés à l’IA (complémentarité ou substitution).',
    url: 'https://www.imf.org/en/Publications/Staff-Discussion-Notes/Issues/2024/01/14/Gen-AI-Artificial-Intelligence-and-the-Future-of-Work-542379',
  },
  {
    id: 'ocde-employment-2024',
    name: 'Employment Outlook — AI & Jobs',
    institution: 'OCDE',
    year: 2024,
    description:
      'Mesure du risque d’automatisation par profession : environ 27 à 30 % des emplois dans les pays de l’OCDE sont fortement exposés à l’IA.',
    url: 'https://www.oecd.org/en/topics/sub-issues/employment-outlook.html',
  },
  {
    id: 'oit-ilo-2025',
    name: 'Generative AI and Jobs: Refined Global Index',
    institution: 'OIT (ILO)',
    year: 2025,
    description:
      'Analyse granulaire par tâches distinguant l’automatisation complète (5 à 10 % des emplois) de la transformation/augmentation par l’IA.',
    url: 'https://www.ilo.org/research-and-publications',
  },
];

export const FRANCE_BENCHMARKS: FranceBenchmarks = {
  referenceYear: 2025,
  smicBrutAnnual: 22768,
  smicNetAnnual: 18023,
  smicBrutMonthly: 1897,
  smicNetMonthly: 1502,
  medianSalaryBrutAnnual: 34900,
  medianSalaryNetAnnual: 26856,
  medianSalaryNetMonthly: 2238,
  meanSalaryBrutAnnual: 44316,
  meanSalaryNetAnnual: 33564,
  meanSalaryNetMonthly: 2797,
  annualOpeningsTotal2030: 760000,
  exposedJobsAdvancedEconomiesPct: 60,
  highlyExposedAutomationOecdPct: 28,
  highReplacementRiskIloPct: '5 à 10 %',
  franceHighExposureSharePct: 17.4,
  sourceSummary:
    'Salaires EQTP secteur privé INSEE 2025, SMIC 2027 (en vigueur depuis déc. 2026, inchangé au 1er janv. 2027 : 12,51 €/h brut, 1 897,35 €/mois brut), besoins annuels DARES / France Stratégie « Les Métiers en 2030 », exposition IA FMI 2024 / OCDE / OIT 2025.',
};

export const POPULAR_JOB_IDS: string[] = [
  'developpeur-logiciel',
  'enseignant',
  'infirmier',
  'chauffeur-routier',
  'comptable',
  'designer-ui-ux',
  'caissier-hote-caisse',
  'avocat',
];
