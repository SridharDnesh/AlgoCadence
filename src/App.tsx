import { Component, type ErrorInfo, type ReactNode, useEffect, useState } from 'react';
import { SidebarShell, type NavSection } from '@/components/layout/SidebarShell';
import {
  CelebrationToast,
  type CelebrationState,
} from '@/components/shared/CelebrationToast';
import { ChangelogModal } from '@/components/shared/ChangelogModal';
import { Button } from '@/components/ui/button';
import {
  APP_VERSION,
  hasSeenVersion,
  markVersionSeen,
} from '@/data/changelog';
import { AccountPage } from '@/features/account/AccountPage';
import { ActivityPage } from '@/features/activity/ActivityPage';
import { FriendsPage } from '@/features/friends/FriendsPage';
import { AttemptModal } from '@/features/log/AttemptModal';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { ReviewPage } from '@/features/review/ReviewPage';
import { RoadmapPage } from '@/features/roadmap/RoadmapPage';
import { useAppState, type QuickLogInput } from '@/hooks/useAppState';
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
          <h1 className="text-lg font-semibold">Something went wrong</h1>
          <p className="mt-2 max-w-md text-xs text-muted-foreground">
            {this.state.message}
          </p>
          <Button className="mt-4" onClick={() => window.location.reload()}>
            Reload Application
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}

