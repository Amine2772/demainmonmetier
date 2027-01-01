import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { JobEntry } from '../types/job';
import { trackEvent } from '../utils/analytics';
import '../styles/salary-simulator.css';

export interface SalarySimulatorProps {
  job: JobEntry;
  horizon: 'short' | 'long';
  topSaferJob: JobEntry | null;
  onCompareWithSafer: (safer: JobEntry) => void;
  onSelectJob: (job: JobEntry) => void;
}

type InputMode = 'brut-annual' | 'net-monthly';

const MIN_BRUT_ANNUAL = 18000;
const MAX_BRUT_ANNUAL = 120000;
const STEP_BRUT_ANNUAL = 500;

const formatNumberThin = (value: number): string => {
  const abs = Math.round(Math.abs(value));
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F');
  return value < 0 ? `-${formatted}` : formatted;
};

const formatSignedEuroMonthly = (value: number): string => {
  const rounded = Math.round(value);
  if (rounded === 0) return '0\u202F€\u202F/\u202Fmois net';
  const sign = rounded > 0 ? '+' : '-';
  return `${sign}${formatNumberThin(Math.abs(rounded))}\u202F€\u202F/\u202Fmois net`;
};

const clamp = (value: number, min: number, max: number): number =>
  Math.min(max, Math.max(min, value));

function getExposureTone(pct: number): 'safe' | 'warn' | 'risk' {
  if (pct >= 55) return 'risk';
  if (pct >= 30) return 'warn';
  return 'safe';
}

