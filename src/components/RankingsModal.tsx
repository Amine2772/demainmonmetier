import { useEffect, useMemo, useRef, useState } from 'react';
import type { JobEntry } from '../types/job';

interface RankingsModalProps {
  mode: 'risk' | 'safe' | null;
  onClose: () => void;
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
}

const formatEuro = (value: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value))} €`;

const formatNumber = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value));

function getImpactLevel(score: number): 'high' | 'med' | 'low' {
  if (score >= 60) return 'high';
  if (score >= 30) return 'med';
  return 'low';
}

export function RankingsModal({ mode, onClose, jobs, onSelectJob }: RankingsModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null);
  const [horizon, setHorizon] = useState<'short' | 'long'>('short');

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (mode) {
      if (!dialog.open) {
        dialog.showModal();
      }
      setHorizon('short');
    } else if (dialog.open) {
      dialog.close();
    }
  }, [mode]);

  const rankedJobs = useMemo(() => {
    if (!mode) return [];
    const isFlagship = (j: JobEntry) => !j.id.startsWith('rome-');
    const copy = [...jobs];
    if (mode === 'risk') {
      copy.sort((a, b) => {
        const diff =
          horizon === 'short'
            ? b.aiImpactShortTerm - a.aiImpactShortTerm
            : b.aiImpactLongTerm - a.aiImpactLongTerm;
        if (diff !== 0) return diff;
        if (b.aiImpactLongTerm !== a.aiImpactLongTerm) {
          return b.aiImpactLongTerm - a.aiImpactLongTerm;
        }
        const flagDiff = Number(isFlagship(b)) - Number(isFlagship(a));
        if (flagDiff !== 0) return flagDiff;
        return b.annualOpenings - a.annualOpenings;
      });
    } else {
      copy.sort((a, b) => {
        const aMajor = isFlagship(a) || a.annualOpenings >= 500;
        const bMajor = isFlagship(b) || b.annualOpenings >= 500;
        if (aMajor !== bMajor) return aMajor ? -1 : 1;
        if (a.aiImpactLongTerm !== b.aiImpactLongTerm) {
          return a.aiImpactLongTerm - b.aiImpactLongTerm;
        }
        if (a.aiImpactShortTerm !== b.aiImpactShortTerm) {
          return a.aiImpactShortTerm - b.aiImpactShortTerm;
        }
        const flagDiff = Number(isFlagship(b)) - Number(isFlagship(a));
        if (flagDiff !== 0) return flagDiff;
        return b.annualOpenings - a.annualOpenings;
      });
    }
    const seenRome = new Set<string>();
    const deduped: JobEntry[] = [];
    for (const job of copy) {
      const key = job.romeCode || job.id;
      if (seenRome.has(key)) continue;
      seenRome.add(key);
      deduped.push(job);
      if (deduped.length >= 30) break;
    }
    return deduped;
  }, [jobs, mode, horizon]);

  const handleBackdropClick = (e: React.MouseEvent<HTMLDialogElement>) => {
    if (e.target === dialogRef.current) {
      onClose();
    }
  };

  const isRisk = mode === 'risk';
  const listAnimKey = `${mode ?? 'none'}-${horizon}`;

  return (
    <dialog
      ref={dialogRef}
      className="obs-dialog obs-dialog--wide"
      aria-labelledby="rankings-modal-title"
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onClick={handleBackdropClick}
    >
      <div className="obs-dialog__inner">
        <header className="obs-dialog__header">
          <div className="obs-dialog__title-wrap">
            <h2 id="rankings-modal-title" className="obs-dialog__title">
              {isRisk ? "Métiers les plus exposés à l'IA" : 'Métiers les plus protégés'}
            </h2>
            <p className="obs-dialog__subtitle">
              {isRisk
                ? "Comparez l'exposition immédiate à l'IA générative (2026–2028) et l'impact élargi à l'automatisation future (2030–2035)."
                : "Top 30 des métiers les moins exposés à l'IA et à la robotique à long terme, avec salaires officiels et recrutements annuels."}
            </p>
          </div>
          <button type="button" className="obs-btn-close" onClick={onClose}>
            Fermer
          </button>
        </header>

        {isRisk && (
          <div className="obs-modal-controls">
            <div className="obs-segmented" role="group" aria-label="Horizon d'impact IA">
              <button
                type="button"
                className={`obs-segmented__btn ${
                  horizon === 'short' ? 'obs-segmented__btn--risk-active' : ''
                }`}
                aria-pressed={horizon === 'short'}
                onClick={() => setHorizon('short')}
              >
                Court terme (2026–2028)
              </button>
              <button
                type="button"
                className={`obs-segmented__btn ${
                  horizon === 'long' ? 'obs-segmented__btn--risk-active' : ''
                }`}
                aria-pressed={horizon === 'long'}
                onClick={() => setHorizon('long')}
              >
                Futur (2030–2035)
              </button>
            </div>
            <span style={{ fontSize: '0.8rem', color: '#52525B', fontWeight: 600 }}>
              Top 30 · Cliquez sur un métier pour le détail
            </span>
          </div>
        )}

        <div className="obs-dialog__body">
          <ul className="obs-rank-list" key={listAnimKey}>
            {rankedJobs.map((job, idx) => {
              const score = isRisk
                ? horizon === 'short'
                  ? job.aiImpactShortTerm
                  : job.aiImpactLongTerm
                : job.aiImpactLongTerm;
              const level = getImpactLevel(score);
              const delta = job.aiImpactLongTerm - job.aiImpactShortTerm;

              return (
                <li
                  key={job.id}
                  className="obs-stagger-row"
                  style={{ animationDelay: `${Math.min(idx * 25, 320)}ms` }}
                >
                  <button
                    type="button"
                    className="obs-rank-row"
                    onClick={() => onSelectJob(job)}
                  >
                    <span className="obs-rank-row__num">#{idx + 1}</span>

                    <span className="obs-rank-row__info">
                      <span className="obs-rank-row__title">{job.title}</span>
                      <span className="obs-rank-row__sub">
                        {job.romeCode} · {job.pcsCategory}
                        {!isRisk ? ` · ${formatNumber(job.annualOpenings)} recrutements/an` : ''}
                      </span>
                    </span>

                    <span className="obs-rank-row__meter">
                      <span className="obs-meter-head">
                        <span className={`obs-meter-val obs-meter-val--${level}`}>
                          {score} %
                        </span>
                        <span className="obs-meter-delta">
                          {isRisk && horizon === 'short'
                            ? `→ ${job.aiImpactLongTerm} % (${delta >= 0 ? '+' : ''}${delta})`
                            : `2027 : ${job.aiImpactShortTerm} %`}
                        </span>
                      </span>
                      <span className="obs-meter-track" aria-hidden="true">
                        <span
                          className={`obs-meter-fill obs-meter-fill--grow obs-meter-fill--${level}`}
                          style={{
                            width: `${Math.max(4, Math.min(100, score))}%`,
                            animationDelay: `${Math.min(idx * 22, 260) + 60}ms`,
                          }}
                        />
                      </span>
                    </span>

                    <span className="obs-rank-row__salaries">
                      <span className="obs-rank-row__brut">
                        {formatEuro(job.salaryBrutAnnual)} brut / an
                      </span>
                      <span className="obs-rank-row__net">
                        {formatEuro(job.salaryNetAnnual)} net / an · ≈{' '}
                        {formatEuro(Math.round(job.salaryNetAnnual / 12))}/mois
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      </div>
    </dialog>
  );
}
