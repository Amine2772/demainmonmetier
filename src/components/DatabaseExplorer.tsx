import { useEffect, useMemo, useRef, useState } from 'react';
import { FRANCE_BENCHMARKS, OFFICIAL_SOURCES, SECTORS } from '../data';
import type { EducationLevel, JobEntry, SectorId } from '../types/job';
import type { LegalTab } from './LegalModal';
import { trackEvent } from '../utils/analytics';

interface DatabaseExplorerProps {
  jobs: JobEntry[];
  onSelectJob: (job: JobEntry) => void;
  onOpenLegal?: (tab: LegalTab) => void;
}

type RiskFilter = 'all' | 'short-high' | 'long-high' | 'safe';
type SortOption = 'short-desc' | 'long-desc' | 'brut-desc' | 'net-desc' | 'openings-desc' | 'title-asc';

const PAGE_SIZE = 25;

const formatEuro = (value: number) =>
  `${new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value))} €`;

const formatNumber = (value: number) =>
  new Intl.NumberFormat('fr-FR', { maximumFractionDigits: 0 }).format(Math.round(value));

function getImpactLevel(score: number): 'high' | 'med' | 'low' {
  if (score >= 60) return 'high';
  if (score >= 30) return 'med';
  return 'low';
}

function normalize(str: string): string {
  return str
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function prefersReducedMotion(): boolean {
  return (
    typeof window !== 'undefined' &&
    window.matchMedia('(prefers-reduced-motion: reduce)').matches
  );
}

function useCountUpWhenVisible(target: number, active: boolean, duration = 680): number {
  const [value, setValue] = useState(() => (prefersReducedMotion() ? target : 0));

  useEffect(() => {
    if (!active) return;
    if (prefersReducedMotion()) {
      setValue(target);
      return;
    }

    let rafId = 0;
    const startTime = performance.now();
    const tick = (now: number) => {
      const progress = Math.min(1, (now - startTime) / duration);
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
  }, [target, active, duration]);

  return active ? value : prefersReducedMotion() ? target : 0;
}

export function DatabaseExplorer({ jobs, onSelectJob, onOpenLegal }: DatabaseExplorerProps) {
  const sectionRef = useRef<HTMLElement>(null);
  const [isVisible, setIsVisible] = useState(false);

  const [search, setSearch] = useState('');
  const [sector, setSector] = useState<SectorId | 'all'>('all');
  const [education, setEducation] = useState<EducationLevel | 'all'>('all');
  const [riskFilter, setRiskFilter] = useState<RiskFilter>('all');
  const [sortBy, setSortBy] = useState<SortOption>('short-desc');
  const [visibleCount, setVisibleCount] = useState(PAGE_SIZE);

  useEffect(() => {
    const el = sectionRef.current;
    if (!el) return;

    if (typeof IntersectionObserver === 'undefined' || prefersReducedMotion()) {
      setIsVisible(true);
      return;
    }

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setIsVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.1 }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const sectorMap = useMemo(() => {
    const map = new Map<SectorId, string>();
    for (const s of SECTORS) map.set(s.id, s.label);
    return map;
  }, []);

  const haystackMap = useMemo(() => {
    const map = new Map<string, string>();
    for (const job of jobs) {
      map.set(
        job.id,
        normalize(
          `${job.title} ${job.romeCode} ${job.pcsCategory} ${job.aliases.join(' ')} ${
            sectorMap.get(job.sector) ?? ''
          }`
        )
      );
    }
    return map;
  }, [jobs, sectorMap]);

  const kpis = useMemo(() => {
    const exposedShort = jobs.filter((j) => j.aiImpactShortTerm >= 60).length;
    const safeGrowing = jobs.filter(
      (j) =>
        j.aiImpactShortTerm <= 20 &&
        j.aiImpactLongTerm <= 30 &&
        (j.employmentTrend === 'hausse' || j.employmentTrend === 'forte-hausse')
    ).length;
    return {
      total: jobs.length,
      exposedShort,
      safeGrowing,
    };
  }, [jobs]);

  const animTotal = useCountUpWhenVisible(kpis.total, isVisible, 640);
  const animMedianNet = useCountUpWhenVisible(FRANCE_BENCHMARKS.medianSalaryNetAnnual, isVisible, 760);
  const animExposedShort = useCountUpWhenVisible(kpis.exposedShort, isVisible, 620);
  const animSafeGrowing = useCountUpWhenVisible(kpis.safeGrowing, isVisible, 680);

  const filteredJobs = useMemo(() => {
    const q = normalize(search.trim());
    const result = jobs.filter((job) => {
      if (sector !== 'all' && job.sector !== sector) return false;
      if (education !== 'all' && job.educationLevel !== education) return false;

      if (riskFilter === 'short-high' && job.aiImpactShortTerm < 60) return false;
      if (riskFilter === 'long-high' && job.aiImpactLongTerm < 60) return false;
      if (riskFilter === 'safe' && job.aiImpactLongTerm > 20) return false;

      if (q) {
        const haystack = haystackMap.get(job.id) ?? '';
        if (!haystack.includes(q)) return false;
      }

      return true;
    });

    result.sort((a, b) => {
      switch (sortBy) {
        case 'short-desc':
          return b.aiImpactShortTerm - a.aiImpactShortTerm || b.aiImpactLongTerm - a.aiImpactLongTerm;
        case 'long-desc':
          return b.aiImpactLongTerm - a.aiImpactLongTerm || b.aiImpactShortTerm - a.aiImpactShortTerm;
        case 'brut-desc':
          return b.salaryBrutAnnual - a.salaryBrutAnnual;
        case 'net-desc':
          return b.salaryNetAnnual - a.salaryNetAnnual;
        case 'openings-desc':
          return b.annualOpenings - a.annualOpenings;
        case 'title-asc':
          return a.title.localeCompare(b.title, 'fr');
      }
    });

    return result;
  }, [jobs, search, sector, education, riskFilter, sortBy, haystackMap]);

  const displayedJobs = filteredJobs.slice(0, visibleCount);
  const hasActiveFilters =
    search.trim() !== '' || sector !== 'all' || education !== 'all' || riskFilter !== 'all';

  const resetFilters = () => {
    setSearch('');
    setSector('all');
    setEducation('all');
    setRiskFilter('all');
    setSortBy('short-desc');
    setVisibleCount(PAGE_SIZE);
  };

  return (
    <section
      ref={sectionRef}
      id="database-explorer"
      className={`obs-explorer ${isVisible ? 'obs-explorer--visible' : ''}`}
      aria-labelledby="explorer-heading"
    >
      <div className="obs-explorer__container">
        <header className="obs-explorer__header obs-reveal">
          <div>
            <span className="obs-explorer__eyebrow">Base de données officielle</span>
            <h2 id="explorer-heading" className="obs-explorer__title">
              Explorer tous les métiers en France
            </h2>
            <p className="obs-explorer__subtitle">
              Comparez l'exposition à l'IA à court terme (2026–2028) et future (2030–2035), les
              salaires bruts et nets annuels officiels ainsi que les recrutements estimés par an.
            </p>
          </div>
        </header>

        {/* KPI Strip */}
        <div className="obs-kpi-grid">
          <div className="obs-kpi-card obs-reveal" style={{ transitionDelay: '40ms' }}>
            <div className="obs-kpi-card__label">Métiers analysés</div>
            <div className="obs-kpi-card__value">{formatNumber(animTotal)}</div>
            <div className="obs-kpi-card__sub">Répartis sur 13 secteurs clés</div>
          </div>

          <div className="obs-kpi-card obs-reveal" style={{ transitionDelay: '100ms' }}>
            <div className="obs-kpi-card__label">Salaire médian France</div>
            <div className="obs-kpi-card__value obs-kpi-card__value--emerald">
              {formatEuro(animMedianNet)}
            </div>
            <div className="obs-kpi-card__sub">
              net / an · {formatEuro(FRANCE_BENCHMARKS.medianSalaryBrutAnnual)} brut (INSEE EQTP)
            </div>
          </div>

          <div className="obs-kpi-card obs-reveal" style={{ transitionDelay: '160ms' }}>
            <div className="obs-kpi-card__label">Très exposés court terme</div>
            <div className="obs-kpi-card__value obs-kpi-card__value--danger">
              {Math.round(animExposedShort)}
            </div>
            <div className="obs-kpi-card__sub">Impact IA 2026–2028 ≥ 60 %</div>
          </div>

          <div className="obs-kpi-card obs-reveal" style={{ transitionDelay: '220ms' }}>
            <div className="obs-kpi-card__label">Métiers sûrs en croissance</div>
            <div className="obs-kpi-card__value obs-kpi-card__value--royal">
              {Math.round(animSafeGrowing)}
            </div>
            <div className="obs-kpi-card__sub">Faible exposition IA &amp; emploi en hausse</div>
          </div>
        </div>

        {/* Filter Bar */}
        <div
          className="obs-filter-bar obs-reveal"
          style={{ transitionDelay: '240ms' }}
          role="search"
          aria-label="Filtrer la base des métiers"
        >
          <input
            type="search"
            className="obs-input"
            placeholder="Rechercher un métier, code ROME, mot-clé..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Rechercher un métier"
          />

          <select
            className="obs-select"
            value={sector}
            onChange={(e) => {
              setSector(e.target.value as SectorId | 'all');
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Filtrer par secteur"
          >
            <option value="all">Tous les secteurs</option>
            {SECTORS.map((s) => (
              <option key={s.id} value={s.id}>
                {s.label}
              </option>
            ))}
          </select>

          <select
            className="obs-select"
            value={education}
            onChange={(e) => {
              setEducation(e.target.value as EducationLevel | 'all');
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Filtrer par niveau d'études"
          >
            <option value="all">Tous diplômes</option>
            <option value="sans-bac-plus-3">Sans Bac+3</option>
            <option value="bac-plus-3-et-plus">Bac+3 et +</option>
          </select>

          <select
            className="obs-select"
            value={riskFilter}
            onChange={(e) => {
              setRiskFilter(e.target.value as RiskFilter);
              setVisibleCount(PAGE_SIZE);
            }}
            aria-label="Filtrer par niveau d'exposition IA"
          >
            <option value="all">Tout horizon IA</option>
            <option value="short-high">Très exposés court terme (≥ 60 %)</option>
            <option value="long-high">Exposés futur 2030–2035 (≥ 60 %)</option>
            <option value="safe">Protégés (≤ 20 %)</option>
          </select>

          <select
            className="obs-select"
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            aria-label="Trier les résultats"
          >
            <option value="short-desc">Tri : Impact 2026–2028 ↓</option>
            <option value="long-desc">Tri : Impact 2030–2035 ↓</option>
            <option value="brut-desc">Tri : Salaire brut / an ↓</option>
            <option value="net-desc">Tri : Salaire net / an ↓</option>
            <option value="openings-desc">Tri : Recrutements / an ↓</option>
            <option value="title-asc">Tri : Nom (A–Z)</option>
          </select>
        </div>

        <div className="obs-explorer__status">
          <span>
            <strong>{filteredJobs.length}</strong> métier{filteredJobs.length > 1 ? 's' : ''} affiché
            {filteredJobs.length > 1 ? 's' : ''}
            {hasActiveFilters ? ` sur ${jobs.length}` : ''} · Cliquez sur un métier pour ouvrir la
            fiche complète
          </span>
          {hasActiveFilters && (
            <button type="button" className="obs-link-reset" onClick={resetFilters}>
              Réinitialiser les filtres
            </button>
          )}
        </div>

        {/* Data Table */}
        <div className="obs-table-wrap">
          <table className="obs-table">
            <thead>
              <tr>
                <th scope="col">Métier</th>
                <th scope="col">Secteur</th>
                <th scope="col">Impact 2026–2028</th>
                <th scope="col">Impact 2030–2035</th>
                <th scope="col" className="obs-table__num-col">
                  Salaire Brut / an
                </th>
                <th scope="col" className="obs-table__num-col">
                  Salaire Net / an
                </th>
                <th scope="col" className="obs-table__num-col">
                  Recrutements / an
                </th>
              </tr>
            </thead>
            <tbody>
              {displayedJobs.length === 0 ? (
                <tr>
                  <td colSpan={7} className="obs-table-empty">
                    Aucun métier ne correspond à votre recherche. Essayez d'élargir vos filtres.
                  </td>
                </tr>
              ) : (
                displayedJobs.map((job) => {
                  const shortLevel = getImpactLevel(job.aiImpactShortTerm);
                  const longLevel = getImpactLevel(job.aiImpactLongTerm);

                  return (
                    <tr
                      key={job.id}
                      tabIndex={0}
                      onClick={() => onSelectJob(job)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onSelectJob(job);
                        }
                      }}
                    >
                      <td>
                        <span className="obs-table__job-title">{job.title}</span>
                        <span className="obs-table__job-meta">
                          <span className="obs-table__rome">{job.romeCode}</span>
                          <span>{job.diplomaLabel}</span>
                        </span>
                      </td>
                      <td>{sectorMap.get(job.sector) ?? job.sector}</td>
                      <td>
                        <span className="obs-table__impact">
                          <span className="obs-table__impact-bar" aria-hidden="true">
                            <span
                              className={`obs-meter-fill obs-meter-fill--${shortLevel}`}
                              style={{
                                display: 'block',
                                width: `${Math.max(4, Math.min(100, job.aiImpactShortTerm))}%`,
                              }}
                            />
                          </span>
                          <span className={`obs-table__impact-val obs-meter-val--${shortLevel}`}>
                            {job.aiImpactShortTerm} %
                          </span>
                        </span>
                      </td>
                      <td>
                        <span className="obs-table__impact">
                          <span className="obs-table__impact-bar" aria-hidden="true">
                            <span
                              className={`obs-meter-fill obs-meter-fill--${longLevel}`}
                              style={{
                                display: 'block',
                                width: `${Math.max(4, Math.min(100, job.aiImpactLongTerm))}%`,
                              }}
                            />
                          </span>
                          <span className={`obs-table__impact-val obs-meter-val--${longLevel}`}>
                            {job.aiImpactLongTerm} %
                          </span>
                        </span>
                      </td>
                      <td className="obs-table__num-col obs-table__salary-brut">
                        {formatEuro(job.salaryBrutAnnual)}
                      </td>
                      <td className="obs-table__num-col obs-table__salary-net">
                        {formatEuro(job.salaryNetAnnual)}
                      </td>
                      <td className="obs-table__num-col obs-table__openings">
                        {formatNumber(job.annualOpenings)}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Cards (<= 720px) */}
        <div className="obs-mobile-cards" role="list" aria-label="Liste des métiers">
          {displayedJobs.length === 0 ? (
            <div className="obs-table-empty obs-mobile-cards__empty">
              Aucun métier ne correspond à votre recherche. Essayez d&apos;élargir vos filtres.
            </div>
          ) : (
            displayedJobs.map((job) => {
              const shortLevel = getImpactLevel(job.aiImpactShortTerm);
              const longLevel = getImpactLevel(job.aiImpactLongTerm);
              const netMonthly = Math.round(job.salaryNetAnnual / 12);

              return (
                <button
                  key={job.id}
                  type="button"
                  role="listitem"
                  className="obs-job-card"
                  onClick={() => onSelectJob(job)}
                >
                  <div className="obs-job-card__head">
                    <span className="obs-job-card__title">{job.title}</span>
                    <span className="obs-job-card__meta">
                      <span className="obs-table__rome">{job.romeCode}</span>
                      <span>{sectorMap.get(job.sector) ?? job.sector}</span>
                    </span>
                  </div>

                  <div className="obs-job-card__impacts">
                    <div className="obs-job-card__impact-col">
                      <div className="obs-job-card__impact-head">
                        <span className="obs-job-card__impact-lbl">2026–2028</span>
                        <span className={`obs-table__impact-val obs-meter-val--${shortLevel}`}>
                          {job.aiImpactShortTerm}{'\u202F'}%
                        </span>
                      </div>
                      <span className="obs-job-card__bar" aria-hidden="true">
                        <span
                          className={`obs-meter-fill obs-meter-fill--${shortLevel}`}
                          style={{
                            display: 'block',
                            width: `${Math.max(4, Math.min(100, job.aiImpactShortTerm))}%`,
                          }}
                        />
                      </span>
                    </div>

                    <div className="obs-job-card__impact-col">
                      <div className="obs-job-card__impact-head">
                        <span className="obs-job-card__impact-lbl">2030–2035</span>
                        <span className={`obs-table__impact-val obs-meter-val--${longLevel}`}>
                          {job.aiImpactLongTerm}{'\u202F'}%
                        </span>
                      </div>
                      <span className="obs-job-card__bar" aria-hidden="true">
                        <span
                          className={`obs-meter-fill obs-meter-fill--${longLevel}`}
                          style={{
                            display: 'block',
                            width: `${Math.max(4, Math.min(100, job.aiImpactLongTerm))}%`,
                          }}
                        />
                      </span>
                    </div>
                  </div>

                  <div className="obs-job-card__stats">
                    <span className="obs-job-card__brut">
                      {formatEuro(job.salaryBrutAnnual)} brut/an
                    </span>
                    <span className="obs-job-card__net">
                      ≈ {formatEuro(netMonthly)} net/mois
                    </span>
                    <span className="obs-job-card__openings">
                      {formatNumber(job.annualOpenings)} recrut./an
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {filteredJobs.length > visibleCount && (
          <div className="obs-explorer__more">
            <button
              type="button"
              className="obs-btn-royal"
              onClick={() => setVisibleCount((c) => c + PAGE_SIZE)}
            >
              Afficher plus ({filteredJobs.length - visibleCount} restants)
            </button>
          </div>
        )}

        {/* Methodology & Official Sources */}
        <footer className="obs-sources" aria-labelledby="sources-heading">
          <h3 id="sources-heading" className="obs-sources__title">
            Méthodologie &amp; Sources officielles
          </h3>
          <p className="obs-sources__intro">
            Les rémunérations brutes et nettes annuelles correspondent aux ordres de grandeur en
            équivalent temps plein (EQTP) du secteur privé en France (INSEE Base Tous Salariés,
            SMIC de référence {formatEuro(FRANCE_BENCHMARKS.smicBrutAnnual)} brut /{' '}
            {formatEuro(FRANCE_BENCHMARKS.smicNetAnnual)} net par an). Le passage du brut au net
            applique les taux usuels de cotisations salariales (~22–23 % pour les non-cadres,
            ~24–26 % pour les cadres), avant prélèvement à la source. Les scores d'exposition à
            l'IA (0–100 %) distinguent l'impact immédiat de l'IA générative (2026–2028) de la
            diffusion élargie des agents autonomes et de la robotique (2030–2035), en croisant les
            travaux du FMI, de l'OCDE, de l'OIT et du Comité français de l'IA générative.
          </p>

          <div className="obs-sources-grid">
            {OFFICIAL_SOURCES.map((source) => (
              <a
                key={source.id}
                href={source.url}
                target="_blank"
                rel="noopener noreferrer"
                className="obs-source-card"
              >
                <div className="obs-source-card__top">
                  <span className="obs-source-card__inst">{source.institution}</span>
                  <span className="obs-source-card__year">{source.year}</span>
                </div>
                <div className="obs-source-card__name">{source.name}</div>
                <p className="obs-source-card__desc">{source.description}</p>
              </a>
            ))}
          </div>

          <div className="obs-kofi-banner">
            <div className="obs-kofi-banner__text">
              <strong>DemainMonMétier</strong> est indépendant, gratuit et sans publicité intrusive.
            </div>
            <a
              href="https://ko-fi.com/demainmonmetier"
              target="_blank"
              rel="noopener noreferrer"
              className="obs-kofi-banner__btn"
              onClick={() => trackEvent('kofi_banner_clicked', { source: 'database_footer' })}
            >
              Offrir un café ☕
            </a>
          </div>

          <div className="obs-legal-footer">
            <span className="obs-legal-footer__copy">© 2027 DemainMonMétier</span>
            {onOpenLegal && (
              <nav className="obs-legal-footer__links" aria-label="Informations légales">
                <button
                  type="button"
                  className="obs-legal-footer__link"
                  onClick={() => onOpenLegal('mentions')}
                >
                  Mentions légales
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="obs-legal-footer__link"
                  onClick={() => onOpenLegal('privacy')}
                >
                  Confidentialité (RGPD)
                </button>
                <span aria-hidden="true">·</span>
                <button
                  type="button"
                  className="obs-legal-footer__link"
                  onClick={() => onOpenLegal('disclaimer')}
                >
                  Affiliation &amp; Données
                </button>
              </nav>
            )}
          </div>
        </footer>
      </div>
    </section>
  );
}
