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
    id: 'rome-4-v463',
    name: 'Référentiel Opérationnel des Métiers et des Emplois — ROME 4.0 (v463)',
    institution: 'France Travail',
    year: 2026,
    description:
      'Nomenclature officielle complète publiée en décembre 2026 : 1 923 codes ROME, 14 330 appellations métiers, 15 048 textes de définition et 18 601 passerelles de mobilité professionnelle.',
    url: 'https://www.data.gouv.fr/fr/datasets/repertoire-operationnel-des-metiers-et-des-emplois-rome/',
  },
  {
    id: 'insee-bts-2025',
    name: 'Base Tous Salariés (Melodi) — Salaires privé 2025 & fonction publique 2024',
    institution: 'INSEE',
    year: 2025,
    description:
      'Salaires nets mensuels moyens en EQTP et effectifs par PCS-ESE détaillée : 370 professions du secteur privé (millésime 2025) et 72 professions de la fonction publique (millésime 2024).',
    url: 'https://www.insee.fr/fr/statistiques/8275639',
  },
  {
    id: 'insee-pcs-isco-matrix',
    name: 'Matrice de passage probabiliste PCS 2020 ↔ ISCO-08 (CITP-08)',
    institution: 'INSEE',
    year: 2024,
    description:
      'Table officielle de correspondance probabiliste entre les professions françaises (311 codes PCS 2020) et la classification internationale ISCO-08 (393 codes à 4 chiffres, 1 785 croisements).',
    url: 'https://www.insee.fr/fr/information/8292892',
  },
  {
    id: 'oit-ilo-2025',
    name: 'Generative AI and Jobs: A Refined Global Index (Working Paper 140)',
    institution: 'OIT (ILO) — Gmyrek, Berg, Kamiński et al.',
    year: 2025,
    description:
      'Indice empirique de référence mesurant l’exposition à l’IA générative sur 3 265 tâches réelles réparties dans 427 professions ISCO-08 à 4 chiffres (scores moyens, écarts-types et gradients 1 à 4).',
    url: 'https://www.ilo.org/publications/generative-ai-and-jobs-refined-global-index-occupational-exposure',
  },
  {
    id: 'france-travail-bmo-2026',
    name: 'Enquête Besoins en Main-d’Œuvre (BMO 2026)',
    institution: 'France Travail & CRÉDOC',
    year: 2026,
    description:
      'Base open data nationale recensant 53 786 observations territoriales de projets de recrutement, tensions de main-d’œuvre (difficultés anticipées) et saisonnalité par métier FAP-2021.',
    url: 'https://statistiques.francetravail.org/bmo',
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
    name: 'Les Métiers en 2030 & Nomenclature FAP-2021',
    institution: 'DARES & France Stratégie',
    year: 2022,
    description:
      'Projections nationales de l’emploi et des besoins de recrutement annuels (760 000 postes/an en moyenne) et nomenclature officielle des 341 familles professionnelles FAP-2021.',
    url: 'https://dares.travail-emploi.gouv.fr/publication/les-metiers-en-2030',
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
    'Référentiel France Travail ROME 4.0 (v463, déc. 2026 — 1 923 métiers), salaires EQTP INSEE Melodi 2025 (privé) & 2024 (public), SMIC 2027 (12,51 €/h brut), tensions BMO 2026, matrice INSEE PCS 2020 ↔ ISCO-08 et indice empirique OIT/ILO WP140 (2025, 3 265 tâches).',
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
