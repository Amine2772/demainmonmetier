import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import type { JobEntry } from './types/job';
import { JOBS } from './data';
import { VoxelBackground } from './components/VoxelBackground';
import { Header } from './components/Header';
import { HeroSearch } from './components/HeroSearch';
import { JobResultView } from './components/JobResultView';
import { DatabaseExplorer } from './components/DatabaseExplorer';
import { KofiTopBanner } from './components/KofiTopBanner';
import type { LegalTab } from './components/LegalModal';
import { trackEvent } from './utils/analytics';

const Horizon2027Modal = lazy(() =>
  import('./components/Horizon2027Modal').then((m) => ({ default: m.Horizon2027Modal }))
);
const RankingsModal = lazy(() =>
  import('./components/RankingsModal').then((m) => ({ default: m.RankingsModal }))
);
const JobDetailModal = lazy(() =>
  import('./components/JobDetailModal').then((m) => ({ default: m.JobDetailModal }))
);
const LegalModal = lazy(() =>
  import('./components/LegalModal').then((m) => ({ default: m.LegalModal }))
);
const AiQuizModal = lazy(() =>
  import('./components/AiQuizModal').then((m) => ({ default: m.AiQuizModal }))
);
const HigherLowerModal = lazy(() =>
  import('./components/HigherLowerModal').then((m) => ({ default: m.HigherLowerModal }))
);
const OrientationModal = lazy(() =>
  import('./components/OrientationModal').then((m) => ({ default: m.OrientationModal }))
);
const ReconversionModal = lazy(() =>
  import('./components/ReconversionModal').then((m) => ({ default: m.ReconversionModal }))
);

const SITE_ORIGIN = 'https://demainmonmetier.vercel.app';
const DEFAULT_DOCUMENT_TITLE = "L'IA va-t-elle prendre mon métier ? | DemainMonMétier";
const DEFAULT_META_DESCRIPTION =
  `Explorez l'impact de l'intelligence artificielle sur ${JOBS.length} métiers en France (horizon 2027 et 2035) avec les salaires officiels bruts et nets annuels.`;

const NBSP = '\u00A0';

const formatNumberNbsp = (value: number) =>
  Math.round(value)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, NBSP);

const formatEuroNbsp = (value: number) => `${formatNumberNbsp(value)}${NBSP}€`;

function truncateAtWord(text: string, maxLen: number): string {
  if (text.length <= maxLen) return text;
  const sliced = text.slice(0, maxLen - 1);
  const lastSpace = sliced.lastIndexOf(' ');
  const trimmed = lastSpace > Math.floor(maxLen * 0.6) ? sliced.slice(0, lastSpace) : sliced;
  return `${trimmed.replace(/[,;:.\-–—\s]+$/, '')}…`;
}

function buildJobMeta(job: JobEntry): { title: string; description: string } {
  const shortTitle = job.title.split(' / ')[0].trim();
  const titleSuffix = `${NBSP}: ${job.aiImpactShortTerm}${NBSP}% IA | DemainMonMétier`;
  const maxJobTitleLen = Math.max(12, 65 - titleSuffix.length);
  const title = `${truncateAtWord(shortTitle, maxJobTitleLen)}${titleSuffix}`;

  const brut = formatEuroNbsp(job.salaryBrutAnnual);
  const net = formatEuroNbsp(job.salaryNetAnnual);
  const openings = formatNumberNbsp(job.annualOpenings);
  const rawDesc = `${shortTitle} (${job.aiImpactShortTerm}${NBSP}% IA en 2027, ${job.aiImpactLongTerm}${NBSP}% en 2035). Salaire${NBSP}: ${brut} brut/an (${net} net/an), ${openings} recrutements/an en France.`;
  const description = truncateAtWord(rawDesc, 155);

  return { title, description };
}

