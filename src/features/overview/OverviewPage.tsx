import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  Clock,
  ExternalLink,
  Flame,
  Play,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
  Zap,
} from 'lucide-react';
import type { NavSection } from '@/components/layout/SidebarShell';
import { ContributionHeatmap } from '@/components/shared/ContributionHeatmap';
import {
  DifficultyBadge,
  LearningStatusBadge,
  RevisionBucketBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Progress } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { formatDuration } from '@/domain/dates';
import { computeOverviewAnalytics } from '@/domain/overviewAnalytics';
import { buildWeeklyTrends } from '@/domain/streaks';
import type { LearningUnit } from '@/hooks/useAppState';
import { cn } from '@/lib/utils';
import type {
  Difficulty,
  ProblemAttempt,
  ProblemProgressSummary,
} from '@/types/domain';

interface OverviewPageProps {
  units: LearningUnit[];
  allSummaries: ProblemProgressSummary[];
  attempts: ProblemAttempt[];
  today: string;
  overdueRevisions: ProblemProgressSummary[];
  dueTodayRevisions: ProblemProgressSummary[];
  continueTarget: {
    summary: ProblemProgressSummary;
    isRevision: boolean;
    label: string;
  } | null;
  streaks: { currentStreak: number; longestStreak: number; activeToday: boolean };
  xp: number;
  todaySolvedDistinct: number;
  dailyGoal: number;
  totalSolved: number;
  totalMastered: number;
  byDifficulty: Array<{ difficulty: Difficulty; solved: number; total: number }>;
  onStartAttempt: (summary: ProblemProgressSummary, isRevision: boolean) => void;
  onNavigate: (section: NavSection) => void;
}