export function SalarySimulator({
  job,
  horizon,
  topSaferJob,
  onCompareWithSafer,
  onSelectJob,
}: SalarySimulatorProps) {
  const netRatio =
    job.salaryBrutAnnual > 0 ? job.salaryNetAnnual / job.salaryBrutAnnual : 0.78;
  const defaultBrut = clamp(
    Math.round(job.salaryBrutAnnual / STEP_BRUT_ANNUAL) * STEP_BRUT_ANNUAL,
    MIN_BRUT_ANNUAL,
    MAX_BRUT_ANNUAL
  );

  const [mode, setMode] = useState<InputMode>('brut-annual');
  const [brutAnnual, setBrutAnnual] = useState<number>(defaultBrut);
  const [inputText, setInputText] = useState<string>(String(defaultBrut));
  const trackTimeoutRef = useRef<number | null>(null);

  const formatForMode = (brutVal: number, targetMode: InputMode): string =>
    targetMode === 'brut-annual'
      ? String(Math.round(brutVal))
      : String(Math.round((brutVal * netRatio) / 12));

  // Réinitialiser proprement quand le métier change
  useEffect(() => {
    const nextDefault = clamp(
      Math.round(job.salaryBrutAnnual / STEP_BRUT_ANNUAL) * STEP_BRUT_ANNUAL,
      MIN_BRUT_ANNUAL,
      MAX_BRUT_ANNUAL
    );
    setBrutAnnual(nextDefault);
    setInputText(formatForMode(nextDefault, mode));
    if (trackTimeoutRef.current !== null) {
      window.clearTimeout(trackTimeoutRef.current);
      trackTimeoutRef.current = null;
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job.id, job.salaryBrutAnnual]);

  // Nettoyer le timer de tracking au démontage
  useEffect(() => {
    return () => {
      if (trackTimeoutRef.current !== null) {
        window.clearTimeout(trackTimeoutRef.current);
      }
    };
  }, []);

  const scheduleTrack = (nextMode: InputMode) => {
    if (trackTimeoutRef.current !== null) {
      window.clearTimeout(trackTimeoutRef.current);
    }
    trackTimeoutRef.current = window.setTimeout(() => {
      trackEvent('salary_simulated', {
        jobId: job.id,
        mode: nextMode,
        horizon,
      });
      trackTimeoutRef.current = null;
    }, 600);
  };

  const handleBrutChange = (rawBrut: number, syncInput = true) => {
    if (!Number.isFinite(rawBrut)) return;
    const clamped = clamp(rawBrut, MIN_BRUT_ANNUAL, MAX_BRUT_ANNUAL);
    setBrutAnnual(clamped);
    if (syncInput) {
      setInputText(formatForMode(clamped, mode));
    }
    scheduleTrack(mode);
  };

  const handleModeSwitch = (nextMode: InputMode) => {
    setMode(nextMode);
    setInputText(formatForMode(brutAnnual, nextMode));
  };

  const normalizeInputText = () => {
    const trimmed = inputText.trim();
    if (trimmed === '') {
      setInputText(formatForMode(brutAnnual, mode));
      return;
    }
    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setInputText(formatForMode(brutAnnual, mode));
      return;
    }
    const rawBrut = mode === 'brut-annual' ? parsed : (parsed * 12) / netRatio;
    const clamped = clamp(rawBrut, MIN_BRUT_ANNUAL, MAX_BRUT_ANNUAL);
    setBrutAnnual(clamped);
    setInputText(formatForMode(clamped, mode));
  };

  const minNetMonthly = Math.round((MIN_BRUT_ANNUAL * netRatio) / 12);
  const maxNetMonthly = Math.round((MAX_BRUT_ANNUAL * netRatio) / 12);
  const stepNetMonthly = Math.max(10, Math.round((STEP_BRUT_ANNUAL * netRatio) / 12 / 10) * 10);

  const currentNetMonthly = Math.round((brutAnnual * netRatio) / 12);

  const isModified = Math.abs(brutAnnual - defaultBrut) >= 1;

  const activePct =
    horizon === 'short' ? job.aiImpactShortTerm : job.aiImpactLongTerm;
  const saferPct = topSaferJob
    ? horizon === 'short'
      ? topSaferJob.aiImpactShortTerm
      : topSaferJob.aiImpactLongTerm
    : 0;

  const exposedBrutAnnual = Math.round((brutAnnual * activePct) / 100);
  const exposedNetMonthly = Math.round(((brutAnnual * netRatio) / 12) * (activePct / 100));
  const tone = getExposureTone(activePct);

  const saferNetMonthly = topSaferJob
    ? Math.round(topSaferJob.salaryNetAnnual / 12)
    : 0;
  const netMonthlyDiff = topSaferJob ? saferNetMonthly - currentNetMonthly : 0;
  const riskReductionPts = topSaferJob ? Math.round(saferPct - activePct) : 0;

  const progressPct =
    ((brutAnnual - MIN_BRUT_ANNUAL) / (MAX_BRUT_ANNUAL - MIN_BRUT_ANNUAL)) * 100;

  const inputId = `sal-sim-input-${job.id}`;
  const sliderId = `sal-sim-slider-${job.id}`;

  return (
    <section
      className="sal-sim"
      aria-labelledby={`sal-sim-title-${job.id}`}
    >
      <div className="sal-sim__head">
        <div className="sal-sim__head-text">
          <span className="sal-sim__kicker">Simulation personnalisée</span>
          <h3 id={`sal-sim-title-${job.id}`} className="sal-sim__title">
            Simuler avec mon vrai salaire
          </h3>
        </div>

        <div className="sal-sim__toggle" role="group" aria-label="Unité du salaire">
          <button
            type="button"
            className={`sal-sim__toggle-btn ${
              mode === 'brut-annual' ? 'sal-sim__toggle-btn--active' : ''
            }`}
            aria-pressed={mode === 'brut-annual'}
            onClick={() => handleModeSwitch('brut-annual')}
          >
            Brut / an
          </button>
          <button
            type="button"
            className={`sal-sim__toggle-btn ${
              mode === 'net-monthly' ? 'sal-sim__toggle-btn--active' : ''
            }`}
            aria-pressed={mode === 'net-monthly'}
            onClick={() => handleModeSwitch('net-monthly')}
          >
            Net / mois
          </button>
        </div>
      </div>

      <div className="sal-sim__controls">
        <div className="sal-sim__input-row">
          <label htmlFor={inputId} className="sr-only">
            {mode === 'brut-annual'
              ? 'Votre salaire brut annuel en euros'
              : 'Votre salaire net mensuel en euros'}
          </label>
          <div className="sal-sim__input-wrap">
            <input
              id={inputId}
              type="number"
              className="sal-sim__input"
              min={mode === 'brut-annual' ? MIN_BRUT_ANNUAL : minNetMonthly}
              max={mode === 'brut-annual' ? MAX_BRUT_ANNUAL : maxNetMonthly}
              step={mode === 'brut-annual' ? STEP_BRUT_ANNUAL : stepNetMonthly}
              value={inputText}
              onChange={(e) => {
                const raw = e.target.value;
                setInputText(raw);
                if (raw.trim() === '') return;
                const parsed = Number(raw);
                if (!Number.isFinite(parsed) || parsed <= 0) return;
                if (mode === 'brut-annual') {
                  handleBrutChange(parsed, false);
                } else {
                  handleBrutChange((parsed * 12) / netRatio, false);
                }
              }}
              onBlur={normalizeInputText}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  normalizeInputText();
                  e.currentTarget.blur();
                }
              }}
            />
            <span className="sal-sim__input-unit" aria-hidden="true">
              {mode === 'brut-annual' ? '€\u202F/\u202Fan' : '€\u202F/\u202Fmois'}
            </span>
          </div>

          <span className="sal-sim__equiv">
            {mode === 'brut-annual'
              ? `≈\u00A0${formatNumberThin(currentNetMonthly)}\u202F€\u202F/\u202Fmois net`
              : `≈\u00A0${formatNumberThin(brutAnnual)}\u202F€\u202F/\u202Fan brut`}
          </span>

          {isModified && (
            <button
              type="button"
              className="sal-sim__reset-btn"
              onClick={() => handleBrutChange(defaultBrut)}
            >
              Moyenne INSEE
            </button>
          )}
        </div>

        <div className="sal-sim__slider-wrap">
          <label htmlFor={sliderId} className="sr-only">
            Ajuster le salaire avec le curseur
          </label>
          <input
            id={sliderId}
            type="range"
            className="sal-sim__slider"
            style={
              { '--sal-progress': `${Math.max(0, Math.min(100, progressPct))}%` } as CSSProperties
            }
            min={MIN_BRUT_ANNUAL}
            max={MAX_BRUT_ANNUAL}
            step={STEP_BRUT_ANNUAL}
            value={brutAnnual}
            onChange={(e) => handleBrutChange(Number(e.target.value))}
          />
          <div className="sal-sim__scale" aria-hidden="true">
            <span>
              {mode === 'brut-annual'
                ? '18\u202F000\u202F€ brut/an'
                : `${formatNumberThin(minNetMonthly)}\u202F€ net/mois`}
            </span>
            <span>
              {mode === 'brut-annual'
                ? '120\u202F000\u202F€ brut/an'
                : `${formatNumberThin(maxNetMonthly)}\u202F€ net/mois`}
            </span>
          </div>
        </div>
      </div>

      <div
        className={`sal-sim__results ${topSaferJob ? '' : 'sal-sim__results--single'}`}
      >
        {/* Salaire exposé */}
        <div className={`sal-sim__card sal-sim__card--${tone}`}>
          <span className="sal-sim__card-label">
            {`Salaire exposé à l’IA (${activePct}\u202F%)`}
          </span>
          <div className="sal-sim__figure-row">
            <span
              key={`brut-${exposedBrutAnnual}-${activePct}`}
              className={`sal-sim__figure sal-sim__figure--${tone}`}
            >
              {`${formatNumberThin(exposedBrutAnnual)}\u202F€\u202F/\u202Fan brut`}
            </span>
          </div>
          <span className="sal-sim__subfigure">
            {`Soit ${formatNumberThin(exposedNetMonthly)}\u202F€\u202F/\u202Fmois net sur vos tâches exposées (${horizon === 'short' ? '2026–2028' : '2030–2035'}).`}
          </span>
        </div>

        {/* Pivot vers le meilleur métier plus sûr */}
        {topSaferJob && (
          <div className="sal-sim__card sal-sim__card--pivot">
            <span className="sal-sim__card-label">
              Si vous pivotez vers{' '}
              <button
                type="button"
                className="sal-sim__card-title-btn"
                onClick={() => onSelectJob(topSaferJob)}
              >
                {topSaferJob.title}
              </button>
            </span>

            <div className="sal-sim__figure-row">
              <span
                key={`diff-${netMonthlyDiff}-${topSaferJob.id}`}
                className={`sal-sim__figure ${
                  netMonthlyDiff >= 0
                    ? 'sal-sim__figure--safe'
                    : 'sal-sim__figure--neutral'
                }`}
              >
                {formatSignedEuroMonthly(netMonthlyDiff)}
              </span>
            </div>

            <div className="sal-sim__badges">
              <span
                className={`sal-sim__badge ${
                  riskReductionPts < 0
                    ? 'sal-sim__badge--safe'
                    : riskReductionPts > 0
                      ? 'sal-sim__badge--risk'
                      : 'sal-sim__badge--neutral'
                }`}
              >
                {riskReductionPts === 0
                  ? 'Risque IA équivalent'
                  : `${riskReductionPts > 0 ? '+' : ''}${riskReductionPts}\u202F${Math.abs(riskReductionPts) > 1 ? 'pts' : 'pt'} de risque IA`}
              </span>
            </div>

            <button
              type="button"
              className="sal-sim__duel-btn"
              onClick={() => onCompareWithSafer(topSaferJob)}
            >
              Comparer en duel →
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
