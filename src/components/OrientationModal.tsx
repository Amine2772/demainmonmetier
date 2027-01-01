import { useEffect, useMemo, useRef, useState } from 'react';
import { getSectorLabel, SECTORS } from '../data';
import type { JobEntry, SectorId } from '../types/job';
import {
  buildOrientationIndex,
  computeTierKpis,
  DIPLOMA_TIERS,
  filterAndSortOrientationJobs,
  getTierCounts,
  type DiplomaTierId,
  type OrientationSortKey,
} from '../utils/orientationEngine';
import '../styles/orientation-modal.css';

export interface OrientationModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
}

const PAGE_SIZE = 30;

const formatEuro = (value: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(
    Math.round(value)
  )}\u00a0€`;

const formatNumber = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(
    Math.round(value)
  );

function getScoreTone(score: number): 'high' | 'med' | 'low' {
  if (score >= 68) return 'high';
  if (score >= 48) return 'med';
  return 'low';
}

function getAiTone(aiPct: number): 'safe' | 'warn' | 'risk' {
  if (aiPct < 35) return 'safe';
  if (aiPct < 60) return 'warn';
  return 'risk';
}

export function OrientationModal({
  isOpen,
  onClose,
  jobs,
  onSelectJob,
}: OrientationModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [selectedTier, setSelectedTier] = useState<DiplomaTierId>('bac-2');
  const [sector, setSector] = useState<SectorId | 'all'>('all');
  const [sortBy, setSortBy] = useState<OrientationSortKey>('score');
  const [safeOnly, setSafeOnly] = useState(false);
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setVisibleCount(PAGE_SIZE);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  // Pre-deduplicate and classify all jobs once per dataset change
  const orientationIndex = useMemo(() => buildOrientationIndex(jobs), [jobs]);

  const tierCounts = useMemo(
    () => getTierCounts(orientationIndex),
    [orientationIndex]
  );

  // KPIs reflect the full selected tier (before sector/safe narrowing)
  const tierItems = useMemo(
    () => orientationIndex.filter((item) => item.tier === selectedTier),
    [orientationIndex, selectedTier]
  );

  const tierKpis = useMemo(() => computeTierKpis(tierItems), [tierItems]);

  const filteredItems = useMemo(
    () =>
      filterAndSortOrientationJobs(orientationIndex, {
        tier: selectedTier,
        sector,
        safeOnly,
        sort: sortBy,
      }),
    [orientationIndex, selectedTier, sector, safeOnly, sortBy]
  );

  const availableSectors = useMemo(() => {
    const present = new Set(tierItems.map((item) => item.job.sector));
    return SECTORS.filter((s) => present.has(s.id));
  }, [tierItems]);

  const activeTierInfo =
    DIPLOMA_TIERS.find((t) => t.id === selectedTier) ?? DIPLOMA_TIERS[0];

  const visibleItems = filteredItems.slice(0, visibleCount);
  const remainingCount = Math.max(0, filteredItems.length - visibleCount);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const handleTierChange = (tierId: DiplomaTierId) => {
    setSelectedTier(tierId);
    setSector('all');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <dialog
      ref={dialogRef}
      className="ori-dialog"
      aria-labelledby="orientation-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="ori-dialog__inner">
        <header className="ori-header">
          <div className="ori-header__text">
            <span className="ori-kicker">Parcoursup &amp; Orientation 2027</span>
            <h2 id="orientation-modal-title" className="ori-title">
              Explorer les métiers par diplôme
            </h2>
            <p className="ori-subtitle">
              Score Avenir 2027 (/100) transparent : 45{'\u00a0'}% protection IA · 30{'\u00a0'}% salaire brut INSEE · 25{'\u00a0'}% recrutements &amp; tendance.
            </p>
          </div>
          <button
            type="button"
            className="ori-close-btn"
            onClick={onClose}
            aria-label="Fermer la fenêtre d'orientation"
          >
            Fermer
          </button>
        </header>

        {/* 6 diploma tier tabs */}
        <div
          className="ori-tier-strip"
          role="tablist"
          aria-label="Niveaux de diplôme"
        >
          {DIPLOMA_TIERS.map((tier) => {
            const isActive = tier.id === selectedTier;
            return (
              <button
                key={tier.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                className={`ori-tier-pill ${isActive ? 'ori-tier-pill--active' : ''}`}
                onClick={() => handleTierChange(tier.id)}
              >
                <span className="ori-tier-pill__label">{tier.shortLabel}</span>
                <span className="ori-tier-pill__count">
                  {formatNumber(tierCounts[tier.id])}
                </span>
              </button>
            );
          })}
        </div>

        <div className="ori-body">
          {/* Selected tier KPI summary */}
          <section
            className="ori-kpis"
            aria-label={`Indicateurs clés pour ${activeTierInfo.label}`}
          >
            <article className="ori-kpi-card">
              <span className="ori-kpi-card__label">Métiers classés</span>
              <strong className="ori-kpi-card__value">
                {formatNumber(tierKpis.jobCount)}
              </strong>
              <span className="ori-kpi-card__hint">
                {activeTierInfo.eqLevel} · {formatNumber(tierKpis.safeCount)} sécurisés IA
              </span>
            </article>

            <article className="ori-kpi-card">
              <span className="ori-kpi-card__label">Salaire médian brut</span>
              <strong className="ori-kpi-card__value">
                {formatEuro(tierKpis.medianSalaryBrut)}
              </strong>
              <span className="ori-kpi-card__hint">par an (source INSEE)</span>
            </article>

            <article className="ori-kpi-card">
              <span className="ori-kpi-card__label">Exposition IA 2027</span>
              <strong
                className={`ori-kpi-card__value ori-kpi-card__value--${getAiTone(
                  tierKpis.meanAi2027
                )}`}
              >
                {tierKpis.meanAi2027.toLocaleString('fr-FR', {
                  maximumFractionDigits: 1,
                })}
                {'\u00a0'}%
              </strong>
              <span className="ori-kpi-card__hint">moyenne du palier</span>
            </article>

            <article className="ori-kpi-card ori-kpi-card--sector">
              <span className="ori-kpi-card__label">Secteur le + protégé</span>
              <strong className="ori-kpi-card__value ori-kpi-card__value--text">
                {tierKpis.topProtectedSectorLabel}
              </strong>
              <span className="ori-kpi-card__hint">
                {tierKpis.topProtectedSectorAi}
                {'\u00a0'}% d’exposition IA moy.
              </span>
            </article>
          </section>

          {/* Compact filter bar */}
          <div className="ori-filters">
            <label className="ori-select-field">
              <span className="ori-select-field__label">Secteur</span>
              <select
                className="ori-select"
                value={sector}
                onChange={(e) => {
                  setSector(e.target.value as SectorId | 'all');
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                <option value="all">Tous les secteurs</option>
                {availableSectors.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.label}
                  </option>
                ))}
              </select>
            </label>

            <label className="ori-select-field">
              <span className="ori-select-field__label">Trier par</span>
              <select
                className="ori-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value as OrientationSortKey);
                  setVisibleCount(PAGE_SIZE);
                }}
              >
                <option value="score">Score Avenir 2027</option>
                <option value="salary">Salaire brut</option>
                <option value="safe">Protection IA</option>
                <option value="openings">Recrutements / an</option>
              </select>
            </label>

            <button
              type="button"
              role="switch"
              aria-checked={safeOnly}
              className={`ori-safe-toggle ${
                safeOnly ? 'ori-safe-toggle--active' : ''
              }`}
              onClick={() => {
                setSafeOnly((prev) => !prev);
                setVisibleCount(PAGE_SIZE);
              }}
            >
              <span className="ori-safe-toggle__dot" aria-hidden="true" />
              <span>Sécurisé IA (&lt; 35{'\u00a0'}%)</span>
            </button>
          </div>

          <div className="ori-results-head">
            <span className="ori-results-head__title">
              {activeTierInfo.label} — {activeTierInfo.subtitle}
            </span>
            <span className="ori-results-head__count">
              {formatNumber(filteredItems.length)} métier
              {filteredItems.length > 1 ? 's' : ''}
            </span>
          </div>

          {/* Job cards grid */}
          {visibleItems.length === 0 ? (
            <div className="ori-empty">
              Aucun métier ne correspond à ces filtres dans ce palier de diplôme.
              Essayez de désactiver le filtre «{'\u00a0'}Sécurisé IA{'\u00a0'}» ou
              de changer de secteur.
            </div>
          ) : (
            <ul className="ori-grid" key={`${selectedTier}-${sector}-${sortBy}-${safeOnly}`}>
              {visibleItems.map((item, idx) => {
                const { job, score, breakdown } = item;
                const scoreTone = getScoreTone(score);
                const aiTone = getAiTone(job.aiImpactShortTerm);
                const netMonthly = Math.round(job.salaryNetAnnual / 12);

                return (
                  <li
                    key={job.id}
                    className="ori-card-wrap"
                    style={{ animationDelay: `${Math.min(idx * 18, 260)}ms` }}
                  >
                    <button
                      type="button"
                      className="ori-card"
                      onClick={() => onSelectJob(job)}
                    >
                      <div className="ori-card__top">
                        <div className="ori-card__heading">
                          <span className="ori-card__sector">
                            {getSectorLabel(job.sector)}
                          </span>
                          <h3 className="ori-card__title">{job.title}</h3>
                        </div>

                        <div
                          className={`ori-score-badge ori-score-badge--${scoreTone}`}
                          title={`Score Avenir 2027 : ${score}/100 (Protection IA ${breakdown.aiProtection}, Salaire ${breakdown.salaryScore}, Recrutements ${breakdown.hiringScore})`}
                        >
                          <span className="ori-score-badge__val">{score}</span>
                          <span className="ori-score-badge__max">/100</span>
                        </div>
                      </div>

                      <div className="ori-card__ai-row">
                        <span className={`ori-ai-pill ori-ai-pill--${aiTone}`}>
                          IA 2027{'\u00a0'}: {job.aiImpactShortTerm}
                          {'\u00a0'}%
                        </span>
                        <span className="ori-ai-pill ori-ai-pill--muted">
                          2035{'\u00a0'}: {job.aiImpactLongTerm}
                          {'\u00a0'}%
                        </span>
                      </div>

                      <dl className="ori-card__metrics">
                        <div className="ori-metric">
                          <dt>Brut / an</dt>
                          <dd>{formatEuro(job.salaryBrutAnnual)}</dd>
                        </div>
                        <div className="ori-metric">
                          <dt>Net / mois</dt>
                          <dd>≈{'\u00a0'}{formatEuro(netMonthly)}</dd>
                        </div>
                        <div className="ori-metric">
                          <dt>Recrutements / an</dt>
                          <dd>{formatNumber(job.annualOpenings)}</dd>
                        </div>
                      </dl>

                      <div className="ori-card__footer">
                        <span className="ori-card__diploma">{job.diplomaLabel}</span>
                        <span className="ori-card__cta" aria-hidden="true">
                          Voir →
                        </span>
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {remainingCount > 0 && (
            <div className="ori-more">
              <button
                type="button"
                className="ori-more-btn"
                onClick={() => setVisibleCount((prev) => prev + PAGE_SIZE)}
              >
                Voir plus ({Math.min(remainingCount, PAGE_SIZE)} sur{' '}
                {formatNumber(remainingCount)} restants)
              </button>
            </div>
          )}
        </div>
      </div>
    </dialog>
  );
}
