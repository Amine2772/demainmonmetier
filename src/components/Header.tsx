import { BrandLogo } from './BrandLogo';

interface HeaderProps {
  onOpenRankings: (mode: 'risk' | 'safe') => void;
  onOpenHorizon2027: () => void;
  onOpenQuiz: () => void;
  onOpenGame: () => void;
  onOpenOrientation: () => void;
  onOpenReconversion: () => void;
}

export function Header({
  onOpenRankings,
  onOpenHorizon2027,
  onOpenQuiz,
  onOpenGame,
  onOpenOrientation,
  onOpenReconversion,
}: HeaderProps) {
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
          Exposés
        </button>
        <button
          type="button"
          className="nav-link"
          onClick={() => onOpenRankings('safe')}
        >
          Sûrs
        </button>
        <button
          type="button"
          className="nav-link"
          onClick={onOpenOrientation}
        >
          Parcoursup
        </button>
        <button
          type="button"
          className="nav-link"
          onClick={onOpenGame}
        >
          Jeu IA
        </button>
        <button
          type="button"
          className="nav-link"
          onClick={onOpenReconversion}
        >
          Plan B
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
          2027
        </button>
      </nav>
    </header>
  );
}
