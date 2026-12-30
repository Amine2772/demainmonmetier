import type { JobEntry, SectorId } from '../types/job';

export interface AffiliateOffer {
  id: string;
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  url: string;
}

/**
 * Boutique Ko-fi : Guide Cap 2027 (PDF · 9 €)
 * Si vous avez un lien direct produit (ex. https://ko-fi.com/s/XXXX), remplacez-le ici.
 */
const KOFI_GUIDE_URL = 'https://ko-fi.com/demainmonmetier/shop';

/**
 * ZONE UNIQUE À MODIFIER POUR VOS LIENS AFFILIÉS (Awin Publisher ID: 3205765)
 *
 * Programmes Awin en attente de validation (remplacer les URLs dès réception des e-mails) :
 * - School Online University FR (ID 13995) — Formation / CPF & France Travail (10 %)
 * - GlobalExam FR (ID 25291) — Langues / Certifications pro (7 % min)
 * - Omnes Education (ID 129475) — Enseignement supérieur / Formation
 * - CreativIA Studio (ID 132523) — Formation IA (30 %)
 * - Qonto FR (ID 12534) — Banque pro / Indépendants
 * - Fiverr Affiliates (ID 6288) — Freelance / CV & Services pro ($20–$150 CPA)
 * - SeDomicilier FR (ID 24149) — Création d'entreprise (€10–€110)
 */
const AFFILIATE_URLS = {
  // Guide PDF vendu en direct sur Ko-fi Shop
  guideCap2027: KOFI_GUIDE_URL,
  // Offre globale : bilan de compétences finançable CPF (en attente de validation CPF)
  bilanCpf: 'https://www.moncompteformation.gouv.fr/',
  // Liens par secteur (portails officiels en attendant la validation des partenaires formation/CPF)
  bySector: {
    'tech-numerique': 'https://www.moncompteformation.gouv.fr/',
    'finance-assurance': 'https://www.moncompteformation.gouv.fr/',
    'juridique-admin-rh': 'https://www.moncompteformation.gouv.fr/',
    'marketing-com-media': 'https://www.moncompteformation.gouv.fr/',
    'commerce-vente': 'https://www.moncompteformation.gouv.fr/',
    'sante-medical': 'https://www.francecompetences.fr/',
    'btp-artisanat': 'https://www.francecompetences.fr/',
    'industrie-energie': 'https://www.francecompetences.fr/',
    'transport-logistique': 'https://www.francetravail.fr/',
    'enseignement-recherche': 'https://www.moncompteformation.gouv.fr/',
    'hotellerie-restauration': 'https://www.francetravail.fr/',
    'agriculture-environnement': 'https://www.francecompetences.fr/',
    'services-personne': 'https://www.francecompetences.fr/',
  } satisfies Record<SectorId, string>,
};

const SECTOR_TRAINING_COPY: Record<SectorId, { title: string; description: string }> = {
  'tech-numerique': {
    title: 'Monter en compétence tech & IA',
    description: 'Certifications cloud, cybersécurité, data et IA générative éligibles CPF.',
  },
  'finance-assurance': {
    title: 'Se former à la finance augmentée par l’IA',
    description: 'Parcours en analyse financière, contrôle de gestion et automatisation.',
  },
  'juridique-admin-rh': {
    title: 'Se spécialiser en juridique, RH ou conformité',
    description: 'Formations certifiantes pour rester indispensable sur les dossiers complexes.',
  },
  'marketing-com-media': {
    title: 'Maîtriser les outils IA créatifs et marketing',
    description: 'Parcours pratiques en stratégie, création assistée et acquisition digitale.',
  },
  'commerce-vente': {
    title: 'Développer ses compétences commerciales',
    description: 'Formations en négociation, relation client grand compte et gestion commerciale.',
  },
  'sante-medical': {
    title: 'Accéder aux formations santé & paramédical',
    description: 'Diplômes d’État, spécialisations et passerelles vers des métiers qui recrutent.',
  },
  'btp-artisanat': {
    title: 'Se former aux métiers du BTP et de l’artisanat',
    description: 'CAP, titres pros et reconversions rapides en électricité, plomberie et CVC.',
  },
  'industrie-energie': {
    title: 'Se certifier en industrie & transition énergétique',
    description: 'Maintenance industrielle, électrotechnique, solaire et pompes à chaleur.',
  },
  'transport-logistique': {
    title: 'Préparer un titre pro transport & logistique',
    description: 'Permis spécialisés, supply chain et pilotage de flux éligibles CPF.',
  },
  'enseignement-recherche': {
    title: 'Former et transmettre avec l’IA',
    description: 'Formations de formateur, ingénierie pédagogique et outils numériques.',
  },
  'hotellerie-restauration': {
    title: 'Se former aux métiers de la restauration',
    description: 'CAP cuisine, gestion d’établissement et spécialisations à forte demande.',
  },
  'agriculture-environnement': {
    title: 'Rejoindre les métiers verts et agricoles',
    description: 'Certifications en transition écologique, agroécologie et gestion forestière.',
  },
  'services-personne': {
    title: 'Se qualifier dans les services à la personne',
    description: 'Accompagnement, petite enfance et diplômes reconnus dans un secteur en hausse.',
  },
};

export const HORIZON_2027_AFFILIATE_OFFER: AffiliateOffer = {
  id: 'horizon-2027-guide-pdf',
  badge: 'Guide PDF · 9 €',
  title: 'Télécharger le Guide Cap 2027 complet',
  description:
    'Top 45 métiers protégés (avec ou sans Bac+3), salaires bruts/nets, plan 90 jours et checklist CPF.',
  ctaLabel: 'Télécharger le guide',
  url: AFFILIATE_URLS.guideCap2027,
};

/**
 * Retourne 2 offres contextuelles selon le niveau d'exposition IA du métier.
 */
export function getAffiliateOffersForJob(job: JobEntry): AffiliateOffer[] {
  const shortTitle = job.title.split(' / ')[0];
  const sectorCopy = SECTOR_TRAINING_COPY[job.sector];
  const isHighExposure = job.aiImpactShortTerm >= 45;

  if (isHighExposure) {
    return [
      {
        id: 'guide-cap-2027-exposed',
        badge: 'Guide PDF · 9 €',
        title: `Guide Cap 2027 : protéger son salaire`,
        description:
          'Top 45 métiers protégés avec/sans Bac+3, plan d’action 90 jours et checklist financement CPF.',
        ctaLabel: 'Télécharger le guide',
        url: AFFILIATE_URLS.guideCap2027,
      },
      {
        id: 'bilan-competences-cpf',
        badge: 'Officiel · CPF',
        title: 'Faire un bilan de compétences CPF',
        description:
          'Identifiez en quelques séances une piste de pivot réaliste, plus sûre et bien payée.',
        ctaLabel: 'Explorer mon CPF',
        url: AFFILIATE_URLS.bilanCpf,
      },
    ];
  }

  return [
    {
      id: `sector-training-${job.sector}`,
      badge: 'Officiel · Formation',
      title: sectorCopy.title,
      description: sectorCopy.description,
      ctaLabel: 'Voir les parcours',
      url: AFFILIATE_URLS.bySector[job.sector],
    },
    {
      id: 'guide-cap-2027-safe',
      badge: 'Guide PDF · 9 €',
      title: 'Guide Cap 2027 (Édition complète)',
      description: `Comparez les passerelles et salaires bruts/nets pour évoluer depuis ou vers ${shortTitle.toLowerCase()}.`,
      ctaLabel: 'Télécharger le guide',
      url: AFFILIATE_URLS.guideCap2027,
    },
  ];
}
