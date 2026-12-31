import { useEffect, useState } from 'react';
import type { JobEntry } from './types/job';
import { JOBS } from './data';
import { VoxelBackground } from './components/VoxelBackground';
import { Header } from './components/Header';
import { HeroSearch } from './components/HeroSearch';
import { JobResultView } from './components/JobResultView';
import { Horizon2027Modal } from './components/Horizon2027Modal';
import { RankingsModal } from './components/RankingsModal';
import { JobDetailModal } from './components/JobDetailModal';
import { DatabaseExplorer } from './components/DatabaseExplorer';
import { KofiTopBanner } from './components/KofiTopBanner';
import { LegalModal, type LegalTab } from './components/LegalModal';

const SITE_ORIGIN = 'https://demainmonmetier.vercel.app';
const DEFAULT_DOCUMENT_TITLE = "L'IA va-t-elle prendre mon métier ? | DemainMonMétier";
const DEFAULT_META_DESCRIPTION =
  "Explorez l'impact de l'intelligence artificielle sur plus de 195 métiers en France (horizon 2027 et 2035) avec les salaires officiels bruts et nets annuels.";

const formatEuroThin = (value: number) =>
  `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F')}\u00A0€`;

function getRouteJobState(): { job: JobEntry | null; invalidId: string | null } {
  const pathMatch = window.location.pathname.match(/^\/metier\/([^/]+)\/?$/);
  const rawId = pathMatch
    ? pathMatch[1]
    : new URLSearchParams(window.location.search).get('metier');
  if (!rawId) return { job: null, invalidId: null };
  let decodedId = rawId;
  try {
    decodedId = decodeURIComponent(rawId);
  } catch {
    decodedId = rawId;
  }
  const found = JOBS.find((j) => j.id === decodedId) ?? null;
  return { job: found, invalidId: found ? null : decodedId };
}

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.setAttribute('content', content);
}

export default function App() {
  const [initialRoute] = useState(() => getRouteJobState());
  const [activeJob, setActiveJob] = useState<JobEntry | null>(initialRoute.job);
  const [notFoundNotice, setNotFoundNotice] = useState(Boolean(initialRoute.invalidId));
  const [detailModalJob, setDetailModalJob] = useState<JobEntry | null>(null);
  const [rankingsMode, setRankingsMode] = useState<'risk' | 'safe' | null>(null);
  const [horizonOpen, setHorizonOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  useEffect(() => {
    if (initialRoute.invalidId) {
      window.history.replaceState({}, '', '/');
    }
  }, [initialRoute.invalidId]);

  useEffect(() => {
    if (!notFoundNotice) return;
    const timer = window.setTimeout(() => setNotFoundNotice(false), 6000);
    return () => window.clearTimeout(timer);
  }, [notFoundNotice]);

  useEffect(() => {
    const handlePopState = () => {
      setRankingsMode(null);
      setHorizonOpen(false);
      setDetailModalJob(null);
      setLegalTab(null);
      const next = getRouteJobState();
      if (next.invalidId) {
        setActiveJob(null);
        setNotFoundNotice(true);
        window.history.replaceState({}, '', '/');
      } else {
        setNotFoundNotice(false);
        setActiveJob(next.job);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const title = activeJob
      ? `${activeJob.title} — ${activeJob.aiImpactShortTerm} % exposé à l'IA | DemainMonMétier`
      : DEFAULT_DOCUMENT_TITLE;
    const description = activeJob
      ? `${activeJob.title} : ${activeJob.aiImpactShortTerm}\u00A0% exposé à l'IA en 2026–2028 (${activeJob.aiImpactLongTerm}\u00A0% d'ici 2035). Salaire moyen : ${formatEuroThin(activeJob.salaryBrutAnnual)} brut/an (${formatEuroThin(activeJob.salaryNetAnnual)} net/an).`
      : DEFAULT_META_DESCRIPTION;
    const canonicalUrl = activeJob ? `${SITE_ORIGIN}/metier/${activeJob.id}` : `${SITE_ORIGIN}/`;

    document.title = title;
    setMetaContent('meta[name="description"]', description);
    setMetaContent('meta[property="og:title"]', title);
    setMetaContent('meta[property="og:description"]', description);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
    setMetaContent('meta[name="twitter:title"]', title);
    setMetaContent('meta[name="twitter:description"]', description);

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', canonicalUrl);
  }, [activeJob]);

  const handleSelectJob = (job: JobEntry) => {
    setRankingsMode(null);
    setHorizonOpen(false);
    setDetailModalJob(null);
    setLegalTab(null);
    setNotFoundNotice(false);
    setActiveJob(job);
    const nextPath = `/metier/${job.id}`;
    if (window.location.pathname !== nextPath || window.location.search !== '') {
      window.history.pushState({ jobId: job.id }, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenRisk = () => {
    setHorizonOpen(false);
    setDetailModalJob(null);
    setRankingsMode('risk');
  };

  const handleOpenSafe = () => {
    setHorizonOpen(false);
    setDetailModalJob(null);
    setRankingsMode('safe');
  };

  const handleOpen2027 = () => {
    setRankingsMode(null);
    setDetailModalJob(null);
    setHorizonOpen(true);
  };

  const handleBackHome = () => {
    setActiveJob(null);
    setNotFoundNotice(false);
    if (window.location.pathname !== '/' || window.location.search !== '') {
      window.history.pushState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <KofiTopBanner />
      {notFoundNotice && (
        <div className="obs-route-notice" role="status" aria-live="polite">
          <span>Métier introuvable — voici tous les métiers disponibles.</span>
          <button
            type="button"
            className="obs-route-notice__close"
            aria-label="Fermer la notification"
            onClick={() => setNotFoundNotice(false)}
          >
            ×
          </button>
        </div>
      )}
      {activeJob ? (
        <JobResultView
          job={activeJob}
          allJobs={JOBS}
          onSelectJob={handleSelectJob}
          onBackHome={handleBackHome}
          onOpenFullReport={(job) => setDetailModalJob(job)}
          onOpenRisk={handleOpenRisk}
          onOpenSafe={handleOpenSafe}
          onOpen2027={handleOpen2027}
        />
      ) : (
        <div className="hero-viewport">
          <VoxelBackground />
          <Header
            onOpenRankings={(mode) => {
              if (mode === 'risk') handleOpenRisk();
              else handleOpenSafe();
            }}
            onOpenHorizon2027={handleOpen2027}
          />
          <HeroSearch jobs={JOBS} onSelectJob={handleSelectJob} />
          <div className="hero-scroll-cue">
            <a href="#database-explorer" className="scroll-cue-link">
              <span>Explorer les {JOBS.length} métiers et salaires officiels</span>
              <span className="scroll-cue-arrow" aria-hidden="true">↓</span>
            </a>
          </div>
        </div>
      )}

      <DatabaseExplorer jobs={JOBS} onSelectJob={handleSelectJob} onOpenLegal={setLegalTab} />

      <Horizon2027Modal
        isOpen={horizonOpen}
        onClose={() => setHorizonOpen(false)}
        jobs={JOBS}
        onSelectJob={handleSelectJob}
      />

      <RankingsModal
        mode={rankingsMode}
        onClose={() => setRankingsMode(null)}
        jobs={JOBS}
        onSelectJob={handleSelectJob}
      />

      <JobDetailModal
        job={detailModalJob}
        onClose={() => setDetailModalJob(null)}
        allJobs={JOBS}
        onSelectJob={handleSelectJob}
      />

      <LegalModal
        activeTab={legalTab}
        onClose={() => setLegalTab(null)}
        onChangeTab={setLegalTab}
      />
    </>
  );
}
