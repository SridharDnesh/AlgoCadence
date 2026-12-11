import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, ensureSeeded } from '@/db/database';
import { getTodayLocalDate } from '@/domain/dates';
import { computeAnalyticsSummary, generateWeeklyReport } from '@/domain/analytics';
import { buildProblemProgressSummary, prioritizeRevisionQueue } from '@/domain/srs';
import { computeStreaks } from '@/domain/streaks';
import type {
  ProblemAttempt,
  ProblemProgressSummary,
  RoadmapProblemWithContext,
  UserSettings,
} from '@/types/domain';

export function useDashboardData() {
  const [seeded, setSeeded] = useState(false);
  const [seedError, setSeedError] = useState<string | null>(null);

  useEffect(() => {
    let mounted = true;
    ensureSeeded()
      .then(() => {
        if (mounted) setSeeded(true);
      })
      .catch((err: unknown) => {
        if (mounted) {
          setSeedError(err instanceof Error ? err.message : 'Failed to initialize database');
        }
      });
    return () => {
      mounted = false;
    };
  }, []);

  const raw = useLiveQuery(async () => {
    if (!seeded) return null;
    const [
      roadmaps,
      roadmapCategories,
      roadmapProblems,
      problems,
      problemAttempts,
      revisionSchedules,
      revisionHistory,
      dailyJournals,
      weaknessTags,
      settingsArr,
    ] = await Promise.all([
      db.roadmaps.toArray(),
      db.roadmapCategories.toArray(),
      db.roadmapProblems.toArray(),
      db.problems.toArray(),
      db.problemAttempts.toArray(),
      db.revisionSchedules.toArray(),
      db.revisionHistory.toArray(),
      db.dailyJournals.toArray(),
      db.weaknessTags.toArray(),
      db.settings.toArray(),
    ]);

    return {
      roadmaps,
      roadmapCategories,
      roadmapProblems,
      problems,
      problemAttempts,
      revisionSchedules,
      revisionHistory,
      dailyJournals,
      weaknessTags,
      settings: settingsArr[0] ?? null,
    };
  }, [seeded]);

  const today = getTodayLocalDate();

  const derived = useMemo(() => {
    if (!raw || !raw.settings) return null;

    const settings: UserSettings = raw.settings;
    const activeRoadmap =
      raw.roadmaps.find((r) => r.id === settings.activeRoadmapId && !r.isArchived) ??
      raw.roadmaps.find((r) => !r.isArchived) ??
      raw.roadmaps[0] ??
      null;

    const attemptsByProblem = new Map<string, ProblemAttempt[]>();
    for (const a of raw.problemAttempts) {
      const arr = attemptsByProblem.get(a.problemId) ?? [];
      arr.push(a);
      attemptsByProblem.set(a.problemId, arr);
    }

    const scheduleByProblem = new Map(
      raw.revisionSchedules.map((s) => [s.problemId, s]),
    );

    const summaryByProblem = new Map<string, ProblemProgressSummary>();
    const allSummaries: ProblemProgressSummary[] = raw.problems.map((problem) => {
      const summary = buildProblemProgressSummary(
        problem,
        attemptsByProblem.get(problem.id) ?? [],
        scheduleByProblem.get(problem.id) ?? null,
        today,
      );
      summaryByProblem.set(problem.id, summary);
      return summary;
    });

    const activeCategories = activeRoadmap
      ? raw.roadmapCategories
          .filter((c) => c.roadmapId === activeRoadmap.id)
          .sort((a, b) => a.order - b.order)
      : [];
    const activeCatMap = new Map(activeCategories.map((c) => [c.id, c]));

    const activeRoadmapProblems: RoadmapProblemWithContext[] = activeRoadmap
      ? raw.roadmapProblems
          .filter((rp) => rp.roadmapId === activeRoadmap.id)
          .map((rp) => {
            const summary = summaryByProblem.get(rp.problemId);
            const cat = activeCatMap.get(rp.categoryId);
            if (!summary || !cat) return null;
            return {
              ...summary,
              membershipId: rp.id,
              roadmapId: rp.roadmapId,
              categoryId: rp.categoryId,
              categoryName: cat.name,
              categoryOrder: cat.order,
              order: rp.order,
            };
          })
          .filter((item): item is RoadmapProblemWithContext => item !== null)
          .sort((a, b) =>
            a.categoryOrder !== b.categoryOrder
              ? a.categoryOrder - b.categoryOrder
              : a.order - b.order,
          )
      : [];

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

    // Recommend new problems from active roadmap (Not Started first, then Attempted with no schedule)
    const unscheduledRoadmapProblems = activeRoadmapProblems.filter(
      (item) => item.status === 'Not Started',
    );
    const recommendedNew = unscheduledRoadmapProblems.slice(
      0,
      settings.dailyProblemTarget,
    );

    const streaks = computeStreaks(raw.problemAttempts, today);
    const analytics = computeAnalyticsSummary({
      roadmapProblems: activeRoadmapProblems,
      attempts: raw.problemAttempts,
      revisionHistory: raw.revisionHistory,
      weaknessTags: raw.weaknessTags,
    });
    const weeklyReport = generateWeeklyReport({
      todayLocalDate: today,
      attempts: raw.problemAttempts,
      revisionHistory: raw.revisionHistory,
      analytics,
      weaknessTags: raw.weaknessTags,
      overdueCount: overdueRevisions.length,
    });

    const totalPracticeMinutes = raw.problemAttempts.reduce(
      (s, a) => s + a.timeSpentMinutes,
      0,
    );

    return {
      ...raw,
      settings,
      today,
      activeRoadmap,
      activeCategories,
      allSummaries,
      summaryByProblem,
      attemptsByProblem,
      activeRoadmapProblems,
      overdueRevisions,
      dueTodayRevisions,
      upcomingRevisions,
      recommendedNew,
      streaks,
      analytics,
      weeklyReport,
      totalPracticeMinutes,
    };
  }, [raw, today]);

  return {
    isLoading: !derived && !seedError,
    seedError,
    data: derived,
  };
}
