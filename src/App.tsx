import { Component, type ErrorInfo, type ReactNode, useState } from 'react';
import { DuolingoShell, type AppTab } from '@/components/layout/DuolingoShell';
import { Button } from '@/components/ui/button';
import { FriendsPage } from '@/features/friends/FriendsPage';
import { LearnPathPage } from '@/features/learn/LearnPathPage';
import { QuickLogSheet } from '@/features/log/QuickLogSheet';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { ReviewPage } from '@/features/review/ReviewPage';
import { useAppState } from '@/hooks/useAppState';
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
    console.error('App error:', error, info);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="flex min-h-screen flex-col items-center justify-center bg-background p-6 text-center text-foreground">
          <h1 className="text-lg font-bold">Something went wrong</h1>
          <p className="mt-2 max-w-md text-xs text-muted-foreground">
            {this.state.message}
          </p>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            Reload
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AlgoCadenceApp() {
  const state = useAppState();
  const [tab, setTab] = useState<AppTab>('learn');
  const [logModal, setLogModal] = useState<{
    open: boolean;
    slug: string | null;
    isRevision: boolean;
  }>({ open: false, slug: null, isRevision: false });

  if (!state.authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-emerald-500 border-t-transparent" />
      </div>
    );
  }

  const openQuickLog = (summary: ProblemProgressSummary, isRevision: boolean) => {
    setLogModal({
      open: true,
      slug: summary.problem.slug,
      isRevision,
    });
  };

  const targetSummary = logModal.slug
    ? state.summaryBySlug.get(logModal.slug) ?? null
    : null;
  const targetAttempts = targetSummary
    ? state.attemptsByProblem.get(targetSummary.problem.id) ?? []
    : [];

  return (
    <DuolingoShell
      activeTab={tab}
      onSelectTab={setTab}
      theme={state.theme}
      onToggleTheme={() =>
        state.setTheme(state.theme === 'dark' ? 'light' : 'dark')
      }
      streak={state.streaks.currentStreak}
      activeToday={state.streaks.activeToday}
      xp={state.xp}
      masteredCount={state.totalMastered}
      todayCount={state.todaySolvedDistinct}
      dailyGoal={state.dailyGoal}
      dueReviewCount={
        state.overdueRevisions.length + state.dueTodayRevisions.length
      }
      isCloudMode={state.isCloudMode}
    >
      {state.cloudError && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400">
          Cloud sync note: {state.cloudError}
        </div>
      )}

      {tab === 'learn' && (
        <LearnPathPage
          units={state.units}
          continueTarget={state.continueTarget}
          totalSolved={state.totalSolved}
          onOpenProblem={openQuickLog}
        />
      )}

      {tab === 'review' && (
        <ReviewPage
          overdue={state.overdueRevisions}
          dueToday={state.dueTodayRevisions}
          upcoming={state.upcomingRevisions}
          today={state.today}
          onStartRevision={(s) => openQuickLog(s, true)}
          onReschedule={state.rescheduleRevision}
        />
      )}

      {tab === 'friends' && (
        <FriendsPage
          isCloudMode={state.isCloudMode}
          userId={state.user?.id ?? null}
          profile={state.profile}
          leaderboard={state.leaderboard}
          totalSolved={state.totalSolved}
          totalMastered={state.totalMastered}
          streaks={state.streaks}
          xp={state.xp}
          byDifficulty={state.byDifficulty}
          onToggleLeaderboard={(enabled) =>
            state.updateProfileSettings({ showOnLeaderboard: enabled })
          }
          onGoToProfile={() => setTab('profile')}
        />
      )}

      {tab === 'profile' && (
        <ProfilePage
          user={state.user}
          profile={state.profile}
          isSupabaseConfigured={state.isSupabaseConfigured}
          localGuestAttemptCount={state.localGuestAttemptCount}
          dailyGoal={state.dailyGoal}
          revisionIntervals={state.revisionIntervals}
          theme={state.theme}
          onToggleTheme={() =>
            state.setTheme(state.theme === 'dark' ? 'light' : 'dark')
          }
          onUpdateProfile={state.updateProfileSettings}
          onSyncLocalToCloud={state.syncLocalGuestToCloud}
        />
      )}

      <QuickLogSheet
        open={logModal.open}
        onOpenChange={(open) => setLogModal((prev) => ({ ...prev, open }))}
        summary={targetSummary}
        pastAttempts={targetAttempts}
        revisionIntervals={state.revisionIntervals}
        isRevisionMode={logModal.isRevision}
        onSubmit={state.logAttempt}
      />
    </DuolingoShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AlgoCadenceApp />
    </ErrorBoundary>
  );
}
