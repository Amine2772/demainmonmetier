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
 * ⚠️ ZONE UNIQUE À MODIFIER POUR VOS LIENS AFFILIÉS
 * Remplacez simplement les URLs ci-dessous par vos vrais liens partenaires
 * (Awin, Effinity, Kwanko, OpenClassrooms, Studi, Chance, Orientaction, etc.).
 * Toutes les cartes du site se mettront à jour automatiquement.
 */
const AFFILIATE_URLS = {
  // Offre globale : bilan de compétences finançable CPF (souvent le meilleur CPL)
  bilanCpf: 'https://www.moncompteformation.gouv.fr/',
  // Offre globale : formation courte à l'IA générative
  formationIa: 'https://www.moncompteformation.gouv.fr/',
  // Offre globale : reconversion / métiers porteurs 2027
  reconversion2027: 'https://www.francetravail.fr/',
  // Liens par secteur (remplacez chaque URL par votre partenaire dédié)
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
  id: 'horizon-2027-cpf',
  badge: 'Partenaire · CPF',
  title: 'Comment se former à ces métiers qui recrutent ?',
  description:
    'Explorez les formations certifiantes et les dispositifs de reconversion finançables en France.',
  ctaLabel: 'Voir les formations',
  url: AFFILIATE_URLS.reconversion2027,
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
        id: 'formation-ia-job',
        badge: 'Partenaire · CPF',
        title: `Se former à l'IA : ${shortTitle}`,
        description:
          'Apprenez à automatiser vos tâches répétitives pour protéger et valoriser votre salaire.',
        ctaLabel: 'Découvrir les formations',
        url: AFFILIATE_URLS.formationIa,
      },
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
