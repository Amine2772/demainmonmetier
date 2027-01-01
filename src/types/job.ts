export type SectorId =
  | 'tech-numerique'
  | 'finance-assurance'
  | 'juridique-admin-rh'
  | 'marketing-com-media'
  | 'commerce-vente'
  | 'sante-medical'
  | 'btp-artisanat'
  | 'industrie-energie'
  | 'transport-logistique'
  | 'enseignement-recherche'
  | 'hotellerie-restauration'
  | 'agriculture-environnement'
  | 'services-personne';

export type EducationLevel = 'sans-bac-plus-3' | 'bac-plus-3-et-plus';

export type EmploymentTrend = 'forte-hausse' | 'hausse' | 'stable' | 'baisse';

export type ImpactType = 'remplacement' | 'transformation' | 'augmentation' | 'protege';

export interface JobEntry {
  id: string;
  title: string;
  aliases: string[];
  romeCode: string;
  pcsCategory: string;
  sector: SectorId;
  educationLevel: EducationLevel;
  diplomaLabel: string;
  salaryBrutAnnual: number;
  salaryNetAnnual: number;
  salaryRangeBrut: [number, number];
  annualOpenings: number;
  employmentTrend: EmploymentTrend;
  aiImpactShortTerm: number;
  aiImpactLongTerm: number;
  impactType: ImpactType;
  summary: string;
  tasksAtRisk: string[];
  humanStrengths: string[];
  saferTransitions: string[];
  sourceNote: string;
  iscoCode?: string;
  iloScore2025?: number; // 0.00..1.00 from Gmyrek et al. 2025 (OIT/ILO WP140)
  iloGradient?: string; // e.g. 'Non exposé', 'Exposition minimale', 'Gradient 1'..'Gradient 4'
  dataSourceLevel?: 'insee-oit-direct' | 'rome-oit-direct' | 'secteur-oit';
  officialCodeCount?: number; // number of official ROME appellations indexed on this fiche
}

export interface JobOfficialCalibration {
  iscoCode: string;
  iloScore2025: number;
  iloGradient: string;
  aiImpactShortTerm: number;
  aiImpactLongTerm: number;
  impactType: ImpactType;
  dataSourceLevel: 'insee-oit-direct' | 'rome-oit-direct' | 'secteur-oit';
  officialCodeCount?: number;
  bmoOpenings2026?: number;
}

export interface OfficialDatasetStats {
  romeVersion: string;
  romeTotalCodes: number;
  flagshipCount: number;
  romeAdditionalCount: number;
  totalJobs: number;
  totalOfficialAppellations: number;
  indexedAppellations: number;
  inseeDirectMatchPct: number;
  iloDirectMatchPct: number;
  iloOccupationsCount: number;
  iloTasksCount: number;
  bmoYear: number;
  bmoTotalProjects: number;
}

export interface SectorInfo {
  id: SectorId;
  label: string;
}

export interface OfficialSource {
  id: string;
  name: string;
  institution: string;
  year: number;
  description: string;
  url: string;
}

export interface FranceBenchmarks {
  referenceYear: number;
  smicBrutAnnual: number;
  smicNetAnnual: number;
  smicBrutMonthly: number;
  smicNetMonthly: number;
  medianSalaryBrutAnnual: number;
  medianSalaryNetAnnual: number;
  medianSalaryNetMonthly: number;
  meanSalaryBrutAnnual: number;
  meanSalaryNetAnnual: number;
  meanSalaryNetMonthly: number;
  annualOpeningsTotal2030: number;
  exposedJobsAdvancedEconomiesPct: number;
  highlyExposedAutomationOecdPct: number;
  highReplacementRiskIloPct: string;
  franceHighExposureSharePct: number;
  sourceSummary: string;
}
