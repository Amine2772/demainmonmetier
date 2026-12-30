import { useEffect, useState } from 'react';

const STORAGE_KEY = 'dmm_kofi_dismissed';

export function KofiTopBanner() {
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    try {
      if (window.sessionStorage.getItem(STORAGE_KEY) !== '1') {
        setVisible(true);
      }
    } catch {
      setVisible(true);
    }
  }, []);

  if (!visible) return null;

  const handleDismiss = () => {
    setVisible(false);
    try {
      window.sessionStorage.setItem(STORAGE_KEY, '1');
    } catch {
      // Ignore storage errors (private browsing)
    }
  };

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
        onClick={handleDismiss}
        aria-label="Fermer le bandeau"
      >
        ×
      </button>
    </aside>
  );
}
