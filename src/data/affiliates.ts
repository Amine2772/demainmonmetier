import type { JobEntry, SectorId } from '../types/job';

export interface AffiliateOffer {
  id: string;
  badge: string;
  title: string;
  description: string;
  ctaLabel: string;
  url: string;
  featured?: boolean;
  highlights?: string[];
}

/**
 * Boutique Ko-fi : Guide Cap 2027 (PDF · 9 €)
 * Si vous avez un lien direct produit (ex. https://ko-fi.com/s/XXXX), remplacez-le ici.
 */
const KOFI_GUIDE_URL = 'https://ko-fi.com/demainmonmetier/shop';

/**
 * Liens affiliés Awin — Wondershare Global Limited (ID 88453 · Publisher 3205765 · 30–50 %)
 */
const AWIN_WONDERSHARE = 'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765';
const AWIN_WONDERSHARE_PDF =
  'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765&ued=https%3A%2F%2Fwww.wondershare.com%2Fproducts-solutions%2Foffice-productivity%2Fdocument.html';
const AWIN_WONDERSHARE_VIDEO =
  'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765&ued=https%3A%2F%2Fwww.wondershare.com%2Fproducts-solutions%2Fdigital-creativity';
const AWIN_WONDERSHARE_DIAGRAM =
  'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765&ued=https%3A%2F%2Fwww.wondershare.com%2Fproducts-solutions%2Foffice-productivity%2Fgraphic.html';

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
  guideCap2027: KOFI_GUIDE_URL,
  formationIa: AWIN_WONDERSHARE,
  bySector: {
    'tech-numerique': AWIN_WONDERSHARE_DIAGRAM,
    'finance-assurance': AWIN_WONDERSHARE_PDF,
    'juridique-admin-rh': AWIN_WONDERSHARE_PDF,
    'marketing-com-media': AWIN_WONDERSHARE_VIDEO,
    'commerce-vente': 'https://www.moncompteformation.gouv.fr/',
    'sante-medical': 'https://www.francecompetences.fr/',
    'btp-artisanat': 'https://www.francecompetences.fr/',
    'industrie-energie': 'https://www.francecompetences.fr/',
    'transport-logistique': 'https://www.francetravail.fr/',
    'enseignement-recherche': AWIN_WONDERSHARE_PDF,
    'hotellerie-restauration': 'https://www.francetravail.fr/',
    'agriculture-environnement': 'https://www.francecompetences.fr/',
    'services-personne': 'https://www.francecompetences.fr/',
  } satisfies Record<SectorId, string>,
};

