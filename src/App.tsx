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
import { CodebookPage } from '@/features/codebook/CodebookPage';
import { FriendsPage } from '@/features/friends/FriendsPage';
import { OverviewPage } from '@/features/overview/OverviewPage';
import { ReviewPage } from '@/features/review/ReviewPage';
import { RoadmapPage } from '@/features/roadmap/RoadmapPage';
import { ProblemWorkspace } from '@/features/workspace/ProblemWorkspace';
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
    if (params.get('resetConfirm') === '1') return 'account';
    if (params.get('addFriend')) return 'friends';
    return 'overview';
  });
  const [initialFriendCode, setInitialFriendCode] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    return params.get('addFriend')?.trim().toUpperCase() ?? '';
  });
  const [emailResetVerified, setEmailResetVerified] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const hasAuthRedirect =
      window.location.hash.includes('access_token') || params.has('code');
    return params.get('resetConfirm') === '1' && hasAuthRedirect;
  });
  const [workspaceTarget, setWorkspaceTarget] = useState<{
    slug: string;
    isRevision: boolean;
    attemptId?: string;
  } | null>(null);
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

  const openProblemWorkspace = (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    attemptId?: string,
  ) => {
    setWorkspaceTarget({
      slug: summary.problem.slug,
      isRevision,
      attemptId,
    });
  };

  const handleNavigate = (next: NavSection) => {
    setWorkspaceTarget(null);
    setSection(next);
  };

  const handleLogSubmit = async (
    input: QuickLogInput,
    meta: {
      xpEarned: number;
      nextDate: string | null;
      isPinned: boolean;
      isCleared: boolean;
    },
  ) => {
    await state.logAttempt(input);
    const title =
      state.summaryBySlug.get(input.problemSlug)?.problem.title ?? 'Attempt saved';
    const subtitle = meta.isCleared
      ? 'Cleared from Review Deck'
      : meta.isPinned
        ? 'Pinned in Review Deck'
        : meta.nextDate
          ? `Recall set for ${meta.nextDate}`
          : 'Saved';
    setCelebration({
      title: `${title} saved`,
      subtitle,
      xpEarned: meta.xpEarned,
      isSolved: input.outcome === 'Solved',
    });
    setWorkspaceTarget(null);
    window.setTimeout(() => setCelebration(null), 3500);
  };

  const targetSummary = workspaceTarget
    ? state.summaryBySlug.get(workspaceTarget.slug) ?? null
    : null;
  const targetAttempts = targetSummary
    ? state.attemptsByProblem.get(targetSummary.problem.id) ?? []
    : [];
  const targetCategory = targetSummary
    ? state.units.find((u) =>
        u.nodes.some((n) => n.slug === targetSummary.problem.slug),
      )?.name
    : undefined;

  const sectionLabelMap: Record<NavSection, string> = {
    overview: 'Overview',
    roadmap: 'Roadmap',
    codebook: 'Codebook',
    review: 'Review Deck',
    activity: 'Timeline',
    friends: 'Friends',
    account: 'Account',
  };

  return (
    <SidebarShell
      activeSection={section}
      onNavigate={handleNavigate}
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

      {workspaceTarget && targetSummary ? (
        <ProblemWorkspace
          summary={targetSummary}
          categoryName={targetCategory}
          pastAttempts={targetAttempts}
          preferredLanguage={state.preferredLanguage}
          revisionIntervals={state.revisionIntervals}
          theme={state.theme}
          isRevisionMode={workspaceTarget.isRevision}
          initialAttemptId={workspaceTarget.attemptId ?? null}
          backLabel={sectionLabelMap[section]}
          onBack={() => setWorkspaceTarget(null)}
          onSubmitAttempt={handleLogSubmit}
          onSetManualRevision={state.setManualRevision}
        />
      ) : (
        <>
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
              onStartAttempt={openProblemWorkspace}
              onNavigate={handleNavigate}
            />
          )}

          {section === 'roadmap' && (
            <RoadmapPage
              units={state.units}
              totalSolved={state.totalSolved}
              onStartAttempt={openProblemWorkspace}
              onSetManualRevision={state.setManualRevision}
            />
          )}

          {section === 'codebook' && (
            <CodebookPage
              attempts={state.activeAttempts}
              units={state.units}
              summaryBySlug={state.summaryBySlug}
              theme={state.theme}
              onUpdateAnnotations={state.updateAttemptAnnotations}
              onOpenProblem={openProblemWorkspace}
              onNavigate={handleNavigate}
            />
          )}

          {section === 'review' && (
            <ReviewPage
              overdue={state.overdueRevisions}
              dueToday={state.dueTodayRevisions}
              pinned={state.pinnedRevisions}
              upcoming={state.upcomingRevisions}
              attemptsByProblem={state.attemptsByProblem}
              today={state.today}
              onStartRevision={(s) => openProblemWorkspace(s, true)}
              onSetManualRevision={state.setManualRevision}
              onNavigateRoadmap={() => handleNavigate('roadmap')}
            />
          )}

          {section === 'activity' && (
            <ActivityPage
              attempts={state.activeAttempts}
              units={state.units}
              summaryBySlug={state.summaryBySlug}
              streaks={state.streaks}
              today={state.today}
              onOpenProblem={openProblemWorkspace}
              onNavigate={handleNavigate}
            />
          )}

          {section === 'friends' && (
            <FriendsPage
              isCloudMode={state.isCloudMode}
              userId={state.user?.id ?? null}
              profile={state.profile}
              leaderboard={state.leaderboard}
              friendConnections={state.friendConnections}
              initialAddCode={initialFriendCode}
              onClearAddCode={() => {
                setInitialFriendCode('');
                const url = new URL(window.location.href);
                url.searchParams.delete('addFriend');
                window.history.replaceState({}, '', url.toString());
              }}
              onFollowByCode={state.followByCode}
              onUnfollow={state.unfollowFriendById}
              onToggleLeaderboard={(enabled) =>
                state.updateProfileSettings({ showOnLeaderboard: enabled })
              }
              onGoToAccount={() => handleNavigate('account')}
            />
          )}

          {section === 'account' && (
            <AccountPage
              user={state.user}
              profile={state.profile}
              isSupabaseConfigured={state.isSupabaseConfigured}
              localGuestAttemptCount={state.localGuestAttemptCount}
              dailyGoal={state.dailyGoal}
              preferredLanguage={state.preferredLanguage}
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
        </>
      )}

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
