import { lazy, Suspense, useEffect, useId, useMemo, useRef, useState } from 'react';
import { POPULAR_JOB_IDS, searchJobs } from '../data';
import { getAffiliateOffersForJob } from '../data/affiliates';
import type { JobEntry } from '../types/job';
import { BrandLogo } from './BrandLogo';
import { SalarySimulator } from './SalarySimulator';
import { trackEvent } from '../utils/analytics';

const VoxelWorker3D = lazy(() =>
  import('./VoxelWorker3D').then((m) => ({ default: m.VoxelWorker3D }))
);
const ShareCardModal = lazy(() =>
  import('./ShareCardModal').then((m) => ({ default: m.ShareCardModal }))
);
const CompareJobsModal = lazy(() =>
  import('./CompareJobsModal').then((m) => ({ default: m.CompareJobsModal }))
);
const FranceBmoMap = lazy(() =>
  import('./FranceBmoMap').then((m) => ({ default: m.FranceBmoMap }))
);

export interface JobResultViewProps {
  job: JobEntry;
  allJobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
  onBackHome: () => void;
  onOpenFullReport: (job: JobEntry) => void;
  onOpenRisk: () => void;
  onOpenSafe: () => void;
  onOpen2027: () => void;
  initialCompareJob?: JobEntry | null;
  onClearInitialCompare?: () => void;
  onOpenQuiz: () => void;
  onOpenGame: () => void;
  onOpenOrientation: () => void;
  onOpenReconversion: (job?: JobEntry | null) => void;
}

const formatEuro = (value: number) =>
  `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F')}\u00A0€`;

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

