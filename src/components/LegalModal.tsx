import { useEffect, useRef } from 'react';

export type LegalTab = 'mentions' | 'privacy' | 'disclaimer';

interface LegalModalProps {
  activeTab: LegalTab | null;
  onClose: () => void;
  onChangeTab: (tab: LegalTab) => void;
}

const TAB_LABELS: Array<{ id: LegalTab; label: string }> = [
  { id: 'mentions', label: 'Mentions légales' },
  { id: 'privacy', label: 'Confidentialité (RGPD)' },
  { id: 'disclaimer', label: 'Affiliation & Données' },
];

export function LegalModal({ activeTab, onClose, onChangeTab }: LegalModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (activeTab) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const body = dialog.querySelector('.obs-dialog__body');
      if (body) body.scrollTop = 0;
    } else if (dialog.open) {
      dialog.close();
    }
  }, [activeTab]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  if (!activeTab) {
    return <dialog ref={dialogRef} className="obs-dialog" aria-hidden="true" />;
  }

  return (
    <dialog
      ref={dialogRef}
      className="obs-dialog"
      aria-labelledby="legal-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="obs-dialog__inner">
        <header className="obs-dialog__header">
          <div className="obs-dialog__title-wrap">
            <h2 id="legal-modal-title" className="obs-dialog__title">
              Informations légales
            </h2>
            <p className="obs-dialog__subtitle">
              Transparence, protection des données et sources publiques — DemainMonMétier.
            </p>
          </div>
          <button type="button" className="obs-btn-close" onClick={onClose}>
            Fermer
          </button>
        </header>

        <div className="obs-legal-tabs" role="tablist" aria-label="Sections légales">
          {TAB_LABELS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={activeTab === tab.id}
              className={`obs-pill ${activeTab === tab.id ? 'obs-pill--active' : ''}`}
              onClick={() => onChangeTab(tab.id)}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="obs-dialog__body obs-dialog__body--padded">
          <div className="obs-legal-content">
            {activeTab === 'mentions' && (
              <>
                <section className="obs-legal-section">
                  <h3>1. Éditeur du site</h3>
                  <p>
                    Le site <strong>DemainMonMétier</strong> (
                    <a
                      href="https://demainmonmetier.vercel.app"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      demainmonmetier.vercel.app
                    </a>
                    ) est un projet éditorial indépendant à but informatif, édité à titre personnel
                    en France (conformément à la loi n° 2004-575 du 21 juin 2004 pour la confiance
                    dans l'économie numérique — LCEN).
                  </p>
                  <p>
                    <strong>Contact &amp; soutien :</strong>{' '}
                    <a
                      href="https://ko-fi.com/demainmonmetier"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      ko-fi.com/demainmonmetier
                    </a>
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>2. Hébergement</h3>
                  <p>
                    Le site est hébergé par <strong>Vercel Inc.</strong>
                    <br />
                    440 N Barranca Ave #4133, Covina, CA 91723, États-Unis
                    <br />
                    Site officiel :{' '}
                    <a href="https://vercel.com" target="_blank" rel="noopener noreferrer">
                      https://vercel.com
                    </a>
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>3. Propriété intellectuelle &amp; données publiques</h3>
                  <p>
                    Le design, l'interface, le code source, les illustrations voxel 3D et le logo
                    sont la propriété de <strong>DemainMonMétier</strong>. Toute reproduction ou
                    redistribution non autorisée de l'interface ou de la compilation est interdite.
                  </p>
                  <p>
                    Les repères statistiques et nomenclatures (codes ROME, catégories PCS, salaires
                    de référence, projets de recrutement et études sur l'IA) proviennent de sources
                    publiques et institutionnelles : <strong>INSEE</strong>, <strong>DARES</strong>,{' '}
                    <strong>France Travail</strong>, <strong>France Stratégie</strong>,{' '}
                    <strong>OCDE</strong>, <strong>FMI</strong> et <strong>OIT</strong>.
                  </p>
                </section>
              </>
            )}

            {activeTab === 'privacy' && (
              <>
                <section className="obs-legal-section">
                  <h3>1. Données personnelles collectées</h3>
                  <p>
                    <strong>DemainMonMétier</strong> ne propose ni création de compte, ni formulaire
                    nominatif, ni paiement direct sur le site. Aucune donnée personnelle (nom,
                    e-mail, téléphone) n'est collectée ou stockée par le site.
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>2. Mesure d'audience sans cookies</h3>
                  <p>
                    Afin d'améliorer l'outil et de comprendre quels métiers intéressent le plus les
                    visiteurs, le site utilise <strong>Vercel Web Analytics</strong>. Cet outil
                    mesure la fréquentation de manière agrégée et anonyme,{' '}
                    <strong>sans déposer de cookie publicitaire</strong> et sans profilage
                    individuel.
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>3. Liens vers des sites tiers</h3>
                  <p>
                    Le site contient des liens externes vers des organismes officiels (INSEE,
                    France Travail, Mon Compte Formation…), des plateformes partenaires ou de
                    soutien (Ko-fi) ainsi que des liens affiliés transitant par le réseau{' '}
                    <strong>Awin</strong> (<code>awin1.com</code>). Lorsque vous cliquez sur un
                    lien affilié ou quittez DemainMonMétier, le réseau partenaire et le site visité
                    peuvent déposer des cookies de suivi d'affiliation conformément à leur propre
                    politique de confidentialité et de cookies.
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>4. Vos droits (RGPD)</h3>
                  <p>
                    Conformément au Règlement Général sur la Protection des Données (RGPD) et à la
                    loi Informatique et Libertés, vous disposez de droits d'accès, de rectification
                    et d'effacement sur vos données personnelles. Pour toute demande ou question
                    relative à vos données, vous pouvez nous contacter via la messagerie{' '}
                    <a
                      href="https://ko-fi.com/demainmonmetier"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ko-fi (ko-fi.com/demainmonmetier)
                    </a>
                    . Pour toute information complémentaire ou réclamation, vous pouvez consulter le
                    site de la{' '}
                    <a href="https://www.cnil.fr" target="_blank" rel="noopener noreferrer">
                      CNIL (www.cnil.fr)
                    </a>
                    .
                  </p>
                </section>
              </>
            )}

            {activeTab === 'disclaimer' && (
              <>
                <section className="obs-legal-section">
                  <h3>1. Transparence sur l'affiliation</h3>
                  <p>
                    Conformément aux règles de transparence commerciale (DGCCRF), certains liens
                    identifiés par la mention <strong>« Partenaire »</strong> ou{' '}
                    <strong>« Liens partenaires »</strong> (avec l'attribut{' '}
                    <code>rel="sponsored"</code>) sont des liens affiliés diffusés via le réseau{' '}
                    <strong>Awin</strong> (<code>awin1.com</code>) ou directement auprès de
                    partenaires. Si vous effectuez une inscription ou un achat via ces liens, le
                    site peut percevoir une commission, <strong>sans aucun surcoût pour vous</strong>.
                  </p>
                  <p>
                    Ces partenariats n'influencent <strong>jamais</strong> les scores d'exposition à
                    l'IA, les salaires affichés ni les classements de métiers.
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>2. Soutien volontaire &amp; boutique numérique (Ko-fi)</h3>
                  <p>
                    L'utilisation de DemainMonMétier est intégralement gratuite. Via{' '}
                    <a
                      href="https://ko-fi.com/demainmonmetier"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ko-fi
                    </a>
                    , vous pouvez effectuer un don volontaire pour soutenir l'hébergement, la
                    maintenance et l'enrichissement du site.
                  </p>
                  <p>
                    Le site propose également la vente du produit numérique{' '}
                    <strong>Guide Cap 2027 (PDF · 20 pages · 9&nbsp;€)</strong> via{' '}
                    <a
                      href="https://ko-fi.com/demainmonmetier/shop"
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      Ko-fi Shop
                    </a>
                    . Le paiement, la facturation et la livraison du fichier PDF sont gérés par
                    Ko-fi selon ses conditions applicables aux contenus numériques.
                  </p>
                </section>

                <section className="obs-legal-section">
                  <h3>3. Limite de responsabilité sur les estimations</h3>
                  <p>
                    Les salaires moyens bruts/nets annuels, fourchettes, recrutements estimés et
                    scores d'impact IA (2026–2028 et 2030–2035) sont fournis{' '}
                    <strong>à titre strictement indicatif et pédagogique</strong>. Ils ne
                    constituent ni une garantie d'emploi, ni une promesse de rémunération, ni un
                    conseil juridique, financier ou d'orientation certifié.
                  </p>
                </section>
              </>
            )}

            <p className="obs-legal-updated">Dernière mise à jour : janvier 2027.</p>
          </div>
        </div>
      </div>
    </dialog>
  );
}
