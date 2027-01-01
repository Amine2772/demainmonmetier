import { useEffect, useMemo, useRef, useState } from 'react';
import { searchJobs } from '../data/index';
import type { JobEntry } from '../types/job';
import { trackEvent } from '../utils/analytics';
import {
  getReconversionRecommendations,
  type ReconversionEnvironment,
  type ReconversionMaxTraining,
} from '../utils/reconversionEngine';
import '../styles/reconversion-modal.css';

export interface ReconversionModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: JobEntry[];
  initialJob?: JobEntry | null;
  onSelectJob: (job: JobEntry) => void;
  onCompareJobs?: (jobA: JobEntry, jobB: JobEntry) => void;
}

const KOFI_GUIDE_URL = 'https://ko-fi.com/demainmonmetier/shop';

const ENV_OPTIONS: ReadonlyArray<{ value: ReconversionEnvironment; label: string }> = [
  { value: 'tous', label: 'Tous' },
  { value: 'bureau', label: 'Bureau' },
  { value: 'terrain', label: 'Terrain' },
  { value: 'humain', label: 'Humain & soin' },
];

const TRAINING_OPTIONS: ReadonlyArray<{ value: ReconversionMaxTraining; label: string }> = [
  { value: '6m', label: '6 mois' },
  { value: '1an', label: '1 an' },
  { value: '2ans', label: '2 ans' },
  { value: 'libre', label: 'Libre' },
];

const SALARY_MIN_OPTIONS: ReadonlyArray<{ value: number; label: string }> = [
  { value: 0, label: 'Tous' },
  { value: 25000, label: '25\u202Fk€+' },
  { value: 30000, label: '30\u202Fk€+' },
  { value: 35000, label: '35\u202Fk€+' },
  { value: 42000, label: '42\u202Fk€+' },
  { value: 50000, label: '50\u202Fk€+' },
];

const formatNumberThin = (value: number): string => {
  const abs = Math.round(Math.abs(value));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return value < 0 ? `-${formatted}` : formatted;
};

const formatEuroAnnual = (value: number): string =>
  `${formatNumberThin(value)}\u202F€\u202F/\u202Fan`;

const formatEuroMonthly = (value: number): string =>
  `${formatNumberThin(value)}\u202F€\u202F/\u202Fmois`;

const formatSignedAnnual = (diff: number): string => {
  const rounded = Math.round(diff);
  if (rounded === 0) return '0\u202F€';
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatNumberThin(Math.abs(rounded))}\u202F€`;
};

const formatSignedMonthly = (diff: number): string => {
  const rounded = Math.round(diff);
  if (rounded === 0) return '0\u202F€\u202F/\u202Fm';
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatNumberThin(Math.abs(rounded))}\u202F€\u202F/\u202Fm`;
};

