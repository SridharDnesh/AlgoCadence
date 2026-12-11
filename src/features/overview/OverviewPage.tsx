import { useMemo } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Flame,
  Play,
  Sparkles,
  Target,
  Trophy,
  Zap,
} from 'lucide-react';
import type { NavSection } from '@/components/layout/SidebarShell';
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
import type { LearningUnit } from '@/hooks/useAppState';
import { cn } from '@/lib/utils';
import type { Difficulty, ProblemProgressSummary } from '@/types/domain';

interface OverviewPageProps {
  units: LearningUnit[];
  allSummaries: ProblemProgressSummary[];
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

  const recommendedNew = useMemo(() => {
    const unstarted: Array<{ summary: ProblemProgressSummary; categoryName: string }> = [];
    for (const unit of units) {
      for (const node of unit.nodes) {
        if (node.summary.status === 'Not Started') {
          unstarted.push({ summary: node.summary, categoryName: unit.name });
          if (unstarted.length >= dailyGoal) return unstarted;
        }
      }
    }
    return unstarted;
  }, [units, dailyGoal]);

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

        {continueTarget && (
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
                Overdue reviews first, then due today, then your next roadmap problem
              </CardDescription>
            </div>
            <Button size="sm" variant="ghost" onClick={() => onNavigate('review')}>
              Review Queue <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5">
            {overdueRevisions.length === 0 &&
            dueTodayRevisions.length === 0 &&
            recommendedNew.length === 0 ? (
              <EmptyState
                icon={<Trophy className="h-5 w-5 text-emerald-500" />}
                title="All caught up for today"
                description="No reviews due and you've reached the end of the current roadmap."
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
                      <Badge variant="danger">
                        <AlertTriangle className="h-3 w-3" />
                        Overdue {item.daysOverdue}d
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
                      <Badge variant="warning">
                        <CalendarClock className="h-3 w-3" />
                        Due Today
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