const SECTOR_TRAINING_COPY: Record<SectorId, { title: string; description: string }> = {
  'tech-numerique': {
    title: 'Architecture & prototypage IA',
    description: 'Créez vos schémas techniques, diagrammes et prototypes UI/UX plus vite avec l’IA.',
  },
  'finance-assurance': {
    title: 'PDFelement 11 IA : documents financiers',
    description: 'Résumez, convertissez, signez et automatisez vos rapports PDF grâce à l’IA.',
  },
  'juridique-admin-rh': {
    title: 'PDFelement 11 IA : contrats & dossiers',
    description: 'Résumez, annotez, signez et automatisez vos documents PDF grâce à l’IA.',
  },
  'marketing-com-media': {
    title: 'Filmora 14 IA : montage & création',
    description: 'Accélérez vos vidéos et créations visuelles grâce aux outils IA intégrés.',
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
    title: 'PDFelement 11 IA : cours & synthèses',
    description: 'Résumez, convertissez et préparez vos supports pédagogiques PDF avec l’IA.',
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

const GUIDE_CAP_2027_HIGHLIGHTS = [
  '20 pages · PDF immédiat',
  '45 métiers protégés (avec & sans Bac+3)',
  'Plan 90 jours & checklist CPF',
];

export const HORIZON_2027_AFFILIATE_OFFER: AffiliateOffer = {
  id: 'horizon-2027-guide-pdf',
  badge: 'Guide PDF · 20 pages · 9\u00A0€',
  title: 'Guide Cap 2027 — Édition complète (20\u00A0pages)',
  description:
    'PDF immédiat à 9\u00A0€\u00A0: 45 métiers protégés (avec ou sans Bac+3), salaires bruts/nets, plan 90 jours et checklist CPF.',
  ctaLabel: 'Voir le guide',
  url: AFFILIATE_URLS.guideCap2027,
  featured: true,
  highlights: GUIDE_CAP_2027_HIGHLIGHTS,
};

const OFFICE_AFFILIATE_SECTORS = new Set<SectorId>([
  'tech-numerique',
  'finance-assurance',
  'juridique-admin-rh',
  'marketing-com-media',
  'enseignement-recherche',
]);

function getSectorTrainingOffer(job: JobEntry): AffiliateOffer {
  const sectorCopy = SECTOR_TRAINING_COPY[job.sector];
  const isPartnerSector = OFFICE_AFFILIATE_SECTORS.has(job.sector);
  return {
    id: `sector-training-${job.sector}`,
    badge: isPartnerSector ? 'Partenaire · Outils IA' : 'Officiel · Formation',
    title: sectorCopy.title,
    description: sectorCopy.description,
    ctaLabel: 'Découvrir',
    url: AFFILIATE_URLS.bySector[job.sector],
  };
}

function getTargetedWondershareOffer(job: JobEntry, shortTitle: string): AffiliateOffer {
  if (
    job.sector === 'juridique-admin-rh' ||
    job.sector === 'finance-assurance' ||
    job.sector === 'enseignement-recherche'
  ) {
    return {
      id: 'formation-ia-pdf',
      badge: 'Partenaire · PDF & IA',
      title: `PDFelement 11 IA : ${shortTitle}`,
      description:
        'Résumez, convertissez, signez et automatisez vos documents PDF grâce à l’IA.',
      ctaLabel: 'Découvrir PDFelement',
      url: AWIN_WONDERSHARE_PDF,
    };
  }

  if (job.sector === 'marketing-com-media') {
    return {
      id: 'formation-ia-video',
      badge: 'Partenaire · Création IA',
      title: `Filmora 14 IA : ${shortTitle}`,
      description:
        'Accélérez votre montage vidéo et vos créations visuelles grâce aux outils IA.',
      ctaLabel: 'Découvrir Filmora',
      url: AWIN_WONDERSHARE_VIDEO,
    };
  }

  if (job.sector === 'tech-numerique') {
    return {
      id: 'formation-ia-diagram',
      badge: 'Partenaire · Diagrammes IA',
      title: `Architecture & prototypage : ${shortTitle}`,
      description:
        'Créez vos schémas techniques, diagrammes et prototypes UI/UX plus vite avec l’IA.',
      ctaLabel: 'Découvrir les outils',
      url: AWIN_WONDERSHARE_DIAGRAM,
    };
  }

  return {
    id: 'formation-ia-job',
    badge: 'Partenaire · Outils IA',
    title: `Outils IA & productivité : ${shortTitle}`,
    description:
      'Automatisez vos documents, vidéos et tâches répétitives (Wondershare IA, PDF, créa) pour gagner du temps.',
    ctaLabel: 'Découvrir les outils',
    url: AFFILIATE_URLS.formationIa,
  };
}

/**
 * Retourne 2 offres contextuelles selon le niveau d'exposition IA du métier.
 */
export function getAffiliateOffersForJob(job: JobEntry): AffiliateOffer[] {
  const shortTitle = job.title.split(' / ')[0];
  const isHighExposure = job.aiImpactShortTerm >= 45;
  const isOfficeSector = OFFICE_AFFILIATE_SECTORS.has(job.sector);

  if (isHighExposure) {
    return [
      {
        id: 'guide-cap-2027-exposed',
        badge: 'Guide PDF · 20 pages · 9\u00A0€',
        title: 'Guide Cap 2027\u00A0: protéger son salaire',
        description:
          'PDF immédiat (20\u00A0pages, 9\u00A0€)\u00A0: 45 métiers protégés avec/sans Bac+3, plan d’action 90 jours et checklist CPF.',
        ctaLabel: 'Voir le guide',
        url: AFFILIATE_URLS.guideCap2027,
        featured: true,
        highlights: GUIDE_CAP_2027_HIGHLIGHTS,
      },
      isOfficeSector
        ? getTargetedWondershareOffer(job, shortTitle)
        : getSectorTrainingOffer(job),
    ];
  }

  return [
    getSectorTrainingOffer(job),
    {
      id: 'guide-cap-2027-safe',
      badge: 'Guide PDF · 20 pages · 9\u00A0€',
      title: 'Guide Cap 2027 (Édition complète)',
      description: `PDF immédiat (20\u00A0pages, 9\u00A0€)\u00A0: comparez les passerelles et salaires bruts/nets pour évoluer depuis ou vers ${shortTitle.toLowerCase()}.`,
      ctaLabel: 'Voir le guide',
      url: AFFILIATE_URLS.guideCap2027,
      featured: true,
      highlights: GUIDE_CAP_2027_HIGHLIGHTS,
    },
  ];
}
