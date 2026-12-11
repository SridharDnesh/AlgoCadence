import type { ProblemAttempt, RevisionHistory } from '@/types/domain';
import {
  addDaysLocal,
  diffDaysLocal,
  getCalendarWeekBoundsLocal,
  getLastNDaysDates,
} from './dates';
import { isIndependentSolve } from './srs';

export interface StreakSummary {
  currentStreak: number;
  longestStreak: number;
  activeToday: boolean;
}

export function computeStreaks(
  attempts: ReadonlyArray<Pick<ProblemAttempt, 'localDate'>>,
  todayLocalDate: string,
): StreakSummary {
  if (attempts.length === 0) {
    return { currentStreak: 0, longestStreak: 0, activeToday: false };
  }

  const uniqueDates = Array.from(new Set(attempts.map((a) => a.localDate))).sort();
  const dateSet = new Set(uniqueDates);
  const activeToday = dateSet.has(todayLocalDate);

  // Longest streak across all historical sorted dates
  let longestStreak = 0;
  let running = 0;
  let prevDate: string | null = null;

  for (const date of uniqueDates) {
    if (prevDate && diffDaysLocal(prevDate, date) === 1) {
      running += 1;
    } else {
      running = 1;
    }
    if (running > longestStreak) {
      longestStreak = running;
    }
    prevDate = date;
  }

  // Current streak: counts back from today (if active today) or yesterday (if practiced yesterday)
  let currentStreak = 0;
  let cursor = activeToday ? todayLocalDate : addDaysLocal(todayLocalDate, -1);

  if (dateSet.has(cursor)) {
    while (dateSet.has(cursor)) {
      currentStreak += 1;
      cursor = addDaysLocal(cursor, -1);
    }
  }

  return { currentStreak, longestStreak, activeToday };
}

export interface DailyActivityCell {
  date: string;
  attemptCount: number;
  totalMinutes: number;
  solvedCount: number;
  independentCount: number;
  assistedCount: number;
  intensity: 0 | 1 | 2 | 3 | 4;
}

export function buildHeatmapActivity(
  attempts: ProblemAttempt[],
  todayLocalDate: string,
  days = 168, // 24 weeks
): DailyActivityCell[] {
  const byDate = new Map<
    string,
    {
      attemptCount: number;
      totalMinutes: number;
      solvedCount: number;
      independentCount: number;
      assistedCount: number;
    }
  >();

  for (const a of attempts) {
    const cur = byDate.get(a.localDate) ?? {
      attemptCount: 0,
      totalMinutes: 0,
      solvedCount: 0,
      independentCount: 0,
      assistedCount: 0,
    };
    cur.attemptCount += 1;
    cur.totalMinutes += a.timeSpentMinutes;
    if (a.outcome === 'Solved') {
      cur.solvedCount += 1;
      if (isIndependentSolve(a.outcome, a.assistanceLevel)) {
        cur.independentCount += 1;
      } else {
        cur.assistedCount += 1;
      }
    }
    byDate.set(a.localDate, cur);
  }

  return getLastNDaysDates(todayLocalDate, days).map((date) => {
    const entry = byDate.get(date);
    const attemptCount = entry?.attemptCount ?? 0;
    let intensity: 0 | 1 | 2 | 3 | 4 = 0;
    if (attemptCount === 1) intensity = 1;
    else if (attemptCount === 2) intensity = 2;
    else if (attemptCount === 3 || attemptCount === 4) intensity = 3;
    else if (attemptCount >= 5) intensity = 4;

    return {
      date,
      attemptCount,
      totalMinutes: entry?.totalMinutes ?? 0,
      solvedCount: entry?.solvedCount ?? 0,
      independentCount: entry?.independentCount ?? 0,
      assistedCount: entry?.assistedCount ?? 0,
      intensity,
    };
  });
}

export interface WeeklyPracticePoint {
  weekLabel: string;
  weekStart: string;
  minutes: number;
  attempts: number;
  independentSolves: number;
  assistedSolves: number;
  avgConfidence: number | null;
}