function AlgoCadenceApp() {
  const state = useAppState();
  const [section, setSection] = useState<NavSection>(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('resetConfirm') === '1' ? 'account' : 'overview';
  });
  const [emailResetVerified, setEmailResetVerified] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const hasAuthRedirect =
      window.location.hash.includes('access_token') || params.has('code');
    return params.get('resetConfirm') === '1' && hasAuthRedirect;
  });
  const [attemptModal, setAttemptModal] = useState<{
    open: boolean;
    slug: string | null;
    isRevision: boolean;
  }>({ open: false, slug: null, isRevision: false });
  const [celebration, setCelebration] = useState<CelebrationState | null>(null);
  const [changelogModal, setChangelogModal] = useState<{
    open: boolean;
    showAll: boolean;
  }>({ open: false, showAll: false });

  useEffect(() => {
    if (emailResetVerified && state.user) {
      setSection('account');
    }
  }, [emailResetVerified, state.user]);

  useEffect(() => {
    if (state.authReady && !emailResetVerified && !hasSeenVersion(APP_VERSION)) {
      markVersionSeen(APP_VERSION);
      setChangelogModal({ open: true, showAll: false });
    }
  }, [state.authReady, emailResetVerified]);

  if (!state.authReady) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-8 animate-spin rounded-full border-2 border-primary border-t-transparent" />
      </div>
    );
  }

  const openAttemptModal = (summary: ProblemProgressSummary, isRevision: boolean) => {
    setAttemptModal({
      open: true,
      slug: summary.problem.slug,
      isRevision,
    });
  };

  const handleLogSubmit = async (
    input: QuickLogInput,
    meta: { xpEarned: number; nextDays: number; isMastered: boolean },
  ) => {
    await state.logAttempt(input);
    const title = state.summaryBySlug.get(input.problemSlug)?.problem.title ?? 'Attempt saved';
    setCelebration({
      title: meta.isMastered ? `${title} — Mastered!` : `${title} logged`,
      subtitle: `Next review in ${meta.nextDays} day${meta.nextDays === 1 ? '' : 's'}`,
      xpEarned: meta.xpEarned,
      isSolved: input.outcome === 'Solved',
    });
    window.setTimeout(() => setCelebration(null), 3500);
  };

  const targetSummary = attemptModal.slug
    ? state.summaryBySlug.get(attemptModal.slug) ?? null
    : null;
  const targetAttempts = targetSummary
    ? state.attemptsByProblem.get(targetSummary.problem.id) ?? []
    : [];

  return (
    <SidebarShell
      activeSection={section}
      onNavigate={setSection}
      theme={state.theme}
      onToggleTheme={() =>
        state.setTheme(state.theme === 'dark' ? 'light' : 'dark')
      }
      dueCount={state.overdueRevisions.length + state.dueTodayRevisions.length}
      overdueCount={state.overdueRevisions.length}
      currentStreak={state.streaks.currentStreak}
      activeToday={state.streaks.activeToday}
      xp={state.xp}
      isCloudMode={state.isCloudMode}
      onOpenChangelog={() => setChangelogModal({ open: true, showAll: true })}
    >
      {state.cloudError && (
        <div className="mb-4 rounded-lg border border-rose-500/30 bg-rose-500/10 px-3.5 py-2 text-xs text-rose-400">
          Cloud sync note: {state.cloudError}
        </div>
      )}

      {section === 'overview' && (
        <OverviewPage
          units={state.units}
          allSummaries={state.allSummaries}
          attempts={state.activeAttempts}
          today={state.today}
          overdueRevisions={state.overdueRevisions}
          dueTodayRevisions={state.dueTodayRevisions}
          continueTarget={state.continueTarget}
          streaks={state.streaks}
          xp={state.xp}
          todaySolvedDistinct={state.todaySolvedDistinct}
          dailyGoal={state.dailyGoal}
          totalSolved={state.totalSolved}
          totalMastered={state.totalMastered}
          byDifficulty={state.byDifficulty}
          onStartAttempt={openAttemptModal}
          onNavigate={setSection}
        />
      )}

      {section === 'roadmap' && (
        <RoadmapPage
          units={state.units}
          totalSolved={state.totalSolved}
          onStartAttempt={openAttemptModal}
        />
      )}

      {section === 'review' && (
        <ReviewPage
          overdue={state.overdueRevisions}
          dueToday={state.dueTodayRevisions}
          upcoming={state.upcomingRevisions}
          today={state.today}
          onStartRevision={(s) => openAttemptModal(s, true)}
          onReschedule={state.rescheduleRevision}
        />
      )}

      {section === 'activity' && (
        <ActivityPage
          attempts={state.activeAttempts}
          units={state.units}
          summaryBySlug={state.summaryBySlug}
          streaks={state.streaks}
          today={state.today}
          onOpenProblem={openAttemptModal}
          onNavigate={setSection}
        />
      )}

      {section === 'friends' && (
        <FriendsPage
          isCloudMode={state.isCloudMode}
          userId={state.user?.id ?? null}
          profile={state.profile}
          leaderboard={state.leaderboard}
          onToggleLeaderboard={(enabled) =>
            state.updateProfileSettings({ showOnLeaderboard: enabled })
          }
          onGoToAccount={() => setSection('account')}
        />
      )}

      {section === 'account' && (
        <AccountPage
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
          onResetProgress={state.resetAllProgress}
          initialResetDialogOpen={emailResetVerified}
          emailLinkVerifiedForReset={emailResetVerified}
          onClearResetConfirmUrl={() => {
            setEmailResetVerified(false);
            const url = new URL(window.location.href);
            url.searchParams.delete('resetConfirm');
            window.history.replaceState({}, '', url.toString());
          }}
        />
      )}

      <AttemptModal
        open={attemptModal.open}
        onOpenChange={(open) => setAttemptModal((prev) => ({ ...prev, open }))}
        summary={targetSummary}
        pastAttempts={targetAttempts}
        revisionIntervals={state.revisionIntervals}
        theme={state.theme}
        isRevisionMode={attemptModal.isRevision}
        onSubmit={handleLogSubmit}
      />

      <CelebrationToast celebration={celebration} />

      <ChangelogModal
        open={changelogModal.open}
        onOpenChange={(open) =>
          setChangelogModal((prev) => ({ ...prev, open }))
        }
        initialShowAll={changelogModal.showAll}
      />
    </SidebarShell>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AlgoCadenceApp />
    </ErrorBoundary>
  );
}
