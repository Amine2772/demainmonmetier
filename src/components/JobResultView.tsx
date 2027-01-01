import { lazy, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { POPULAR_JOB_IDS, searchJobs } from '../data';
import { getAffiliateOffersForJob } from '../data/affiliates';
import type { JobEntry } from '../types/job';
import { ShareCardModal } from './ShareCardModal';
import { CompareJobsModal } from './CompareJobsModal';
import { SalarySimulator } from './SalarySimulator';
import { trackEvent } from '../utils/analytics';
import '../styles/share-card.css';
import '../styles/compare-modal.css';

const VoxelWorker3D = lazy(() =>
  import('./VoxelWorker3D').then((m) => ({ default: m.VoxelWorker3D }))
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
}

const formatEuro = (value: number) =>
  `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F')} €`;

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[-–—]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

function hashSeed(n: number): number {
  const x = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return x - Math.floor(x);
}

/* 5x7 crisp pixel bitmap font for giant 3D voxel percentage */
const PIXEL_DIGITS: Record<string, string[]> = {
  '0': ['01110', '10001', '10011', '10101', '11001', '10001', '01110'],
  '1': ['00100', '01100', '00100', '00100', '00100', '00100', '01110'],
  '2': ['01110', '10001', '00001', '00110', '01000', '10000', '11111'],
  '3': ['11110', '00001', '00001', '01110', '00001', '00001', '11110'],
  '4': ['00010', '00110', '01010', '10010', '11111', '00010', '00010'],
  '5': ['11111', '10000', '11110', '00001', '00001', '10001', '01110'],
  '6': ['01110', '10000', '11110', '10001', '10001', '10001', '01110'],
  '7': ['11111', '00001', '00010', '00100', '01000', '01000', '01000'],
  '8': ['01110', '10001', '10001', '01110', '10001', '10001', '01110'],
  '9': ['01110', '10001', '10001', '01111', '00001', '00010', '11100'],
  '%': ['11001', '11010', '00100', '00100', '01011', '10011', '00000'],
};

function VoxelPercentCanvas({ value }: { value: number }) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const W = 400;
    const H = 225;
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = '100%';
    canvas.style.maxWidth = `${W}px`;
    canvas.style.height = 'auto';

    const reduced = prefersReducedMotion();
    let rafId = 0;
    const startTime = performance.now();

    const render = (now: number) => {
      const progress = reduced ? 1 : Math.min(1, (now - startTime) / 560);
      const eased = 1 - Math.pow(1 - progress, 3);
      const current = Math.round(value * eased);
      const text = `${current}%`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, W, H);

      const cell = text.length >= 4 ? 17 : 21;
      const depth = Math.round(cell * 0.42);
      const charGap = cell * 0.7;
      const totalWidth = text.length * 5 * cell + (text.length - 1) * charGap;
      const startX = (W - totalWidth) / 2;
      const startY = 24;

      // Ground cast shadow
      ctx.save();
      ctx.fillStyle = 'rgba(24, 24, 27, 0.1)';
      ctx.beginPath();
      ctx.moveTo(startX + 12, startY + 7 * cell + 8);
      ctx.lineTo(startX + totalWidth + 24, startY + 7 * cell + 8);
      ctx.lineTo(startX + totalWidth + 52, startY + 7 * cell - 10);
      ctx.lineTo(startX + 36, startY + 7 * cell - 10);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // Render extruded 3D dark voxel blocks
      let cursorX = startX;
      for (const ch of text) {
        const grid = PIXEL_DIGITS[ch] ?? PIXEL_DIGITS['0'];
        for (let r = 0; r < grid.length; r++) {
          for (let c = 0; c < grid[r].length; c++) {
            if (grid[r][c] !== '1') continue;
            const x = cursorX + c * cell;
            const y = startY + r * cell;

            ctx.fillStyle = '#0A0A0D';
            ctx.beginPath();
            ctx.moveTo(x + cell, y);
            ctx.lineTo(x + cell + depth, y - depth * 0.45);
            ctx.lineTo(x + cell + depth, y + cell - depth * 0.45);
            ctx.lineTo(x + cell, y + cell);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#32323A';
            ctx.beginPath();
            ctx.moveTo(x, y);
            ctx.lineTo(x + depth, y - depth * 0.45);
            ctx.lineTo(x + cell + depth, y - depth * 0.45);
            ctx.lineTo(x + cell, y);
            ctx.closePath();
            ctx.fill();

            ctx.fillStyle = '#1D1D22';
            ctx.fillRect(x, y, cell + 0.5, cell + 0.5);

            ctx.fillStyle = 'rgba(255, 255, 255, 0.035)';
            ctx.fillRect(x + 1, y + 1, cell - 2, 2);
          }
        }
        cursorX += 5 * cell + charGap;
      }

      // Scattered debris pixels resting on the floor
      const floorY = startY + 7 * cell + 14;
      for (let i = 0; i < 65; i++) {
        const px = startX + hashSeed(i * 19 + value) * totalWidth;
        const py = floorY + (hashSeed(i * 41 + value) - 0.5) * 14;
        const sz = 2.5 + hashSeed(i * 7 + value) * 2.6;
        ctx.fillStyle = i % 3 === 0 ? '#52525B' : '#27272A';
        ctx.fillRect(px, py, sz, sz);
      }

      if (progress < 1) {
        rafId = requestAnimationFrame(render);
      }
    };

    rafId = requestAnimationFrame(render);
    return () => cancelAnimationFrame(rafId);
  }, [value]);

  return (
    <div className="obs-result-pct-wrap" aria-label={`${value} %`}>
      <canvas ref={canvasRef} className="obs-result-pct-canvas" />
      <span className="obs-sr-only">{value} %</span>
    </div>
  );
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
}: JobResultViewProps) {
  const [horizon, setHorizon] = useState<'short' | 'long'>('short');
  const [query, setQuery] = useState(job.title);
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [shareOpen, setShareOpen] = useState(false);
  const [compareOpen, setCompareOpen] = useState(false);
  const [comparePreset, setComparePreset] = useState<JobEntry | null>(null);
  const searchBoxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    setQuery(job.title);
    setIsDropdownOpen(false);
    setActiveIndex(-1);
    setHorizon('short');
    setShareOpen(false);
    if (initialCompareJob && initialCompareJob.id !== job.id) {
      setComparePreset(initialCompareJob);
      setCompareOpen(true);
    } else {
      setComparePreset(null);
      setCompareOpen(false);
    }
  }, [job.id, job.title, initialCompareJob]);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (searchBoxRef.current && !searchBoxRef.current.contains(e.target as Node)) {
        setIsDropdownOpen(false);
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
  const affiliateOffers = useMemo(() => getAffiliateOffersForJob(job), [job]);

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
      const match =
        allJobs.find(
          (c) =>
            !seen.has(c.id) &&
            (normalize(c.title) === targetNorm || normalize(c.id) === targetNorm)
        ) ??
        allJobs.find(
          (c) =>
            !seen.has(c.id) &&
            (normalize(c.title).includes(targetNorm) ||
              targetNorm.includes(normalize(c.title)) ||
              c.aliases.some((a) => normalize(a) === targetNorm))
        );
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
  }, [job, allJobs]);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!isDropdownOpen && (e.key === 'ArrowDown' || e.key === 'ArrowUp')) {
      setIsDropdownOpen(true);
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setActiveIndex((prev) => (prev + 1) % Math.max(1, suggestions.length));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setActiveIndex((prev) => (prev - 1 + suggestions.length) % Math.max(1, suggestions.length));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (suggestions.length > 0) {
        const picked = activeIndex >= 0 ? suggestions[activeIndex] : suggestions[0];
        onSelectJob(picked);
        setIsDropdownOpen(false);
      }
    } else if (e.key === 'Escape') {
      setIsDropdownOpen(false);
      setQuery(job.title);
    }
  };

  return (
    <section className="obs-result-view" aria-label={`Résultat pour ${job.title}`}>
      {/* Top nav bar */}
      <header className="obs-result-nav">
        <div className="obs-result-nav__links">
          <button type="button" className="obs-result-nav__link" onClick={onOpenRisk}>
            Métiers exposés
          </button>
          <button type="button" className="obs-result-nav__link" onClick={onOpenSafe}>
            Métiers sûrs
          </button>
          <a href="#database-explorer" className="obs-result-nav__link">
            Base complète
          </a>
          <button type="button" className="obs-result-nav__cta" onClick={onOpen2027}>
            Où aller en 2027
          </button>
        </div>
      </header>

      <div className="obs-result-layout">
        {/* Left Column */}
        <aside className="obs-result-sidebar">
          <button type="button" className="obs-result-brand" onClick={onBackHome}>
            L'IA va-t-elle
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
                  type="text"
                  className="obs-result-sticker__input"
                  value={query}
                  onFocus={() => setIsDropdownOpen(true)}
                  onChange={(e) => {
                    setQuery(e.target.value);
                    setIsDropdownOpen(true);
                    setActiveIndex(-1);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder="Chercher un métier..."
                  aria-label="Changer de métier"
                  autoComplete="off"
                />
              </div>
            </div>

            {isDropdownOpen && suggestions.length > 0 && (
              <ul className="obs-result-dropdown" role="listbox" aria-label="Suggestions de métiers">
                {suggestions.map((s, idx) => (
                  <li key={s.id}>
                    <button
                      type="button"
                      className={`obs-result-dropdown__item ${
                        idx === activeIndex ? 'obs-result-dropdown__item--active' : ''
                      }`}
                      onClick={() => {
                        onSelectJob(s);
                        setIsDropdownOpen(false);
                      }}
                    >
                      <span className="obs-result-dropdown__title">{s.title}</span>
                      <span className="obs-result-dropdown__meta">
                        {formatEuro(s.salaryBrutAnnual)} brut · {s.aiImpactShortTerm} %
                      </span>
                    </button>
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
              className="obs-result-btn obs-result-btn--quiz"
              onClick={onOpenQuiz}
            >
              <span aria-hidden="true">⚡</span> Faire le Quiz 30s (score perso)
            </button>
          </div>

          {/* Bottom-left official sources note */}
          <p className="obs-result-sources-note">
            Sources officielles : INSEE Base Tous Salariés, DARES « Les Métiers en 2030 », France
            Travail BMO, OCDE &amp; FMI.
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

          {/* Big Centerpiece: Real Three.js 3D MagicaVoxel Worker + Giant 3D Voxel % */}
          <div className="obs-result-hero-scene">
            <Suspense fallback={<div className="obs-voxel-skeleton" aria-hidden="true" />}>
              <VoxelWorker3D pct={activePct} job={job} />
            </Suspense>
            <VoxelPercentCanvas value={activePct} />
          </div>

          {/* Verdict Line */}
          <div className="obs-result-verdict" key={`${job.id}-${horizon}`}>
            <h1 className="obs-result-verdict__title">
              <span className="sr-only">{job.title} : {activePct} % </span>
              {horizon === 'short'
                ? "de ce métier est déjà exposé à l'IA"
                : "de ce métier sera exposé à l'IA d'ici 2035"}
            </h1>
            <p className="obs-result-verdict__sub">
              Soit <strong>{formatEuro(exposedSalaryBrut)}</strong> sur un salaire moyen de{' '}
              <strong>{formatEuro(job.salaryBrutAnnual)} brut / an</strong> (
              <strong>{formatEuro(job.salaryNetAnnual)} net / an</strong>).
            </p>
          </div>

          {/* 3-column Breakdown */}
          <div className="obs-result-columns" key={job.id}>
            <div className="obs-result-col">
              <h2 className="obs-result-col__title">Ce que l'IA fait déjà</h2>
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
                        {horizon === 'short' ? safer.aiImpactShortTerm : safer.aiImpactLongTerm} %,{' '}
                        {formatEuro(safer.salaryBrutAnnual)} brut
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

          {/* Discreet Partner / CPF Affiliate Strip */}
          <section className="obs-affiliate-strip" key={`aff-${job.id}`} aria-label="Formations et reconversion">
            <div className="obs-affiliate-strip__header">
              <span className="obs-affiliate-strip__label">Passer à l'action</span>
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

      <ShareCardModal
        job={job}
        initialHorizon={horizon}
        isOpen={shareOpen}
        onClose={() => setShareOpen(false)}
      />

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
    </section>
  );
}