export function ReconversionModal({
  isOpen,
  onClose,
  jobs,
  initialJob = null,
  onSelectJob,
  onCompareJobs,
}: ReconversionModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const searchWrapRef = useRef<HTMLDivElement>(null);

  const [sourceJob, setSourceJob] = useState<JobEntry | null>(initialJob);
  const [searchQuery, setSearchQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(0);

  const [environment, setEnvironment] = useState<ReconversionEnvironment>('tous');
  const [maxTraining, setMaxTraining] = useState<ReconversionMaxTraining>('libre');
  const [minSalaryBrut, setMinSalaryBrut] = useState<number>(0);

  const jobsById = useMemo(
    () => new Map(jobs.map((job) => [job.id, job])),
    [jobs]
  );

  // Sync dialog open/close + prefill source job on open
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setSourceJob(initialJob ?? null);
      setSearchQuery('');
      setIsDropdownOpen(false);
      setActiveIndex(0);
      setEnvironment('tous');
      setMaxTraining('libre');
      setMinSalaryBrut(0);

      trackEvent('reconversion_opened', {
        sourceJobId: initialJob?.id ?? 'none',
      });
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen, initialJob]);

  // Escape safety handler + click outside dropdown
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

  const searchResults = useMemo(() => {
    const raw = searchJobs(searchQuery, 10);
    return raw.filter((job) => jobsById.has(job.id)).slice(0, 7);
  }, [searchQuery, jobsById]);

  const recommendations = useMemo(
    () =>
      getReconversionRecommendations(jobs, {
        sourceJob,
        environment,
        maxTraining,
        minSalaryBrut,
        maxAiExposure: 25,
        limit: 6,
      }),
    [jobs, sourceJob, environment, maxTraining, minSalaryBrut]
  );

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleSelectSourceJob = (job: JobEntry) => {
    setSourceJob(job);
    setSearchQuery('');
    setIsDropdownOpen(false);
    setActiveIndex(0);
    trackEvent('reconversion_source_selected', { jobId: job.id });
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
      handleSelectSourceJob(searchResults[activeIndex]);
    } else if (e.key === 'Escape' && isDropdownOpen) {
      e.preventDefault();
      e.stopPropagation();
      setIsDropdownOpen(false);
    }
  };

  const handleOpenJob = (targetJob: JobEntry) => {
    trackEvent('reconversion_view_job', {
      sourceJobId: sourceJob?.id ?? 'none',
      targetJobId: targetJob.id,
    });
    onSelectJob(targetJob);
    onClose();
  };

  const handleCompare = (targetJob: JobEntry) => {
    if (!sourceJob || !onCompareJobs) return;
    trackEvent('reconversion_compare_duel', {
      sourceJobId: sourceJob.id,
      targetJobId: targetJob.id,
    });
    onCompareJobs(sourceJob, targetJob);
  };

  const handleResetFilters = () => {
    setEnvironment('tous');
    setMaxTraining('libre');
    setMinSalaryBrut(0);
  };

  const hasActiveFilters =
    environment !== 'tous' || maxTraining !== 'libre' || minSalaryBrut > 0;

  return (
    <dialog
      ref={dialogRef}
      className="rec-dialog"
      aria-labelledby="rec-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="rec-dialog__inner">
        {/* En-tête */}
        <header className="rec-header">
          <div className="rec-header__text">
            <span className="rec-kicker">Simulateur Plan B en 1 clic</span>
            <h2 id="rec-modal-title" className="rec-title">
              Trouver une reconversion protégée face à l&apos;IA
            </h2>
            <p className="rec-subtitle">
              Passerelles concrètes à exposition IA 2027 &le;&nbsp;25&nbsp;%,
              dédupliquées par code ROME avec estimation de formation.
            </p>
          </div>
          <button
            type="button"
            className="rec-close-btn"
            onClick={onClose}
            aria-label="Fermer le simulateur de reconversion"
          >
            Fermer
          </button>
        </header>

        {/* Sélecteur métier actuel + filtres */}
        <section className="rec-controls" aria-label="Votre profil et filtres">
          <div className="rec-source-row">
            <div className="rec-search" ref={searchWrapRef}>
              <label htmlFor="rec-source-search" className="rec-field-label">
                Métier actuel (optionnel pour calculer les écarts)
              </label>
              <div className="rec-search__box">
                <span className="rec-search__icon" aria-hidden="true">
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
                  id="rec-source-search"
                  type="text"
                  className="rec-search__input"
                  placeholder={
                    sourceJob
                      ? `Changer (${sourceJob.title})…`
                      : 'Rechercher votre métier actuel…'
                  }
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
                  aria-controls="rec-source-listbox"
                  aria-activedescendant={
                    isDropdownOpen && searchResults[activeIndex]
                      ? `rec-option-${searchResults[activeIndex].id}`
                      : undefined
                  }
                  aria-autocomplete="list"
                  autoComplete="off"
                />
                {searchQuery && (
                  <button
                    type="button"
                    className="rec-search__clear"
                    onClick={() => {
                      setSearchQuery('');
                      setActiveIndex(0);
                    }}
                    aria-label="Effacer la recherche"
                  >
                    ×
                  </button>
                )}
              </div>

              {isDropdownOpen && (
                <ul
                  id="rec-source-listbox"
                  role="listbox"
                  className="rec-dropdown"
                  aria-label="Résultats de recherche du métier actuel"
                >
                  {searchResults.length === 0 ? (
                    <li className="rec-dropdown__empty">
                      Aucun métier trouvé pour « {searchQuery} ».
                    </li>
                  ) : (
                    searchResults.map((job, idx) => (
                      <li
                        key={job.id}
                        id={`rec-option-${job.id}`}
                        role="option"
                        aria-selected={idx === activeIndex}
                      >
                        <button
                          type="button"
                          className={`rec-dropdown__item ${
                            idx === activeIndex ? 'rec-dropdown__item--active' : ''
                          }`}
                          onMouseEnter={() => setActiveIndex(idx)}
                          onClick={() => handleSelectSourceJob(job)}
                        >
                          <span className="rec-dropdown__title">{job.title}</span>
                          <span className="rec-dropdown__meta">
                            <span>{`IA 2027 : ${job.aiImpactShortTerm}\u202F%`}</span>
                            <span>·</span>
                            <span>{formatEuroAnnual(job.salaryBrutAnnual)}</span>
                          </span>
                        </button>
                      </li>
                    ))
                  )}
                </ul>
              )}
            </div>

            {sourceJob && (
              <div className="rec-source-pill" aria-live="polite">
                <div className="rec-source-pill__info">
                  <span className="rec-source-pill__label">Base de calcul</span>
                  <strong className="rec-source-pill__title">{sourceJob.title}</strong>
                  <span className="rec-source-pill__meta">
                    {`IA 2027 : ${sourceJob.aiImpactShortTerm}\u202F% · ${formatEuroAnnual(
                      sourceJob.salaryBrutAnnual
                    )}`}
                  </span>
                </div>
                <button
                  type="button"
                  className="rec-source-pill__remove"
                  onClick={() => setSourceJob(null)}
                  aria-label="Retirer le métier de référence"
                >
                  ×
                </button>
              </div>
            )}
          </div>

          <div className="rec-filters-grid">
            <div className="rec-filter-group">
              <span className="rec-field-label">Environnement</span>
              <div className="rec-pills" role="group" aria-label="Filtrer par environnement">
                {ENV_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`rec-pill ${
                      environment === opt.value ? 'rec-pill--active' : ''
                    }`}
                    aria-pressed={environment === opt.value}
                    onClick={() => setEnvironment(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rec-filter-group">
              <span className="rec-field-label">Durée de formation max</span>
              <div
                className="rec-pills"
                role="group"
                aria-label="Filtrer par durée de formation maximale"
              >
                {TRAINING_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    className={`rec-pill ${
                      maxTraining === opt.value ? 'rec-pill--active' : ''
                    }`}
                    aria-pressed={maxTraining === opt.value}
                    onClick={() => setMaxTraining(opt.value)}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="rec-filter-group">
              <label htmlFor="rec-salary-select" className="rec-field-label">
                Salaire brut min
              </label>
              <select
                id="rec-salary-select"
                className="rec-select"
                value={minSalaryBrut}
                onChange={(e) => setMinSalaryBrut(Number(e.target.value))}
              >
                {SALARY_MIN_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.value === 0 ? 'Tous les salaires' : `${opt.label} brut / an`}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* Corps : résultats Top 6 */}
        <div className="rec-body">
          <div className="rec-results-head">
            <h3 className="rec-results-title">
              {recommendations.length > 0
                ? `Top ${recommendations.length} pistes Plan B recommandées`
                : 'Aucune piste avec ces critères'}
            </h3>
            {hasActiveFilters && (
              <button
                type="button"
                className="rec-reset-btn"
                onClick={handleResetFilters}
              >
                Réinitialiser les filtres
              </button>
            )}
          </div>

          {recommendations.length === 0 ? (
            <div className="rec-empty">
              <p className="rec-empty__text">
                Aucun métier protégé (IA 2027 &le;&nbsp;25&nbsp;%) ne correspond à
                cette combinaison de filtres.
              </p>
              <button
                type="button"
                className="rec-btn rec-btn--primary"
                onClick={handleResetFilters}
              >
                Élargir les critères
              </button>
            </div>
          ) : (
            <ul className="rec-cards" aria-label="Pistes de reconversion recommandées">
              {recommendations.map((rec) => {
                const { job } = rec;
                const monthlyNet = Math.round(job.salaryNetAnnual / 12);
                const isDirect = rec.badge === 'Passerelle directe';

                return (
                  <li key={job.id} className="rec-card">
                    <div className="rec-card__top">
                      <span
                        className={`rec-badge ${
                          isDirect ? 'rec-badge--direct' : 'rec-badge--safe'
                        }`}
                      >
                        {rec.badge}
                      </span>
                      <span
                        className="rec-score"
                        title="Score de compatibilité global"
                      >
                        {`${rec.compatibilityScore}\u202F/\u202F100`}
                      </span>
                    </div>

                    <div className="rec-card__head">
                      <h4 className="rec-card__title">{job.title}</h4>
                      <p className="rec-card__meta">
                        {`${job.romeCode} · ${rec.sectorLabel} · ${formatNumberThin(
                          job.annualOpenings
                        )} recrutements/an`}
                      </p>
                    </div>

                    <div className="rec-metrics">
                      <div className="rec-metric-box">
                        <span className="rec-metric-box__label">IA 2027</span>
                        <span className="rec-metric-box__value rec-metric-box__value--safe">
                          {`${job.aiImpactShortTerm}\u202F%`}
                        </span>
                        {sourceJob && (
                          <span
                            className={`rec-delta ${
                              rec.aiGainPts > 0
                                ? 'rec-delta--good'
                                : rec.aiGainPts < 0
                                  ? 'rec-delta--warn'
                                  : 'rec-delta--neutral'
                            }`}
                          >
                            {rec.aiGainPts > 0
                              ? `-${rec.aiGainPts}\u202Fpts`
                              : rec.aiGainPts < 0
                                ? `+${Math.abs(rec.aiGainPts)}\u202Fpts`
                                : '0\u202Fpt'}
                          </span>
                        )}
                      </div>

                      <div className="rec-metric-box">
                        <span className="rec-metric-box__label">Brut / an</span>
                        <span className="rec-metric-box__value">
                          {`${formatNumberThin(job.salaryBrutAnnual)}\u202F€`}
                        </span>
                        {sourceJob && (
                          <span
                            className={`rec-delta ${
                              rec.brutDelta > 0
                                ? 'rec-delta--good'
                                : rec.brutDelta < 0
                                  ? 'rec-delta--warn'
                                  : 'rec-delta--neutral'
                            }`}
                          >
                            {formatSignedAnnual(rec.brutDelta)}
                          </span>
                        )}
                      </div>

                      <div className="rec-metric-box">
                        <span className="rec-metric-box__label">Net / mois</span>
                        <span className="rec-metric-box__value">
                          {formatEuroMonthly(monthlyNet).replace('\u202F/\u202Fmois', '')}
                        </span>
                        {sourceJob && (
                          <span
                            className={`rec-delta ${
                              rec.netMonthlyDelta > 0
                                ? 'rec-delta--good'
                                : rec.netMonthlyDelta < 0
                                  ? 'rec-delta--warn'
                                  : 'rec-delta--neutral'
                            }`}
                          >
                            {formatSignedMonthly(rec.netMonthlyDelta)}
                          </span>
                        )}
                      </div>
                    </div>

                    <div className="rec-training">
                      <span className="rec-training__label">Formation estimée :</span>
                      <span className="rec-training__value">{rec.trainingEstimate}</span>
                    </div>

                    <ul
                      className="rec-skills"
                      aria-label="Compétences transférables"
                    >
                      {rec.transferableSkills.map((skill) => (
                        <li key={skill} className="rec-skill-tag">
                          {skill}
                        </li>
                      ))}
                    </ul>

                    <div className="rec-card__actions">
                      <button
                        type="button"
                        className="rec-btn rec-btn--primary"
                        onClick={() => handleOpenJob(job)}
                      >
                        Voir la fiche
                      </button>
                      {sourceJob && onCompareJobs && (
                        <button
                          type="button"
                          className="rec-btn rec-btn--secondary"
                          onClick={() => handleCompare(job)}
                        >
                          Comparer en duel
                        </button>
                      )}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}

          {/* Bloc discret de conversion Guide Cap 2027 */}
          <aside className="rec-guide-box" aria-label="Guide Cap 2027">
            <div className="rec-guide-box__text">
              <strong className="rec-guide-box__title">
                Guide Cap 2027 — 9&nbsp;€ sur Ko-fi
              </strong>
              <span className="rec-guide-box__desc">
                PDF immédiat (20 pages) : 45 métiers protégés, plan 90 jours et
                checklist CPF.
              </span>
            </div>
            <a
              href={KOFI_GUIDE_URL}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="rec-guide-box__link"
              onClick={() =>
                trackEvent('reconversion_guide_click', {
                  sourceJobId: sourceJob?.id ?? 'none',
                })
              }
            >
              Voir le guide →
            </a>
          </aside>
        </div>
      </div>
    </dialog>
  );
}
