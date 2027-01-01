import { useEffect, useMemo, useRef, useState } from 'react';
import { HORIZON_2027_AFFILIATE_OFFER } from '../data/affiliates';
import { searchJobs } from '../data/index';
import type { EmploymentTrend, JobEntry } from '../types/job';
import { trackEvent } from '../utils/analytics';
import '../styles/compare-modal.css';

export interface CompareJobsModalProps {
  baseJob: JobEntry;
  allJobs: JobEntry[];
  isOpen: boolean;
  onClose: () => void;
  onSelectJob: (job: JobEntry) => void;
  initialCompareJob?: JobEntry | null;
}

const SHORTCUT_IDS = [
  'infirmier',
  'electricien-batiment',
  'developpeur-logiciel',
  'avocat',
  'veterinaire',
] as const;

const TREND_LABELS: Record<EmploymentTrend, string> = {
  'forte-hausse': 'Forte hausse',
  hausse: 'Hausse',
  stable: 'Stable',
  baisse: 'Baisse',
};

const TREND_SHORT_LABELS: Record<EmploymentTrend, string> = {
  'forte-hausse': 'hausse',
  hausse: 'hausse',
  stable: 'stable',
  baisse: 'baisse',
};

const formatNumberThin = (value: number): string => {
  const abs = Math.round(Math.abs(value));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return value < 0 ? `-${formatted}` : formatted;
};

const formatEuroAnnual = (value: number): string =>
  `${formatNumberThin(value)}\u202F€\u202F/\u202Fan`;

const formatSignedEuroAnnual = (diff: number): string => {
  const rounded = Math.round(diff);
  if (rounded === 0) return '0\u202F€\u202F/\u202Fan';
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatNumberThin(Math.abs(rounded))}\u202F€\u202F/\u202Fan`;
};

const formatSignedPoints = (diff: number): string => {
  const rounded = Math.round(diff);
  if (rounded === 0) return '0\u202Fpt';
  const abs = Math.abs(rounded);
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${abs}\u202F${abs > 1 ? 'pts' : 'pt'}`;
};

const shortJobTitle = (title: string): string => title.split(' / ')[0].trim();

function getExposureTone(score: number): 'safe' | 'warn' | 'risk' {
  if (score >= 55) return 'risk';
  if (score >= 30) return 'warn';
  return 'safe';
}

function getTrendTone(trend: EmploymentTrend): 'up' | 'stable' | 'down' {
  if (trend === 'forte-hausse' || trend === 'hausse') return 'up';
  if (trend === 'baisse') return 'down';
  return 'stable';
}

function pickRecommendedJob(baseJob: JobEntry, allJobs: JobEntry[]): JobEntry | null {
  const candidates = allJobs.filter((job) => job.id !== baseJob.id);
  if (candidates.length === 0) return null;

  // Priorité : métier à la fois plus sûr (court & long terme) ET mieux payé
  const strictlyBetter = candidates.filter(
    (job) =>
      job.aiImpactLongTerm < baseJob.aiImpactLongTerm &&
      job.aiImpactShortTerm <= baseJob.aiImpactShortTerm &&
      job.salaryBrutAnnual > baseJob.salaryBrutAnnual
  );

  if (strictlyBetter.length > 0) {
    return [...strictlyBetter].sort((a, b) => {
      const scoreA =
        (baseJob.aiImpactLongTerm - a.aiImpactLongTerm) * 1.6 +
        (baseJob.aiImpactShortTerm - a.aiImpactShortTerm) * 1.2 +
        Math.min((a.salaryBrutAnnual - baseJob.salaryBrutAnnual) / 1000, 35) * 0.9 +
        Math.min(a.annualOpenings / 5000, 8);
      const scoreB =
        (baseJob.aiImpactLongTerm - b.aiImpactLongTerm) * 1.6 +
        (baseJob.aiImpactShortTerm - b.aiImpactShortTerm) * 1.2 +
        Math.min((b.salaryBrutAnnual - baseJob.salaryBrutAnnual) / 1000, 35) * 0.9 +
        Math.min(b.annualOpenings / 5000, 8);
      return scoreB - scoreA;
    })[0];
  }

  // Fallback 1 : plus sûr et au moins aussi bien payé
  const saferSameOrBetter = candidates.filter(
    (job) =>
      job.aiImpactLongTerm <= baseJob.aiImpactLongTerm &&
      job.salaryBrutAnnual >= baseJob.salaryBrutAnnual
  );
  if (saferSameOrBetter.length > 0) {
    return [...saferSameOrBetter].sort(
      (a, b) =>
        a.aiImpactLongTerm - b.aiImpactLongTerm ||
        b.salaryBrutAnnual - a.salaryBrutAnnual ||
        b.annualOpenings - a.annualOpenings
    )[0];
  }

  // Fallback 2 : le plus sûr avec le meilleur salaire
  return [...candidates].sort(
    (a, b) =>
      a.aiImpactLongTerm - b.aiImpactLongTerm ||
      a.aiImpactShortTerm - b.aiImpactShortTerm ||
      b.salaryBrutAnnual - a.salaryBrutAnnual
  )[0];
}

