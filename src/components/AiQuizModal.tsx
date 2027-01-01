import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { getSectorLabel } from '../data';
import { HORIZON_2027_AFFILIATE_OFFER } from '../data/affiliates';
import type { JobEntry } from '../types/job';
import { trackEvent } from '../utils/analytics';
import {
  QUIZ_QUESTIONS,
  evaluateQuiz,
  type QuizAnswers,
  type QuizOptionIconKey,
  type QuizResult,
} from '../utils/quizEngine';
import { renderQuizShareCardBlob } from '../utils/quizShareCardCanvas';
import '../styles/quiz-modal.css';

export interface AiQuizModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
}

type QuizPhase = 'questions' | 'analyzing' | 'result';
type SlideDirection = 'next' | 'prev';
type HorizonKey = 'short' | 'long';

const ANALYZING_STEPS = [
  'Croisement avec les données France Travail & Dares…',
  'Calcul de votre exposition IA à 2027 et 2035…',
  'Sélection des 3 métiers protégés et mieux payés…',
] as const;

const GAUGE_RADIUS = 72;
const GAUGE_CIRCUMFERENCE = 2 * Math.PI * GAUGE_RADIUS;
const ADVANCE_DELAY_MS = 220;
const ANALYZE_DURATION_MS = 950;

function prefersReducedMotion(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

function formatEuro(value: number): string {
  const digits = new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(
    Math.round(value)
  );
  return `${digits}\u00A0€`;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (navigator.clipboard && window.isSecureContext) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below
    }
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    textarea.style.pointerEvents = 'none';
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function OptionIcon({ icon }: { icon: QuizOptionIconKey }) {
  const commonProps = {
    width: 22,
    height: 22,
    viewBox: '0 0 24 24',
    fill: 'none',
    stroke: 'currentColor',
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
    'aria-hidden': true,
  };

  switch (icon) {
    case 'monitor':
      return (
        <svg {...commonProps}>
          <rect x="3" y="4" width="18" height="12" rx="2.5" />
          <path d="M8 20h8M12 16v4" />
        </svg>
      );
    case 'layers':
      return (
        <svg {...commonProps}>
          <path d="M12 3 3 7.5 12 12l9-4.5L12 3Z" />
          <path d="m3 12 9 4.5 9-4.5M3 16.5 12 21l9-4.5" />
        </svg>
      );
    case 'users':
      return (
        <svg {...commonProps}>
          <circle cx="9" cy="8" r="3.2" />
          <path d="M3.5 19a5.5 5.5 0 0 1 11 0" />
          <circle cx="17" cy="9.5" r="2.5" />
          <path d="M16.5 19h4a4 4 0 0 0-3.5-4" />
        </svg>
      );
    case 'wrench':
      return (
        <svg {...commonProps}>
          <path d="M14.7 6.3a4.5 4.5 0 0 0 5.6 5.6l-8.8 8.8a2.1 2.1 0 0 1-3-3l8.8-8.8a4.5 4.5 0 0 0-2.6-2.6Z" />
        </svg>
      );
    case 'spark':
      return (
        <svg {...commonProps}>
          <path d="M12 3v4M12 17v4M3 12h4M17 12h4M5.6 5.6l2.8 2.8M15.6 15.6l2.8 2.8M18.4 5.6l-2.8 2.8M8.4 15.6l-2.8 2.8" />
        </svg>
      );
    case 'shuffle':
      return (
        <svg {...commonProps}>
          <path d="M16 4h4v4M4 20 20 4M20 16v4h-4M4 4l5 5M15 15l5 5" />
        </svg>
      );
    case 'repeat':
      return (
        <svg {...commonProps}>
          <path d="M17 2l4 4-4 4" />
          <path d="M3 11V9a3 3 0 0 1 3-3h15" />
          <path d="M7 22l-4-4 4-4" />
          <path d="M21 13v2a3 3 0 0 1-3 3H3" />
        </svg>
      );
    case 'cpu':
      return (
        <svg {...commonProps}>
          <rect x="6" y="6" width="12" height="12" rx="2" />
          <rect x="9.5" y="9.5" width="5" height="5" rx="0.8" />
          <path d="M9 3v3M15 3v3M9 18v3M15 18v3M3 9h3M3 15h3M18 9h3M18 15h3" />
        </svg>
      );
    case 'tool':
      return (
        <svg {...commonProps}>
          <path d="M4 19 15 8" />
          <path d="m14 5 5 5-2 2-5-5 2-2Z" />
          <path d="M7 16 4.5 13.5" />
        </svg>
      );
    case 'award':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="9" r="5" />
          <path d="M8.5 13.5 7 21l5-2.5L17 21l-1.5-7.5" />
        </svg>
      );
    case 'graduation':
      return (
        <svg {...commonProps}>
          <path d="m2 9 10-5 10 5-10 5L2 9Z" />
          <path d="M6 11v5c0 1.8 2.7 3 6 3s6-1.2 6-3v-5" />
          <path d="M22 9v6" />
        </svg>
      );
    case 'compass':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="9" />
          <path d="m15.5 8.5-2.2 5.2-5.2 2.2 2.2-5.2 5.2-2.2Z" />
        </svg>
      );
    case 'coins-1':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="8" />
          <path d="M14.5 9.5a3 3 0 0 0-5 2.5 3 3 0 0 0 5 2.5M8.5 11h5M8.5 13h4" />
        </svg>
      );
    case 'coins-2':
      return (
        <svg {...commonProps}>
          <ellipse cx="10" cy="8" rx="6" ry="2.8" />
          <path d="M4 8v4c0 1.5 2.7 2.8 6 2.8s6-1.3 6-2.8V8" />
          <path d="M4 12v4c0 1.5 2.7 2.8 6 2.8s6-1.3 6-2.8v-4" />
        </svg>
      );
    case 'coins-3':
      return (
        <svg {...commonProps}>
          <path d="M4 17h16M6 13h12M8 9h8M10 5h4" />
          <path d="M12 19v-2" />
        </svg>
      );
    case 'coins-4':
      return (
        <svg {...commonProps}>
          <path d="M3 17 9 11l4 4 8-8" />
          <path d="M15 7h6v6" />
        </svg>
      );
    case 'heart':
      return (
        <svg {...commonProps}>
          <path d="M12 20s-7-4.5-8.5-9A4.8 4.8 0 0 1 12 6.8 4.8 4.8 0 0 1 20.5 11C19 15.5 12 20 12 20Z" />
        </svg>
      );
    case 'precision':
      return (
        <svg {...commonProps}>
          <circle cx="12" cy="12" r="7" />
          <circle cx="12" cy="12" r="2.2" />
          <path d="M12 2v3M12 19v3M2 12h3M19 12h3" />
        </svg>
      );
    case 'target':
      return (
        <svg {...commonProps}>
          <path d="M4 20V5" />
          <path d="M4 6h11l-2.5 3.5L15 13H4" />
        </svg>
      );
    case 'blueprint':
      return (
        <svg {...commonProps}>
          <path d="M12 3 4 7.5v9L12 21l8-4.5v-9L12 3Z" />
          <path d="M12 12 20 7.5M12 12v9M12 12 4 7.5" />
        </svg>
      );
  }
}