export function buildWeeklyTrends(
  attempts: ProblemAttempt[],
  todayLocalDate: string,
  weeksCount = 8,
): WeeklyPracticePoint[] {
  const currentWeek = getCalendarWeekBoundsLocal(todayLocalDate);
  const buckets: WeeklyPracticePoint[] = [];

  for (let i = weeksCount - 1; i >= 0; i--) {
    const weekStart = addDaysLocal(currentWeek.start, -i * 7);
    const weekEnd = addDaysLocal(weekStart, 6);
    const weekAttempts = attempts.filter(
      (a) => a.localDate >= weekStart && a.localDate <= weekEnd,
    );

    const minutes = weekAttempts.reduce((sum, a) => sum + a.timeSpentMinutes, 0);
    const independentSolves = weekAttempts.filter((a) =>
      isIndependentSolve(a.outcome, a.assistanceLevel),
    ).length;
    const assistedSolves = weekAttempts.filter(
      (a) => a.outcome === 'Solved' && !isIndependentSolve(a.outcome, a.assistanceLevel),
    ).length;

    const avgConfidence =
      weekAttempts.length > 0
        ? Number(
            (
              weekAttempts.reduce((sum, a) => sum + a.confidence, 0) / weekAttempts.length
            ).toFixed(2),
          )
        : null;

    const labelParts = weekStart.split('-');
    const weekLabel = `${labelParts[1]}/${labelParts[2]}`;

    buckets.push({
      weekLabel,
      weekStart,
      minutes,
      attempts: weekAttempts.length,
      independentSolves,
      assistedSolves,
      avgConfidence,
    });
  }

  return buckets;
}

export interface MonthlyActivityPoint {
  month: string;
  label: string;
  attempts: number;
  solved: number;
  minutes: number;
}

export function buildMonthlyActivity(
  attempts: ProblemAttempt[],
  todayLocalDate: string,
  monthsCount = 6,
): MonthlyActivityPoint[] {
  const [yStr, mStr] = todayLocalDate.split('-');
  const baseYear = Number(yStr ?? 2026);
  const baseMonth = Number(mStr ?? 1) - 1;

  const result: MonthlyActivityPoint[] = [];
  for (let i = monthsCount - 1; i >= 0; i--) {
    const d = new Date(baseYear, baseMonth - i, 1);
    const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleDateString(undefined, { month: 'short' });
    const monthAttempts = attempts.filter((a) => a.localDate.startsWith(ym));
    result.push({
      month: ym,
      label,
      attempts: monthAttempts.length,
      solved: monthAttempts.filter((a) => a.outcome === 'Solved').length,
      minutes: monthAttempts.reduce((s, a) => s + a.timeSpentMinutes, 0),
    });
  }
  return result;
}

export interface RevisionTrendPoint {
  weekLabel: string;
  completedOrMastered: number;
  resets: number;
  successRate: number | null;
}

export function buildRevisionSuccessTrends(
  history: RevisionHistory[],
  todayLocalDate: string,
  weeksCount = 8,
): RevisionTrendPoint[] {
  const currentWeek = getCalendarWeekBoundsLocal(todayLocalDate);
  const result: RevisionTrendPoint[] = [];

  for (let i = weeksCount - 1; i >= 0; i--) {
    const weekStart = addDaysLocal(currentWeek.start, -i * 7);
    const weekEnd = addDaysLocal(weekStart, 6);
    const events = history.filter(
      (h) =>
        h.completedDate &&
        h.completedDate >= weekStart &&
        h.completedDate <= weekEnd &&
        h.action !== 'scheduled' &&
        h.action !== 'rescheduled',
    );
    const completedOrMastered = events.filter(
      (e) => e.action === 'completed' || e.action === 'mastered',
    ).length;
    const resets = events.filter((e) => e.action === 'reset').length;
    const total = completedOrMastered + resets;
    const labelParts = weekStart.split('-');
    result.push({
      weekLabel: `${labelParts[1]}/${labelParts[2]}`,
      completedOrMastered,
      resets,
      successRate: total > 0 ? Math.round((completedOrMastered / total) * 100) : null,
    });
  }

  return result;
}
