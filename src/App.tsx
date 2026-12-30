import { useState } from 'react';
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

export default function App() {
  const [activeJob, setActiveJob] = useState<JobEntry | null>(null);
  const [detailModalJob, setDetailModalJob] = useState<JobEntry | null>(null);
  const [rankingsMode, setRankingsMode] = useState<'risk' | 'safe' | null>(null);
  const [horizonOpen, setHorizonOpen] = useState(false);
  const [legalTab, setLegalTab] = useState<LegalTab | null>(null);

  const handleSelectJob = (job: JobEntry) => {
    setRankingsMode(null);
    setHorizonOpen(false);
    setDetailModalJob(null);
    setActiveJob(job);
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
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <>
      <KofiTopBanner />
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
