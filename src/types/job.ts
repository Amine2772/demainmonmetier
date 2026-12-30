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
