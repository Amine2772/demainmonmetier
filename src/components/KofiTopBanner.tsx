import { useState } from 'react';
import { trackEvent } from '../utils/analytics';

export function KofiTopBanner() {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <aside className="obs-kofi-top" aria-label="Guide Cap 2027 DemainMonMétier">
      <div className="obs-kofi-top__content">
        <span className="obs-kofi-top__text">
          <span className="obs-kofi-top__desktop">
            📘 Nouveau · <strong>Guide Cap 2027</strong> (20&nbsp;pages)&nbsp;: 45 métiers protégés + plan CPF 90 jours — 9&nbsp;€
          </span>
          <span className="obs-kofi-top__mobile">
            📘 <strong>Guide Cap 2027</strong> · 45 métiers sûrs — 9&nbsp;€
          </span>
        </span>
        <a
          href="https://ko-fi.com/demainmonmetier/shop"
          target="_blank"
          rel="sponsored noopener noreferrer"
          className="obs-kofi-top__cta"
          onClick={() => trackEvent('guide_cta_clicked', { source: 'top_banner' })}
        >
          Voir <span aria-hidden="true">→</span>
        </a>
      </div>
      <button
        type="button"
        className="obs-kofi-top__close"
        onClick={() => setVisible(false)}
        aria-label="Fermer le bandeau"
      >
        ×
      </button>
    </aside>
  );
}