export function JobResultView({
  job,
  allJobs,
  onSelectJob,
  onBackHome,
  onOpenFullReport,
  onOpenRisk,
  onOpenSafe,
  onOpen2027,
  initialCompareJob = null,
  onClearInitialCompare,
  onOpenQuiz,
  onOpenGame,
  onOpenOrientation,
  onOpenReconversion,
}: JobResultViewProps) {
  const hasInitialCompare = Boolean(initialCompareJob && initialCompareJob.id !== job.id);
  const [horizon, setHorizon] = useState<'short' | 'long'>('short');
  const [query, setQuery] = useState(job.title);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [shareOpen, setShareOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(hasInitialCompare);
  const [comparePreset, setComparePreset] = useState<JobEntry | null>(
    hasInitialCompare ? initialCompareJob : null
  );
  const [replayKey, setReplayKey] = useState(0);
  const searchBoxRef = useRef<HTMLDivElement>(null);
  const stickerInputRef = useRef<HTMLInputElement>(null);
  const listboxId = useId();

  useEffect(() => {
    if (initialCompareJob && initialCompareJob.id !== job.id) {
      setComparePreset(initialCompareJob);
      setCompareOpen(true);
    }
  }, [initialCompareJob, job.id]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
        setActiveIndex(-1);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  const suggestions = useMemo(() => {
    if (!isDropdownOpen) return [];
    return searchJobs(query, 6);
  }, [query, isDropdownOpen]);

  const popularJobs = useMemo(() => {
    return POPULAR_JOB_IDS.map((id) => allJobs.find((j) => j.id === id)).filter(
      (j): j is JobEntry => Boolean(j)
    );
  }, [allJobs]);

  const activePct = horizon === 'short' ? job.aiImpactShortTerm : job.aiImpactLongTerm;
  const exposedSalaryBrut = Math.round((job.salaryBrutAnnual * activePct) / 100);
  const netMonthly = Math.round(job.salaryNetAnnual / 12);
  const affiliateOffers = useMemo(() => getAffiliateOffersForJob(job), [job]);

  const lookupIndex = useMemo(() => {
    const exact = new Map<string, JobEntry[]>();
    const entries: Array<{ job: JobEntry; normTitle: string; normAliases: string[] }> = [];

    const pushExact = (key: string, candidate: JobEntry) => {
      if (!key) return;
      const list = exact.get(key);
      if (list) {
        list.push(candidate);
      } else {
        exact.set(key, [candidate]);
      }
    };

    for (const candidate of allJobs) {
      const normTitle = normalize(candidate.title);
      const normId = normalize(candidate.id);
      const normAliases = candidate.aliases.map(normalize).filter(Boolean);
      pushExact(normTitle, candidate);
      if (normId !== normTitle) pushExact(normId, candidate);
      for (const alias of normAliases) {
        pushExact(alias, candidate);
      }
      entries.push({ job: candidate, normTitle, normAliases });
    }

    return { exact, entries };
  }, [allJobs]);

  // Pick 3 safer & well-paid jobs (strictly lower AI exposure, preferring higher salary)
  const saferJobs = useMemo(() => {
    const picked: JobEntry[] = [];
    const seen = new Set<string>([job.id]);

    const addUnique = (candidates: JobEntry[]) => {
      for (const c of candidates) {
        if (picked.length >= 3) break;
        if (!seen.has(c.id)) {
          picked.push(c);
          seen.add(c.id);
        }
      }
    };

    const matchedTransitions: JobEntry[] = [];
    for (const label of job.saferTransitions) {
      const targetNorm = normalize(label);
      const exactMatches = lookupIndex.exact.get(targetNorm);
      let match = exactMatches?.find((c) => !seen.has(c.id));
      if (!match) {
        match = lookupIndex.entries.find(
          (entry) =>
            !seen.has(entry.job.id) &&
            (entry.normTitle.includes(targetNorm) || targetNorm.includes(entry.normTitle))
        )?.job;
      }
      if (match && match.aiImpactShortTerm < job.aiImpactShortTerm) {
        matchedTransitions.push(match);
      }
    }

    // Prioritize transitions that are both safer AND better paid
    addUnique(
      matchedTransitions
        .filter((c) => c.salaryBrutAnnual >= job.salaryBrutAnnual)
        .sort((a, b) => b.salaryBrutAnnual - a.salaryBrutAnnual)
    );
    // Then remaining strictly safer transitions
    addUnique(
      matchedTransitions
        .filter((c) => c.salaryBrutAnnual < job.salaryBrutAnnual)
        .sort((a, b) => b.salaryBrutAnnual - a.salaryBrutAnnual)
    );

    // Fallback: same sector, safer & better paid first
    if (picked.length < 3) {
      const sameSector = allJobs.filter(
        (c) =>
          !seen.has(c.id) &&
          c.sector === job.sector &&
          c.aiImpactShortTerm < job.aiImpactShortTerm
      );
      addUnique(
        sameSector
          .filter((c) => c.salaryBrutAnnual >= job.salaryBrutAnnual)
          .sort((a, b) => b.salaryBrutAnnual - a.salaryBrutAnnual)
      );
      addUnique(sameSector.sort((a, b) => b.salaryBrutAnnual - a.salaryBrutAnnual));
    }

    // Global fallback: safer & better paid jobs
    if (picked.length < 3) {
      const globalSafeBetterPaid = allJobs
        .filter(
          (c) =>
            !seen.has(c.id) &&
            c.aiImpactShortTerm < job.aiImpactShortTerm &&
            c.salaryBrutAnnual >= job.salaryBrutAnnual
        )
        .sort(
          (a, b) =>
            a.aiImpactShortTerm - b.aiImpactShortTerm ||
            b.salaryBrutAnnual - a.salaryBrutAnnual
        );
      addUnique(globalSafeBetterPaid);
    }

    if (picked.length < 3) {
      const globalSafe = allJobs
        .filter((c) => !seen.has(c.id) && c.aiImpactShortTerm <= 20)
        .sort((a, b) => b.salaryBrutAnnual - a.salaryBrutAnnual);
      addUnique(globalSafe);
    }

    return picked.slice(0, 3);
  }, [job, allJobs, lookupIndex]);

  const handleJumpToSwitcher = () => {
    searchBoxRef.current?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    window.setTimeout(() => {
      stickerInputRef.current?.focus();
      stickerInputRef.current?.select();
    }, 280);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsDropdownOpen(true);
      setActiveIndex(0);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev + 1) % suggestions.length);
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (suggestions.length > 0) {
        setActiveIndex((prev) => (prev <= 0 ? suggestions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestions.length > 0) {
        const picked = activeIndex >= 0 ? suggestions[activeIndex] : suggestions[0];
        onSelectJob(picked);
        setIsDropdownOpen(false);
        setActiveIndex(-1);
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setActiveIndex(-1);
      setQuery(job.title);
    }
  };

  const showSuggestions = isDropdownOpen && suggestions.length > 0;

  return (
    <section className="obs-result-view" aria-label={`Résultat pour ${job.title}`}>
      {/* Top nav bar */}
      <header className="obs-result-nav">
        <button
          type="button"
          className="obs-result-nav__home"
          onClick={onBackHome}
          aria-label="Retour à l'accueil DemainMonMétier"
        >
          <BrandLogo size={24} className="obs-result-nav__logo" />
          <span>← Accueil</span>
        </button>

        <nav className="obs-result-nav__links" aria-label="Navigation principale">
          <button type="button" className="obs-result-nav__link" onClick={onOpenRisk}>
            Exposés
          </button>
          <button type="button" className="obs-result-nav__link" onClick={onOpenSafe}>
            Sûrs
          </button>
          <button type="button" className="obs-result-nav__link" onClick={onOpenOrientation}>
            Parcoursup
          </button>
          <button type="button" className="obs-result-nav__link" onClick={onOpenGame}>
            Jeu IA
          </button>
          <button
            type="button"
            className="obs-result-nav__link"
            onClick={() => onOpenReconversion(job)}
          >
            Plan B
          </button>
          <button type="button" className="obs-result-nav__quiz" onClick={onOpenQuiz}>
            Quiz 30s
          </button>
          <button type="button" className="obs-result-nav__cta" onClick={onOpen2027}>
            2027
          </button>
        </nav>
      </header>

      <div className="obs-result-layout">
        {/* Left Column */}
        <aside className="obs-result-sidebar">
          <button type="button" className="obs-result-brand" onClick={onBackHome}>
            L&apos;IA va-t-elle
            <br />
            prendre mon
            <br />
            métier ?
          </button>

          {/* Interactive royal-blue tilted sticker */}
          <div className="obs-result-sticker-wrap" ref={searchBoxRef}>
            <div className="obs-result-sticker">
              <div className="obs-result-sticker__top">
                <span className="obs-result-sticker__hello">BONJOUR</span>
                <span className="obs-result-sticker__sub">mon métier est</span>
              </div>
              <div className="obs-result-sticker__input-box">
                <input
                  ref={stickerInputRef}
                  type="text"
                  className="obs-result-sticker__input"
                  value={query}
                  role="combobox"
                  aria-expanded={showSuggestions}
                  aria-controls={listboxId}
                  aria-autocomplete="list"
                  aria-activedescendant={
                    showSuggestions && activeIndex >= 0
                      ? `${listboxId}-opt-${activeIndex}`
                      : undefined
                  }
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setIsDropdownOpen(true);
                    setActiveIndex(-1);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Chercher un métier..."
                  aria-label="Changer de métier"
                  title={job.title}
                  autoComplete="off"
                />
              </div>
            </div>

            {showSuggestions && (
              <ul
                id={listboxId}
                className="obs-result-dropdown"
                role="listbox"
                aria-label="Suggestions de métiers"
              >
                {suggestions.map((s, idx) => (
                  <li
                    key={s.id}
                    id={`${listboxId}-opt-${idx}`}
                    role="option"
                    aria-selected={idx === activeIndex}
                    className={`obs-result-dropdown__item ${
                      idx === activeIndex ? 'obs-result-dropdown__item--active' : ''
                    }`}
                    onMouseEnter={() => setActiveIndex(idx)}
                    onMouseDown={(e) => {
                      e.preventDefault();
                      onSelectJob(s);
                      setIsDropdownOpen(false);
                      setActiveIndex(-1);
                    }}
                  >
                    <span className="obs-result-dropdown__title">{s.title}</span>
                    <span className="obs-result-dropdown__meta">
                      {formatEuro(s.salaryBrutAnnual)} brut · {s.aiImpactShortTerm}{'\u202F'}%
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          {/* Popular underlined links */}
          <nav className="obs-result-popular" aria-label="Métiers populaires">
            {popularJobs.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`obs-result-popular__link ${
                  p.id === job.id ? 'obs-result-popular__link--active' : ''
                }`}
                onClick={() => onSelectJob(p)}
              >
                {p.title.split(' / ')[0]}
              </button>
            ))}
          </nav>

          {/* Stacked action pills */}
          <div className="obs-result-actions">
            <button
              type="button"
              className="obs-result-btn obs-result-btn--dark"
              onClick={() => onOpenFullReport(job)}
            >
              Voir le rapport complet
            </button>
            <button
              type="button"
              className="obs-result-btn obs-result-btn--outline"
              onClick={() => setShareOpen(true)}
            >
              Partager mon résultat
            </button>
            <button
              type="button"
              className="obs-result-btn obs-result-btn--outline"
              onClick={() => setCompareOpen(true)}
            >
              Comparer avec un autre métier
            </button>
            <button
              type="button"
              className="obs-result-btn obs-result-btn--planb"
              onClick={() => onOpenReconversion(job)}
            >
              <span aria-hidden="true">🧭</span> Trouver mon Plan B
            </button>
            <button
              type="button"
              className="obs-result-btn obs-result-btn--quiz"
              onClick={onOpenQuiz}
            >
              <span aria-hidden="true">⚡</span> Faire le Quiz 30s (score perso)
            </button>
          </div>

          {/* Bottom-left official sources note */}
          <p className="obs-result-sources-note">
            Sources officielles : France Travail ROME 4.0 (v463), INSEE BTS 2025/2024, BMO 2026
            &amp; OIT/ILO WP140 (2025).
          </p>
          <a
            href="https://ko-fi.com/demainmonmetier"
            target="_blank"
            rel="noopener noreferrer"
            className="obs-kofi-inline"
            onClick={() => trackEvent('kofi_banner_clicked', { source: 'job_sidebar' })}
          >
            Projet gratuit · Offrir un café ☕
          </a>
        </aside>

        {/* Right Column — Main Visual Stage */}
        <main className="obs-result-stage">
          {/* Compact active-job header chip for Tablet & Mobile (<= 1080px) */}
          <div className="obs-result-mobile-jobbar">
            <div className="obs-result-mobile-jobbar__info">
              <span className="obs-result-mobile-jobbar__rome">ROME {job.romeCode}</span>
              <span className="obs-result-mobile-jobbar__title">{job.title}</span>
            </div>
            <button
              type="button"
              className="obs-result-mobile-jobbar__switch"
              onClick={handleJumpToSwitcher}
            >
              Changer ↓
            </button>
          </div>

          <div className="obs-result-horizon-bar">
            <div className="obs-segmented" role="group" aria-label="Horizon d'exposition IA">
              <button
                type="button"
                className={`obs-segmented__btn ${
                  horizon === 'short' ? 'obs-segmented__btn--active' : ''
                }`}
                aria-pressed={horizon === 'short'}
                onClick={() => setHorizon('short')}
              >
                Court terme (2026–2028)
              </button>
              <button
                type="button"
                className={`obs-segmented__btn ${
                  horizon === 'long' ? 'obs-segmented__btn--active' : ''
                }`}
                aria-pressed={horizon === 'long'}
                onClick={() => setHorizon('long')}
              >
                Futur (2030–2035)
              </button>
            </div>
          </div>

          {/* Big Centerpiece: Unified Three.js 3D MagicaVoxel Worker + Disintegration into Giant 3D % */}
          <div className="obs-result-hero-scene">
            <Suspense fallback={<div className="obs-voxel-skeleton" aria-hidden="true" />}>
              <VoxelWorker3D pct={activePct} job={job} replayKey={replayKey} />
            </Suspense>
            <button
              type="button"
              className="obs-replay-btn"
              onClick={() => setReplayKey((k) => k + 1)}
              aria-label="Rejouer l'animation 3D"
              title="Rejouer l'animation"
            >
              ↻ Rejouer
            </button>
            <span className="obs-sr-only">{activePct} %</span>
          </div>

          {/* Verdict Line */}
          <div className="obs-result-verdict" key={`${job.id}-${horizon}`}>
            {job.title.length >= 50 && (
              <p className="obs-result-verdict__long-title">{job.title}</p>
            )}
            <h1 className="obs-result-verdict__title">
              <span className="sr-only">
                {job.title} : {activePct} %{' '}
              </span>
              {horizon === 'short'
                ? "de ce métier est déjà exposé à l'IA"
                : "de ce métier sera exposé à l'IA d'ici 2035"}
            </h1>
            <p className="obs-result-verdict__sub">
              Soit <strong>{formatEuro(exposedSalaryBrut)} brut / an</strong> de tâches exposées
              sur un salaire moyen de <strong>{formatEuro(job.salaryBrutAnnual)} brut / an</strong>{' '}
              (<strong>{formatEuro(job.salaryNetAnnual)} net / an</strong> ·{' '}
              <strong>≈ {formatEuro(netMonthly)} net / mois</strong>).
            </p>
            <p className="obs-verdict-explainer">
              <strong>{activePct}{'\u202F'}%</strong> = part des tâches exposées à l&apos;IA (pas
              une probabilité de disparition du métier) · <strong>2026–2028</strong> : IA
              générative · <strong>2030–2035</strong> : agents &amp; robotique.
            </p>
            <div
              className="obs-traceability-strip"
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
          </div>

          {/* Compact 4-button action bar for Tablet & Mobile (<= 1080px) */}
          <div className="obs-result-mobile-actions" role="group" aria-label="Actions rapides">
            <button
              type="button"
              className="obs-result-mobile-actions__btn obs-result-mobile-actions__btn--dark"
              onClick={() => onOpenFullReport(job)}
            >
              Rapport
            </button>
            <button
              type="button"
              className="obs-result-mobile-actions__btn obs-result-mobile-actions__btn--planb"
              onClick={() => onOpenReconversion(job)}
            >
              Trouver mon Plan B
            </button>
            <button
              type="button"
              className="obs-result-mobile-actions__btn"
              onClick={() => setShareOpen(true)}
            >
              Partager
            </button>
            <button
              type="button"
              className="obs-result-mobile-actions__btn"
              onClick={() => setCompareOpen(true)}
            >
              Comparer
            </button>
          </div>

          {/* 3-column Breakdown */}
          <div className="obs-result-columns" key={job.id}>
            <div className="obs-result-col">
              <h2 className="obs-result-col__title">Ce que l&apos;IA fait déjà</h2>
              <ul className="obs-result-col__list obs-result-col__list--strike">
                {job.tasksAtRisk.slice(0, 3).map((task) => (
                  <li key={task}>{task}</li>
                ))}
              </ul>
            </div>

            <div className="obs-result-col">
              <h2 className="obs-result-col__title">Ce qui reste humain</h2>
              <ul className="obs-result-col__list">
                {job.humanStrengths.slice(0, 3).map((strength) => (
                  <li key={strength}>{strength}</li>
                ))}
              </ul>
            </div>

            <div className="obs-result-col">
              <h2 className="obs-result-col__title">Plus sûrs, et mieux payés</h2>
              <ul className="obs-result-safer-list">
                {saferJobs.map((safer) => (
                  <li key={safer.id}>
                    <button
                      type="button"
                      className="obs-result-safer-row"
                      onClick={() => onSelectJob(safer)}
                    >
                      <span className="obs-result-safer-row__title">{safer.title}</span>
                      <span className="obs-result-safer-row__stat">
                        {horizon === 'short' ? safer.aiImpactShortTerm : safer.aiImpactLongTerm}
                        {'\u202F'}%, {formatEuro(safer.salaryBrutAnnual)} brut
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <SalarySimulator
            job={job}
            horizon={horizon}
            topSaferJob={saferJobs[0] ?? null}
            onCompareWithSafer={(safer) => {
              setComparePreset(safer);
              setCompareOpen(true);
            }}
            onSelectJob={onSelectJob}
          />

          <Suspense fallback={null}>
            <FranceBmoMap job={job} />
          </Suspense>

          {/* Discreet Partner / CPF Affiliate Strip */}
          <section
            className="obs-affiliate-strip"
            key={`aff-${job.id}`}
            aria-label="Formations et reconversion"
          >
            <div className="obs-affiliate-strip__header">
              <span className="obs-affiliate-strip__label">Passer à l&apos;action</span>
              <span className="obs-affiliate-strip__disclosure">Liens partenaires</span>
            </div>
            <div className="obs-affiliate-grid">
              {affiliateOffers.map((offer) => (
                <a
                  key={offer.id}
                  href={offer.url}
                  target="_blank"
                  rel={getOfferRel(offer.url)}
                  className={`obs-affiliate-card ${offer.featured ? 'obs-affiliate-card--featured' : ''}`}
                  onClick={() =>
                    trackEvent(
                      offer.id.includes('guide') ? 'guide_cta_clicked' : 'affiliate_clicked',
                      { offerId: offer.id, jobId: job.id }
                    )
                  }
                >
                  <span className="obs-affiliate-card__badge">{offer.badge}</span>
                  <span className="obs-affiliate-card__title">{offer.title}</span>
                  <span className="obs-affiliate-card__desc">{offer.description}</span>
                  {offer.highlights && offer.highlights.length > 0 && (
                    <ul className="obs-affiliate-card__highlights">
                      {offer.highlights.map((item) => (
                        <li key={item}>{item}</li>
                      ))}
                    </ul>
                  )}
                  <span className="obs-affiliate-card__cta">
                    {offer.ctaLabel} <span aria-hidden="true">→</span>
                  </span>
                </a>
              ))}
            </div>
          </section>
        </main>
      </div>

      {shareOpen && (
        <Suspense fallback={null}>
          <ShareCardModal
            job={job}
            initialHorizon={horizon}
            isOpen={shareOpen}
            onClose={() => setShareOpen(false)}
          />
        </Suspense>
      )}

      {compareOpen && (
        <Suspense fallback={null}>
          <CompareJobsModal
            baseJob={job}
            allJobs={allJobs}
            isOpen={compareOpen}
            onClose={() => {
              setCompareOpen(false);
              setComparePreset(null);
              onClearInitialCompare?.();
            }}
            onSelectJob={onSelectJob}
            initialCompareJob={comparePreset}
          />
        </Suspense>
      )}
    </section>
  );
}
