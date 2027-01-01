import type { JobEntry } from '../types/job';

export type JobArchetypeId =
  | 'electricien-btp'
  | 'comptable-finance'
  | 'dev-tech'
  | 'sante-medical'
  | 'juridique'
  | 'cuisine-resto'
  | 'creatif-media'
  | 'enseignement'
  | 'transport-logistique'
  | 'industrie-energie'
  | 'agriculture-env'
  | 'commerce-services';

export interface VoxelJobProfile {
  archetype: JobArchetypeId;
  pose: 'seated' | 'standing';
  propVariant: string;
  headgear:
    | 'none'
    | 'hardhat-yellow'
    | 'hardhat-white'
    | 'chef-toque'
    | 'cap'
    | 'headphones'
    | 'straw-hat';
  outfit: {
    top: string;
    topDark: string;
    topLight: string;
    accent: string;
    pants: string;
    pantsDark: string;
    shoes: string;
    shoeAccent: string;
    hasTie: boolean;
    hasVest: boolean;
    hasLabCoat: boolean;
    hasStethoscope: boolean;
    hasRobeJabot: boolean;
    hasApron: boolean;
    hasToolBelt: boolean;
    hasFlannel: boolean;
  };
  appearance: {
    skin: string;
    skinShade: string;
    hair: string;
    hairLight: string;
    hairStyle: 'quiff' | 'short' | 'bob' | 'bun' | 'wavy';
    hasGlasses: boolean;
  };
  label: string;
}

