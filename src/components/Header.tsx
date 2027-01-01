import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  onOpenRankings: (mode: 'risk' | 'safe') => void;
  onOpenHorizon2027: () => void;
  onOpenQuiz: () => void;
}

export function Header({ onOpenRankings, onOpenHorizon2027, onOpenQuiz }: HeaderProps) {
  const handleScrollToDatabase = () => {
    const el = document.getElementById('database-explorer');
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <header className="site-header">
      <a href="#top" className="brand-mark" aria-label="DemainMonMétier - Accueil">
        <BrandLogo size={32} className="brand-logo-svg" />
        <span>DemainMonMétier</span>
      </a>

      <nav className="site-nav" aria-label="Navigation principale">
        <button
          type="button"
          className="nav-link"
          onClick={() => onOpenRankings('risk')}
        >
          Métiers exposés
        </button>
        <button
          type="button"
          className="nav-link"
          onClick={() => onOpenRankings('safe')}
        >
          Métiers sûrs
        </button>
        <button
          type="button"
          className="nav-link"
          onClick={handleScrollToDatabase}
        >
          Base complète
        </button>
        <button
          type="button"
          className="nav-quiz-btn"
          onClick={onOpenQuiz}
        >
          Quiz 30s
        </button>
        <button
          type="button"
          className="nav-cta"
          onClick={onOpenHorizon2027}
        >
          Où aller en 2027
        </button>
      </nav>
    </header>
  );
}