export function CompareJobsModal({
  baseJob,
  allJobs,
  isOpen,
  onClose,
  onSelectJob,
  initialCompareJob,
}: CompareJobsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);
  const copyTimerRef = useRef<number | null>(null);
  const lastOpenedKeyRef = useRef<string | null>(null);

  const [salaryMode, setSalaryMode] = useState<'brut' | 'net'>('net');
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);
  const [selectedJobId, setSelectedJobId] = useState<string | null>(null);
  const [isCopied, setIsCopied] = useState(false);

  const jobsById = useMemo(
    () => new Map(allJobs.map((job) => [job.id, job])),
    [allJobs]
  );

  const shortcuts = useMemo(
    () =>
      SHORTCUT_IDS.filter((id) => id !== baseJob.id)
        .map((id) => jobsById.get(id))
        .filter((job): job is JobEntry => Boolean(job)),
    [jobsById, baseJob.id]
  );

  const recommendedJob = useMemo(
    () => pickRecommendedJob(baseJob, allJobs),
    [baseJob, allJobs]
  );

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const nextTargetId =
        initialCompareJob && initialCompareJob.id !== baseJob.id
          ? initialCompareJob.id
          : recommendedJob?.id ?? null;

      setSearchQuery('');
      setIsDropdownOpen(false);
      setActiveIndex(0);
      setIsCopied(false);
      setSelectedJobId(nextTargetId);

      if (nextTargetId) {
        const openKey = `${baseJob.id}__${nextTargetId}`;
        if (lastOpenedKeyRef.current !== openKey) {
          lastOpenedKeyRef.current = openKey;
          trackEvent('duel_opened', {
            jobA: baseJob.id,
            jobB: nextTargetId,
          });
        }
      }
    } else {
      lastOpenedKeyRef.current = null;
      if (dialog.open) {
        dialog.close();
      }
    }
  }, [isOpen, baseJob.id, initialCompareJob, recommendedJob?.id]);

  useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        window.clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  // Fermer la liste déroulante si clic à l'extérieur
  useEffect(() => {
    if (!isDropdownOpen) return;
    const handlePointerDown = (event: MouseEvent) => {
      if (
        searchWrapRef.current &&
        !searchWrapRef.current.contains(event.target as Node)
      ) {
        setIsDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handlePointerDown);
    return () => document.removeEventListener('mousedown', handlePointerDown);
  }, [isDropdownOpen]);

  const compareJob = useMemo(() => {
    if (selectedJobId && selectedJobId !== baseJob.id) {
      const found = jobsById.get(selectedJobId);
      if (found) return found;
    }
    return recommendedJob;
  }, [selectedJobId, baseJob.id, jobsById, recommendedJob]);

  const searchResults = useMemo(() => {
    const raw = searchJobs(searchQuery, 10);
    return raw
      .filter((job) => job.id !== baseJob.id && jobsById.has(job.id))
      .slice(0, 7);
  }, [searchQuery, baseJob.id, jobsById]);

  const handleSelectCompareJob = (job: JobEntry) => {
    if (job.id === baseJob.id) return;
    setSelectedJobId(job.id);
    setSearchQuery('');
    setIsDropdownOpen(false);
    setActiveIndex(0);
  };

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleSearchKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (!isDropdownOpen) {
        setIsDropdownOpen(true);
        setActiveIndex(0);
      } else if (searchResults.length > 0) {
        setActiveIndex((prev) => (prev + 1) % searchResults.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (!isDropdownOpen) {
        setIsDropdownOpen(true);
        setActiveIndex(Math.max(0, searchResults.length - 1));
      } else if (searchResults.length > 0) {
        setActiveIndex(
          (prev) => (prev - 1 + searchResults.length) % searchResults.length
        );
      }
    } else if (e.key === 'Enter' && isDropdownOpen && searchResults[activeIndex]) {
      e.preventDefault();
      handleSelectCompareJob(searchResults[activeIndex]);
    } else if (e.key === 'Escape' && isDropdownOpen) {
      e.preventDefault();
      e.stopPropagation();
      setIsDropdownOpen(false);
    }
  };

  const handleOpenCompareAnalysis = () => {
    if (!compareJob) return;
    onSelectJob(compareJob);
    onClose();
  };

  const handleCopyDuelLink = async () => {
    if (!compareJob) return;
    const url = `https://demainmonmetier.vercel.app/metier/${baseJob.id}?vs=${compareJob.id}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      const textarea = document.createElement('textarea');
      textarea.value = url;
      textarea.setAttribute('readonly', '');
      textarea.style.position = 'fixed';
      textarea.style.opacity = '0';
      document.body.appendChild(textarea);
      textarea.select();
      try {
        document.execCommand('copy');
      } finally {
        document.body.removeChild(textarea);
      }
    }
    setIsCopied(true);
    trackEvent('duel_copied', {
      jobA: baseJob.id,
      jobB: compareJob.id,
    });
    if (copyTimerRef.current !== null) {
      window.clearTimeout(copyTimerRef.current);
    }
    copyTimerRef.current = window.setTimeout(() => {
      setIsCopied(false);
      copyTimerRef.current = null;
    }, 2400);
  };

  const baseSalary =
    salaryMode === 'brut' ? baseJob.salaryBrutAnnual : baseJob.salaryNetAnnual;
  const compareSalary = compareJob
    ? salaryMode === 'brut'
      ? compareJob.salaryBrutAnnual
      : compareJob.salaryNetAnnual
    : 0;

  const shortDiff = compareJob
    ? compareJob.aiImpactShortTerm - baseJob.aiImpactShortTerm
    : 0;
  const longDiff = compareJob
    ? compareJob.aiImpactLongTerm - baseJob.aiImpactLongTerm
    : 0;
  const salaryDiff = compareJob ? compareSalary - baseSalary : 0;
  const maxSalary = Math.max(baseSalary, compareSalary, 1);

  const isRecommendedSelected =
    Boolean(compareJob && recommendedJob && compareJob.id === recommendedJob.id);

  return (
    <dialog
      ref={dialogRef}
      className="cmp-dialog"
      aria-labelledby="compare-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="cmp-dialog__inner">
        {/* En-tête */}
        <header className="cmp-header">
          <div className="cmp-header__text">
            <span className="cmp-kicker">Comparateur côte à côte</span>
            <h2 id="compare-modal-title" className="cmp-title">
              Comparer deux métiers face à l&apos;IA
            </h2>
            <p className="cmp-subtitle">
              Mesurez l&apos;exposition IA, le salaire {salaryMode} annuel et le
              dynamisme du recrutement.
            </p>
          </div>
          <button
            type="button"
            className="cmp-close-btn"
            onClick={onClose}
            aria-label="Fermer le comparateur"
          >
            Fermer
          </button>
        </header>

        {/* Sélection du métier B + toggle Brut/Net */}
        <section className="cmp-controls" aria-label="Paramètres de comparaison">
          <div className="cmp-controls__top">
            <div className="cmp-search" ref={searchWrapRef}>
              <label htmlFor="cmp-job-search" className="sr-only">
                Rechercher un métier à comparer
              </label>
              <span className="cmp-search__icon" aria-hidden="true">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <circle cx="11" cy="11" r="7" />
                  <path d="m21 21-4.35-4.35" />
                </svg>
              </span>
              <input
                id="cmp-job-search"
                type="text"
                className="cmp-search__input"
                placeholder="Rechercher un métier à comparer…"
                value={searchQuery}
                onFocus={() => setIsDropdownOpen(true)}
                onChange={(e) => {
                  setSearchQuery(e.target.value);
                  setIsDropdownOpen(true);
                  setActiveIndex(0);
                }}
                onKeyDown={handleSearchKeyDown}
                role="combobox"
                aria-expanded={isDropdownOpen}
                aria-controls="cmp-search-listbox"
                aria-activedescendant={
                  isDropdownOpen && searchResults[activeIndex]
                    ? `cmp-option-${searchResults[activeIndex].id}`
                    : undefined
                }
                aria-autocomplete="list"
                autoComplete="off"
              />
              {searchQuery && (
                <button
                  type="button"
                  className="cmp-search__clear"
                  onClick={() => {
                    setSearchQuery('');
                    setActiveIndex(0);
                  }}
                  aria-label="Effacer la recherche"
                >
                  ×
                </button>
              )}

              {isDropdownOpen && (
                <ul
                  id="cmp-search-listbox"
                  role="listbox"
                  className="cmp-dropdown"
                  aria-label="Résultats de recherche de métier"
                >
                  {searchResults.length === 0 ? (
                    <li className="cmp-dropdown__empty">
                      Aucun autre métier trouvé pour « {searchQuery} ».
                    </li>
                  ) : (
                    searchResults.map((job, idx) => (
                      <li
                        key={job.id}
                        id={`cmp-option-${job.id}`}
                        role="option"
                        aria-selected={idx === activeIndex}
                      >
                        <button
                          type="button"
                          className={`cmp-dropdown__item ${
                            idx === activeIndex ? 'cmp-dropdown__item--active' : ''
                          }`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelectCompareJob(job)}
                        >
                          <span className="cmp-dropdown__title">{job.title}</span>
                          <span className="cmp-dropdown__meta">
                            <span>{`IA 2027 : ${job.aiImpactShortTerm}\u202F%`}</span>
                            <span>·</span>
                            <span>
                              {formatEuroAnnual(
                                salaryMode === 'brut'
                                  ? job.salaryBrutAnnual
                                  : job.salaryNetAnnual
                              )}
                            </span>
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>

            <div className="cmp-segmented" role="group" aria-label="Mode de salaire">
              <button
                type="button"
                className={`cmp-segmented__btn ${
                  salaryMode === 'brut' ? 'cmp-segmented__btn--active' : ''
                }`}
                aria-pressed={salaryMode === 'brut'}
                onClick={() => setSalaryMode('brut')}
              >
                Brut
              </button>
              <button
                type="button"
                className={`cmp-segmented__btn ${
                  salaryMode === 'net' ? 'cmp-segmented__btn--active' : ''
                }`}
                aria-pressed={salaryMode === 'net'}
                onClick={() => setSalaryMode('net')}
              >
                Net
              </button>
            </div>
          </div>

          {shortcuts.length > 0 && (
            <div className="cmp-shortcuts" role="group" aria-label="Raccourcis métiers">
              <span className="cmp-shortcuts__label">Raccourcis :</span>
              {shortcuts.map((job) => {
                const isActive = compareJob?.id === job.id;
                return (
                  <button
                    key={job.id}
                    type="button"
                    className={`cmp-chip ${isActive ? 'cmp-chip--active' : ''}`}
                    onClick={() => handleSelectCompareJob(job)}
                    title={job.title}
                  >
                    {shortJobTitle(job.title)}
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Corps comparatif */}
        <div className="cmp-body">
          {!compareJob ? (
            <div className="cmp-empty">
              Aucun métier disponible pour la comparaison pour le moment.
            </div>
          ) : (
            <>
              {/* Cartes d'identité A vs B */}
              <div className="cmp-grid cmp-pair-head">
                <div className="cmp-job-card cmp-job-card--base">
                  <span className="cmp-job-card__tag">Métier A · Référence</span>
                  <h3 className="cmp-job-card__title">{baseJob.title}</h3>
                  <p className="cmp-job-card__meta">
                    {baseJob.romeCode} · {baseJob.diplomaLabel}
                  </p>
                </div>

                <div className="cmp-job-card cmp-job-card--compare">
                  <div className="cmp-job-card__tag-row">
                    <span className="cmp-job-card__tag cmp-job-card__tag--royal">
                      Métier B · Comparé
                    </span>
                    {isRecommendedSelected && (
                      <span className="cmp-job-card__reco">Suggestion</span>
                    )}
                  </div>
                  <h3 className="cmp-job-card__title">{compareJob.title}</h3>
                  <p className="cmp-job-card__meta">
                    {compareJob.romeCode} · {compareJob.diplomaLabel}
                  </p>
                </div>
              </div>

              {/* Bloc 1 : Exposition IA court terme 2026–2028 */}
              <section className="cmp-metric" aria-label="Exposition IA court terme">
                <div className="cmp-metric__head">
                  <span className="cmp-metric__label">
                    Exposition IA court terme (2026–2028)
                  </span>
                  <span
                    className={`cmp-delta ${
                      shortDiff < 0
                        ? 'cmp-delta--good'
                        : shortDiff > 0
                          ? 'cmp-delta--bad'
                          : 'cmp-delta--neutral'
                    }`}
                  >
                    {shortDiff === 0
                      ? 'Égalité (0\u202Fpt)'
                      : `B : ${formatSignedPoints(shortDiff)}${shortDiff < 0 ? ' (plus sûr)' : ' (plus exposé)'}`}
                  </span>
                </div>

                <div className="cmp-grid">
                  <div className="cmp-bar-cell">
                    <div className="cmp-bar-cell__value-row">
                      <span className="cmp-bar-cell__name">
                        {shortJobTitle(baseJob.title)}
                      </span>
                      <span
                        className={`cmp-pct cmp-pct--${getExposureTone(
                          baseJob.aiImpactShortTerm
                        )}`}
                      >
                        {`${baseJob.aiImpactShortTerm}\u202F%`}
                      </span>
                    </div>
                    <div className="cmp-track" aria-hidden="true">
                      <div
                        className={`cmp-fill cmp-fill--${getExposureTone(
                          baseJob.aiImpactShortTerm
                        )}`}
                        style={{
                          width: `${Math.max(3, Math.min(100, baseJob.aiImpactShortTerm))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="cmp-bar-cell">
                    <div className="cmp-bar-cell__value-row">
                      <span className="cmp-bar-cell__name">
                        {shortJobTitle(compareJob.title)}
                      </span>
                      <span
                        className={`cmp-pct cmp-pct--${getExposureTone(
                          compareJob.aiImpactShortTerm
                        )}`}
                      >
                        {`${compareJob.aiImpactShortTerm}\u202F%`}
                      </span>
                    </div>
                    <div className="cmp-track" aria-hidden="true">
                      <div
                        className={`cmp-fill cmp-fill--${getExposureTone(
                          compareJob.aiImpactShortTerm
                        )}`}
                        style={{
                          width: `${Math.max(3, Math.min(100, compareJob.aiImpactShortTerm))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Bloc 2 : Exposition IA futur 2030–2035 */}
              <section className="cmp-metric" aria-label="Exposition IA futur">
                <div className="cmp-metric__head">
                  <span className="cmp-metric__label">
                    Exposition IA futur (2030–2035)
                  </span>
                  <span
                    className={`cmp-delta ${
                      longDiff < 0
                        ? 'cmp-delta--good'
                        : longDiff > 0
                          ? 'cmp-delta--bad'
                          : 'cmp-delta--neutral'
                    }`}
                  >
                    {longDiff === 0
                      ? 'Égalité (0\u202Fpt)'
                      : `B : ${formatSignedPoints(longDiff)}${longDiff < 0 ? ' (plus sûr)' : ' (plus exposé)'}`}
                  </span>
                </div>

                <div className="cmp-grid">
                  <div className="cmp-bar-cell">
                    <div className="cmp-bar-cell__value-row">
                      <span className="cmp-bar-cell__name">
                        {shortJobTitle(baseJob.title)}
                      </span>
                      <span
                        className={`cmp-pct cmp-pct--${getExposureTone(
                          baseJob.aiImpactLongTerm
                        )}`}
                      >
                        {`${baseJob.aiImpactLongTerm}\u202F%`}
                      </span>
                    </div>
                    <div className="cmp-track" aria-hidden="true">
                      <div
                        className={`cmp-fill cmp-fill--${getExposureTone(
                          baseJob.aiImpactLongTerm
                        )}`}
                        style={{
                          width: `${Math.max(3, Math.min(100, baseJob.aiImpactLongTerm))}%`,
                        }}
                      />
                    </div>
                  </div>

                  <div className="cmp-bar-cell">
                    <div className="cmp-bar-cell__value-row">
                      <span className="cmp-bar-cell__name">
                        {shortJobTitle(compareJob.title)}
                      </span>
                      <span
                        className={`cmp-pct cmp-pct--${getExposureTone(
                          compareJob.aiImpactLongTerm
                        )}`}
                      >
                        {`${compareJob.aiImpactLongTerm}\u202F%`}
                      </span>
                    </div>
                    <div className="cmp-track" aria-hidden="true">
                      <div
                        className={`cmp-fill cmp-fill--${getExposureTone(
                          compareJob.aiImpactLongTerm
                        )}`}
                        style={{
                          width: `${Math.max(3, Math.min(100, compareJob.aiImpactLongTerm))}%`,
                        }}
                      />
                    </div>
                  </div>
                </div>
              </section>

              {/* Bloc 3 : Salaire moyen annuel brut / net */}
              <section className="cmp-metric" aria-label="Salaire moyen annuel">
                <div className="cmp-metric__head">
                  <span className="cmp-metric__label">
                    Salaire moyen annuel ({salaryMode === 'brut' ? 'brut' : 'net'})
                  </span>
                  <span
                    className={`cmp-delta ${
                      salaryDiff > 0
                        ? 'cmp-delta--good'
                        : salaryDiff < 0
                          ? 'cmp-delta--bad'
                          : 'cmp-delta--neutral'
                    }`}
                  >
                    {salaryDiff === 0
                      ? 'Égalité (0\u202F€)'
                      : `B : ${formatSignedEuroAnnual(salaryDiff)}`}
                  </span>
                </div>

                <div className="cmp-grid">
                  <div className="cmp-bar-cell">
                    <div className="cmp-bar-cell__value-row">
                      <span className="cmp-bar-cell__name">
                        {shortJobTitle(baseJob.title)}
                      </span>
                      <span className="cmp-salary-val">
                        {formatEuroAnnual(baseSalary)}
                      </span>
                    </div>
                    <div className="cmp-track" aria-hidden="true">
                      <div
                        className="cmp-fill cmp-fill--ink"
                        style={{
                          width: `${Math.max(6, Math.round((baseSalary / maxSalary) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="cmp-job-card__meta" style={{ marginTop: 4 }}>
                      {`≈\u00A0${formatNumberThin(baseJob.salaryNetAnnual / 12)}\u202F€\u202F/\u202Fmois net`}
                    </div>
                  </div>

                  <div className="cmp-bar-cell">
                    <div className="cmp-bar-cell__value-row">
                      <span className="cmp-bar-cell__name">
                        {shortJobTitle(compareJob.title)}
                      </span>
                      <span className="cmp-salary-val cmp-salary-val--royal">
                        {formatEuroAnnual(compareSalary)}
                      </span>
                    </div>
                    <div className="cmp-track" aria-hidden="true">
                      <div
                        className="cmp-fill cmp-fill--royal"
                        style={{
                          width: `${Math.max(6, Math.round((compareSalary / maxSalary) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="cmp-job-card__meta" style={{ marginTop: 4 }}>
                      {`≈\u00A0${formatNumberThin(compareJob.salaryNetAnnual / 12)}\u202F€\u202F/\u202Fmois net`}
                    </div>
                  </div>
                </div>
              </section>

              {/* Bloc 4 : Recrutements annuels, tendance & diplôme requis */}
              <section
                className="cmp-metric cmp-metric--facts"
                aria-label="Recrutements, tendance et diplôme requis"
              >
                <div className="cmp-grid">
                  <dl className="cmp-facts">
                    <div className="cmp-fact">
                      <dt>Recrutements / an</dt>
                      <dd>{formatNumberThin(baseJob.annualOpenings)}</dd>
                    </div>
                    <div className="cmp-fact">
                      <dt>Tendance</dt>
                      <dd>
                        <span
                          className={`cmp-trend cmp-trend--${getTrendTone(
                            baseJob.employmentTrend
                          )}`}
                          title={TREND_LABELS[baseJob.employmentTrend]}
                        >
                          {TREND_SHORT_LABELS[baseJob.employmentTrend]}
                        </span>
                      </dd>
                    </div>
                    <div className="cmp-fact">
                      <dt>Diplôme requis</dt>
                      <dd className="cmp-fact__diploma">{baseJob.diplomaLabel}</dd>
                    </div>
                  </dl>

                  <dl className="cmp-facts cmp-facts--compare">
                    <div className="cmp-fact">
                      <dt>Recrutements / an</dt>
                      <dd>{formatNumberThin(compareJob.annualOpenings)}</dd>
                    </div>
                    <div className="cmp-fact">
                      <dt>Tendance</dt>
                      <dd>
                        <span
                          className={`cmp-trend cmp-trend--${getTrendTone(
                            compareJob.employmentTrend
                          )}`}
                          title={TREND_LABELS[compareJob.employmentTrend]}
                        >
                          {TREND_SHORT_LABELS[compareJob.employmentTrend]}
                        </span>
                      </dd>
                    </div>
                    <div className="cmp-fact">
                      <dt>Diplôme requis</dt>
                      <dd className="cmp-fact__diploma">{compareJob.diplomaLabel}</dd>
                    </div>
                  </dl>
                </div>
              </section>

              {/* Actions */}
              <div className="cmp-actions" style={{ gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="cmp-primary-btn"
                  style={{ flex: '1 1 240px' }}
                  onClick={handleOpenCompareAnalysis}
                >
                  Ouvrir l&apos;analyse de {shortJobTitle(compareJob.title)}
                  <span aria-hidden="true"> →</span>
                </button>
                <button
                  type="button"
                  className="cmp-close-btn"
                  style={{
                    padding: '12px 18px',
                    borderRadius: '12px',
                    fontSize: '0.88rem',
                    borderColor: isCopied ? 'var(--cmp-safe)' : undefined,
                    color: isCopied ? 'var(--cmp-safe)' : undefined,
                    background: isCopied ? 'var(--cmp-safe-soft)' : undefined,
                  }}
                  onClick={handleCopyDuelLink}
                >
                  {isCopied ? 'Lien copié\u00A0✓' : 'Copier le lien du duel'}
                </button>
              </div>
            </>
          )}

          {/* Lien discret Guide Cap 2027 */}
          <footer className="cmp-footer">
            <span className="cmp-footer__text">
              {HORIZON_2027_AFFILIATE_OFFER.badge} — Top 45 métiers protégés &amp; plan
              90 jours
            </span>
            <a
              href={HORIZON_2027_AFFILIATE_OFFER.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="cmp-footer__link"
            >
              Guide Cap 2027 →
            </a>
          </footer>
        </div>
      </div>
    </dialog>
  );
}