function hashString(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

const SKIN_TONES: Array<[string, string]> = [
  ['#F6C8A4', '#E5B18B'],
  ['#F1BA8E', '#DEA173'],
  ['#D99D6F', '#C18357'],
  ['#F9D5BA', '#E7BC9D'],
  ['#B67A4F', '#9E643C'],
];

const HAIR_TONES: Array<[string, string]> = [
  ['#2B1D17', '#3F2C23'],
  ['#3D271E', '#56392C'],
  ['#1E1E24', '#31313B'],
  ['#5C3A21', '#774C2D'],
  ['#7A5430', '#966B41'],
  ['#4A3528', '#624838'],
];

const HAIR_STYLES: Array<VoxelJobProfile['appearance']['hairStyle']> = [
  'quiff',
  'short',
  'wavy',
  'bob',
  'bun',
];

function matchArchetype(job: JobEntry): {
  archetype: JobArchetypeId;
  propVariant: string;
} {
  const key = normalize(`${job.id} ${job.title}`);
  const rome = (job.romeCode || '').toUpperCase();
  const rome3 = rome.slice(0, 3);
  const rome1 = rome.slice(0, 1);

  // Explicit high-priority overrides for known polysemous titles
  if (/(administrateur-de-serveurs|administrateur de serveurs|architecte-iot|architecte iot|architecte-base-de-donnees|architecte.*base de donnees|architecte.*multimedias)/.test(key)) {
    return { archetype: 'dev-tech', propVariant: 'laptop-desk' };
  }
  if (/(monteur-de-reseaux-electriques|monteur.*reseaux electriques|architecte-du-patrimoine|architecte du patrimoine)/.test(key)) {
    return { archetype: 'electricien-btp', propVariant: 'electrical-panel' };
  }
  if (/(transporteur-de-produits-de-sante|transporteur.*produits de sante)/.test(key)) {
    return { archetype: 'transport-logistique', propVariant: 'pallet-boxes' };
  }
  if (/(directeur-de-l-environnement-de-travail|directeur.*environnement de travail)/.test(key)) {
    return { archetype: 'commerce-services', propVariant: 'presentation-easel' };
  }
  if (rome === 'H2108' || rome === 'H3303') {
    return { archetype: 'industrie-energie', propVariant: 'control-console' };
  }

  // Specific iconic jobs first
  if (/(electricien|electrotech|domoticien|eclaireur|fibre-optique|fibre optique)/.test(key)) {
    return { archetype: 'electricien-btp', propVariant: 'electrical-panel' };
  }
  if (
    /(plombier|chauffagiste|macon|charpentier|couvreur|mecanicien|menuisier|carreleur|peintre-en-batiment|peintre-batiment|serrurier|frigoriste|plaquiste|platrier|tailleur-de-pierre|cordiste|vitrier|miroitier|bijoutier|joaillier|horloger|ferronnier|forgeron|tapissier|carrossier|grutier|chef-de-chantier|conducteur-de-travaux|ingenieur-travaux-btp)/.test(
      key
    )
  ) {
    return { archetype: 'electricien-btp', propVariant: 'toolbox-bench' };
  }
  if (/(clerc|juriste|juridique|directeur-juridique|fiscaliste|dpo|greffier)/.test(key)) {
    return { archetype: 'juridique', propVariant: 'suit-legal' };
  }
  if (/(avocat|magistrat|notaire|juge|huissier)/.test(key)) {
    return { archetype: 'juridique', propVariant: 'lawyer-robe' };
  }
  if (/(veterinaire|auxiliaire-veterinaire|toiletteur|soigneur-animalier)/.test(key)) {
    return { archetype: 'sante-medical', propVariant: 'vet-clinic' };
  }
  if (
    /(infirmier|ibode|medecin|chirurgien|dentiste|pharmacien|preparateur-en-pharmacie|kine|aide-soignant|sage-femme|ambulancier|manipulateur|anesthesiste|biologiste-medical|psychologue|psychiatre|pediatre|cardiologue|dermatologue|gynecologue|urgentiste|osteopathe|orthoptiste|dieteticien|brancardier)/.test(
      key
    )
  ) {
    return { archetype: 'sante-medical', propVariant: 'ecg-cart' };
  }
  if (
    !/(administrateur|systeme|reseau|cloud|informatique)/.test(key) &&
    /(\bserveur(?!s)\b|barman|barista|sommelier|maitre-d|maitre d|hotelier|hotel|gouvernante|receptionniste|restauration-rapide|concierge-hotel|concierge d|majordome|bagagiste|valet de chambre|femme de chambre|garcon de cafe|employe d etage|employe de salle|chef de rang|hotesse d accueil)/.test(
      key
    )
  ) {
    return { archetype: 'cuisine-resto', propVariant: 'bistro-counter' };
  }
  if (
    rome !== 'H2108' &&
    rome !== 'H3303' &&
    !/(cuisiniste|vendeur de cuisine|poseur de cuisine|installateur de cuisine|concepteur de cuisine|equipement de cuisine|materiel de cuisine|meuble de cuisine)/.test(
      key
    ) &&
    /(cuisinier|chef-cuisinier|chef de cuisine|second de cuisine|chef de partie|commis de cuisine|aide de cuisine|aide-cuisine|employe de cuisine|production culinaire|patissier|boulanger|boucher|charcutier|pizzaiolo|crepier|traiteur|chocolatier|confiseur|glacier|rotisseur|plongeur-restauration|plongeur en restauration)/.test(
      key
    )
  ) {
    return { archetype: 'cuisine-resto', propVariant: 'chef-stove' };
  }
  if (/(assistant-social|mediateur-social|maitre-chien|cynophile|surveillant-penitentiaire)/.test(key)) {
    return { archetype: 'commerce-services', propVariant: 'presentation-easel' };
  }
  if (
    /(comptable|auditeur|controleur-gestion|banquier|finance|actuaire|tresorier|credit|assureur|commissaire-aux-comptes|trader|consultant-strategie|copropriete|promoteur-immobilier|back-office-banque|charge-affaires-entreprises|inspecteur-impots)/.test(
      key
    ) ||
    (/(patrimoine)/.test(key) && !/(architecte|batiment|monument|culture)/.test(key))
  ) {
    return { archetype: 'comptable-finance', propVariant: 'spreadsheet-desk' };
  }
  if (/(professeur|enseignant|instituteur|formateur|chercheur|educateur|bibliothecaire|directeur-etablissement-scolaire|guide-conferencier|atsem|aesh|maitre-nageur|moniteur-ski|moniteur-educateur|\bmaitre\b)/.test(key)) {
    return { archetype: 'enseignement', propVariant: 'chalkboard' };
  }
  if (/(chauffeur|conducteur|livreur|pilote|controleur-aerien|hotesse-air|officier-marine|marin-pecheur|docker|controleur-transports|logisticien|cariste|magasinier|\bmarin\b|capitaine|chef-equipe-logistique)/.test(key)) {
    return { archetype: 'transport-logistique', propVariant: 'pallet-boxes' };
  }
  if (/(nucleaire|soudeur|maintenance|energie|industriel|aerospatial|chimiste|robotique|automatisme|centrale-energie|controleur-technique-auto|technicien-usinage|operateur-production|ingenieur-hse|eolien|solaire)/.test(key)) {
    return { archetype: 'industrie-energie', propVariant: 'control-console' };
  }
  if (
    /(agriculteur|paysagiste|forestier|fleuriste|viticulteur|apiculteur|jardinier|agronome|eleveur)/.test(key) ||
    (/(environnement)/.test(key) && !/(environnement de travail|environnement-de-travail)/.test(key))
  ) {
    return { archetype: 'agriculture-env', propVariant: 'harvest-crate' };
  }
  if (/(redacteur|copywriter|createur-contenu|realisateur|cadreur|comedien|musicien|animateur-radio|styliste|designer-3d|consultant-seo|directeur-artistique)/.test(key)) {
    return { archetype: 'creatif-media', propVariant: 'studio-desk' };
  }
  if (
    rome3 === 'M18' ||
    /(architecte-cloud|developpeur|data-engineer|data-scientist|data-analyst|cyber|devops|informatique|logiciel|web|cloud|systeme|\bia\b|machine-learning|scrum|game-designer|erp|\bqa\b|chef-de-projet-technique)/.test(
      key
    ) ||
    (/(reseau)/.test(key) && !/(electrique|eau|gaz|chaleur|transport|route|ferroviaire)/.test(key)) ||
    (/(produit)/.test(key) && !/(transporteur|chauffeur|livreur|alimentaire|chimique|sante|pharmaceutique|agricole)/.test(key))
  ) {
    return { archetype: 'dev-tech', propVariant: 'laptop-desk' };
  }
  if (
    /(designer|graphiste|redacteur|monteur|journaliste|architecte|community|photographe|illustrateur|\b(ux|ui)\b|direction-artistique|communicant|\bpub\b|media-planner|chef-de-projet-evenementiel)/.test(
      key
    )
  ) {
    return { archetype: 'creatif-media', propVariant: 'studio-desk' };
  }

  // Fallback by official ROME 4.0 domain prefix (A–N) so all 1,900+ ROME fiches get a fitting archetype
  // Note: 'chef-toque' (via propVariant: 'chef-stove') is strictly restricted to culinary ROME codes (G16, D1101–D1104).

  if (rome3 === 'G16' || rome === 'D1101' || rome === 'D1102' || rome === 'D1103' || rome === 'D1104') {
    return { archetype: 'cuisine-resto', propVariant: 'chef-stove' };
  }
  if (rome3 === 'G15' || rome3 === 'G17' || rome3 === 'G18') {
    return { archetype: 'cuisine-resto', propVariant: 'bistro-counter' };
  }
  if (rome3 === 'A15') {
    return { archetype: 'sante-medical', propVariant: 'vet-clinic' };
  }
  if (rome3 === 'K19') {
    return { archetype: 'juridique', propVariant: 'suit-legal' };
  }
  if (rome3 === 'K21' || rome3 === 'K24') {
    return { archetype: 'enseignement', propVariant: 'chalkboard' };
  }
  if (rome3 === 'K23') {
    return { archetype: 'agriculture-env', propVariant: 'harvest-crate' };
  }
  if (rome3 === 'M18') {
    return { archetype: 'dev-tech', propVariant: 'laptop-desk' };
  }
  if (rome3 === 'M12') {
    return { archetype: 'comptable-finance', propVariant: 'spreadsheet-desk' };
  }
  if (rome3 === 'M17') {
    return { archetype: 'creatif-media', propVariant: 'studio-desk' };
  }
  if (rome3 === 'B11' || rome3 === 'B13' || rome3 === 'B14' || rome3 === 'B18') {
    return { archetype: 'creatif-media', propVariant: 'studio-desk' };
  }

  switch (rome1) {
    case 'A':
      return { archetype: 'agriculture-env', propVariant: 'harvest-crate' };
    case 'B':
    case 'F':
      return { archetype: 'electricien-btp', propVariant: 'toolbox-bench' };
    case 'C':
    case 'M':
      return { archetype: 'comptable-finance', propVariant: 'spreadsheet-desk' };
    case 'D':
    case 'G':
    case 'K':
      return { archetype: 'commerce-services', propVariant: 'presentation-easel' };
    case 'E':
    case 'L':
      return { archetype: 'creatif-media', propVariant: 'studio-desk' };
    case 'H':
    case 'I':
      return { archetype: 'industrie-energie', propVariant: 'control-console' };
    case 'J':
      return { archetype: 'sante-medical', propVariant: 'ecg-cart' };
    case 'N':
      return { archetype: 'transport-logistique', propVariant: 'pallet-boxes' };
    default:
      break;
  }

  // Fallback cleanly by sector (never assign chef-toque by sector fallback)
  switch (job.sector) {
    case 'btp-artisanat':
      return { archetype: 'electricien-btp', propVariant: 'toolbox-bench' };
    case 'finance-assurance':
      return { archetype: 'comptable-finance', propVariant: 'spreadsheet-desk' };
    case 'tech-numerique':
      return { archetype: 'dev-tech', propVariant: 'laptop-desk' };
    case 'sante-medical':
      return { archetype: 'sante-medical', propVariant: 'ecg-cart' };
    case 'juridique-admin-rh':
      return { archetype: 'comptable-finance', propVariant: 'spreadsheet-desk' };
    case 'hotellerie-restauration':
      return { archetype: 'cuisine-resto', propVariant: 'bistro-counter' };
    case 'marketing-com-media':
      return { archetype: 'creatif-media', propVariant: 'studio-desk' };
    case 'enseignement-recherche':
      return { archetype: 'enseignement', propVariant: 'chalkboard' };
    case 'transport-logistique':
      return { archetype: 'transport-logistique', propVariant: 'pallet-boxes' };
    case 'industrie-energie':
      return { archetype: 'industrie-energie', propVariant: 'control-console' };
    case 'agriculture-environnement':
      return { archetype: 'agriculture-env', propVariant: 'harvest-crate' };
    case 'commerce-vente':
    case 'services-personne':
    default:
      return { archetype: 'commerce-services', propVariant: 'presentation-easel' };
  }
}

export function getVoxelJobProfile(job: JobEntry): VoxelJobProfile {
  const { archetype, propVariant } = matchArchetype(job);
  const h = hashString(`${job.id}|${job.romeCode}`);

  const [skin, skinShade] = SKIN_TONES[h % SKIN_TONES.length];
  const [hair, hairLight] = HAIR_TONES[(h >>> 4) % HAIR_TONES.length];
  const hairStyle = HAIR_STYLES[(h >>> 8) % HAIR_STYLES.length];
  const glassesRoll = (h >>> 12) % 10;

  const baseOutfit: VoxelJobProfile['outfit'] = {
    top: '#2563EB',
    topDark: '#1D4ED8',
    topLight: '#3B82F6',
    accent: '#FFFFFF',
    pants: '#27272A',
    pantsDark: '#18181B',
    shoes: '#F4F4F5',
    shoeAccent: '#DC2626',
    hasTie: false,
    hasVest: false,
    hasLabCoat: false,
    hasStethoscope: false,
    hasRobeJabot: false,
    hasApron: false,
    hasToolBelt: false,
    hasFlannel: false,
  };

  switch (archetype) {
    case 'electricien-btp':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: 'hardhat-yellow',
        outfit: {
          ...baseOutfit,
          top: '#2563EB',
          topDark: '#1E40AF',
          topLight: '#3B82F6',
          accent: '#FACC15', // hi-vis yellow vest
          pants: '#334155',
          pantsDark: '#1E293B',
          shoes: '#713F12',
          shoeAccent: '#422006',
          hasVest: true,
          hasToolBelt: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: 'short',
          hasGlasses: glassesRoll >= 8,
        },
        label: propVariant === 'electrical-panel'
          ? 'technicien en casque jaune et gilet haute visibilité devant un tableau électrique'
          : 'artisan en casque jaune et gilet haute visibilité à un établi',
      };

    case 'comptable-finance':
      return {
        archetype,
        pose: 'seated',
        propVariant,
        headgear: 'none',
        outfit: {
          ...baseOutfit,
          top: '#334155',
          topDark: '#1E293B',
          topLight: '#475569',
          accent: '#B91C1C', // tie
          pants: '#1F2937',
          pantsDark: '#111827',
          shoes: '#18181B',
          shoeAccent: '#27272A',
          hasTie: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: hairStyle === 'bun' ? 'short' : hairStyle,
          hasGlasses: glassesRoll >= 2, // 80% glasses for unmistakable accountant/finance look
        },
        label: 'cadre en costume-cravate et lunettes à un bureau avec tableur et classeurs',
      };

    case 'dev-tech':
      return {
        archetype,
        pose: 'seated',
        propVariant,
        headgear: h % 3 === 0 ? 'headphones' : 'none',
        outfit: {
          ...baseOutfit,
          top: '#2563EB',
          topDark: '#1D4ED8',
          topLight: '#3B82F6',
          accent: '#60A5FA',
          pants: '#27272A',
          pantsDark: '#18181B',
          shoes: '#F8FAFC',
          shoeAccent: '#DC2626',
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: 'quiff',
          hasGlasses: glassesRoll >= 5,
        },
        label: 'développeur en pull bleu devant un ordinateur portable sur bureau en bois',
      };

    case 'sante-medical':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: 'none',
        outfit: {
          ...baseOutfit,
          top: '#0D9488', // teal scrubs underneath
          topDark: '#0F766E',
          topLight: '#14B8A6',
          accent: '#F8FAFC', // white lab coat
          pants: '#0F766E',
          pantsDark: '#115E59',
          shoes: '#F8FAFC',
          shoeAccent: '#0D9488',
          hasLabCoat: true,
          hasStethoscope: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle,
          hasGlasses: glassesRoll >= 6,
        },
        label: 'soignant en blouse blanche, tenue médicale et stéthoscope devant un chariot ECG',
      };

    case 'juridique':
      return {
        archetype,
        pose: 'seated',
        propVariant,
        headgear: 'none',
        outfit: {
          ...baseOutfit,
          top: '#18181B',
          topDark: '#0F0F12',
          topLight: '#27272A',
          accent: propVariant === 'lawyer-robe' ? '#F8FAFC' : '#1E3A8A',
          pants: '#18181B',
          pantsDark: '#0F0F12',
          shoes: '#18181B',
          shoeAccent: '#3F3F46',
          hasRobeJabot: propVariant === 'lawyer-robe',
          hasTie: propVariant !== 'lawyer-robe',
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle,
          hasGlasses: glassesRoll >= 4,
        },
        label: 'juriste devant des ouvrages de droit et une lampe de banquier verte',
      };

    case 'cuisine-resto':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: propVariant === 'chef-stove' ? 'chef-toque' : 'none',
        outfit: {
          ...baseOutfit,
          top: '#F8FAFC',
          topDark: '#E2E8F0',
          topLight: '#FFFFFF',
          accent: '#DC2626', // neckerchief
          pants: '#27272A',
          pantsDark: '#18181B',
          shoes: '#18181B',
          shoeAccent: '#27272A',
          hasApron: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: 'short',
          hasGlasses: false,
        },
        label:
          propVariant === 'chef-stove'
            ? 'professionnel de la restauration en veste blanche, toque et tablier devant son fourneau'
            : 'professionnel de l’hôtellerie et du service en salle derrière un comptoir',
      };

    case 'creatif-media':
      return {
        archetype,
        pose: 'seated',
        propVariant,
        headgear: 'headphones',
        outfit: {
          ...baseOutfit,
          top: '#7C3AED',
          topDark: '#6D28D9',
          topLight: '#8B5CF6',
          accent: '#F59E0B',
          pants: '#27272A',
          pantsDark: '#18181B',
          shoes: '#F8FAFC',
          shoeAccent: '#7C3AED',
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: h % 2 === 0 ? 'wavy' : 'bob',
          hasGlasses: glassesRoll >= 4,
        },
        label: 'créatif avec casque devant une station de design et une tablette graphique',
      };

    case 'enseignement':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: 'none',
        outfit: {
          ...baseOutfit,
          top: '#92400E',
          topDark: '#78350F',
          topLight: '#B45309',
          accent: '#FEF3C7',
          pants: '#3F3F46',
          pantsDark: '#27272A',
          shoes: '#451A03',
          shoeAccent: '#78350F',
          hasTie: h % 2 === 0,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle,
          hasGlasses: glassesRoll >= 3,
        },
        label: 'enseignant devant un tableau vert et son pupitre',
      };

    case 'transport-logistique':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: 'cap',
        outfit: {
          ...baseOutfit,
          top: '#1E3A8A',
          topDark: '#172554',
          topLight: '#1D4ED8',
          accent: '#FB923C', // orange hi-vis vest
          pants: '#334155',
          pantsDark: '#1E293B',
          shoes: '#27272A',
          shoeAccent: '#52525B',
          hasVest: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: 'short',
          hasGlasses: false,
        },
        label: 'professionnel du transport et de la logistique devant une palette de colis',
      };

    case 'industrie-energie':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: 'hardhat-white',
        outfit: {
          ...baseOutfit,
          top: '#475569',
          topDark: '#334155',
          topLight: '#64748B',
          accent: '#F59E0B',
          pants: '#334155',
          pantsDark: '#1E293B',
          shoes: '#18181B',
          shoeAccent: '#475569',
          hasVest: true,
          hasToolBelt: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: 'short',
          hasGlasses: glassesRoll >= 5,
        },
        label: 'ingénieur ou technicien industriel en casque blanc devant un pupitre de contrôle',
      };

    case 'agriculture-env':
      return {
        archetype,
        pose: 'standing',
        propVariant,
        headgear: 'straw-hat',
        outfit: {
          ...baseOutfit,
          top: '#15803D',
          topDark: '#166534',
          topLight: '#22C55E',
          accent: '#B91C1C',
          pants: '#57534E',
          pantsDark: '#44403C',
          shoes: '#5C3A21',
          shoeAccent: '#3D271E',
          hasFlannel: true,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle: 'wavy',
          hasGlasses: false,
        },
        label: 'professionnel de l’agriculture et de l’environnement avec chapeau de paille et caisse de récolte',
      };

    case 'commerce-services':
    default:
      return {
        archetype: 'commerce-services',
        pose: 'seated',
        propVariant,
        headgear: 'none',
        outfit: {
          ...baseOutfit,
          top: '#1E40AF',
          topDark: '#1E3A8A',
          topLight: '#2563EB',
          accent: '#10B981',
          pants: '#27272A',
          pantsDark: '#18181B',
          shoes: '#18181B',
          shoeAccent: '#3F3F46',
          hasTie: h % 2 === 0,
        },
        appearance: {
          skin,
          skinShade,
          hair,
          hairLight,
          hairStyle,
          hasGlasses: glassesRoll >= 6,
        },
        label: 'conseiller commercial devant un support de présentation chiffré',
      };
  }
}
