import { useState } from 'react';

export function KofiTopBanner() {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  return (
    <aside className="obs-kofi-top" aria-label="Soutenir DemainMonMétier">
      <div className="obs-kofi-top__content">
        <span className="obs-kofi-top__text">
          ☕ <strong>DemainMonMétier</strong> est 100 % gratuit et sans pub.
        </span>
        <a
          href="https://ko-fi.com/demainmonmetier"
          target="_blank"
          rel="noopener noreferrer"
          className="obs-kofi-top__cta"
        >
          Offrir un café <span aria-hidden="true">→</span>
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
