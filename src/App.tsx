import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import { AppShell, type NavSection } from '@/components/layout/AppShell';
import { Button } from '@/components/ui/button';
import { repository } from '@/db/repository';
import { AttemptModal } from '@/features/attempts/AttemptModal';
import { ProblemDetailDialog } from '@/features/attempts/ProblemDetailDialog';
import { DailyPracticePage } from '@/features/daily-practice/DailyPracticePage';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { ProblemJournalPage } from '@/features/problem-journal/ProblemJournalPage';
import { RevisionQueuePage } from '@/features/revision-queue/RevisionQueuePage';
import { RoadmapsPage } from '@/features/roadmaps/RoadmapsPage';
import { SettingsPage } from '@/features/settings/SettingsPage';
import { useDashboardData } from '@/hooks/useDashboardData';
import type { ProblemProgressSummary } from '@/types/domain';

class ErrorBoundary extends Component<
  { children: ReactNode },
  { hasError: boolean; message: string }
> {
  constructor(props: { children: ReactNode }) {
    super(props);
    this.state = { hasError: false, message: '' };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Dashboard error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground">
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 max-w-md text-xs text-muted-foreground">
            {this.state.message}
          </p>
          <Button
            className="mt-4"
            onClick={() => window.location.reload()}
          >
            Reload Application
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function DashboardApp() {
  const { isLoading, seedError, data } = useDashboardData();
  const [section, setSection] = useState<NavSection>('overview');

  // Shared Modals State
  const [attemptModalState, setAttemptModalState] = useState<{
    open: boolean;
    problemId: string | null;
    isRevision: boolean;
    initialMinutes?: number;
  }>({ open: false, problemId: null, isRevision: false });

  const [detailProblemId, setDetailProblemId] = useState<string | null>(null);

  const theme = data?.settings.theme ?? 'dark';

  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [theme]);

  if (seedError) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center">
        <h1 className="text-lg font-semibold text-rose-500">
          Local Storage Initialization Failed
        </h1>
        <p className="mt-2 max-w-md text-xs text-muted-foreground">{seedError}</p>
      </div>
    );
  }

  if (isLoading || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="space-y-2 text-center">
          <div className="mx-auto h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
          <p className="text-xs text-muted-foreground">
            Loading local DSA learning workspace...
          </p>
        </div>
      </div>
    );
  }

  const openAttemptModal = (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    initialMinutes?: number,
  ) => {
    setAttemptModalState({
      open: true,
      problemId: summary.problem.id,
      isRevision,
      initialMinutes,
    });
  };

  const openDetailModal = (summary: ProblemProgressSummary) => {
    setDetailProblemId(summary.problem.id);
  };

  const attemptTargetSummary = attemptModalState.problemId
    ? data.summaryByProblem.get(attemptModalState.problemId) ?? null
    : null;
  const attemptTargetHistory = attemptModalState.problemId
    ? data.attemptsByProblem.get(attemptModalState.problemId) ?? []
    : [];

  const detailSummary = detailProblemId
    ? data.summaryByProblem.get(detailProblemId) ?? null
    : null;
  const detailAttempts = detailProblemId
    ? data.attemptsByProblem.get(detailProblemId) ?? []
    : [];

  return (
    <AppShell
      activeSection={section}
      onNavigate={setSection}
      theme={data.settings.theme}
      onToggleTheme={() =>
        void repository.updateSettings({
          theme: data.settings.theme === 'dark' ? 'light' : 'dark',
        })
      }
      activeRoadmapName={data.activeRoadmap?.name ?? 'No Roadmap'}
      dueTodayCount={data.dueTodayRevisions.length}
      overdueCount={data.overdueRevisions.length}
      currentStreak={data.streaks.currentStreak}
    >
      {section === 'overview' && (
        <OverviewPage
          activeRoadmap={data.activeRoadmap}
          roadmapProblems={data.activeRoadmapProblems}
          attempts={data.problemAttempts}
          revisionHistory={data.revisionHistory}
          overdueRevisions={data.overdueRevisions}
          dueTodayRevisions={data.dueTodayRevisions}
          recommendedNew={data.recommendedNew}
          streaks={data.streaks}
          totalPracticeMinutes={data.totalPracticeMinutes}
          analytics={data.analytics}
          weeklyReport={data.weeklyReport}
          today={data.today}
          settings={data.settings}
          onStartAttempt={openAttemptModal}
          onOpenDetail={openDetailModal}
          onNavigate={setSection}
        />
      )}

      {section === 'roadmaps' && (
        <RoadmapsPage
          activeRoadmap={data.activeRoadmap}
          categories={data.activeCategories}
          roadmapProblems={data.activeRoadmapProblems}
          today={data.today}
          onStartAttempt={openAttemptModal}
          onOpenDetail={openDetailModal}
        />
      )}

      {section === 'daily-practice' && (
        <DailyPracticePage
          today={data.today}
          settings={data.settings}
          overdueRevisions={data.overdueRevisions}
          dueTodayRevisions={data.dueTodayRevisions}
          recommendedNew={data.recommendedNew}
          attempts={data.problemAttempts}
          problems={data.problems}
          dailyJournals={data.dailyJournals}
          onStartAttempt={openAttemptModal}
          onOpenDetail={openDetailModal}
        />
      )}

      {section === 'revision-queue' && (
        <RevisionQueuePage
          overdue={data.overdueRevisions}
          dueToday={data.dueTodayRevisions}
          upcoming={data.upcomingRevisions}
          revisionHistory={data.revisionHistory}
          problems={data.problems}
          today={data.today}
          onStartRevision={(s) => openAttemptModal(s, true)}
          onOpenDetail={openDetailModal}
        />
      )}

      {section === 'problem-journal' && (
        <ProblemJournalPage
          categories={data.activeCategories}
          roadmapProblems={data.activeRoadmapProblems}
          weaknessTags={data.weaknessTags}
          today={data.today}
          onStartAttempt={openAttemptModal}
          onOpenDetail={openDetailModal}
        />
      )}

      {section === 'settings' && (
        <SettingsPage
          settings={data.settings}
          weaknessTags={data.weaknessTags}
        />
      )}

      <AttemptModal
        open={attemptModalState.open}
        onOpenChange={(open) =>
          setAttemptModalState((prev) => ({ ...prev, open }))
        }
        summary={attemptTargetSummary}
        pastAttempts={attemptTargetHistory}
        weaknessTags={data.weaknessTags}
        settings={data.settings}
        isRevisionMode={attemptModalState.isRevision}
        initialMinutes={attemptModalState.initialMinutes}
      />

      <ProblemDetailDialog
        open={detailProblemId !== null}
        onOpenChange={(open) => !open && setDetailProblemId(null)}
        summary={detailSummary}
        attempts={detailAttempts}
        weaknessTags={data.weaknessTags}
        settings={data.settings}
        onLogAttempt={(s) => openAttemptModal(s, s.attemptCount > 0)}
      />
    </AppShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <DashboardApp />
    </ErrorBoundary>
  );
}
