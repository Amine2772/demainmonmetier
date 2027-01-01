import { useEffect, useMemo, useRef, useState } from 'react';
import { FRANCE_BENCHMARKS } from '../data';
import { HORIZON_2027_AFFILIATE_OFFER } from '../data/affiliates';
import { trackEvent } from '../utils/analytics';
import type { EducationLevel, JobEntry } from '../types/job';

interface Horizon2027ModalProps {
  isOpen: boolean;
  onClose: () => void;
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
}

const INITIAL_VISIBLE = 8;

const formatEuro = (value: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value))}\u00A0€`;

const formatNumber = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value));

export function Horizon2027Modal({
  isOpen,
  onClose,
  jobs,
  onSelectJob,
}: Horizon2027ModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [education, setEducation] = useState<EducationLevel>('sans-bac-plus-3');
  const [salaryMode, setSalaryMode] = useState<'brut' | 'net'>('net');
  const [showAll, setShowAll] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (isOpen) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setShowAll(false);
    } else if (dialog.open) {
      dialog.close();
    }
  }, [isOpen]);

  const filteredJobs = useMemo(() => {
    const strict = jobs.filter(
      (j) =>
        j.educationLevel === education &&
        j.aiImpactShortTerm <= 15 &&
        j.aiImpactLongTerm <= 30 &&
        j.salaryBrutAnnual >= FRANCE_BENCHMARKS.medianSalaryBrutAnnual
    );
    const pool =
      strict.length >= 6
        ? strict
        : jobs.filter((j) => j.educationLevel === education && j.aiImpactShortTerm <= 20);

    const sorted = [...pool].sort((a, b) => {
      const aFlag = !a.id.startsWith('rome-');
      const bFlag = !b.id.startsWith('rome-');
      if (b.annualOpenings !== a.annualOpenings) {
        return b.annualOpenings - a.annualOpenings;
      }
      if (aFlag !== bFlag) return aFlag ? -1 : 1;
      return b.salaryBrutAnnual - a.salaryBrutAnnual;
    });

    const bestByRome = new Map<string, JobEntry>();
    for (const job of sorted) {
      const key = job.romeCode || job.id;
      const existing = bestByRome.get(key);
      if (!existing) {
        bestByRome.set(key, job);
      } else {
        const existingFlag = !existing.id.startsWith('rome-');
        const currentFlag = !job.id.startsWith('rome-');
        if (currentFlag && !existingFlag) {
          bestByRome.set(key, job);
        }
      }
    }

    return Array.from(bestByRome.values());
  }, [jobs, education]);

  const visibleJobs = showAll ? filteredJobs : filteredJobs.slice(0, INITIAL_VISIBLE);
  const remainingCount = Math.max(0, filteredJobs.length - INITIAL_VISIBLE);
  const listAnimKey = `${isOpen ? 'open' : 'closed'}-${education}-${salaryMode}`;

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  return (
    <dialog
      ref={dialogRef}
      className="obs-dialog"
      aria-labelledby="horizon-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="obs-dialog__inner">
        <header className="obs-dialog__header">
          <div className="obs-dialog__title-wrap">
            <h2 id="horizon-modal-title" className="obs-dialog__title">
              Où aller en 2027
            </h2>
            <p className="obs-dialog__subtitle">
              L'IA et la robotique couvrent moins de 15 % de ces métiers à court terme.
              Ils paient au-dessus de la médiane française et recrutent fortement.
            </p>
          </div>
          <button type="button" className="obs-btn-close" onClick={onClose}>
            Fermer
          </button>
        </header>

        <div className="obs-modal-controls">
          <div className="obs-pill-group" role="tablist" aria-label="Niveau de diplôme">
            <button
              type="button"
              role="tab"
              aria-selected={education === 'sans-bac-plus-3'}
              className={`obs-pill ${education === 'sans-bac-plus-3' ? 'obs-pill--active' : ''}`}
              onClick={() => {
                setEducation('sans-bac-plus-3');
                setShowAll(false);
              }}
            >
              Sans diplôme Bac+3
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={education === 'bac-plus-3-et-plus'}
              className={`obs-pill ${education === 'bac-plus-3-et-plus' ? 'obs-pill--active' : ''}`}
              onClick={() => {
                setEducation('bac-plus-3-et-plus');
                setShowAll(false);
              }}
            >
              Avec diplôme (Bac+3 et +)
            </button>
          </div>

          <div className="obs-segmented" role="group" aria-label="Affichage du salaire">
            <button
              type="button"
              className={`obs-segmented__btn ${salaryMode === 'brut' ? 'obs-segmented__btn--active' : ''}`}
              aria-pressed={salaryMode === 'brut'}
              onClick={() => setSalaryMode('brut')}
            >
              Brut / an
            </button>
            <button
              type="button"
              className={`obs-segmented__btn ${salaryMode === 'net' ? 'obs-segmented__btn--active' : ''}`}
              aria-pressed={salaryMode === 'net'}
              onClick={() => setSalaryMode('net')}
            >
              Net / an
            </button>
          </div>
        </div>

        <div className="obs-dialog__body">
          {visibleJobs.length === 0 ? (
            <div className="obs-table-empty">
              Aucun métier ne correspond à ces critères pour le moment.
            </div>
          ) : (
            <ul className="obs-horizon-list" key={listAnimKey}>
              {visibleJobs.map((job, idx) => {
                const mainSalary =
                  salaryMode === 'brut' ? job.salaryBrutAnnual : job.salaryNetAnnual;
                const unitLabel = salaryMode === 'brut' ? 'brut / an' : 'net / an';
                const netMonthly = Math.round(job.salaryNetAnnual / 12);
                const altSalary =
                  salaryMode === 'brut'
                    ? `${formatEuro(job.salaryNetAnnual)} net / an · ≈ ${formatEuro(netMonthly)}/mois`
                    : `${formatEuro(job.salaryBrutAnnual)} brut / an · ≈ ${formatEuro(netMonthly)} net/mois`;

                return (
                  <li
                    key={job.id}
                    className="obs-stagger-row"
                    style={{ animationDelay: `${Math.min(idx * 25, 300)}ms` }}
                  >
                    <button
                      type="button"
                      className={`obs-horizon-row ${idx % 2 === 1 ? 'obs-horizon-row--alt' : ''}`}
                      onClick={() => onSelectJob(job)}
                    >
                      <span className="obs-horizon-row__salary">
                        <span className="obs-horizon-row__salary-main">
                          {formatEuro(mainSalary)}{' '}
                          <span className="obs-horizon-row__salary-unit">{unitLabel}</span>
                        </span>
                        <span className="obs-horizon-row__salary-sub">{altSalary}</span>
                      </span>

                      <span className="obs-horizon-row__title-wrap">
                        <span className="obs-horizon-row__title">{job.title}</span>
                        <span className="obs-horizon-row__meta">
                          <span>{job.diplomaLabel}</span>
                          <span>·</span>
                          <span style={{ whiteSpace: 'nowrap' }}>
                            IA 2027{'\u00a0'}: {job.aiImpactShortTerm}{'\u00a0'}%
                          </span>
                        </span>
                      </span>

                      <span className="obs-horizon-row__openings">
                        {formatNumber(job.annualOpenings)} recrutements / an
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}

          {filteredJobs.length > INITIAL_VISIBLE && (
            <div className="obs-horizon-footer">
              {!showAll ? (
                <>
                  <button
                    type="button"
                    className="obs-btn-royal"
                    onClick={() => setShowAll(true)}
                  >
                    Afficher tous les {filteredJobs.length} métiers
                  </button>
                  <p className="obs-horizon-footer__note">
                    {remainingCount} autre{remainingCount > 1 ? 's' : ''} métier
                    {remainingCount > 1 ? 's' : ''} porteur{remainingCount > 1 ? 's' : ''} à découvrir
                  </p>
                </>
              ) : (
                <button
                  type="button"
                  className="obs-pill"
                  onClick={() => setShowAll(false)}
                >
                  Réduire la liste (top {INITIAL_VISIBLE})
                </button>
              )}
            </div>
          )}

          <div className="obs-affiliate-footer">
            <div className="obs-affiliate-footer__text">
              <span className="obs-affiliate-card__badge">{HORIZON_2027_AFFILIATE_OFFER.badge}</span>
              <span className="obs-affiliate-footer__title">{HORIZON_2027_AFFILIATE_OFFER.title}</span>
              <span className="obs-affiliate-footer__desc">{HORIZON_2027_AFFILIATE_OFFER.description}</span>
            </div>
            <a
              href={HORIZON_2027_AFFILIATE_OFFER.url}
              target="_blank"
              rel="sponsored noopener noreferrer"
              className="obs-affiliate-footer__btn"
              onClick={() =>
                trackEvent('guide_cta_clicked', { source: 'horizon_2027_modal' })
              }
            >
              {HORIZON_2027_AFFILIATE_OFFER.ctaLabel} →
            </a>
          </div>
        </div>
      </div>
    </dialog>
  );
}
