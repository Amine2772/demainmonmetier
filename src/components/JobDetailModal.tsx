import { useEffect, useMemo, useRef, useState } from 'react';
import { FRANCE_BENCHMARKS, SECTORS } from '../data';
import { getAffiliateOffersForJob } from '../data/affiliates';
import { trackEvent } from '../utils/analytics';
import type { EmploymentTrend, ImpactType, JobEntry } from '../types/job';

interface JobDetailModalProps {
  job: JobEntry | null;
  onClose: () => void;
  allJobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
}

const formatEuro = (value: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value))} €`;

const formatNumber = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value));

const IMPACT_TYPE_LABELS: Record<ImpactType, string> = {
  remplacement: 'Risque de remplacement',
  transformation: 'Forte transformation',
  augmentation: 'Augmentation / Copilote IA',
  protege: 'Métier protégé',
};

const TREND_LABELS: Record<EmploymentTrend, string> = {
  'forte-hausse': 'Forte hausse',
  hausse: 'En hausse',
  stable: 'Stable',
  baisse: 'En baisse',
};

function getImpactLevel(score: number): 'high' | 'med' | 'low' {
  if (score >= 60) return 'high';
  if (score >= 30) return 'med';
  return 'low';
}

function getImpactTag(score: number): string {
  if (score >= 70) return 'Exposition critique';
  if (score >= 55) return 'Exposition élevée';
  if (score >= 30) return 'Exposition modérée';
  if (score >= 16) return 'Faible exposition';
  return 'Très protégé';
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function getDataSourceLabel(level?: JobEntry['dataSourceLevel']): string {
  if (level === 'insee-oit-direct') return 'INSEE + OIT direct';
  if (level === 'rome-oit-direct') return 'ROME + OIT direct';
  return 'OIT secteur';
}

function getOfferRel(url: string): string {
  if (/(gouv\.fr|francetravail\.fr|francecompetences\.fr)/i.test(url)) {
    return 'noopener noreferrer';
  }
  if (/(awin1\.com|ko-fi\.com)/i.test(url)) {
    return 'sponsored noopener noreferrer';
  }
  return 'noopener noreferrer';
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function useAnimatedValue(target: number, triggerKey: string | null, duration = 520): number {
  const [value, setValue] = useState(target);

  useEffect(() => {
    if (!triggerKey) {
      setValue(target);
      return;
    }

    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    setValue(0);

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(1, elapsed / duration);
      // cubic-out easing
      const eased = 1 - Math.pow(1 - progress, 3);
      setValue(target * eased);
      if (progress < 1) {
        rafId = requestAnimationFrame(tick);
      } else {
        setValue(target);
      }
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [target, triggerKey, duration]);

  return value;
}

export function JobDetailModal({
  job,
  onClose,
  allJobs,
  onSelectJob,
}: JobDetailModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [barsReady, setBarsReady] = useState(false);

  const animKey = job?.id ?? null;
  const animatedShort = useAnimatedValue(job?.aiImpactShortTerm ?? 0, animKey, 520);
  const animatedLong = useAnimatedValue(job?.aiImpactLongTerm ?? 0, animKey, 580);
  const animatedBrut = useAnimatedValue(job?.salaryBrutAnnual ?? 0, animKey, 560);
  const animatedNet = useAnimatedValue(job?.salaryNetAnnual ?? 0, animKey, 560);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (job) {
      if (!dialog.open) {
        dialog.showModal();
      }
      const body = dialog.querySelector('.obs-dialog__body');
      if (body) body.scrollTop = 0;

      if (prefersReducedMotion()) {
        setBarsReady(true);
      } else {
        setBarsReady(false);
        const frame = requestAnimationFrame(() => {
          setBarsReady(true);
        });
        return () => cancelAnimationFrame(frame);
      }
    } else if (dialog.open) {
      dialog.close();
      setBarsReady(false);
    }
  }, [job]);

  const sectorLabel = useMemo(() => {
    if (!job) return '';
    return SECTORS.find((s) => s.id === job.sector)?.label ?? job.sector;
  }, [job]);

  const transitionLinks = useMemo(() => {
    if (!job) return [];
    return job.saferTransitions.map((label) => {
      const targetNorm = normalize(label);
      const match =
        allJobs.find(
          (candidate) =>
            candidate.id !== job.id &&
            (normalize(candidate.title) === targetNorm ||
              normalize(candidate.id) === targetNorm)
        ) ??
        allJobs.find(
          (candidate) =>
            candidate.id !== job.id &&
            (normalize(candidate.title).includes(targetNorm) ||
              targetNorm.includes(normalize(candidate.title)) ||
              candidate.aliases.some((alias) => normalize(alias) === targetNorm))
        );
      return { label, match };
    });
  }, [job, allJobs]);

  const affiliateOffers = useMemo(() => (job ? getAffiliateOffersForJob(job) : []), [job]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  if (!job) {
    return <dialog ref={dialogRef} className="obs-dialog obs-dialog--detail" aria-hidden="true" />;
  }

  const shortLevel = getImpactLevel(job.aiImpactShortTerm);
  const longLevel = getImpactLevel(job.aiImpactLongTerm);
  const delta = job.aiImpactLongTerm - job.aiImpactShortTerm;

  const monthlyNet = Math.round(animatedNet / 12);
  const diffVsMedianPct = Math.round(
    ((job.salaryBrutAnnual - FRANCE_BENCHMARKS.medianSalaryBrutAnnual) /
      FRANCE_BENCHMARKS.medianSalaryBrutAnnual) *
      100
  );

  return (
    <dialog
      ref={dialogRef}
      className="obs-dialog obs-dialog--detail"
      aria-labelledby="job-detail-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="obs-dialog__inner" key={job.id}>
        <header className="obs-dialog__header">
          <div className="obs-dialog__title-wrap">
            <div className="obs-badges obs-fade-up" style={{ animationDelay: '0ms' }}>
              <span className="obs-badge obs-badge--rome">ROME {job.romeCode}</span>
              <span className="obs-badge">{job.pcsCategory}</span>
              <span className="obs-badge">{sectorLabel}</span>
              <span className="obs-badge">{job.diplomaLabel}</span>
              <span className={`obs-badge obs-badge--impact-${job.impactType}`}>
                {IMPACT_TYPE_LABELS[job.impactType]}
              </span>
            </div>
            <h2
              id="job-detail-title"
              className="obs-dialog__title obs-fade-up"
              style={{ animationDelay: '40ms' }}
            >
              {job.title}
            </h2>
          </div>
          <button type="button" className="obs-btn-close" onClick={onClose}>
            Fermer
          </button>
        </header>

        <div className="obs-dialog__body obs-dialog__body--padded">
          <p className="obs-detail-summary obs-fade-up" style={{ animationDelay: '60ms' }}>
            {job.summary}
          </p>

          <div
            className="obs-traceability-strip obs-traceability-strip--modal obs-fade-up"
            style={{ animationDelay: '80ms' }}
            role="group"
            aria-label="Fiabilité et traçabilité officielle"
          >
            <span className="obs-trace-badge obs-trace-badge--code">
              ROME {job.romeCode}
            </span>
            {job.iscoCode && (
              <span className="obs-trace-badge obs-trace-badge--code">
                ISCO-08 {job.iscoCode}
              </span>
            )}
            {typeof job.iloScore2025 === 'number' && (
              <span className="obs-trace-badge obs-trace-badge--ilo">
                OIT/ILO 2025 : {job.iloScore2025.toFixed(2)}
                {job.iloGradient ? ` (${job.iloGradient})` : ''}
              </span>
            )}
            <span
              className={`obs-trace-badge obs-trace-badge--source ${
                job.dataSourceLevel === 'insee-oit-direct' ||
                job.dataSourceLevel === 'rome-oit-direct'
                  ? 'obs-trace-badge--direct'
                  : ''
              }`}
            >
              {getDataSourceLabel(job.dataSourceLevel)}
            </span>
          </div>

          {/* Dual AI Impact Timeline */}
          <section
            aria-label="Exposition à l'IA dans le temps"
            className="obs-impact-grid obs-fade-up"
            style={{ animationDelay: '100ms' }}
          >
            <div className="obs-impact-card">
              <div className="obs-impact-card__label">Impact court terme (2026–2028)</div>
              <div className="obs-impact-card__score-row">
                <span className={`obs-impact-card__score obs-meter-val--${shortLevel}`}>
                  {Math.round(animatedShort)} %
                </span>
                <span className={`obs-impact-card__tag obs-impact-card__tag--${shortLevel}`}>
                  {getImpactTag(job.aiImpactShortTerm)}
                </span>
              </div>
              <div className="obs-impact-card__track" aria-hidden="true">
                <div
                  className={`obs-meter-fill obs-meter-fill--animated obs-meter-fill--${shortLevel}`}
                  style={{
                    width: barsReady
                      ? `${Math.max(4, Math.min(100, job.aiImpactShortTerm))}%`
                      : '0%',
                  }}
                />
              </div>
              <p className="obs-impact-card__caption">
                Part des tâches exposées aux outils d'IA générative actuels.
              </p>
            </div>

            <div className="obs-impact-card">
              <div className="obs-impact-card__label">Impact futur (2030–2035)</div>
              <div className="obs-impact-card__score-row">
                <span className={`obs-impact-card__score obs-meter-val--${longLevel}`}>
                  {Math.round(animatedLong)} %
                </span>
                <span className={`obs-impact-card__tag obs-impact-card__tag--${longLevel}`}>
                  {delta >= 0 ? `+${delta} pts` : `${delta} pts`} vs 2027
                </span>
              </div>
              <div className="obs-impact-card__track" aria-hidden="true">
                <div
                  className={`obs-meter-fill obs-meter-fill--animated obs-meter-fill--${longLevel}`}
                  style={{
                    width: barsReady
                      ? `${Math.max(4, Math.min(100, job.aiImpactLongTerm))}%`
                      : '0%',
                  }}
                />
              </div>
              <p className="obs-impact-card__caption">
                Projection intégrant agents autonomes et robotique avancée.
              </p>
            </div>
          </section>

          {/* Official French Salary Card */}
          <section
            aria-label="Salaires officiels en France"
            className="obs-salary-card obs-fade-up"
            style={{ animationDelay: '160ms' }}
          >
            <h3 className="obs-salary-card__title">
              Rémunération officielle &amp; perspectives en France
            </h3>
            <div className="obs-salary-grid">
              <div>
                <div className="obs-salary-box__label">Salaire moyen brut annuel</div>
                <div className="obs-salary-box__value">
                  {formatEuro(animatedBrut)} brut / an
                </div>
                <div className="obs-salary-box__sub">
                  Fourchette : {formatEuro(job.salaryRangeBrut[0])} →{' '}
                  {formatEuro(job.salaryRangeBrut[1])} brut / an
                </div>
              </div>
              <div>
                <div className="obs-salary-box__label">Salaire moyen net annuel</div>
                <div className="obs-salary-box__value">
                  {formatEuro(animatedNet)} net / an
                </div>
                <div className="obs-salary-box__sub">
                  ≈ {formatEuro(monthlyNet)} net / mois (avant impôt à la source)
                </div>
              </div>
            </div>

            <div className="obs-salary-meta">
              <div className="obs-salary-meta__item">
                <span className="obs-salary-meta__label">
                  Vs médiane France ({formatEuro(FRANCE_BENCHMARKS.medianSalaryBrutAnnual)} brut)
                </span>
                <span
                  className={`obs-salary-meta__val ${
                    diffVsMedianPct >= 0 ? 'obs-salary-meta__val--pos' : 'obs-salary-meta__val--neg'
                  }`}
                >
                  {diffVsMedianPct >= 0 ? `+${diffVsMedianPct} %` : `${diffVsMedianPct} %`}
                </span>
              </div>
              <div className="obs-salary-meta__item">
                <span className="obs-salary-meta__label">Recrutements annuels estimés</span>
                <span className="obs-salary-meta__val">
                  {formatNumber(job.annualOpenings)} postes / an
                </span>
              </div>
              <div className="obs-salary-meta__item">
                <span className="obs-salary-meta__label">Tendance de l'emploi</span>
                <span className="obs-salary-meta__val">{TREND_LABELS[job.employmentTrend]}</span>
              </div>
            </div>
          </section>

          {/* Tasks at Risk vs Human Strengths */}
          <div className="obs-detail-cols obs-fade-up" style={{ animationDelay: '220ms' }}>
            <section className="obs-detail-panel obs-detail-panel--risk">
              <h3 className="obs-detail-panel__title">Tâches exposées à l'IA</h3>
              <ul className="obs-detail-list">
                {job.tasksAtRisk.map((task) => (
                  <li key={task}>{task}</li>
                ))}
              </ul>
            </section>

            <section className="obs-detail-panel obs-detail-panel--safe">
              <h3 className="obs-detail-panel__title">Forces humaines durables</h3>
              <ul className="obs-detail-list">
                {job.humanStrengths.map((strength) => (
                  <li key={strength}>{strength}</li>
                ))}
              </ul>
            </section>
          </div>

          {/* Safer Transitions */}
          {transitionLinks.length > 0 && (
            <section className="obs-transitions obs-fade-up" style={{ animationDelay: '270ms' }}>
              <h3 className="obs-transitions__title">Pistes de réorientation plus sûres</h3>
              <div className="obs-chip-list">
                {transitionLinks.map(({ label, match }) =>
                  match ? (
                    <button
                      key={label}
                      type="button"
                      className="obs-transition-chip"
                      onClick={() => onSelectJob(match)}
                    >
                      {label} <span className="obs-transition-chip__arrow" aria-hidden="true">→</span>
                    </button>
                  ) : (
                    <span key={label} className="obs-transition-chip obs-transition-chip--static">
                      {label}
                    </span>
                  )
                )}
              </div>
            </section>
          )}

          {/* Partner Training / CPF */}
          {affiliateOffers.length > 0 && (
            <section
              className="obs-affiliate-strip obs-affiliate-strip--modal obs-fade-up"
              style={{ animationDelay: '285ms' }}
              aria-label="Formations et reconversion"
            >
              <div className="obs-affiliate-strip__header">
                <span className="obs-affiliate-strip__label">Se former ou se reconvertir</span>
                <span className="obs-affiliate-strip__disclosure">Liens partenaires</span>
              </div>
              <div className="obs-affiliate-grid">
                {affiliateOffers.map((offer) => (
                  <a
                    key={offer.id}
                    href={offer.url}
                    target="_blank"
                    rel={getOfferRel(offer.url)}
                    className="obs-affiliate-card"
                    onClick={() =>
                      trackEvent(
                        offer.id.includes('guide') ? 'guide_cta_clicked' : 'affiliate_clicked',
                        { offerId: offer.id, jobId: job.id, source: 'detail_modal' }
                      )
                    }
                  >
                    <span className="obs-affiliate-card__badge">{offer.badge}</span>
                    <span className="obs-affiliate-card__title">{offer.title}</span>
                    <span className="obs-affiliate-card__desc">{offer.description}</span>
                    <span className="obs-affiliate-card__cta">
                      {offer.ctaLabel} <span aria-hidden="true">→</span>
                    </span>
                  </a>
                ))}
              </div>
            </section>
          )}

          <p className="obs-source-note obs-fade-up" style={{ animationDelay: '300ms' }}>
            <strong>Source &amp; note :</strong> {job.sourceNote}
          </p>
        </div>
      </div>
    </dialog>
  );
}