export function AiQuizModal({
  isOpen,
  onClose,
  jobs,
  onSelectJob,
}: AiQuizModalProps) {
  const modalRef = useRef<HTMLDivElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const timersRef = useRef<Set<number>>(new Set());
  const rafRef = useRef<number | null>(null);
  const activeBlobUrlsRef = useRef<Set<string>>(new Set());
  const displayedScoreRef = useRef<number>(0);

  const [phase, setPhase] = useState<QuizPhase>('questions');
  const [step, setStep] = useState<number>(0);
  const [direction, setDirection] = useState<SlideDirection>('next');
  const [answers, setAnswers] = useState<Partial<QuizAnswers>>({});
  const [pendingOption, setPendingOption] = useState<string | null>(null);
  const [analyzingLineIndex, setAnalyzingLineIndex] = useState<number>(0);
  const [result, setResult] = useState<QuizResult | null>(null);
  const [horizon, setHorizon] = useState<HorizonKey>('short');
  const [animatedScore, setAnimatedScore] = useState<number>(0);
  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [copied, setCopied] = useState<boolean>(false);
  const [actionFeedback, setActionFeedback] = useState<string | null>(null);

  const registerTimer = useCallback((fn: () => void, delayMs: number): number => {
    const id = window.setTimeout(() => {
      timersRef.current.delete(id);
      fn();
    }, delayMs);
    timersRef.current.add(id);
    return id;
  }, []);

  const clearAllAsync = useCallback(() => {
    timersRef.current.forEach((id) => window.clearTimeout(id));
    timersRef.current.clear();

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    activeBlobUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    activeBlobUrlsRef.current.clear();
  }, []);

  const resetQuizState = useCallback(() => {
    clearAllAsync();
    setPhase('questions');
    setStep(0);
    setDirection('next');
    setAnswers({});
    setPendingOption(null);
    setAnalyzingLineIndex(0);
    setResult(null);
    setHorizon('short');
    setAnimatedScore(0);
    displayedScoreRef.current = 0;
    setIsDownloading(false);
    setCopied(false);
    setActionFeedback(null);
  }, [clearAllAsync]);

  // Cleanup everything on unmount
  useEffect(() => {
    return () => {
      clearAllAsync();
    };
  }, [clearAllAsync]);

  // Lock body scroll, manage focus, reset & track when opening/closing
  useEffect(() => {
    if (!isOpen) {
      clearAllAsync();
      return;
    }

    resetQuizState();

    previousFocusRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusTimer = registerTimer(() => {
      modalRef.current?.focus();
    }, 20);

    return () => {
      window.clearTimeout(focusTimer);
      timersRef.current.delete(focusTimer);
      document.body.style.overflow = prevOverflow;
      clearAllAsync();
      previousFocusRef.current?.focus();
    };
  }, [isOpen, clearAllAsync, resetQuizState, registerTimer]);

  const currentQuestion = QUIZ_QUESTIONS[step];

  const finishAndEvaluate = useCallback(
    (finalAnswers: QuizAnswers) => {
      const computed = evaluateQuiz(finalAnswers, jobs);
      const reduced = prefersReducedMotion();

      if (reduced) {
        setResult(computed);
        setPhase('result');
        setAnimatedScore(computed.personalScore2027);
        displayedScoreRef.current = computed.personalScore2027;
        trackEvent('quiz_completed', {
          score2027: computed.personalScore2027,
          score2035: computed.personalScore2035,
          archetype: computed.archetype,
        });
        return;
      }

      setPhase('analyzing');
      setAnalyzingLineIndex(0);

      registerTimer(() => setAnalyzingLineIndex(1), 310);
      registerTimer(() => setAnalyzingLineIndex(2), 620);
      registerTimer(() => {
        setResult(computed);
        setPhase('result');
        trackEvent('quiz_completed', {
          score2027: computed.personalScore2027,
          score2035: computed.personalScore2035,
          archetype: computed.archetype,
        });
      }, ANALYZE_DURATION_MS);
    },
    [jobs, registerTimer]
  );

  const handleSelectOption = useCallback(
    (value: string) => {
      if (phase !== 'questions' || pendingOption !== null) return;

      const question = QUIZ_QUESTIONS[step];
      if (!question) return;
      const nextAnswers: Partial<QuizAnswers> = { ...answers };
      (nextAnswers as Record<string, string>)[question.key] = value;
      setAnswers(nextAnswers);
      setPendingOption(value);

      const reduced = prefersReducedMotion();
      const delay = reduced ? 0 : ADVANCE_DELAY_MS;

      registerTimer(() => {
        setPendingOption(null);
        if (step < QUIZ_QUESTIONS.length - 1) {
          setDirection('next');
          setStep((prev) => prev + 1);
        } else {
          finishAndEvaluate(nextAnswers as QuizAnswers);
        }
      }, delay);
    },
    [phase, pendingOption, step, answers, registerTimer, finishAndEvaluate]
  );

  const handleGoBack = useCallback(() => {
    if (phase !== 'questions' || step === 0 || pendingOption !== null) return;
    setDirection('prev');
    setStep((prev) => Math.max(0, prev - 1));
  }, [phase, step, pendingOption]);

  // Keyboard shortcuts: Escape closes modal; Tab traps focus; keys 1-4 pick options during questions
  useEffect(() => {
    if (!isOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
        return;
      }

      if (e.key === 'Tab' && modalRef.current) {
        const focusable = Array.from(
          modalRef.current.querySelectorAll<HTMLElement>(
            'a[href], button:not([disabled]), textarea:not([disabled]), input:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])'
          )
        ).filter((el) => el.offsetParent !== null);

        if (focusable.length === 0) {
          e.preventDefault();
          modalRef.current.focus();
          return;
        }

        const first = focusable[0];
        const last = focusable[focusable.length - 1];
        const active = document.activeElement;

        if (e.shiftKey) {
          if (active === first || active === modalRef.current || !modalRef.current.contains(active)) {
            e.preventDefault();
            last.focus();
          }
        } else {
          if (active === last || !modalRef.current.contains(active)) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }

      if (phase === 'questions' && pendingOption === null) {
        if (e.key >= '1' && e.key <= '4') {
          const idx = Number(e.key) - 1;
          const opt = QUIZ_QUESTIONS[step]?.options[idx];
          if (opt) {
            e.preventDefault();
            handleSelectOption(opt.value);
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose, phase, pendingOption, step, handleSelectOption]);

  // Target score for active horizon + rAF smooth count-up / interpolation
  const activeTargetScore = useMemo(() => {
    if (!result) return 0;
    return horizon === 'short' ? result.personalScore2027 : result.personalScore2035;
  }, [result, horizon]);

  useEffect(() => {
    if (!isOpen || phase !== 'result' || !result) return;

    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }

    if (prefersReducedMotion()) {
      displayedScoreRef.current = activeTargetScore;
      setAnimatedScore(activeTargetScore);
      return;
    }

    const from = displayedScoreRef.current;
    const to = activeTargetScore;
    if (from === to) {
      setAnimatedScore(to);
      return;
    }

    const duration = from === 0 ? 780 : 420;
    const startTime = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // Ease-out cubic
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(from + (to - from) * eased);
      displayedScoreRef.current = current;
      setAnimatedScore(current);

      if (progress < 1) {
        rafRef.current = window.requestAnimationFrame(tick);
      } else {
        displayedScoreRef.current = to;
        setAnimatedScore(to);
        rafRef.current = null;
      }
    };

    rafRef.current = window.requestAnimationFrame(tick);

    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    };
  }, [isOpen, phase, result, activeTargetScore]);

  const flashFeedback = useCallback(
    (msg: string) => {
      setActionFeedback(msg);
      registerTimer(() => {
        setActionFeedback(null);
      }, 2600);
    },
    [registerTimer]
  );

  const handleDownloadStoryCard = useCallback(async () => {
    if (!result || isDownloading) return;
    setIsDownloading(true);
    try {
      const blob = await renderQuizShareCardBlob(result, horizon);
      const url = URL.createObjectURL(blob);
      activeBlobUrlsRef.current.add(url);

      const link = document.createElement('a');
      link.href = url;
      link.download = 'demainmonmetier-quiz-ia.png';
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);

      registerTimer(() => {
        URL.revokeObjectURL(url);
        activeBlobUrlsRef.current.delete(url);
      }, 1000);

      trackEvent('quiz_card_downloaded', {
        horizon,
        score: activeTargetScore,
      });
      flashFeedback('Carte Story (1080×1920 PNG) téléchargée.');
    } catch {
      flashFeedback('Impossible de générer l’image pour le moment.');
    } finally {
      setIsDownloading(false);
    }
  }, [result, isDownloading, horizon, activeTargetScore, registerTimer, flashFeedback]);

  const handleCopyViralResult = useCallback(async () => {
    if (!result) return;
    const horizonText = horizon === 'short' ? '2026–2028' : '2030–2035';
    const topJobsText = result.recommendedJobs
      .map((rec) => `${rec.job.title} (${formatEuro(rec.job.salaryBrutAnnual)}/an)`)
      .join(' · ');

    const viralCopy =
      `Mon score d’exposition IA (${horizonText})\u00A0: ${activeTargetScore}\u00A0% — Profil «\u00A0${result.archetype}\u00A0».\n` +
      `Mes 3 métiers protégés\u00A0: ${topJobsText}.\n` +
      `Fais le quiz en 30\u00A0s\u00A0→ demainmonmetier.vercel.app`;

    const ok = await copyTextToClipboard(viralCopy);
    if (ok) {
      setCopied(true);
      trackEvent('quiz_result_copied', { horizon, score: activeTargetScore });
      flashFeedback('Résultat copié, prêt à coller en commentaire.');
      registerTimer(() => setCopied(false), 2200);
    } else {
      flashFeedback('Copie automatique indisponible sur ce navigateur.');
    }
  }, [result, horizon, activeTargetScore, flashFeedback, registerTimer]);

  const handleRetake = useCallback(() => {
    resetQuizState();
    trackEvent('quiz_started', { source: 'retake' });
  }, [resetQuizState]);

  const handlePickRecommendedJob = useCallback(
    (job: JobEntry) => {
      trackEvent('quiz_job_selected', { jobId: job.id });
      onSelectJob(job);
      onClose();
    },
    [onSelectJob, onClose]
  );

  if (!isOpen) {
    return null;
  }

  const progressRatio =
    phase === 'questions' ? (step + 1) / QUIZ_QUESTIONS.length : 1;
  const secondsRemaining = Math.max(6, (QUIZ_QUESTIONS.length - step) * 6);

  const gaugeOffset =
    GAUGE_CIRCUMFERENCE * (1 - Math.max(0, Math.min(100, animatedScore)) / 100);

  const activeTone =
    activeTargetScore >= 65
      ? 'critical'
      : activeTargetScore >= 45
        ? 'warn'
        : activeTargetScore >= 25
          ? 'moderate'
          : 'safe';

  return (
    <div
      className="qm-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) {
          onClose();
        }
      }}
    >
      <div
        ref={modalRef}
        className="qm-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="qm-modal-title"
        tabIndex={-1}
      >
        <header className="qm-header">
          <div className="qm-header__left">
            <span className="qm-eyebrow">Quiz IA · 30 secondes</span>
            <h2 id="qm-modal-title" className="qm-title">
              {phase === 'result'
                ? 'Votre diagnostic IA personnalisé'
                : 'Quel est votre score face à l’IA\u00A0?'}
            </h2>
          </div>

          <button
            type="button"
            className="qm-close-btn"
            onClick={onClose}
            aria-label="Fermer le quiz"
          >
            <svg
              width="20"
              height="20"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="2.2"
              strokeLinecap="round"
              aria-hidden="true"
            >
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </header>

        {phase === 'questions' && (
          <div className="qm-progress-wrap">
            <div className="qm-progress-meta">
              <span className="qm-step-pill">
                Question {step + 1} / {QUIZ_QUESTIONS.length}
              </span>
              <span className="qm-eta">{`~${secondsRemaining}\u00A0s restantes`}</span>
            </div>
            <div
              className="qm-progress-track"
              role="progressbar"
              aria-valuemin={1}
              aria-valuemax={QUIZ_QUESTIONS.length}
              aria-valuenow={step + 1}
              aria-label={`Progression du quiz : question ${step + 1} sur ${QUIZ_QUESTIONS.length}`}
            >
              <div
                className="qm-progress__fill"
                style={{ transform: `scaleX(${progressRatio})` }}
              />
            </div>
          </div>
        )}

        <div className="qm-body">
          {phase === 'questions' && currentQuestion && (
            <div
              key={`step-${step}`}
              className={`qm-stage ${
                direction === 'next' ? 'qm-stage--next' : 'qm-stage--prev'
              }`}
            >
              <div className="qm-question-head">
                <h3 className="qm-question-prompt">{currentQuestion.prompt}</h3>
                <p className="qm-question-sub">{currentQuestion.subtitle}</p>
              </div>

              <div className="qm-options-grid" role="radiogroup" aria-label={currentQuestion.prompt}>
                {currentQuestion.options.map((option, idx) => {
                  const savedValue = answers[currentQuestion.key];
                  const isPicked =
                    pendingOption === option.value ||
                    (pendingOption === null && savedValue === option.value);
                  const isJustSelected = pendingOption === option.value;

                  return (
                    <button
                      key={option.value}
                      type="button"
                      role="radio"
                      aria-checked={isPicked}
                      className={`qm-option ${isPicked ? 'qm-option--selected' : ''} ${
                        isJustSelected ? 'qm-option--pulse' : ''
                      }`}
                      style={{ animationDelay: `${idx * 35}ms` }}
                      onClick={() => handleSelectOption(option.value)}
                      disabled={pendingOption !== null && !isJustSelected}
                    >
                      <span className="qm-option__icon">
                        <OptionIcon icon={option.icon} />
                      </span>
                      <span className="qm-option__content">
                        <span className="qm-option__label">{option.label}</span>
                        <span className="qm-option__hint">{option.hint}</span>
                      </span>
                      <span className="qm-option__right">
                        {isPicked ? (
                          <span className="qm-option__check" aria-hidden="true">
                            <svg
                              width="16"
                              height="16"
                              viewBox="0 0 24 24"
                              fill="none"
                              stroke="currentColor"
                              strokeWidth="3"
                              strokeLinecap="round"
                              strokeLinejoin="round"
                            >
                              <path d="M20 6 9 17l-5-5" />
                            </svg>
                          </span>
                        ) : (
                          <kbd className="qm-option__kbd" aria-hidden="true">
                            {idx + 1}
                          </kbd>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="qm-stage-footer">
                {step > 0 ? (
                  <button
                    type="button"
                    className="qm-back-btn"
                    onClick={handleGoBack}
                    disabled={pendingOption !== null}
                  >
                    ← Question précédente
                  </button>
                ) : (
                  <span className="qm-stage-note">{'100\u00A0% anonyme · Aucune inscription'}</span>
                )}
                <span className="qm-kbd-hint">Touches 1 à 4 pour répondre vite</span>
              </div>
            </div>
          )}

          {phase === 'analyzing' && (
            <div className="qm-analyzing" role="status" aria-live="polite">
              <div className="qm-analyzing__orb" aria-hidden="true">
                <span className="qm-analyzing__ring" />
                <span className="qm-analyzing__core">IA</span>
              </div>
              <h3 className="qm-analyzing__title">Analyse de votre profil en cours…</h3>
              <p key={analyzingLineIndex} className="qm-analyzing__status">
                {ANALYZING_STEPS[analyzingLineIndex]}
              </p>
              <div className="qm-analyzing__bar" aria-hidden="true">
                <div className="qm-analyzing__sweep" />
              </div>
            </div>
          )}

          {phase === 'result' && result && (
            <div className="qm-result">
              <section
                className={`qm-hero-card qm-hero-card--${activeTone}`}
                aria-label="Résultat d'exposition IA"
              >
                <div className="qm-hero-top">
                  <div className="qm-horizon-toggle" role="group" aria-label="Horizon temporel">
                    <button
                      type="button"
                      className={`qm-horizon-btn ${
                        horizon === 'short' ? 'qm-horizon-btn--active' : ''
                      }`}
                      aria-pressed={horizon === 'short'}
                      onClick={() => setHorizon('short')}
                    >
                      2026–2028
                    </button>
                    <button
                      type="button"
                      className={`qm-horizon-btn ${
                        horizon === 'long' ? 'qm-horizon-btn--active' : ''
                      }`}
                      aria-pressed={horizon === 'long'}
                      onClick={() => setHorizon('long')}
                    >
                      2030–2035
                    </button>
                  </div>
                  <span className={`qm-archetype-pill qm-archetype-pill--${activeTone}`}>
                    {result.archetype}
                  </span>
                </div>

                <div className="qm-hero-main">
                  <div
                    className="qm-gauge-wrap"
                    aria-label={`Exposition IA estimée à ${activeTargetScore}\u00A0%`}
                  >
                    <svg
                      className="qm-gauge"
                      viewBox="0 0 180 180"
                      aria-hidden="true"
                    >
                      <circle
                        className="qm-gauge__track"
                        cx="90"
                        cy="90"
                        r={GAUGE_RADIUS}
                      />
                      <circle
                        className={`qm-gauge__arc qm-gauge__arc--${activeTone}`}
                        cx="90"
                        cy="90"
                        r={GAUGE_RADIUS}
                        strokeDasharray={GAUGE_CIRCUMFERENCE}
                        strokeDashoffset={gaugeOffset}
                      />
                    </svg>
                    <div className="qm-gauge__value">
                      <span className="qm-gauge__row">
                        <span className="qm-gauge__num">{animatedScore}</span>
                        <span className="qm-gauge__pct">{'\u00A0%'}</span>
                      </span>
                      <span className="qm-gauge__caption">
                        {horizon === 'short' ? 'Horizon 2027' : 'Horizon 2035'}
                      </span>
                    </div>
                  </div>

                  <div className="qm-hero-copy">
                    <p className="qm-hero-tagline">{result.tagline}</p>
                    <p className="qm-hero-advice">{result.advice}</p>
                    <div className="qm-hero-compare">
                      <span>
                        {'2026–2028\u00A0: '}
                        <strong>{`${result.personalScore2027}\u00A0%`}</strong>
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {'2030–2035\u00A0: '}
                        <strong>{`${result.personalScore2035}\u00A0%`}</strong>
                      </span>
                    </div>
                  </div>
                </div>
              </section>

              <section className="qm-recs" aria-labelledby="qm-recs-heading">
                <div className="qm-recs__header">
                  <h3 id="qm-recs-heading" className="qm-recs__title">
                    Top 3 métiers protégés &amp; mieux payés pour vous
                  </h3>
                  <span className="qm-recs__hint">Cliquez pour ouvrir la fiche complète</span>
                </div>

                <ul className="qm-recs__list">
                  {result.recommendedJobs.map((rec, idx) => {
                    const { job, whyMatch, salaryDeltaAnnual } = rec;
                    return (
                      <li
                        key={job.id}
                        className="qm-rec-item"
                        style={{ animationDelay: `${80 + idx * 70}ms` }}
                      >
                        <button
                          type="button"
                          className="qm-rec-card"
                          onClick={() => handlePickRecommendedJob(job)}
                        >
                          <div className="qm-rec-card__top">
                            <span className="qm-rec-rank">#{idx + 1}</span>
                            <div className="qm-rec-heading">
                              <span className="qm-rec-title">{job.title}</span>
                              <span className="qm-rec-meta">
                                {getSectorLabel(job.sector)} · {job.diplomaLabel}
                              </span>
                            </div>
                            <span className="qm-rec-arrow" aria-hidden="true">
                              →
                            </span>
                          </div>

                          <div className="qm-rec-metrics">
                            <span className="qm-rec-metric qm-rec-metric--salary">
                              {formatEuro(job.salaryBrutAnnual)} brut / an
                              {` (≈\u00A0${formatEuro(job.salaryNetAnnual / 12)} net\u00A0/\u00A0mois)`}
                            </span>
                            {salaryDeltaAnnual > 0 && (
                              <span className="qm-rec-metric qm-rec-metric--delta">
                                +{formatEuro(salaryDeltaAnnual)} / an
                              </span>
                            )}
                            <span className="qm-rec-metric qm-rec-metric--safe">
                              {`IA 2035\u00A0: ${job.aiImpactLongTerm}\u00A0%`}
                            </span>
                          </div>

                          <p className="qm-rec-why">{whyMatch}</p>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>

              <div className="qm-actions">
                <button
                  type="button"
                  className="qm-btn qm-btn--primary"
                  onClick={handleDownloadStoryCard}
                  disabled={isDownloading}
                >
                  {isDownloading
                    ? 'Génération de la carte Story…'
                    : 'Télécharger ma carte Story (PNG)'}
                </button>

                <button
                  type="button"
                  className={`qm-btn qm-btn--secondary ${copied ? 'qm-btn--copied' : ''}`}
                  onClick={handleCopyViralResult}
                >
                  {copied ? 'Résultat copié ✓' : 'Copier mon résultat'}
                </button>

                <button
                  type="button"
                  className="qm-btn qm-btn--ghost"
                  onClick={handleRetake}
                >
                  Refaire le test
                </button>
              </div>

              {actionFeedback && (
                <p className="qm-feedback" role="status" aria-live="polite">
                  {actionFeedback}
                </p>
              )}

              <aside className="qm-guide-card" aria-label="Guide Cap 2027">
                <div className="qm-guide-card__body">
                  <span className="qm-guide-card__badge">
                    {'Guide Cap 2027 · 20 pages · 9\u00A0€'}
                  </span>
                  <h4 className="qm-guide-card__title">{HORIZON_2027_AFFILIATE_OFFER.title}</h4>
                  <p className="qm-guide-card__desc">
                    {HORIZON_2027_AFFILIATE_OFFER.description}
                  </p>
                </div>
                <a
                  href={HORIZON_2027_AFFILIATE_OFFER.url}
                  target="_blank"
                  rel="sponsored noopener noreferrer"
                  className="qm-guide-card__cta"
                  onClick={() => trackEvent('guide_cta_clicked', { source: 'quiz_result' })}
                >
                  {HORIZON_2027_AFFILIATE_OFFER.ctaLabel} →
                </a>
              </aside>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
