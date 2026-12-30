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
 * ⚠️ ZONE UNIQUE À MODIFIER POUR VOS LIENS AFFILIÉS (Awin Publisher ID: 3205765)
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
const AWIN_WONDERSHARE = 'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765';
const AWIN_WONDERSHARE_PDF =
  'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765&ued=https%3A%2F%2Fwww.wondershare.com%2Fproducts-solutions%2Foffice-productivity%2Fdocument.html';
const AWIN_WONDERSHARE_VIDEO =
  'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765&ued=https%3A%2F%2Fwww.wondershare.com%2Fproducts-solutions%2Fdigital-creativity';
const AWIN_WONDERSHARE_DIAGRAM =
  'https://www.awin1.com/cread.php?awinmid=88453&awinaffid=3205765&ued=https%3A%2F%2Fwww.wondershare.com%2Fproducts-solutions%2Foffice-productivity%2Fgraphic.html';

const AFFILIATE_URLS = {
  // Offre globale : bilan de compétences finançable CPF (en attente de School Online / CPF)
  bilanCpf: 'https://www.moncompteformation.gouv.fr/',
  // Offre globale : outils IA & productivité (Wondershare Global Limited — APPROUVÉ, 30–50 %)
  formationIa: AWIN_WONDERSHARE,
  // Offre globale : reconversion / métiers porteurs 2027 (en attente de validation CPF)
  reconversion2027: 'https://www.francetravail.fr/',
  // Liens par secteur (deep links Wondershare ciblés par usage)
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
  id: 'horizon-2027-cpf',
  badge: 'Partenaire · CPF',
  title: 'Comment se former à ces métiers qui recrutent ?',
  description:
    'Explorez les formations certifiantes et les dispositifs de reconversion finançables en France.',
  ctaLabel: 'Voir les formations',
  url: AFFILIATE_URLS.reconversion2027,
};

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
  const sectorCopy = SECTOR_TRAINING_COPY[job.sector];
  const isHighExposure = job.aiImpactShortTerm >= 45;

  if (isHighExposure) {
    return [
      getTargetedWondershareOffer(job, shortTitle),
      {
        id: 'bilan-competences-cpf',
        badge: 'Partenaire · Reconversion',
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
      badge: 'Partenaire · Formation',
      title: sectorCopy.title,
      description: sectorCopy.description,
      ctaLabel: 'Voir les parcours',
      url: AFFILIATE_URLS.bySector[job.sector],
    },
    {
      id: 'bilan-competences-evolution',
      badge: 'Partenaire · CPF',
      title: 'Évoluer ou préparer une reconversion',
      description: `Comparez les passerelles finançables depuis ou vers ${shortTitle.toLowerCase()}.`,
      ctaLabel: 'Explorer mon CPF',
      url: AFFILIATE_URLS.bilanCpf,
    },
  ];
}
