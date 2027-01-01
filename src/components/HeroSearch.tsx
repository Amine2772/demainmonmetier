import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react';
import type { JobEntry } from '../types/job';
import { POPULAR_JOB_IDS, searchJobs } from '../data';
import { FEATURED_DUELS } from '../data/duels';
import { trackEvent } from '../utils/analytics';

interface HeroSearchProps {
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
  onOpenQuiz: () => void;
  onOpenDuel: (jobA: JobEntry, jobB: JobEntry) => void;
  onOpenGame: () => void;
  onOpenOrientation: () => void;
  onOpenReconversion: () => void;
}

function formatEuroCompact(value: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(value))} €`;
}

function riskTone(score: number): 'is-high' | 'is-med' | 'is-low' {
  if (score >= 55) return 'is-high';
  if (score >= 28) return 'is-med';
  return 'is-low';
}

export function HeroSearch({
  jobs,
  onSelectJob,
  onOpenQuiz,
  onOpenDuel,
  onOpenGame,
  onOpenOrientation,
  onOpenReconversion,
}: HeroSearchProps) {
  const [query, setQuery] = useState('');
  const [isOpen, setIsOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [isCompactPlaceholder, setIsCompactPlaceholder] = useState(() =>
    typeof window !== 'undefined' ? window.matchMedia('(max-width: 420px)').matches : false
  );
  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const listboxId = useId();

  useEffect(() => {
    if (typeof window === 'undefined') return;
    const mq = window.matchMedia('(max-width: 420px)');
    const update = (e: MediaQueryListEvent) => setIsCompactPlaceholder(e.matches);
    setIsCompactPlaceholder(mq.matches);
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  const results = useMemo(() => {
    const trimmed = query.trim();
    if (!trimmed) return [];
    return searchJobs(trimmed, 7);
  }, [query]);

  const jobsById = useMemo(() => new Map(jobs.map((j) => [j.id, j])), [jobs]);

  const popularJobs = useMemo(() => {
    return POPULAR_JOB_IDS.map((id) => jobsById.get(id)).filter((j): j is JobEntry => Boolean(j));
  }, [jobsById]);

  const featuredDuels = useMemo(() => {
    return FEATURED_DUELS.map((duel) => {
      const jobA = jobsById.get(duel.jobAId);
      const jobB = jobsById.get(duel.jobBId);
      if (!jobA || !jobB) return null;
      return { duel, jobA, jobB };
    }).filter((entry): entry is NonNullable<typeof entry> => entry !== null);
  }, [jobsById]);

  const firstRow = popularJobs.slice(0, 5);
  const secondRow = popularJobs.slice(5);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const selectJob = (job: JobEntry) => {
    trackEvent('job_searched', { jobId: job.id, queryLength: query.trim().length });
    setQuery(job.title);
    setIsOpen(false);
    setActiveIndex(-1);
    onSelectJob(job);
  };

  const handleAnalyzeSubmit = () => {
    if (activeIndex >= 0 && results[activeIndex]) {
      selectJob(results[activeIndex]);
      return;
    }
    if (results.length > 0) {
      selectJob(results[0]);
      return;
    }
    if (query.trim().length > 0) {
      setIsOpen(true);
    } else {
      inputRef.current?.focus();
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault();
      if (!isOpen && query.trim()) {
        setIsOpen(true);
        setActiveIndex(0);
        return;
      }
      if (results.length > 0) {
        setActiveIndex((prev) => (prev + 1) % results.length);
      }
    } else if (event.key === 'ArrowUp') {
      event.preventDefault();
      if (results.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? results.length - 1 : prev - 1));
      }
    } else if (event.key === 'Enter') {
      event.preventDefault();
      handleAnalyzeSubmit();
    } else if (event.key === 'Escape') {
      setIsOpen(false);
      setActiveIndex(-1);
    }
  };

  const showDropdown = isOpen && query.trim().length > 0;

  return (
    <main className="hero-main" id="top">
      <h1 className="hero-title">L&apos;IA va-t-elle prendre mon métier{'\u00A0'}?</h1>
      <p className="hero-subtitle">
        <span>Déjà 60 % des tâches de certains métiers exposées à l&apos;IA générative.</span>
        <span>Et le vôtre en 2027 et 2035{'\u00A0'}?</span>
      </p>

      <div className="sticker-anchor" ref={containerRef}>
        <form
          className="sticker-card"
          onSubmit={(e) => {
            e.preventDefault();
            handleAnalyzeSubmit();
          }}
          role="search"
          aria-label="Rechercher un métier en France"
        >
          <div className="sticker-header">
            <span className="sticker-hello">BONJOUR</span>
            <span className="sticker-sub">mon métier est</span>
          </div>

          <div className="sticker-input-box">
            <label htmlFor="hero-job-search" className="sr-only">
              Saisissez votre métier
            </label>
            <input
              ref={inputRef}
              id="hero-job-search"
              type="text"
              className="sticker-input"
              placeholder={isCompactPlaceholder ? 'Rechercher un métier…' : 'Ex : Développeur, Infirmier…'}
              value={query}
              autoComplete="off"
              spellCheck={false}
              role="combobox"
              aria-expanded={showDropdown}
              aria-controls={listboxId}
              aria-autocomplete="list"
              aria-activedescendant={
                showDropdown && activeIndex >= 0 ? `${listboxId}-opt-${activeIndex}` : undefined
              }
              onChange={(e) => {
                setQuery(e.target.value);
                setIsOpen(true);
                setActiveIndex(-1);
              }}
              onFocus={() => {
                if (query.trim().length > 0) setIsOpen(true);
              }}
              onKeyDown={handleKeyDown}
            />
            <button type="submit" className="sticker-submit">
              Analyser
            </button>
          </div>
        </form>

        {showDropdown && (
          <ul id={listboxId} role="listbox" className="autocomplete-dropdown" aria-label="Suggestions de métiers">
            {results.length === 0 ? (
              <li className="autocomplete-empty">
                Aucun métier trouvé pour « {query.trim()} ». Essayez : développeur, infirmier, plombier, comptable…
              </li>
            ) : (
              results.map((job, idx) => (
                <li
                  key={job.id}
                  id={`${listboxId}-opt-${idx}`}
                  role="option"
                  aria-selected={idx === activeIndex}
                  className={`autocomplete-item ${idx === activeIndex ? 'is-active' : ''}`}
                  onMouseEnter={() => setActiveIndex(idx)}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    selectJob(job);
                  }}
                >
                  <div className="autocomplete-item-main">
                    <div className="autocomplete-item-title">{job.title}</div>
                    <div className="autocomplete-item-meta">
                      {job.pcsCategory} · Code ROME {job.romeCode}
                    </div>
                  </div>
                  <div className="autocomplete-item-stats">
                    <span className="autocomplete-salary">{formatEuroCompact(job.salaryBrutAnnual)} brut/an</span>
                    <span className={`autocomplete-risk ${riskTone(job.aiImpactShortTerm)}`}>
                      {job.aiImpactShortTerm}{'\u202F'}% IA
                    </span>
                  </div>
                </li>
              ))
            )}
          </ul>
        )}
      </div>

      <button type="button" className="hero-quiz-cta" onClick={onOpenQuiz}>
        <span aria-hidden="true">⚡</span>
        <span>Pas sûr de votre score ? Faire le Quiz IA 30 secondes</span>
        <span className="hero-quiz-cta__arrow" aria-hidden="true">→</span>
      </button>

      <section className="hero-tools-section" aria-label="Outils interactifs DemainMonMétier">
        <div className="hero-tools-grid">
          <button type="button" className="hero-tool-card" onClick={onOpenGame}>
            <span className="hero-tool-card__icon" aria-hidden="true">🎮</span>
            <span className="hero-tool-card__body">
              <span className="hero-tool-card__title">Plus ou Moins (IA &amp; Salaires)</span>
              <span className="hero-tool-card__desc">« 10 manches, score &amp; Story »</span>
            </span>
          </button>
          <button type="button" className="hero-tool-card" onClick={onOpenOrientation}>
            <span className="hero-tool-card__icon" aria-hidden="true">🎓</span>
            <span className="hero-tool-card__body">
              <span className="hero-tool-card__title">Parcoursup / Orientation 2027</span>
              <span className="hero-tool-card__desc">« Top filières par diplôme »</span>
            </span>
          </button>
          <button type="button" className="hero-tool-card" onClick={onOpenReconversion}>
            <span className="hero-tool-card__icon" aria-hidden="true">🧭</span>
            <span className="hero-tool-card__body">
              <span className="hero-tool-card__title">Simulateur Plan B</span>
              <span className="hero-tool-card__desc">« Reconversion &lt; 25{'\u00A0'}% IA »</span>
            </span>
          </button>
        </div>
      </section>

      {popularJobs.length > 0 && (
        <section className="popular-section" aria-label="Métiers les plus recherchés">
          <div className="popular-label">Métiers les plus recherchés</div>
          <div className="popular-rows">
            <div className="popular-row">
              {firstRow.map((job, idx) => (
                <button
                  key={job.id}
                  type="button"
                  className="popular-pill"
                  style={{ animationDelay: `${0.4 + idx * 0.045}s` }}
                  onClick={() => onSelectJob(job)}
                >
                  {job.title.split(' / ')[0]}
                </button>
              ))}
            </div>
            {secondRow.length > 0 && (
              <div className="popular-row">
                {secondRow.map((job, idx) => (
                  <button
                    key={job.id}
                    type="button"
                    className="popular-pill"
                    style={{ animationDelay: `${0.62 + idx * 0.045}s` }}
                    onClick={() => onSelectJob(job)}
                  >
                    {job.title.split(' / ')[0]}
                  </button>
                ))}
              </div>
            )}
          </div>
        </section>
      )}

      {featuredDuels.length > 0 && (
        <section className="hero-duels-section" aria-label="Duels populaires">
          <div className="hero-duels-label">Duels populaires</div>
          <div className="hero-duels-grid">
            {featuredDuels.map(({ duel, jobA, jobB }) => (
              <button
                key={duel.id}
                type="button"
                className="hero-duel-chip"
                onClick={() => onOpenDuel(jobA, jobB)}
              >
                <span className="hero-duel-chip__tag">{duel.tag}</span>
                <span className="hero-duel-chip__match">
                  <span>
                    {duel.labelA}{' '}
                    <strong className={`hero-duel-chip__pct ${riskTone(jobA.aiImpactShortTerm)}`}>
                      ({jobA.aiImpactShortTerm}{'\u202F'}%)
                    </strong>
                  </span>
                  <span className="hero-duel-chip__vs" aria-hidden="true">vs</span>
                  <span>
                    {duel.labelB}{' '}
                    <strong className={`hero-duel-chip__pct ${riskTone(jobB.aiImpactShortTerm)}`}>
                      ({jobB.aiImpactShortTerm}{'\u202F'}%)
                    </strong>
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}
    </main>
  );
}
