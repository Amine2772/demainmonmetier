import { lazy, Suspense, useEffect, useState } from 'react';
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
import { trackEvent } from './utils/analytics';

const AiQuizModal = lazy(() =>
  import('./components/AiQuizModal').then((m) => ({ default: m.AiQuizModal }))
);

const SITE_ORIGIN = 'https://demainmonmetier.vercel.app';
const DEFAULT_DOCUMENT_TITLE = "L'IA va-t-elle prendre mon métier ? | DemainMonMétier";
const DEFAULT_META_DESCRIPTION =
  "Explorez l'impact de l'intelligence artificielle sur plus de 195 métiers en France (horizon 2027 et 2035) avec les salaires officiels bruts et nets annuels.";

const formatEuroThin = (value: number) =>
  `${Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '\u202F')}\u00A0€`;

function decodeRouteParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

function getRouteJobState(): {
  job: JobEntry | null;
  invalidId: string | null;
  compareJob: JobEntry | null;
  shouldOpenQuiz: boolean;
} {
  const params = new URLSearchParams(window.location.search);
  const pathMatch = window.location.pathname.match(/^\/metier\/([^/]+)\/?$/);
  const rawId = pathMatch ? pathMatch[1] : params.get('metier');
  const shouldOpenQuiz =
    params.get('quiz') === '1' || window.location.hash.toLowerCase() === '#quiz';

  if (!rawId) {
    return { job: null, invalidId: null, compareJob: null, shouldOpenQuiz };
  }

  const decodedId = decodeRouteParam(rawId);
  const found = JOBS.find((j) => j.id === decodedId) ?? null;

  let compareJob: JobEntry | null = null;
  const rawCompareId = params.get('vs');
  if (found && rawCompareId) {
    const decodedCompareId = decodeRouteParam(rawCompareId);
    const candidate = JOBS.find((j) => j.id === decodedCompareId) ?? null;
    if (candidate && candidate.id !== found.id) {
      compareJob = candidate;
    }
  }

  return {
    job: found,
    invalidId: found ? null : decodedId,
    compareJob,
    shouldOpenQuiz,
  };
}

function setMetaContent(selector: string, content: string) {
  const el = document.querySelector<HTMLMetaElement>(selector);
  if (el) el.setAttribute('content', content);
}

export default function App() {
  const [initialRoute] = useState(() => getRouteJobState());
  const [activeJob, setActiveJob] = useState<JobEntry | null>(initialRoute.job);
  const [initialCompareJob, setInitialCompareJob] = useState<JobEntry | null>(
    initialRoute.compareJob
  );
  const [quizOpen, setQuizOpen] = useState<boolean>(initialRoute.shouldOpenQuiz);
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
    if (initialRoute.shouldOpenQuiz) {
      trackEvent('quiz_started', { source: 'url' });
    }
  }, [initialRoute.shouldOpenQuiz]);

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
      setQuizOpen((prev) => {
        if (next.shouldOpenQuiz && !prev) {
          trackEvent('quiz_started', { source: 'url' });
        }
        return next.shouldOpenQuiz;
      });
      if (next.invalidId) {
        setActiveJob(null);
        setInitialCompareJob(null);
        setNotFoundNotice(true);
        window.history.replaceState({}, '', '/');
      } else {
        setNotFoundNotice(false);
        setActiveJob(next.job);
        setInitialCompareJob(next.compareJob);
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
    setInitialCompareJob(null);
    setActiveJob(job);
    trackEvent('job_viewed', {
      jobId: job.id,
      sector: job.sector,
      exposure2027: job.aiImpactShortTerm,
    });
    const nextPath = `/metier/${job.id}`;
    if (window.location.pathname !== nextPath || window.location.search !== '') {
      window.history.pushState({ jobId: job.id }, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenQuiz = (source: string) => {
    setQuizOpen(true);
    trackEvent('quiz_started', { source });
  };

  const handleCloseQuiz = () => {
    setQuizOpen(false);
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has('quiz')) {
      url.searchParams.delete('quiz');
      changed = true;
    }
    if (url.hash.toLowerCase() === '#quiz') {
      url.hash = '';
      changed = true;
    }
    if (changed) {
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const handleOpenDuel = (jobA: JobEntry, jobB: JobEntry) => {
    setRankingsMode(null);
    setHorizonOpen(false);
    setDetailModalJob(null);
    setLegalTab(null);
    setNotFoundNotice(false);
    setActiveJob(jobA);
    setInitialCompareJob(jobB);
    const nextUrl = `/metier/${jobA.id}?vs=${encodeURIComponent(jobB.id)}`;
    if (`${window.location.pathname}${window.location.search}` !== nextUrl) {
      window.history.pushState({ jobId: jobA.id, compareId: jobB.id }, '', nextUrl);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleClearInitialCompare = () => {
    setInitialCompareJob(null);
    const url = new URL(window.location.href);
    if (url.searchParams.has('vs')) {
      url.searchParams.delete('vs');
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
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
    setInitialCompareJob(null);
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
          initialCompareJob={initialCompareJob}
          onClearInitialCompare={handleClearInitialCompare}
          onOpenQuiz={() => handleOpenQuiz('job_sidebar')}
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
            onOpenQuiz={() => handleOpenQuiz('header')}
          />
          <HeroSearch
            jobs={JOBS}
            onSelectJob={handleSelectJob}
            onOpenQuiz={() => handleOpenQuiz('hero')}
            onOpenDuel={handleOpenDuel}
          />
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

      <Suspense fallback={null}>
        <AiQuizModal
          isOpen={quizOpen}
          onClose={handleCloseQuiz}
          jobs={JOBS}
          onSelectJob={handleSelectJob}
        />
      </Suspense>
    </>
  );
}