function buildOccupationJsonLd(job: JobEntry, canonicalUrl: string): string {
  const payload = {
    '@context': 'https://schema.org',
    '@type': 'Occupation',
    name: job.title,
    description: job.summary,
    url: canonicalUrl,
    occupationalCategory: `ROME ${job.romeCode}`,
    occupationLocation: {
      '@type': 'Country',
      name: 'France',
    },
    estimatedSalary: {
      '@type': 'MonetaryAmountDistribution',
      name: 'base',
      currency: 'EUR',
      median: job.salaryBrutAnnual,
      percentile10: job.salaryRangeBrut[0],
      percentile90: job.salaryRangeBrut[1],
      duration: 'P1Y',
    },
  };
  return JSON.stringify(payload)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function decodeRouteParam(raw: string): string {
  try {
    return decodeURIComponent(raw);
  } catch {
    return raw;
  }
}

type NotFoundKind = 'job' | 'route' | null;

function getRouteJobState(): {
  job: JobEntry | null;
  notFoundKind: NotFoundKind;
  compareJob: JobEntry | null;
  shouldOpenQuiz: boolean;
  shouldOpenGame: boolean;
  shouldOpenOrientation: boolean;
  shouldOpenReconversion: boolean;
  reconversionInitialJob: JobEntry | null;
} {
  const params = new URLSearchParams(window.location.search);
  const pathname = window.location.pathname;
  const hash = window.location.hash.toLowerCase();
  const pathMatch = pathname.match(/^\/metier\/([^/]+)\/?$/);
  const isHomePath = pathname === '/' || pathname === '' || pathname === '/index.html';

  const shouldOpenQuiz = params.get('quiz') === '1' || hash === '#quiz';
  const shouldOpenGame = !shouldOpenQuiz && (params.get('jeu') === '1' || hash === '#jeu');
  const shouldOpenOrientation =
    !shouldOpenQuiz &&
    !shouldOpenGame &&
    (params.get('orientation') === '1' || hash === '#orientation');
  const rawReconversion = params.get('reconversion');
  const shouldOpenReconversion =
    !shouldOpenQuiz &&
    !shouldOpenGame &&
    !shouldOpenOrientation &&
    (Boolean(rawReconversion) || hash === '#reconversion');

  let reconversionInitialJob: JobEntry | null = null;
  if (shouldOpenReconversion && rawReconversion && rawReconversion !== '1') {
    const decodedReconvId = decodeRouteParam(rawReconversion);
    reconversionInitialJob = JOBS.find((j) => j.id === decodedReconvId) ?? null;
  }

  const modalState = {
    shouldOpenQuiz,
    shouldOpenGame,
    shouldOpenOrientation,
    shouldOpenReconversion,
    reconversionInitialJob,
  };

  if (!isHomePath && !pathMatch) {
    return {
      job: null,
      notFoundKind: pathname.startsWith('/metier/') ? 'job' : 'route',
      compareJob: null,
      ...modalState,
    };
  }

  const rawId = pathMatch ? pathMatch[1] : params.get('metier');
  if (!rawId) {
    return { job: null, notFoundKind: null, compareJob: null, ...modalState };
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
    notFoundKind: found ? null : 'job',
    compareJob,
    ...modalState,
  };
}

function getFallbackModalTarget(route: {
  shouldOpenQuiz: boolean;
  shouldOpenGame: boolean;
  shouldOpenOrientation: boolean;
  shouldOpenReconversion: boolean;
  reconversionInitialJob: JobEntry | null;
}): string {
  if (route.shouldOpenQuiz) return '/?quiz=1';
  if (route.shouldOpenGame) return '/?jeu=1';
  if (route.shouldOpenOrientation) return '/?orientation=1';
  if (route.shouldOpenReconversion) {
    return route.reconversionInitialJob
      ? `/?reconversion=${encodeURIComponent(route.reconversionInitialJob.id)}`
      : '/?reconversion=1';
  }
  return '/';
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
  const [gameOpen, setGameOpen] = useState<boolean>(initialRoute.shouldOpenGame);
  const [orientationOpen, setOrientationOpen] = useState<boolean>(
    initialRoute.shouldOpenOrientation
  );
  const [reconversionOpen, setReconversionOpen] = useState<boolean>(
    initialRoute.shouldOpenReconversion
  );
  const [reconversionInitialJob, setReconversionInitialJob] = useState<JobEntry | null>(
    initialRoute.reconversionInitialJob
  );
  const [notFoundKind, setNotFoundKind] = useState<NotFoundKind>(initialRoute.notFoundKind);
  const [detailModalJob, setDetailModalJob] = useState<JobEntry | null>(null);
  const [rankingsMode, setRankingsMode] = useState<'risk' | 'safe' | null>(null);
  const [horizonOpen, setHorizonOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  const quizOpenRef = useRef(quizOpen);
  const gameOpenRef = useRef(gameOpen);
  const orientationOpenRef = useRef(orientationOpen);
  const reconversionOpenRef = useRef(reconversionOpen);
  const initialJobIdRef = useRef<string | null>(initialRoute.job?.id ?? null);
  const hasNavigatedRef = useRef(false);

  useEffect(() => {
    quizOpenRef.current = quizOpen;
  }, [quizOpen]);

  useEffect(() => {
    gameOpenRef.current = gameOpen;
  }, [gameOpen]);

  useEffect(() => {
    orientationOpenRef.current = orientationOpen;
  }, [orientationOpen]);

  useEffect(() => {
    reconversionOpenRef.current = reconversionOpen;
  }, [reconversionOpen]);

  useEffect(() => {
    if (initialRoute.notFoundKind) {
      window.history.replaceState({}, '', getFallbackModalTarget(initialRoute));
    }
  }, [initialRoute]);

  useEffect(() => {
    if (initialRoute.shouldOpenQuiz) {
      trackEvent('quiz_started', { source: 'url' });
    }
    if (initialRoute.shouldOpenGame) {
      trackEvent('game_started', { source: 'url' });
    }
    if (initialRoute.shouldOpenOrientation) {
      trackEvent('orientation_opened', { source: 'url' });
    }
    if (initialRoute.shouldOpenReconversion) {
      trackEvent('reconversion_opened', {
        source: 'url',
        ...(initialRoute.reconversionInitialJob
          ? { jobId: initialRoute.reconversionInitialJob.id }
          : {}),
      });
    }
  }, [
    initialRoute.shouldOpenQuiz,
    initialRoute.shouldOpenGame,
    initialRoute.shouldOpenOrientation,
    initialRoute.shouldOpenReconversion,
    initialRoute.reconversionInitialJob,
  ]);

  useEffect(() => {
    if (!notFoundKind) return;
    const timer = window.setTimeout(() => setNotFoundKind(null), 6000);
    return () => window.clearTimeout(timer);
  }, [notFoundKind]);

  useEffect(() => {
    const handlePopState = () => {
      setRankingsMode(null);
      setHorizonOpen(false);
      setDetailModalJob(null);
      setLegalTab(null);
      const next = getRouteJobState();
      if (next.shouldOpenQuiz && !quizOpenRef.current) {
        trackEvent('quiz_started', { source: 'url' });
      }
      if (next.shouldOpenGame && !gameOpenRef.current) {
        trackEvent('game_started', { source: 'url' });
      }
      if (next.shouldOpenOrientation && !orientationOpenRef.current) {
        trackEvent('orientation_opened', { source: 'url' });
      }
      if (next.shouldOpenReconversion && !reconversionOpenRef.current) {
        trackEvent('reconversion_opened', {
          source: 'url',
          ...(next.reconversionInitialJob ? { jobId: next.reconversionInitialJob.id } : {}),
        });
      }
      quizOpenRef.current = next.shouldOpenQuiz;
      gameOpenRef.current = next.shouldOpenGame;
      orientationOpenRef.current = next.shouldOpenOrientation;
      reconversionOpenRef.current = next.shouldOpenReconversion;
      setQuizOpen(next.shouldOpenQuiz);
      setGameOpen(next.shouldOpenGame);
      setOrientationOpen(next.shouldOpenOrientation);
      setReconversionOpen(next.shouldOpenReconversion);
      setReconversionInitialJob(next.reconversionInitialJob);

      if (next.notFoundKind) {
        setActiveJob(null);
        setInitialCompareJob(null);
        setNotFoundKind(next.notFoundKind);
        window.history.replaceState({}, '', getFallbackModalTarget(next));
      } else {
        setNotFoundKind(null);
        setActiveJob(next.job);
        setInitialCompareJob(next.compareJob);
      }
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    const meta = activeJob
      ? buildJobMeta(activeJob)
      : { title: DEFAULT_DOCUMENT_TITLE, description: DEFAULT_META_DESCRIPTION };
    const canonicalUrl = activeJob ? `${SITE_ORIGIN}/metier/${activeJob.id}` : `${SITE_ORIGIN}/`;

    document.title = meta.title;
    setMetaContent('meta[name="description"]', meta.description);
    setMetaContent('meta[property="og:title"]', meta.title);
    setMetaContent('meta[property="og:description"]', meta.description);
    setMetaContent('meta[property="og:url"]', canonicalUrl);
    setMetaContent('meta[name="twitter:title"]', meta.title);
    setMetaContent('meta[name="twitter:description"]', meta.description);

    const canonical = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.setAttribute('href', canonicalUrl);

    const activeId = activeJob?.id ?? null;
    if (!hasNavigatedRef.current && activeId === initialJobIdRef.current) {
      return;
    }
    hasNavigatedRef.current = true;

    const existingScripts = Array.from(
      document.querySelectorAll<HTMLScriptElement>('script[type="application/ld+json"]')
    );
    for (const script of existingScripts) {
      const content = script.textContent ?? '';
      const isJobScript =
        script.dataset.spaJsonld === 'job' ||
        content.includes('"@type":"Occupation"') ||
        content.includes('"@type": "Occupation"');
      if (isJobScript) {
        script.remove();
      }
    }

    if (activeJob) {
      const script = document.createElement('script');
      script.type = 'application/ld+json';
      script.dataset.spaJsonld = 'job';
      script.textContent = buildOccupationJsonLd(activeJob, canonicalUrl);
      document.head.appendChild(script);
    }
  }, [activeJob]);

  const closeAllModals = () => {
    setRankingsMode(null);
    setHorizonOpen(false);
    setDetailModalJob(null);
    setLegalTab(null);
    setQuizOpen(false);
    quizOpenRef.current = false;
    setGameOpen(false);
    gameOpenRef.current = false;
    setOrientationOpen(false);
    orientationOpenRef.current = false;
    setReconversionOpen(false);
    reconversionOpenRef.current = false;
    setReconversionInitialJob(null);
  };

  const cleanupUrlModalParam = (queryParam: string, hashValue: string) => {
    const url = new URL(window.location.href);
    let changed = false;
    if (url.searchParams.has(queryParam)) {
      url.searchParams.delete(queryParam);
      changed = true;
    }
    if (url.hash.toLowerCase() === hashValue) {
      url.hash = '';
      changed = true;
    }
    if (changed) {
      window.history.replaceState({}, '', `${url.pathname}${url.search}${url.hash}`);
    }
  };

  const handleSelectJob = (job: JobEntry) => {
    closeAllModals();
    setNotFoundKind(null);
    setInitialCompareJob(null);
    setActiveJob(job);
    trackEvent('job_viewed', {
      jobId: job.id,
      sector: job.sector,
      exposure2027: job.aiImpactShortTerm,
    });
    const nextPath = `/metier/${job.id}`;
    if (
      window.location.pathname !== nextPath ||
      window.location.search !== '' ||
      window.location.hash !== ''
    ) {
      window.history.pushState({ jobId: job.id }, '', nextPath);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleOpenQuiz = (source: string) => {
    closeAllModals();
    quizOpenRef.current = true;
    setQuizOpen(true);
    trackEvent('quiz_started', { source });
  };

  const handleCloseQuiz = () => {
    quizOpenRef.current = false;
    setQuizOpen(false);
    cleanupUrlModalParam('quiz', '#quiz');
  };

  const handleOpenGame = (source: string) => {
    closeAllModals();
    gameOpenRef.current = true;
    setGameOpen(true);
    trackEvent('game_started', { source });
  };

  const handleCloseGame = () => {
    gameOpenRef.current = false;
    setGameOpen(false);
    cleanupUrlModalParam('jeu', '#jeu');
  };

  const handleOpenOrientation = (source: string) => {
    closeAllModals();
    orientationOpenRef.current = true;
    setOrientationOpen(true);
    trackEvent('orientation_opened', { source });
  };

  const handleCloseOrientation = () => {
    orientationOpenRef.current = false;
    setOrientationOpen(false);
    cleanupUrlModalParam('orientation', '#orientation');
  };

  const handleOpenReconversion = (initialJob: JobEntry | null, source: string) => {
    closeAllModals();
    setReconversionInitialJob(initialJob);
    reconversionOpenRef.current = true;
    setReconversionOpen(true);
    trackEvent('reconversion_opened', {
      source,
      ...(initialJob ? { jobId: initialJob.id } : {}),
    });
  };

  const handleCloseReconversion = () => {
    reconversionOpenRef.current = false;
    setReconversionOpen(false);
    setReconversionInitialJob(null);
    cleanupUrlModalParam('reconversion', '#reconversion');
  };

  const handleOpenDuel = (jobA: JobEntry, jobB: JobEntry) => {
    closeAllModals();
    setNotFoundKind(null);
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
    closeAllModals();
    setRankingsMode('risk');
  };

  const handleOpenSafe = () => {
    closeAllModals();
    setRankingsMode('safe');
  };

  const handleOpen2027 = () => {
    closeAllModals();
    setHorizonOpen(true);
  };

  const handleBackHome = () => {
    setActiveJob(null);
    setInitialCompareJob(null);
    setNotFoundKind(null);
    if (
      window.location.pathname !== '/' ||
      window.location.search !== '' ||
      window.location.hash !== ''
    ) {
      window.history.pushState({}, '', '/');
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <KofiTopBanner />
      {notFoundKind && (
        <div className="obs-route-notice" role="status" aria-live="polite">
          <span>
            {notFoundKind === 'job'
              ? 'Métier introuvable — voici tous les métiers disponibles.'
              : 'Page introuvable — voici tous les métiers disponibles.'}
          </span>
          <button
            type="button"
            className="obs-route-notice__close"
            aria-label="Fermer la notification"
            onClick={() => setNotFoundKind(null)}
          >
            ×
          </button>
        </div>
      )}
      {activeJob ? (
        <JobResultView
          key={activeJob.id}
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
          onOpenGame={() => handleOpenGame('job_nav')}
          onOpenOrientation={() => handleOpenOrientation('job_nav')}
          onOpenReconversion={(j) => handleOpenReconversion(j ?? null, 'job_view')}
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
            onOpenGame={() => handleOpenGame('header')}
            onOpenOrientation={() => handleOpenOrientation('header')}
            onOpenReconversion={() => handleOpenReconversion(null, 'header')}
          />
          <HeroSearch
            jobs={JOBS}
            onSelectJob={handleSelectJob}
            onOpenQuiz={() => handleOpenQuiz('hero')}
            onOpenDuel={handleOpenDuel}
            onOpenGame={() => handleOpenGame('hero_card')}
            onOpenOrientation={() => handleOpenOrientation('hero_card')}
            onOpenReconversion={() => handleOpenReconversion(null, 'hero_card')}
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

      {horizonOpen && (
        <Suspense fallback={null}>
          <Horizon2027Modal
            isOpen={horizonOpen}
            onClose={() => setHorizonOpen(false)}
            jobs={JOBS}
            onSelectJob={handleSelectJob}
          />
        </Suspense>
      )}

      {rankingsMode !== null && (
        <Suspense fallback={null}>
          <RankingsModal
            mode={rankingsMode}
            onClose={() => setRankingsMode(null)}
            jobs={JOBS}
            onSelectJob={handleSelectJob}
          />
        </Suspense>
      )}

      {detailModalJob !== null && (
        <Suspense fallback={null}>
          <JobDetailModal
            job={detailModalJob}
            onClose={() => setDetailModalJob(null)}
            allJobs={JOBS}
            onSelectJob={handleSelectJob}
          />
        </Suspense>
      )}

      {legalTab !== null && (
        <Suspense fallback={null}>
          <LegalModal
            activeTab={legalTab}
            onClose={() => setLegalTab(null)}
            onChangeTab={setLegalTab}
          />
        </Suspense>
      )}

      {quizOpen && (
        <Suspense fallback={null}>
          <AiQuizModal
            isOpen={quizOpen}
            onClose={handleCloseQuiz}
            jobs={JOBS}
            onSelectJob={handleSelectJob}
          />
        </Suspense>
      )}

      {gameOpen && (
        <Suspense fallback={null}>
          <HigherLowerModal
            isOpen={gameOpen}
            onClose={handleCloseGame}
            jobs={JOBS}
            onSelectJob={handleSelectJob}
          />
        </Suspense>
      )}

      {orientationOpen && (
        <Suspense fallback={null}>
          <OrientationModal
            isOpen={orientationOpen}
            onClose={handleCloseOrientation}
            jobs={JOBS}
            onSelectJob={handleSelectJob}
          />
        </Suspense>
      )}

      {reconversionOpen && (
        <Suspense fallback={null}>
          <ReconversionModal
            isOpen={reconversionOpen}
            onClose={handleCloseReconversion}
            jobs={JOBS}
            initialJob={reconversionInitialJob}
            onSelectJob={handleSelectJob}
            onCompareJobs={handleOpenDuel}
          />
        </Suspense>
      )}
    </>
  );
}