export function OverviewPage({
  units,
  allSummaries,
  attempts,
  today,
  overdueRevisions,
  dueTodayRevisions,
  continueTarget,
  streaks,
  xp,
  todaySolvedDistinct,
  dailyGoal,
  totalSolved,
  totalMastered,
  byDifficulty,
  onStartAttempt,
  onNavigate,
}: OverviewPageProps) {
  const [hoveredWeekIdx, setHoveredWeekIdx] = useState<number | null>(null);

  const stats = useMemo(() => {
    const total = allSummaries.length;
    const independent = allSummaries.filter(
      (s) => s.independentSolveCount > 0,
    ).length;
    const assistedOnly = allSummaries.filter(
      (s) => s.independentSolveCount === 0 && s.assistedSolveCount > 0,
    ).length;
    const completionPct = total > 0 ? Math.round((totalSolved / total) * 100) : 0;

    return {
      total,
      independent,
      assistedOnly,
      completionPct,
    };
  }, [allSummaries, totalSolved]);

  const analytics = useMemo(
    () =>
      computeOverviewAnalytics({
        units,
        allSummaries,
        attempts,
      }),
    [units, allSummaries, attempts],
  );

  const weeklyTrends = useMemo(
    () => buildWeeklyTrends(attempts, today, 8),
    [attempts, today],
  );

  const maxWeeklyAttempts = useMemo(
    () => Math.max(1, ...weeklyTrends.map((w) => w.attempts)),
    [weeklyTrends],
  );

  const weeklyWindowMinutes = useMemo(
    () => weeklyTrends.reduce((sum, w) => sum + w.minutes, 0),
    [weeklyTrends],
  );

  const activeWeekPoint =
    hoveredWeekIdx !== null
      ? weeklyTrends[hoveredWeekIdx] ?? null
      : weeklyTrends[weeklyTrends.length - 1] ?? null;

  const remainingDailyGoal = Math.max(0, dailyGoal - todaySolvedDistinct);
  const dailyGoalReached = todaySolvedDistinct >= dailyGoal;

  const recommendedNew = useMemo(() => {
    if (remainingDailyGoal <= 0) return [];
    const unstarted: Array<{ summary: ProblemProgressSummary; categoryName: string }> = [];
    for (const unit of units) {
      for (const node of unit.nodes) {
        if (node.summary.status === 'Not Started') {
          unstarted.push({ summary: node.summary, categoryName: unit.name });
          if (unstarted.length >= remainingDailyGoal) return unstarted;
        }
      }
    }
    return unstarted;
  }, [units, remainingDailyGoal]);

  return (
    <div className="space-y-6">
      {/* Header & Up Next Banner */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            NeetCode 150 • Today&apos;s goal:{' '}
            <span className="font-mono font-semibold text-foreground">
              {todaySolvedDistinct}/{dailyGoal}
            </span>{' '}
            {todaySolvedDistinct >= dailyGoal ? 'completed' : 'problems'}
          </p>
        </div>

        {dailyGoalReached &&
        overdueRevisions.length === 0 &&
        dueTodayRevisions.length === 0 ? (
          <div className="animate-scale-pop flex flex-wrap items-center gap-3 rounded-lg border border-emerald-500/35 bg-emerald-500/10 px-4 py-2.5 shadow-sm">
            <div className="flex items-center gap-2.5">
              <CheckCircle2 className="h-5 w-5 text-emerald-500" />
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
                  Daily Goal Complete
                </p>
                <p className="text-xs text-muted-foreground">
                  {todaySolvedDistinct}/{dailyGoal} solved today • Zero reviews due
                </p>
              </div>
            </div>
            {continueTarget && (
              <Button
                size="sm"
                variant="outline"
                onClick={() => onStartAttempt(continueTarget.summary, false)}
              >
                Bonus: {continueTarget.summary.problem.title}
              </Button>
            )}
          </div>
        ) : (
          continueTarget && (
            <div className="animate-scale-pop flex flex-wrap items-center gap-2.5 rounded-lg border border-primary/35 bg-primary/5 px-4 py-2.5 shadow-sm transition-colors hover:border-primary/50">
              <div className="mr-2">
                <p className="flex items-center gap-1.5 text-[11px] font-medium uppercase tracking-wider text-primary">
                  <span className="relative flex h-2 w-2">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-primary opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-primary" />
                  </span>
                  Up Next • {continueTarget.label}
                </p>
                <p className="text-sm font-semibold text-foreground">
                  {continueTarget.summary.problem.title}
                </p>
              </div>
              <Button
                size="sm"
                variant="outline"
                className="transition-transform active:scale-95"
                asChild
              >
                <a
                  href={continueTarget.summary.problem.leetcodeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  LeetCode <ExternalLink className="h-3 w-3" />
                </a>
              </Button>
              <Button
                size="sm"
                className="transition-transform active:scale-95"
                onClick={() =>
                  onStartAttempt(continueTarget.summary, continueTarget.isRevision)
                }
              >
                <Play className="h-3.5 w-3.5" />
                {continueTarget.isRevision ? 'Start Review' : 'Log Attempt'}
              </Button>
            </div>
          )
        )}
      </div>

      {/* 4 Clean KPI Cards */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card className="animate-fade-up transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90">
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Roadmap Progress</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {stats.completionPct}%
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {totalSolved}/{stats.total} solved
            </p>
          </CardContent>
        </Card>

        <Card
          className="animate-fade-up transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90"
          style={{ animationDelay: '50ms' }}
        >
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Independent vs Assisted</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-500">
              {stats.independent}
              <span className="text-base text-muted-foreground">
                {' '}
                / {stats.assistedOnly}
              </span>
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Solo solves vs guided
              {analytics.unsolvedProblemCount > 0
                ? ` • ${analytics.unsolvedProblemCount} unsolved`
                : ''}
            </p>
          </CardContent>
        </Card>

        <Card
          className="animate-fade-up transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90"
          style={{ animationDelay: '100ms' }}
        >
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Practice Streak</p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums">
              <Flame
                className={cn(
                  'h-5 w-5 text-amber-500',
                  streaks.activeToday && 'animate-streak-glow fill-amber-500/35',
                )}
              />
              {streaks.currentStreak}d
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Best: {streaks.longestStreak}d{' '}
              {streaks.activeToday ? '• Active today' : ''}
            </p>
          </CardContent>
        </Card>

        <Card
          className="animate-fade-up transition-all duration-200 hover:-translate-y-0.5 hover:border-border/90"
          style={{ animationDelay: '150ms' }}
        >
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Mastered & XP</p>
            <div className="mt-1 flex items-baseline gap-3 font-mono text-2xl font-semibold tabular-nums">
              <span className="flex items-center gap-1 text-emerald-500">
                <Sparkles className="h-4 w-4" />
                {totalMastered}
              </span>
              <span className="flex items-center gap-1 text-base text-sky-500">
                <Zap className="h-3.5 w-3.5" />
                {xp}
              </span>
            </div>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {dueTodayRevisions.length + overdueRevisions.length} reviews due
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Today's Focus + Difficulty Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Today&apos;s Focus</CardTitle>
              <CardDescription>
                Your manual recall deck first, then your next roadmap problem
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => onNavigate('review')}>
              Review Deck <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {overdueRevisions.length === 0 &&
            dueTodayRevisions.length === 0 &&
            recommendedNew.length === 0 ? (
              <EmptyState
                icon={<Trophy className="h-5 w-5 text-emerald-500" />}
                title={
                  dailyGoalReached
                    ? `Done for today! (${todaySolvedDistinct}/${dailyGoal} solved)`
                    : 'All caught up for today'
                }
                description={
                  dailyGoalReached
                    ? 'You hit your daily solve goal and have no recall reviews due today. Great consistency — rest up or solve a bonus problem from the roadmap.'
                    : "No reviews due and you've reached the end of the current roadmap."
                }
                action={
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onNavigate('roadmap')}
                  >
                    Browse Roadmap
                  </Button>
                }
              />
            ) : (
              <>
                {overdueRevisions.slice(0, 3).map((item) => (
                  <FocusRow
                    key={`ov-${item.problem.id}`}
                    summary={item}
                    tag={
                      <Badge variant="warning">
                        <AlertTriangle className="h-3 w-3" />
                        Ready ({item.daysOverdue}d)
                      </Badge>
                    }
                    actionLabel="Revise"
                    onAction={() => onStartAttempt(item, true)}
                  />
                ))}

                {dueTodayRevisions.slice(0, 3).map((item) => (
                  <FocusRow
                    key={`due-${item.problem.id}`}
                    summary={item}
                    tag={
                      <Badge variant="info">
                        <CalendarClock className="h-3 w-3" />
                        Recall Today
                      </Badge>
                    }
                    actionLabel="Revise"
                    onAction={() => onStartAttempt(item, true)}
                  />
                ))}

                {recommendedNew.map((item) => (
                  <FocusRow
                    key={`new-${item.summary.problem.id}`}
                    summary={item.summary}
                    subtitle={item.categoryName}
                    tag={
                      <Badge variant="info">
                        <Target className="h-3 w-3" />
                        New Target
                      </Badge>
                    }
                    actionLabel="Log Attempt"
                    onAction={() => onStartAttempt(item.summary, false)}
                  />
                ))}
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Difficulty Breakdown</CardTitle>
            <CardDescription>NeetCode 150 progress by difficulty</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {byDifficulty.map((row) => {
              const pct =
                row.total > 0 ? Math.round((row.solved / row.total) * 100) : 0;
              return (
                <div key={row.difficulty} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <DifficultyBadge difficulty={row.difficulty} />
                    <span className="font-mono text-muted-foreground">
                      {row.solved}/{row.total} ({pct}%)
                    </span>
                  </div>
                  <Progress
                    value={pct}
                    barClassName={
                      row.difficulty === 'Easy'
                        ? 'bg-emerald-500 transition-all duration-500'
                        : row.difficulty === 'Medium'
                          ? 'bg-amber-500 transition-all duration-500'
                          : 'bg-rose-500 transition-all duration-500'
                    }
                  />
                </div>
              );
            })}
          </CardContent>
        </Card>
      </div>

      {/* GitHub-style Streak & Consistency Heatmap */}
      <ContributionHeatmap
        attempts={attempts}
        today={today}
        streaks={streaks}
        weeksCount={24}
        headerAction={
          <Button
            size="sm"
            variant="ghost"
            onClick={() => onNavigate('activity')}
          >
            Solve Timeline <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        }
      />

      {/* Weekly Trends + Solving & Topic Analytics */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-start justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BarChart3 className="h-4 w-4 text-primary" />
                8-Week Practice Trend
              </CardTitle>
              <CardDescription className="mt-1">
                Weekly independent vs assisted solves ({formatDuration(weeklyWindowMinutes)} in last 8w)
              </CardDescription>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {attempts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border p-6 text-center text-xs text-muted-foreground">
                Log attempts to see your weekly solve consistency and confidence trend.
              </div>
            ) : (
              <>
                <div className="grid h-36 grid-cols-8 items-end gap-2 pt-2">
                  {weeklyTrends.map((week, idx) => {
                    const otherAttempts = Math.max(
                      0,
                      week.attempts - week.independentSolves - week.assistedSolves,
                    );
                    const totalH = Math.max(
                      week.attempts > 0 ? 10 : 4,
                      Math.round((week.attempts / maxWeeklyAttempts) * 100),
                    );
                    const indepPct =
                      week.attempts > 0
                        ? (week.independentSolves / week.attempts) * 100
                        : 0;
                    const assistedPct =
                      week.attempts > 0
                        ? (week.assistedSolves / week.attempts) * 100
                        : 0;
                    const otherPct =
                      week.attempts > 0 ? (otherAttempts / week.attempts) * 100 : 0;

                    return (
                      <button
                        key={week.weekStart}
                        type="button"
                        onMouseEnter={() => setHoveredWeekIdx(idx)}
                        onMouseLeave={() => setHoveredWeekIdx(null)}
                        onFocus={() => setHoveredWeekIdx(idx)}
                        onBlur={() => setHoveredWeekIdx(null)}
                        className="group flex h-full flex-col items-center justify-end gap-1.5 focus-visible:outline-none"
                        title={`Week of ${week.weekLabel}: ${week.independentSolves} solo, ${week.assistedSolves} assisted, ${otherAttempts} wrong/partial (${week.minutes}m)`}
                      >
                        <div className="flex w-full flex-1 items-end justify-center">
                          <div
                            style={{ height: `${totalH}%` }}
                            className={cn(
                              'flex w-full max-w-[26px] flex-col-reverse overflow-hidden rounded-t-sm border transition-all duration-300',
                              week.attempts === 0
                                ? 'border-border/50 bg-muted/40'
                                : 'border-border/60 group-hover:brightness-110',
                              hoveredWeekIdx === idx && 'ring-1 ring-primary',
                            )}
                          >
                            {week.attempts > 0 && (
                              <>
                                <div
                                  style={{ height: `${indepPct}%` }}
                                  className="w-full bg-emerald-500"
                                />
                                <div
                                  style={{ height: `${assistedPct}%` }}
                                  className="w-full bg-amber-500"
                                />
                                <div
                                  style={{ height: `${otherPct}%` }}
                                  className="w-full bg-rose-500/75"
                                />
                              </>
                            )}
                          </div>
                        </div>
                        <span className="font-mono text-[10px] text-muted-foreground">
                          {week.weekLabel}
                        </span>
                      </button>
                    );
                  })}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
                  {activeWeekPoint && (
                    <span>
                      <strong className="font-mono text-foreground">
                        Week {activeWeekPoint.weekLabel}
                      </strong>
                      {': '}
                      {activeWeekPoint.independentSolves} solo •{' '}
                      {activeWeekPoint.assistedSolves} assisted •{' '}
                      {Math.max(
                        0,
                        activeWeekPoint.attempts -
                          activeWeekPoint.independentSolves -
                          activeWeekPoint.assistedSolves,
                      )}{' '}
                      wrong/partial • {formatDuration(activeWeekPoint.minutes)}
                      {activeWeekPoint.avgConfidence !== null
                        ? ` • C${activeWeekPoint.avgConfidence}/5`
                        : ''}
                    </span>
                  )}
                  <div className="flex items-center gap-3">
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-emerald-500" /> Solo
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-amber-500" /> Assisted
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <span className="h-2 w-2 rounded-sm bg-rose-500/75" /> Wrong / Partial
                    </span>
                  </div>
                </div>
              </>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <TrendingUp className="h-4 w-4 text-emerald-500" />
              Performance Insights
            </CardTitle>
            <CardDescription>
              Real metrics computed from your attempt history
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-3 gap-2.5">
              <div className="rounded-lg border border-border bg-background/60 p-3">
                <p className="text-[11px] text-muted-foreground">Solo Rate</p>
                <p className="mt-1 font-mono text-lg font-semibold text-emerald-500">
                  {analytics.independentSolveRate !== null
                    ? `${analytics.independentSolveRate}%`
                    : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {analytics.totalAttempts} attempts
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3">
                <p className="text-[11px] text-muted-foreground">Avg Confidence</p>
                <p className="mt-1 font-mono text-lg font-semibold text-sky-500">
                  {analytics.avgConfidence !== null ? `${analytics.avgConfidence}/5` : '—'}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {analytics.activeDaysCount} active day
                  {analytics.activeDaysCount === 1 ? '' : 's'}
                </p>
              </div>
              <div className="rounded-lg border border-border bg-background/60 p-3">
                <p className="text-[11px] text-muted-foreground">Focus Time</p>
                <p className="mt-1 font-mono text-lg font-semibold">
                  {formatDuration(analytics.totalMinutes)}
                </p>
                <p className="text-[10px] text-muted-foreground">
                  {analytics.avgMinutesPerAttempt !== null
                    ? `~${analytics.avgMinutesPerAttempt}m / log`
                    : 'No logs yet'}
                </p>
              </div>
            </div>

            {/* Outcome Split: Solved vs Wrong / Partial */}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-border/70 bg-muted/25 px-3 py-2 text-xs">
              <span className="text-muted-foreground">Attempt Outcomes</span>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[11px]">
                <span className="text-emerald-500">
                  {analytics.solvedAttemptCount} solved
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="text-amber-500">
                  {analytics.partialAttemptCount} partial
                </span>
                <span className="text-muted-foreground">•</span>
                <span className="text-rose-500">
                  {analytics.wrongAttemptCount} wrong
                </span>
              </div>
            </div>

            {/* Avg Time by Difficulty */}
            <div className="space-y-1.5">
              <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                <Clock className="h-3 w-3" />
                Avg Solve Time by Difficulty
              </p>
              <div className="grid grid-cols-3 gap-2">
                {analytics.difficultyTimes.map((dt) => (
                  <div
                    key={dt.difficulty}
                    className="flex items-center justify-between rounded-md border border-border/70 bg-muted/30 px-2.5 py-1.5 text-xs"
                  >
                    <span
                      className={cn(
                        'font-medium',
                        dt.difficulty === 'Easy'
                          ? 'text-emerald-500'
                          : dt.difficulty === 'Medium'
                            ? 'text-amber-500'
                            : 'text-rose-500',
                      )}
                    >
                      {dt.difficulty}
                    </span>
                    <span className="font-mono text-muted-foreground">
                      {dt.avgMinutes !== null ? `${dt.avgMinutes}m` : '—'}
                    </span>
                  </div>
                ))}
              </div>
            </div>

            {/* Sample-size aware Topic Strengths / Focus */}
            <div className="space-y-2 border-t border-border/60 pt-3">
              {analytics.classifiedTopicCount === 0 ? (
                <p className="text-xs text-muted-foreground">
                  Log at least 3 attempts across 2 problems in any topic to surface
                  strongest and weakest pattern insights.
                </p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-emerald-500">
                      Strongest Topics
                    </p>
                    {analytics.strongestTopics.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        Keep building solo solves (65%+).
                      </p>
                    ) : (
                      analytics.strongestTopics.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded border border-emerald-500/20 bg-emerald-500/5 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate font-medium text-foreground">
                            {t.name}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-emerald-500">
                            {t.independentSolveRate}% solo
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-[11px] font-semibold uppercase tracking-wider text-amber-500">
                      Needs Practice
                    </p>
                    {analytics.focusTopics.length === 0 ? (
                      <p className="text-xs text-muted-foreground">
                        No weak topics flagged yet.
                      </p>
                    ) : (
                      analytics.focusTopics.map((t) => (
                        <div
                          key={t.id}
                          className="flex items-center justify-between rounded border border-amber-500/20 bg-amber-500/5 px-2.5 py-1.5 text-xs"
                        >
                          <span className="truncate font-medium text-foreground">
                            {t.name}
                          </span>
                          <span className="ml-2 shrink-0 font-mono text-amber-500">
                            C{t.avgConfidence.toFixed(1)}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Topic-wise Completion */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Topic Progress</CardTitle>
            <CardDescription>All 18 NeetCode 150 pattern categories</CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('roadmap')}>
            Full Roadmap <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
            {units.map((unit) => {
              const pct =
                unit.totalCount > 0
                  ? Math.round((unit.solvedCount / unit.totalCount) * 100)
                  : 0;
              return (
                <div key={unit.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-foreground">{unit.name}</span>
                    <span className="font-mono text-muted-foreground">
                      {unit.solvedCount}/{unit.totalCount} ({pct}%)
                      {unit.masteredCount > 0 ? ` • ${unit.masteredCount}M` : ''}
                    </span>
                  </div>
                  <Progress value={pct} barClassName="transition-all duration-500" />
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

function FocusRow({
  summary,
  subtitle,
  tag,
  actionLabel,
  onAction,
}: {
  summary: ProblemProgressSummary;
  subtitle?: string;
  tag: React.ReactNode;
  actionLabel: string;
  onAction: () => void;
}) {
  return (
    <div className="flex flex-col justify-between gap-3 rounded-lg border border-border bg-background/60 px-3.5 py-2.5 transition-all duration-150 hover:-translate-y-[1px] hover:border-border/90 hover:bg-accent/30 sm:flex-row sm:items-center">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {tag}
          <span className="text-sm font-medium text-foreground">
            {summary.problem.title}
          </span>
          <DifficultyBadge difficulty={summary.problem.difficulty} />
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {subtitle && <span>{subtitle}</span>}
          <LearningStatusBadge status={summary.status} />
          <RevisionBucketBadge
            bucket={summary.revisionBucket}
            daysOverdue={summary.daysOverdue}
            nextDate={summary.nextRevisionDate}
          />
          {summary.latestConfidence && (
            <span className="inline-flex items-center gap-1">
              <CheckCircle2 className="h-3 w-3" /> C{summary.latestConfidence}/5
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button
          size="sm"
          variant="outline"
          className="transition-transform active:scale-95"
          asChild
        >
          <a
            href={summary.problem.leetcodeUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            LeetCode <ExternalLink className="h-3 w-3" />
          </a>
        </Button>
        <Button
          size="sm"
          className="transition-transform active:scale-95"
          onClick={onAction}
        >
          {actionLabel}
        </Button>
      </div>
    </div>
  );
}
