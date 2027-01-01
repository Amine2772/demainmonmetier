import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSectorLabel } from '../data';
import type { JobEntry } from '../types/job';
import { trackEvent } from '../utils/analytics';
import {
  renderGameShareCardBlob,
  renderGameShareCardDataUrl,
} from '../utils/gameShareCardCanvas';
import {
  formatRoundMetricValue,
  generateGameRounds,
  getGameRank,
  getModeLabel,
  getRoundMetricValue,
  pickCraziestDuel,
  readGameBest,
  saveGameBest,
  type GameBestStats,
  type GameMode,
  type GameRound,
} from '../utils/higherLowerEngine';
import '../styles/higher-lower.css';

export interface HigherLowerModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
}

const TOTAL_ROUNDS = 10;
const MODE_OPTIONS: GameMode[] = ['ia', 'salary', 'mixed'];

export function HigherLowerModal({
  isOpen,
  onClose,
  jobs,
  onSelectJob,
}: HigherLowerModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const hasSavedGameRef = useRef(false);

  const [mode, setMode] = useState<GameMode>('mixed');
  const [rounds, setRounds] = useState<GameRound[]>([]);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedSide, setSelectedSide] = useState<'a' | 'b' | null>(null);
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [maxStreak, setMaxStreak] = useState(0);
  const [answers, setAnswers] = useState<Array<boolean | null>>([]);
  const [phase, setPhase] = useState<'playing' | 'summary'>('playing');
  const [bestStats, setBestStats] = useState<GameBestStats>(() => readGameBest());
  const [isNewBest, setIsNewBest] = useState(false);

  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isGeneratingCard, setIsGeneratingCard] = useState(false);
  const [isDownloading, setIsDownloading] = useState(false);
  const [downloadFeedback, setDownloadFeedback] = useState<string | null>(null);

  const startNewGame = useCallback(
    (nextMode: GameMode) => {
      const generated = generateGameRounds(jobs, nextMode, TOTAL_ROUNDS);
      hasSavedGameRef.current = false;
      setMode(nextMode);
      setRounds(generated);
      setCurrentIndex(0);
      setSelectedSide(null);
      setScore(0);
      setStreak(0);
      setMaxStreak(0);
      setAnswers(new Array(generated.length).fill(null));
      setPhase('playing');
      setIsNewBest(false);
      setPreviewUrl(null);
      setDownloadFeedback(null);
      setBestStats(readGameBest());
      trackEvent('hl_game_start', { mode: nextMode, rounds: generated.length });
    },
    [jobs]
  );

  // Open / close lifecycle & scroll lock
  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    startNewGame(mode);

    const focusTimer = window.setTimeout(() => {
      modalRef.current?.focus();
    }, 40);

    return () => {
      window.clearTimeout(focusTimer);
      document.body.style.overflow = prevOverflow;
      previousFocusRef.current?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  const currentRound = rounds[currentIndex] ?? null;
  const isRevealed = selectedSide !== null;
  const isLastRound = rounds.length > 0 && currentIndex === rounds.length - 1;
  const lastAnswerCorrect =
    currentRound && selectedSide ? selectedSide === currentRound.winner : null;

  const rank = useMemo(() => getGameRank(score), [score]);
  const craziestDuel = useMemo(
    () => pickCraziestDuel(rounds, answers),
    [rounds, answers]
  );

  const handleChoose = useCallback(
    (side: 'a' | 'b') => {
      if (phase !== 'playing' || !currentRound || selectedSide !== null) return;
      const correct = side === currentRound.winner;
      setSelectedSide(side);
      setAnswers((prev) => {
        const next = [...prev];
        next[currentIndex] = correct;
        return next;
      });
      if (correct) {
        setScore((s) => s + 1);
        setStreak((st) => {
          const nextSt = st + 1;
          setMaxStreak((ms) => Math.max(ms, nextSt));
          return nextSt;
        });
      } else {
        setStreak(0);
      }
      trackEvent('hl_round_answer', {
        mode: currentRound.mode,
        round: currentIndex + 1,
        correct,
      });
    },
    [phase, currentRound, selectedSide, currentIndex]
  );

  const handleNextRound = useCallback(() => {
    if (phase !== 'playing' || selectedSide === null) return;
    if (isLastRound) {
      setPhase('summary');
      return;
    }
    setCurrentIndex((idx) => idx + 1);
    setSelectedSide(null);
  }, [phase, selectedSide, isLastRound]);

  // Save best stats when entering summary
  useEffect(() => {
    if (phase !== 'summary' || hasSavedGameRef.current) return;
    hasSavedGameRef.current = true;
    const saved = saveGameBest(score, maxStreak);
    setBestStats(saved.stats);
    setIsNewBest(saved.isNewBestScore);
    trackEvent('hl_game_complete', {
      mode,
      score,
      total: rounds.length,
      maxStreak,
    });
  }, [phase, score, maxStreak, mode, rounds.length]);

  // Generate Story PNG preview on summary screen
  useEffect(() => {
    if (!isOpen || phase !== 'summary' || rounds.length === 0) return;
    let cancelled = false;
    setIsGeneratingCard(true);
    setPreviewUrl(null);

    renderGameShareCardDataUrl({
      mode,
      score,
      totalRounds: rounds.length,
      bestStreak: maxStreak,
      rank,
      craziestDuel,
    })
      .then((dataUrl) => {
        if (!cancelled) {
          setPreviewUrl(dataUrl);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setPreviewUrl(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsGeneratingCard(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, phase, mode, score, rounds.length, maxStreak, rank, craziestDuel]);

  // Keyboard shortcuts
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (phase !== 'playing') return;

      const target = e.target as HTMLElement | null;
      const isFormControl =
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.tagName === 'SELECT';
      if (isFormControl) return;

      if (!isRevealed) {
        if (e.key === '1' || e.key === 'ArrowLeft') {
          e.preventDefault();
          handleChoose('a');
        } else if (e.key === '2' || e.key === 'ArrowRight') {
          e.preventDefault();
          handleChoose('b');
        }
      } else if (e.key === 'Enter' || e.key === ' ') {
        if (target?.tagName === 'BUTTON' && target.dataset.hlIgnoreEnter === 'true') {
          return;
        }
        e.preventDefault();
        handleNextRound();
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, phase, isRevealed, handleChoose, handleNextRound, onClose]);

  const handleDownloadStory = useCallback(async () => {
    if (isDownloading || rounds.length === 0) return;
    setIsDownloading(true);
    setDownloadFeedback(null);

    try {
      const filename = `plus-ou-moins-${mode}-${score}sur${rounds.length}.png`;
      const blob = await renderGameShareCardBlob({
        mode,
        score,
        totalRounds: rounds.length,
        bestStreak: maxStreak,
        rank,
        craziestDuel,
      });

      const blobUrl = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = blobUrl;
      link.download = filename;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      window.setTimeout(() => URL.revokeObjectURL(blobUrl), 1500);

      setDownloadFeedback('Story PNG téléchargée !');
      trackEvent('hl_story_download', { mode, score });
    } catch {
      if (previewUrl) {
        const link = document.createElement('a');
        link.href = previewUrl;
        link.download = `plus-ou-moins-${mode}-${score}sur${rounds.length}.png`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        setDownloadFeedback('Story PNG téléchargée !');
      } else {
        setDownloadFeedback('Impossible de générer l’image pour le moment.');
      }
    } finally {
      setIsDownloading(false);
    }
  }, [isDownloading, rounds.length, mode, score, maxStreak, rank, craziestDuel, previewUrl]);

  const handleOpenJobSheet = useCallback(
    (job: JobEntry) => {
      trackEvent('hl_open_job_sheet', { jobId: job.id });
      onSelectJob(job);
      onClose();
    },
    [onSelectJob, onClose]
  );

  if (!isOpen) return null;

  const totalCount = rounds.length || TOTAL_ROUNDS;
  const progressPct =
    phase === 'summary'
      ? 100
      : Math.min(100, ((currentIndex + (isRevealed ? 1 : 0)) / totalCount) * 100);

  return (
    <div
      className="hl-backdrop"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        ref={modalRef}
        className="hl-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="hl-modal-title"
        tabIndex={-1}
      >
        {/* Header */}
        <header className="hl-header">
          <div className="hl-header-top">
            <div className="hl-title-group">
              <span className="hl-eyebrow">Mini-jeu · France 2027</span>
              <h2 id="hl-modal-title" className="hl-title">
                Plus ou Moins ?
              </h2>
            </div>

            <button
              type="button"
              className="hl-close-btn"
              onClick={onClose}
              aria-label="Fermer le jeu"
              data-hl-ignore-enter="true"
            >
              <svg
                width="20"
                height="20"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2.2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <path d="M18 6 6 18M6 6l12 12" />
              </svg>
            </button>
          </div>

          <div className="hl-controls-row">
            <div className="hl-mode-pills" role="tablist" aria-label="Mode de jeu">
              {MODE_OPTIONS.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  role="tab"
                  aria-selected={mode === opt}
                  className={`hl-mode-pill${mode === opt ? ' is-active' : ''}`}
                  onClick={() => startNewGame(opt)}
                  data-hl-ignore-enter="true"
                >
                  {getModeLabel(opt)}
                </button>
              ))}
            </div>

            <div className="hl-badges">
              <span className="hl-badge hl-badge-streak" title="Série en cours">
                🔥 {streak}
              </span>
              <span className="hl-badge hl-badge-record" title="Record personnel">
                🏆 {bestStats.bestScore}/{TOTAL_ROUNDS}
              </span>
            </div>
          </div>

          {/* Progress */}
          <div className="hl-progress-meta">
            <span>
              {phase === 'summary'
                ? 'Partie terminée'
                : `Manche ${currentIndex + 1} / ${totalCount}`}
            </span>
            <span className="hl-score-inline">Score : {score}</span>
          </div>
          <div
            className="hl-progress-track"
            role="progressbar"
            aria-valuenow={Math.round(progressPct)}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div
              className="hl-progress-fill"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </header>

        {/* Body */}
        <div className="hl-body">
          {rounds.length === 0 ? (
            <div className="hl-empty">
              <p>Données insuffisantes pour lancer une partie.</p>
            </div>
          ) : phase === 'playing' && currentRound ? (
            <div className="hl-stage" key={currentRound.id}>
              <div className="hl-question-wrap">
                <span
                  className={`hl-topic-pill ${
                    currentRound.mode === 'ia' ? 'is-ia' : 'is-salary'
                  }`}
                >
                  {currentRound.mode === 'ia' ? '🤖 Exposition IA 2027' : '💶 Salaire brut/an'}
                </span>
                <p className="hl-question">{currentRound.metricLabel}</p>
              </div>

              <div className="hl-arena">
                {(['a', 'b'] as const).map((side, idx) => {
                  const job = side === 'a' ? currentRound.jobA : currentRound.jobB;
                  const value = getRoundMetricValue(job, currentRound.mode);
                  const isWinner = currentRound.winner === side;
                  const isChosen = selectedSide === side;

                  let stateClass = '';
                  if (isRevealed) {
                    if (isWinner) stateClass = 'is-correct';
                    else if (isChosen) stateClass = 'is-wrong';
                    else stateClass = 'is-dimmed';
                  }

                  return (
                    <div key={job.id} className="hl-card-slot">
                      <button
                        type="button"
                        className={`hl-job-card ${stateClass}`}
                        onClick={() => handleChoose(side)}
                        disabled={isRevealed}
                        aria-pressed={isChosen}
                      >
                        <div className="hl-card-top">
                          <span className="hl-card-sector">
                            {getSectorLabel(job.sector)}
                          </span>
                          <span className="hl-key-hint" aria-hidden="true">
                            {idx + 1}
                          </span>
                        </div>

                        <h3 className="hl-job-title">{job.title}</h3>
                        <p className="hl-job-diploma">{job.diplomaLabel}</p>

                        <div className="hl-card-footer">
                          {isRevealed ? (
                            <div className="hl-reveal-metric">
                              <span className="hl-reveal-value">
                                {formatRoundMetricValue(value, currentRound.mode)}
                              </span>
                              <span className="hl-reveal-tag">
                                {isWinner ? '✓ Plus élevé' : 'Plus bas'}
                              </span>
                            </div>
                          ) : (
                            <span className="hl-card-cta">
                              Choisir ce métier →
                            </span>
                          )}
                        </div>
                      </button>

                      {isRevealed && (
                        <button
                          type="button"
                          className="hl-sheet-link"
                          onClick={() => handleOpenJobSheet(job)}
                          data-hl-ignore-enter="true"
                        >
                          Voir la fiche métier ↗
                        </button>
                      )}
                    </div>
                  );
                })}

                <div className="hl-vs-badge" aria-hidden="true">
                  VS
                </div>
              </div>

              {/* Reveal feedback bar */}
              <div className="hl-feedback-area" aria-live="polite">
                {isRevealed ? (
                  <div
                    className={`hl-feedback-bar ${
                      lastAnswerCorrect ? 'is-win' : 'is-loss'
                    }`}
                  >
                    <div className="hl-feedback-copy">
                      <strong>
                        {lastAnswerCorrect ? 'Bien vu !' : 'Raté !'}
                      </strong>
                      <span className="hl-delta-pill">
                        Écart : {currentRound.deltaLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="hl-next-btn"
                      onClick={handleNextRound}
                    >
                      {isLastRound ? 'Voir mon bilan →' : 'Manche suivante →'}
                    </button>
                  </div>
                ) : (
                  <p className="hl-kbd-hint">
                    Astuce : utilisez les touches <kbd>1</kbd> / <kbd>2</kbd> ou{' '}
                    <kbd>←</kbd> / <kbd>→</kbd>
                  </p>
                )}
              </div>
            </div>
          ) : (
            /* Summary Screen */
            <div className="hl-summary">
              <div className="hl-summary-info">
                <div className={`hl-rank-pill tone-${rank.tone}`}>
                  <span>{rank.emoji}</span>
                  <span>{rank.label}</span>
                </div>

                <div className="hl-summary-score">
                  <span className="hl-score-big">{score}</span>
                  <span className="hl-score-denom">/{totalCount}</span>
                  {isNewBest && (
                    <span className="hl-new-record">Nouveau record !</span>
                  )}
                </div>

                <p className="hl-rank-subtitle">{rank.subtitle}</p>

                <div className="hl-stats-grid">
                  <div className="hl-stat-box">
                    <span className="hl-stat-label">Meilleure série</span>
                    <strong className="hl-stat-val">🔥 {maxStreak}</strong>
                  </div>
                  <div className="hl-stat-box">
                    <span className="hl-stat-label">Record score</span>
                    <strong className="hl-stat-val">
                      🏆 {bestStats.bestScore}/{TOTAL_ROUNDS}
                    </strong>
                  </div>
                  <div className="hl-stat-box">
                    <span className="hl-stat-label">Record série</span>
                    <strong className="hl-stat-val">⚡ {bestStats.bestStreak}</strong>
                  </div>
                </div>

                <div className="hl-summary-actions">
                  <button
                    type="button"
                    className="hl-btn-primary"
                    onClick={handleDownloadStory}
                    disabled={isDownloading}
                  >
                    {isDownloading
                      ? 'Génération…'
                      : 'Télécharger ma Story PNG'}
                  </button>
                  <button
                    type="button"
                    className="hl-btn-secondary"
                    onClick={() => startNewGame(mode)}
                  >
                    Rejouer
                  </button>
                </div>

                {downloadFeedback && (
                  <p className="hl-download-feedback" role="status">
                    {downloadFeedback}
                  </p>
                )}
              </div>

              <div className="hl-story-preview">
                <span className="hl-preview-label">Aperçu Story 9:16</span>
                <div className="hl-preview-frame">
                  {previewUrl ? (
                    <img
                      src={previewUrl}
                      alt={`Story Plus ou Moins : ${score} sur ${totalCount}, rang ${rank.label}`}
                      className="hl-preview-img"
                    />
                  ) : (
                    <div className="hl-preview-loading">
                      {isGeneratingCard
                        ? 'Création de la Story…'
                        : 'Aperçu indisponible'}
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
