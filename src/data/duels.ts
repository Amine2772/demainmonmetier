export interface FeaturedDuel {
  id: string;
  jobAId: string;
  jobBId: string;
  labelA: string;
  labelB: string;
  tag: string;
}

export const FEATURED_DUELS: FeaturedDuel[] = [
  {
    id: 'electricien-vs-dev-junior',
    jobAId: 'electricien-batiment',
    jobBId: 'developpeur-web-junior',
    labelA: 'Électricien',
    labelB: 'Dev web junior',
    tag: 'Le plus débattu',
  },
  {
    id: 'comptable-vs-plombier',
    jobAId: 'comptable',
    jobBId: 'plombier-chauffagiste',
    labelA: 'Comptable',
    labelB: 'Plombier-chauffagiste',
    tag: 'Bureau vs Terrain',
  },
  {
    id: 'redacteur-vs-iade',
    jobAId: 'redacteur-web',
    jobBId: 'infirmier-anesthesiste',
    labelA: 'Rédacteur web',
    labelB: 'Infirmier anesthésiste',
    tag: 'IA vs Humain',
  },
  {
    id: 'avocat-vs-veterinaire',
    jobAId: 'avocat',
    jobBId: 'veterinaire',
    labelA: 'Avocat',
    labelB: 'Vétérinaire',
    tag: 'Professions libérales',
  },
];
