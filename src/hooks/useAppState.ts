import { useCallback, useEffect, useMemo, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import { useLiveQuery } from 'dexie-react-hooks';
import { NEETCODE_150_CATEGORIES } from '@/data/neetcode150';
import { db, ensureSeeded } from '@/db/database';
import { repository, type ManualRevisionPlan } from '@/db/repository';
import {
  computeSummaryStatsForProfile,
  fetchCloudSnapshot,
  fetchFriendConnections,
  fetchFriendsLeaderboard,
  followFriendByCode,
  recordCloudAttempt,
  rescheduleCloudRevision,
  resetCloudProgress,
  setCloudManualRevision,
  unfollowFriend,
  updateCloudAttemptAnnotations,
  updateCloudProfile,
  type CloudProfile,
  type FriendConnection,
  type LeaderboardEntry,
} from '@/db/cloudSync';
import { getTodayLocalDate } from '@/domain/dates';
import { buildProblemProgressSummary, prioritizeRevisionQueue } from '@/domain/srs';
import { computeStreaks } from '@/domain/streaks';
import { computeTotalXp } from '@/domain/xp';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type {
  AssistanceLevel,
  AttemptOutcome,
  ConfidenceRating,
  Difficulty,
  Problem,
  ProblemAttempt,
  ProblemProgressSummary,
  ProgrammingLanguage,
  ReferenceLink,
  RevisionSchedule,
  ThemeMode,
} from '@/types/domain';

export interface UnitNode {
  slug: string;
  problemId: string;
  summary: ProblemProgressSummary;
  categoryName: string;
  unitNumber: number;
  isNextRecommended: boolean;
}

export interface LearningUnit {
  id: string;
  unitNumber: number;
  name: string;
  description: string;
  nodes: UnitNode[];
  solvedCount: number;
  masteredCount: number;
  totalCount: number;
}

export interface QuickLogInput {
  problemSlug: string;
  timeSpentMinutes: number;
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  confidence: ConfidenceRating;
  shortNote: string;
  referenceLinks?: ReferenceLink[];
  solutionCode?: string;
  language?: ProgrammingLanguage;
  customTags?: string[];
  aiSummary?: string;
  codeExplanation?: string;
  isRevisionAttempt: boolean;
  revealedPreviousSolution: boolean;
  manualRevision?: ManualRevisionPlan;
}

export function useAppState() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(!isSupabaseConfigured);
  const [cloudLoading, setCloudLoading] = useState(false);
  const [cloudError, setCloudError] = useState<string | null>(null);
  const [cloudData, setCloudData] = useState<{
    profile: CloudProfile;
    attempts: ProblemAttempt[];
    schedules: RevisionSchedule[];
  } | null>(null);
  const [leaderboard, setLeaderboard] = useState<LeaderboardEntry[]>([]);
  const [friendConnections, setFriendConnections] = useState<FriendConnection[]>([]);
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('algocadence-theme');
    return saved === 'light' ? 'light' : 'dark';
  });

  // Ensure local IndexedDB is ready for guest/offline fallback
  const [localSeeded, setLocalSeeded] = useState(false);
  useEffect(() => {
    ensureSeeded()
      .then(() => setLocalSeeded(true))
      .catch(() => setLocalSeeded(true));
  }, []);

  const localData = useLiveQuery(async () => {
    if (!localSeeded) return null;
    const [attempts, schedules, settings] = await Promise.all([
      db.problemAttempts.toArray(),
      db.revisionSchedules.toArray(),
      db.settings.get('default'),
    ]);
    return { attempts, schedules, settings: settings ?? null };
  }, [localSeeded]);

  // Listen to Supabase auth changes
  useEffect(() => {
    if (!supabase) {
      setAuthReady(true);
      return;
    }

    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null);
      setAuthReady(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, session) => {
      setUser(session?.user ?? null);
      setAuthReady(true);
    });

    return () => subscription.unsubscribe();
  }, []);

  const refreshCloud = useCallback(async (activeUser: User) => {
    setCloudLoading(true);
    setCloudError(null);
    try {
      const [snapshot, board, connections] = await Promise.all([
        fetchCloudSnapshot(activeUser),
        fetchFriendsLeaderboard().catch(() => [] as LeaderboardEntry[]),
        fetchFriendConnections().catch(() => [] as FriendConnection[]),
      ]);
      setCloudData(snapshot);
      setLeaderboard(board);
      setFriendConnections(connections);
    } catch (err: unknown) {
      setCloudError(err instanceof Error ? err.message : 'Failed to sync cloud data');
    } finally {
      setCloudLoading(false);
    }
  }, []);

  useEffect(() => {
    if (user) {
      void refreshCloud(user);
    } else {
      setCloudData(null);
      setLeaderboard([]);
      setFriendConnections([]);
    }
  }, [user, refreshCloud]);

  // Apply theme class to <html>
  useEffect(() => {
    const root = document.documentElement;
    if (theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    localStorage.setItem('algocadence-theme', theme);
  }, [theme]);

  const today = getTodayLocalDate();
  const isCloudMode = Boolean(user && cloudData);

  const activeAttempts = useMemo(
    () => (isCloudMode ? cloudData?.attempts ?? [] : localData?.attempts ?? []),
    [isCloudMode, cloudData?.attempts, localData?.attempts],
  );

  const activeSchedules = useMemo(
    () => (isCloudMode ? cloudData?.schedules ?? [] : localData?.schedules ?? []),
    [isCloudMode, cloudData?.schedules, localData?.schedules],
  );

  const dailyGoal = isCloudMode
    ? cloudData?.profile.dailyGoal ?? 1
    : localData?.settings?.dailyProblemTarget ?? 1;

  const preferredLanguage: ProgrammingLanguage = isCloudMode
    ? cloudData?.profile.preferredLanguage ?? 'javascript'
    : localData?.settings?.defaultLanguage ?? 'javascript';

  const revisionIntervals = useMemo(
    () =>
      isCloudMode
        ? cloudData?.profile.revisionIntervals ?? [1, 3, 7, 14, 30]
        : localData?.settings?.revisionIntervalsDays ?? [1, 3, 7, 14, 30],
    [isCloudMode, cloudData?.profile.revisionIntervals, localData?.settings?.revisionIntervalsDays],
  );

  const derived = useMemo(() => {
    const attemptsByProblem = new Map<string, ProblemAttempt[]>();
    for (const a of activeAttempts) {
      const arr = attemptsByProblem.get(a.problemId) ?? [];
      arr.push(a);
      attemptsByProblem.set(a.problemId, arr);
    }
    const scheduleByProblem = new Map(
      activeSchedules.map((s) => [s.problemId, s]),
    );

    const allSummaries: ProblemProgressSummary[] = [];
    const summaryBySlug = new Map<string, ProblemProgressSummary>();

    const rawUnits = NEETCODE_150_CATEGORIES.map((cat, idx) => {
      const nodes: UnitNode[] = cat.problems.map((p) => {
        const problemId = `prob-${p.slug}`;
        const problemObj: Problem = {
          id: problemId,
          slug: p.slug,
          title: p.title,
          difficulty: p.difficulty,
          leetcodeUrl: p.leetcodeUrl,
          neetcodeUrl: p.neetcodeUrl,
          patterns: p.patterns,
          tags: p.tags,
          createdAt: '',
          updatedAt: '',
        };
        const summary = buildProblemProgressSummary(
          problemObj,
          attemptsByProblem.get(problemId) ?? [],
          scheduleByProblem.get(problemId) ?? null,
          today,
        );
        allSummaries.push(summary);
        summaryBySlug.set(p.slug, summary);

        return {
          slug: p.slug,
          problemId,
          summary,
          categoryName: cat.name,
          unitNumber: idx + 1,
          isNextRecommended: false,
        };
      });

      const solvedCount = nodes.filter(
        (n) =>
          n.summary.status === 'Solved' ||
          n.summary.status === 'Mastered' ||
          n.summary.status === 'Learning',
      ).length;
      const masteredCount = nodes.filter(
        (n) => n.summary.status === 'Mastered',
      ).length;

      return {
        id: cat.id,
        unitNumber: idx + 1,
        name: cat.name,
        description: cat.description,
        nodes,
        solvedCount,
        masteredCount,
        totalCount: nodes.length,
      };
    });

    // Mark the first "Not Started" problem in roadmap order as the next stepping stone
    let nextNewNode: UnitNode | null = null;
    for (const unit of rawUnits) {
      for (const node of unit.nodes) {
        if (node.summary.status === 'Not Started') {
          node.isNextRecommended = true;
          nextNewNode = node;
          break;
        }
      }
      if (nextNewNode) break;
    }

    const overdueRevisions = prioritizeRevisionQueue(
      allSummaries.filter((s) => s.revisionBucket === 'overdue'),
    );
    const dueTodayRevisions = prioritizeRevisionQueue(
      allSummaries.filter((s) => s.revisionBucket === 'due_today'),
    );
    const upcomingRevisions = [...allSummaries]
      .filter((s) => s.revisionBucket === 'upcoming')
      .sort((a, b) =>
        (a.nextRevisionDate ?? '').localeCompare(b.nextRevisionDate ?? ''),
      );
    const pinnedRevisions = [...allSummaries]
      .filter((s) => s.revisionBucket === 'pinned')
      .sort((a, b) => a.problem.title.localeCompare(b.problem.title));

    const streaks = computeStreaks(activeAttempts, today);
    const xp = computeTotalXp(activeAttempts);

    const todaySolvedDistinct = new Set(
      activeAttempts
        .filter((a) => a.localDate === today && a.outcome === 'Solved')
        .map((a) => a.problemId),
    ).size;

    const totalSolved = allSummaries.filter(
      (s) =>
        s.status === 'Solved' || s.status === 'Mastered' || s.status === 'Learning',
    ).length;
    const totalMastered = allSummaries.filter(
      (s) => s.status === 'Mastered',
    ).length;

    const byDifficulty = (['Easy', 'Medium', 'Hard'] as Difficulty[]).map((diff) => {
      const list = allSummaries.filter((s) => s.problem.difficulty === diff);
      const solved = list.filter(
        (s) =>
          s.status === 'Solved' || s.status === 'Mastered' || s.status === 'Learning',
      ).length;
      return { difficulty: diff, solved, total: list.length };
    });

    // Primary "Continue" lesson: overdue review -> due today review -> next new stepping stone
    const continueTarget: {
      summary: ProblemProgressSummary;
      isRevision: boolean;
      label: string;
    } | null = overdueRevisions[0]
      ? {
          summary: overdueRevisions[0],
          isRevision: true,
          label: `Overdue ${overdueRevisions[0].daysOverdue}d`,
        }
      : dueTodayRevisions[0]
        ? {
            summary: dueTodayRevisions[0],
            isRevision: true,
            label: 'Due Today',
          }
        : nextNewNode
          ? {
              summary: nextNewNode.summary,
              isRevision: false,
              label: `Unit ${nextNewNode.unitNumber}: ${nextNewNode.categoryName}`,
            }
          : null;

    return {
      units: rawUnits,
      allSummaries,
      summaryBySlug,
      attemptsByProblem,
      overdueRevisions,
      dueTodayRevisions,
      upcomingRevisions,
      pinnedRevisions,
      streaks,
      xp,
      todaySolvedDistinct,
      totalSolved,
      totalMastered,
      byDifficulty,
      continueTarget,
    };
  }, [activeAttempts, activeSchedules, today]);

  const logAttempt = useCallback(
    async (input: QuickLogInput) => {
      const problemId = `prob-${input.problemSlug}`;
      const currentSchedule =
        activeSchedules.find((s) => s.problemId === problemId) ?? null;

      if (user && isCloudMode) {
        await recordCloudAttempt({
          userId: user.id,
          problemSlug: input.problemSlug,
          timeSpentMinutes: input.timeSpentMinutes,
          outcome: input.outcome,
          assistanceLevel: input.assistanceLevel,
          confidence: input.confidence,
          shortNote: input.shortNote,
          referenceLinks: input.referenceLinks,
          solutionCode: input.solutionCode,
          language: input.language ?? preferredLanguage,
          customTags: input.customTags,
          aiSummary: input.aiSummary,
          codeExplanation: input.codeExplanation,
          isRevisionAttempt: input.isRevisionAttempt,
          revealedPreviousSolution: input.revealedPreviousSolution,
          manualRevision: input.manualRevision,
          currentSchedule,
          revisionIntervals,
          existingAttempts: activeAttempts,
          existingSchedules: activeSchedules,
        });
        await refreshCloud(user);
      } else {
        await repository.recordAttempt({
          problemId,
          timeSpentMinutes: input.timeSpentMinutes,
          outcome: input.outcome,
          assistanceLevel: input.assistanceLevel,
          confidence: input.confidence,
          weaknessTagIds: [],
          shortNote: input.shortNote,
          referenceLinks: input.referenceLinks,
          solutionCode: input.solutionCode,
          language: input.language ?? preferredLanguage,
          customTags: input.customTags,
          aiSummary: input.aiSummary,
          codeExplanation: input.codeExplanation,
          isRevisionAttempt: input.isRevisionAttempt,
          revealedPreviousSolution: input.revealedPreviousSolution,
          manualRevision: input.manualRevision,
        });
      }
    },
    [
      user,
      isCloudMode,
      activeSchedules,
      revisionIntervals,
      preferredLanguage,
      activeAttempts,
      refreshCloud,
    ],
  );

  const updateAttemptAnnotations = useCallback(
    async (
      attemptId: string,
      patch: {
        shortNote?: string;
        customTags?: string[];
        aiSummary?: string;
        codeExplanation?: string;
        aiChat?: import('@/types/domain').CodeChatMessage[];
        hiddenInCodebook?: boolean;
      },
    ) => {
      if (user && isCloudMode) {
        const previousSnapshot = cloudData;
        // Optimistic update so Hide / Tag / Notes / Chat feel instant
        setCloudData((prev) => {
          if (!prev) return prev;
          return {
            ...prev,
            attempts: prev.attempts.map((a) => {
              if (a.id !== attemptId) return a;
              return {
                ...a,
                ...(patch.shortNote !== undefined
                  ? { shortNote: patch.shortNote.trim() }
                  : {}),
                ...(patch.customTags !== undefined
                  ? {
                      customTags:
                        patch.customTags.length > 0 ? patch.customTags : undefined,
                    }
                  : {}),
                ...(patch.aiSummary !== undefined
                  ? { aiSummary: patch.aiSummary.trim() || undefined }
                  : {}),
                ...(patch.codeExplanation !== undefined
                  ? { codeExplanation: patch.codeExplanation.trim() || undefined }
                  : {}),
                ...(patch.aiChat !== undefined
                  ? { aiChat: patch.aiChat.length > 0 ? patch.aiChat : undefined }
                  : {}),
                ...(patch.hiddenInCodebook !== undefined
                  ? { hiddenInCodebook: patch.hiddenInCodebook }
                  : {}),
              };
            }),
          };
        });

        try {
          setCloudError(null);
          await updateCloudAttemptAnnotations(user.id, attemptId, patch);
          void refreshCloud(user);
        } catch (err: unknown) {
          setCloudData(previousSnapshot);
          const msg =
            err instanceof Error ? err.message : 'Failed to update submission';
          setCloudError(msg);
          throw err;
        }
      } else {
        await repository.updateAttemptAnnotations(attemptId, patch);
      }
    },
    [user, isCloudMode, cloudData, refreshCloud],
  );

  const setManualRevision = useCallback(
    async (
      problemSlug: string,
      plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
    ) => {
      if (user && isCloudMode) {
        await setCloudManualRevision(user.id, problemSlug, plan);
        await refreshCloud(user);
      } else {
        await repository.setManualRevision(`prob-${problemSlug}`, plan);
      }
    },
    [user, isCloudMode, refreshCloud],
  );

  const rescheduleRevision = useCallback(
    async (problemSlug: string, newDate: string) => {
      if (user && isCloudMode) {
        await rescheduleCloudRevision(user.id, problemSlug, newDate);
        await refreshCloud(user);
      } else {
        await repository.rescheduleRevision(`prob-${problemSlug}`, newDate);
      }
    },
    [user, isCloudMode, refreshCloud],
  );

  const updateProfileSettings = useCallback(
    async (
      patch: Partial<{
        displayName: string;
        dailyGoal: number;
        showOnLeaderboard: boolean;
        preferredLanguage: ProgrammingLanguage;
        revisionIntervals: number[];
      }>,
    ) => {
      if (user && isCloudMode) {
        await updateCloudProfile(user.id, patch);
        await refreshCloud(user);
      } else {
        await repository.updateSettings({
          ...(patch.dailyGoal !== undefined ? { dailyProblemTarget: patch.dailyGoal } : {}),
          ...(patch.preferredLanguage !== undefined
            ? { defaultLanguage: patch.preferredLanguage }
            : {}),
          ...(patch.revisionIntervals !== undefined
            ? { revisionIntervalsDays: patch.revisionIntervals }
            : {}),
        });
      }
    },
    [user, isCloudMode, refreshCloud],
  );

  const syncLocalGuestToCloud = useCallback(async () => {
    if (!user || !supabase || !localData || localData.attempts.length === 0) return 0;

    const existingSet = new Set(
      activeAttempts.map((a) => `${a.problemId}::${a.attemptedAt}`),
    );
    const toUpload = localData.attempts.filter(
      (a) => !existingSet.has(`${a.problemId}::${a.attemptedAt}`),
    );
    if (toUpload.length === 0) return 0;

    const rows = toUpload.map((a) => ({
      user_id: user.id,
      problem_slug: a.problemId.replace(/^prob-/, ''),
      attempted_at: a.attemptedAt,
      local_date: a.localDate,
      time_spent_minutes: a.timeSpentMinutes,
      outcome: a.outcome,
      assistance_level: a.assistanceLevel,
      confidence: a.confidence,
      short_note: a.shortNote,
      solution_code: a.solutionCode?.trim() ? a.solutionCode : null,
      language: a.language ?? 'javascript',
      reference_links: a.referenceLinks ?? [],
      custom_tags: a.customTags ?? [],
      ai_summary: a.aiSummary?.trim() ? a.aiSummary.trim() : null,
      code_explanation: a.codeExplanation?.trim()
        ? a.codeExplanation.trim()
        : null,
      is_revision_attempt: a.isRevisionAttempt,
      revealed_previous_solution: a.revealedPreviousSolution,
    }));

    const { error } = await supabase.from('problem_attempts').insert(rows);
    if (error) throw error;

    // Also upload any local revision schedules
    if (localData.schedules.length > 0) {
      const schedRows = localData.schedules.map((s) => ({
        user_id: user.id,
        problem_slug: s.problemId.replace(/^prob-/, ''),
        status: s.status,
        interval_index: s.intervalIndex,
        current_interval_days: s.currentIntervalDays,
        next_revision_date: s.nextRevisionDate,
        last_reviewed_date: s.lastReviewedDate,
        consecutive_success_count: s.consecutiveSuccessCount,
        reset_count: s.resetCount,
        updated_at: s.updatedAt,
      }));
      await supabase
        .from('revision_schedules')
        .upsert(schedRows, { onConflict: 'user_id,problem_slug' });
    }

    const mergedAttempts = [...activeAttempts, ...toUpload];
    const stats = computeSummaryStatsForProfile(
      mergedAttempts,
      localData.schedules,
      today,
    );
    await supabase
      .from('profiles')
      .update({
        current_streak: stats.currentStreak,
        longest_streak: stats.longestStreak,
        solved_count: stats.solvedCount,
        mastered_count: stats.masteredCount,
        xp: stats.xp,
        last_active_date: stats.lastActiveDate,
      })
      .eq('id', user.id);

    await refreshCloud(user);
    return toUpload.length;
  }, [user, localData, activeAttempts, today, refreshCloud]);

  const resetAllProgress = useCallback(async () => {
    if (user && isCloudMode) {
      await resetCloudProgress(user.id);
      await refreshCloud(user);
    }
    await db.transaction(
      'rw',
      [db.problemAttempts, db.revisionSchedules, db.revisionHistory],
      async () => {
        await Promise.all([
          db.problemAttempts.clear(),
          db.revisionSchedules.clear(),
          db.revisionHistory.clear(),
        ]);
      },
    );
  }, [user, isCloudMode, refreshCloud]);

  return {
    authReady,
    user,
    isCloudMode,
    isSupabaseConfigured,
    cloudLoading,
    cloudError,
    profile: cloudData?.profile ?? null,
    leaderboard,
    friendConnections,
    localGuestAttemptCount: localData?.attempts.length ?? 0,
    dailyGoal,
    preferredLanguage,
    revisionIntervals,
    theme,
    setTheme: setThemeState,
    today,
    activeAttempts,
    ...derived,
    logAttempt,
    updateAttemptAnnotations,
    rescheduleRevision,
    setManualRevision,
    followByCode: async (code: string) => {
      if (!user) throw new Error('Sign in required');
      const res = await followFriendByCode(code);
      await refreshCloud(user);
      return res;
    },
    unfollowFriendById: async (targetUserId: string) => {
      if (!user) return;
      await unfollowFriend(user.id, targetUserId);
      await refreshCloud(user);
    },
    updateProfileSettings,
    syncLocalGuestToCloud,
    resetAllProgress,
    refreshCloud: () => (user ? refreshCloud(user) : Promise.resolve()),
  };
}
