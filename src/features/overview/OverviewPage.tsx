import { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertCircle,
  AlertTriangle,
  ArrowRight,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  FileText,
  Flame,
  HelpCircle,
  Play,
  Repeat,
  ShieldAlert,
  Sparkles,
  Target,
  TrendingUp,
  Trophy,
} from 'lucide-react';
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
import {
  formatWeeklyReportMarkdown,
  MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION,
  MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION,
  type AnalyticsSummary,
  type WeeklyLearningReport,
} from '@/domain/analytics';
import { formatDuration } from '@/domain/dates';
import {
  buildMonthlyActivity,
  buildRevisionSuccessTrends,
  buildWeeklyTrends,
} from '@/domain/streaks';
import { downloadTextFile } from '@/lib/download';
import type { NavSection } from '@/components/layout/AppShell';
import type {
  Difficulty,
  ProblemAttempt,
  ProblemProgressSummary,
  RevisionHistory,
  Roadmap,
  RoadmapProblemWithContext,
  UserSettings,
} from '@/types/domain';
import { ActivityHeatmap } from './ActivityHeatmap';

interface OverviewPageProps {
  activeRoadmap: Roadmap | null;
  roadmapProblems: RoadmapProblemWithContext[];
  attempts: ProblemAttempt[];
  revisionHistory: RevisionHistory[];
  overdueRevisions: ProblemProgressSummary[];
  dueTodayRevisions: ProblemProgressSummary[];
  recommendedNew: RoadmapProblemWithContext[];
  streaks: { currentStreak: number; longestStreak: number; activeToday: boolean };
  totalPracticeMinutes: number;
  analytics: AnalyticsSummary;
  weeklyReport: WeeklyLearningReport;
  today: string;
  settings: UserSettings;
  onStartAttempt: (summary: ProblemProgressSummary, isRevision: boolean) => void;
  onOpenDetail: (summary: ProblemProgressSummary) => void;
  onNavigate: (section: NavSection) => void;
}

export function OverviewPage({
  activeRoadmap,
  roadmapProblems,
  attempts,
  revisionHistory,
  overdueRevisions,
  dueTodayRevisions,
  recommendedNew,
  streaks,
  totalPracticeMinutes,
  analytics,
  weeklyReport,
  today,
  settings,
  onStartAttempt,
  onOpenDetail,
  onNavigate,
}: OverviewPageProps) {
  const [copiedReport, setCopiedReport] = useState(false);

  const stats = useMemo(() => {
    const total = roadmapProblems.length;
    const attempted = roadmapProblems.filter((p) => p.attemptCount > 0).length;
    const solved = roadmapProblems.filter(
      (p) =>
        p.status === 'Solved' || p.status === 'Mastered' || p.status === 'Learning',
    ).length;
    const independent = roadmapProblems.filter(
      (p) => p.independentSolveCount > 0,
    ).length;
    const assistedOnly = roadmapProblems.filter(
      (p) => p.independentSolveCount === 0 && p.assistedSolveCount > 0,
    ).length;
    const mastered = roadmapProblems.filter((p) => p.status === 'Mastered').length;
    const completionPct = total > 0 ? Math.round((solved / total) * 100) : 0;

    const byDifficulty = (['Easy', 'Medium', 'Hard'] as Difficulty[]).map((diff) => {
      const items = roadmapProblems.filter((p) => p.problem.difficulty === diff);
      const diffSolved = items.filter(
        (p) =>
          p.status === 'Solved' || p.status === 'Mastered' || p.status === 'Learning',
      ).length;
      const diffIndep = items.filter((p) => p.independentSolveCount > 0).length;
      const diffMastered = items.filter((p) => p.status === 'Mastered').length;
      const timing = analytics.difficultyTiming.find((d) => d.difficulty === diff);
      return {
        difficulty: diff,
        total: items.length,
        solved: diffSolved,
        independent: diffIndep,
        mastered: diffMastered,
        avgMinutes: timing?.avgMinutes ?? null,
        pct: items.length > 0 ? Math.round((diffSolved / items.length) * 100) : 0,
      };
    });

    return {
      total,
      attempted,
      solved,
      independent,
      assistedOnly,
      mastered,
      completionPct,
      byDifficulty,
    };
  }, [roadmapProblems, analytics.difficultyTiming]);

  const weeklyTrends = useMemo(
    () => buildWeeklyTrends(attempts, today, 8),
    [attempts, today],
  );
  const monthlyActivity = useMemo(
    () => buildMonthlyActivity(attempts, today, 6),
    [attempts, today],
  );
  const revisionTrends = useMemo(
    () => buildRevisionSuccessTrends(revisionHistory, today, 8),
    [revisionHistory, today],
  );

  const nextPrimaryProblem: {
    summary: ProblemProgressSummary;
    isRevision: boolean;
    reason: string;
  } | null = useMemo(() => {
    if (overdueRevisions[0]) {
      return {
        summary: overdueRevisions[0],
        isRevision: true,
        reason: `Overdue by ${overdueRevisions[0].daysOverdue} day${overdueRevisions[0].daysOverdue === 1 ? '' : 's'}`,
      };
    }
    if (dueTodayRevisions[0]) {
      return {
        summary: dueTodayRevisions[0],
        isRevision: true,
        reason: 'Scheduled revision due today',
      };
    }
    if (recommendedNew[0]) {
      return {
        summary: recommendedNew[0],
        isRevision: false,
        reason: `Next recommended in ${recommendedNew[0].categoryName}`,
      };
    }
    return null;
  }, [overdueRevisions, dueTodayRevisions, recommendedNew]);

  const handleCopyReport = async () => {
    const md = formatWeeklyReportMarkdown(weeklyReport);
    await navigator.clipboard.writeText(md);
    setCopiedReport(true);
    window.setTimeout(() => setCopiedReport(false), 2000);
  };

  const handleDownloadReport = () => {
    const md = formatWeeklyReportMarkdown(weeklyReport);
    downloadTextFile(`dsa-weekly-report-${weeklyReport.weekStart}.md`, md, 'text/markdown');
  };

  return (
    <div className="space-y-6">
      {/* Header & Immediate Next Action */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Overview</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeRoadmap?.name ?? 'NeetCode 150'} • Daily target: {settings.dailyProblemTarget}{' '}
            new problem/day • {formatDuration(settings.dailyTimeTargetMinutes)} goal
          </p>
        </div>

        {nextPrimaryProblem && (
          <div className="flex flex-wrap items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-2.5">
            <div className="mr-2">
              <p className="text-[11px] font-medium uppercase tracking-wider text-primary">
                Up Next • {nextPrimaryProblem.reason}
              </p>
              <p className="text-sm font-semibold text-foreground">
                {nextPrimaryProblem.summary.problem.title}
              </p>
            </div>
            <Button size="sm" variant="outline" asChild>
              <a
                href={nextPrimaryProblem.summary.problem.leetcodeUrl}
                target="_blank"
                rel="noopener noreferrer"
              >
                LeetCode <ExternalLink className="h-3 w-3" />
              </a>
            </Button>
            <Button
              size="sm"
              onClick={() =>
                onStartAttempt(
                  nextPrimaryProblem.summary,
                  nextPrimaryProblem.isRevision,
                )
              }
            >
              <Play className="h-3.5 w-3.5" />
              {nextPrimaryProblem.isRevision ? 'Start Revision' : 'Log Attempt'}
            </Button>
          </div>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Roadmap Progress</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {stats.completionPct}%
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              {stats.solved}/{stats.total} solved • {stats.attempted} attempted
            </p>
          </CardContent>
        </Card>

        <Card>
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
              {analytics.overallIndependentSolveRate !== null
                ? `${analytics.overallIndependentSolveRate}% attempt rate`
                : 'No attempts yet'}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Mastered</p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums">
              <Sparkles className="h-4 w-4 text-emerald-500" />
              {stats.mastered}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Completed final interval
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Revisions Due</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {dueTodayRevisions.length}
              {overdueRevisions.length > 0 && (
                <span className="ml-1.5 text-sm text-rose-500">
                  +{overdueRevisions.length} overdue
                </span>
              )}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Active spaced repetition
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Practice Streak</p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums">
              <Flame className="h-4 w-4 text-amber-500" />
              {streaks.currentStreak}d
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Longest: {streaks.longestStreak}d{' '}
              {streaks.activeToday ? '• Active today' : ''}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Total Practice Time</p>
            <p className="mt-1 flex items-center gap-1.5 font-mono text-2xl font-semibold tabular-nums">
              <Clock className="h-4 w-4 text-sky-500" />
              {formatDuration(totalPracticeMinutes)}
            </p>
            <p className="mt-1 text-[11px] text-muted-foreground">
              Across {attempts.length} logged attempt{attempts.length === 1 ? '' : 's'}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Today's Focus Queue + Difficulty Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader className="flex flex-row items-center justify-between">
            <div>
              <CardTitle>Today&apos;s Focus</CardTitle>
              <CardDescription>
                Prioritized queue: overdue revisions, due today, then recommended new problems
              </CardDescription>
            </div>
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onNavigate('daily-practice')}
            >
              Daily Workspace <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </CardHeader>
          <CardContent className="space-y-4">
            {overdueRevisions.length === 0 &&
            dueTodayRevisions.length === 0 &&
            recommendedNew.length === 0 ? (
              <EmptyState
                icon={<Trophy className="h-5 w-5 text-emerald-500" />}
                title="All caught up for today"
                description="No overdue or scheduled revisions remain, and there are no unstarted problems left in the roadmap."
                action={
                  <Button size="sm" variant="outline" onClick={() => onNavigate('roadmaps')}>
                    Browse Roadmap
                  </Button>
                }
              />
            ) : (
              <div className="space-y-2.5">
                {overdueRevisions.slice(0, 4).map((item) => (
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
                    onInspect={() => onOpenDetail(item)}
                  />
                ))}

                {dueTodayRevisions.slice(0, 4).map((item) => (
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
                    onInspect={() => onOpenDetail(item)}
                  />
                ))}

                {recommendedNew.map((item) => (
                  <FocusRow
                    key={`new-${item.problem.id}`}
                    summary={item}
                    subtitle={item.categoryName}
                    tag={
                      <Badge variant="info">
                        <Target className="h-3 w-3" />
                        New Target
                      </Badge>
                    }
                    actionLabel="Log Attempt"
                    onAction={() => onStartAttempt(item, false)}
                    onInspect={() => onOpenDetail(item)}
                  />
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Difficulty-wise Progress & Average Solve Time */}
        <Card>
          <CardHeader>
            <CardTitle>Difficulty Breakdown</CardTitle>
            <CardDescription>
              Solved, independent mastery & average solve time
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {stats.byDifficulty.map((row) => (
              <div key={row.difficulty} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <div className="flex items-center gap-2">
                    <DifficultyBadge difficulty={row.difficulty} />
                    <span className="font-mono text-muted-foreground">
                      {row.solved}/{row.total}
                    </span>
                  </div>
                  <span className="font-mono text-muted-foreground">
                    {row.independent} indep •{' '}
                    {row.avgMinutes !== null ? `${row.avgMinutes}m avg` : '—'}
                  </span>
                </div>
                <Progress
                  value={row.pct}
                  barClassName={
                    row.difficulty === 'Easy'
                      ? 'bg-emerald-500'
                      : row.difficulty === 'Medium'
                        ? 'bg-amber-500'
                        : 'bg-rose-500'
                  }
                />
              </div>
            ))}

            <div className="space-y-1.5 rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
              <div className="flex items-center justify-between">
                <span>Revision Success Rate</span>
                <span className="font-mono font-semibold text-foreground">
                  {analytics.revisionSuccessRate !== null
                    ? `${analytics.revisionSuccessRate}% (n=${analytics.revisionSampleSize})`
                    : 'No reviews yet'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span>Weak Topics Flagged</span>
                <span className="font-mono font-semibold text-foreground">
                  {analytics.weakestTopics.length}
                </span>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Activity Heatmap */}
      <Card>
        <CardHeader>
          <CardTitle>Daily Practice Activity</CardTitle>
          <CardDescription>
            Consistent daily reps build durable interview recall
          </CardDescription>
        </CardHeader>
        <CardContent>
          <ActivityHeatmap attempts={attempts} todayLocalDate={today} />
        </CardContent>
      </Card>

      {/* Topic-wise Completion & Strength Assessment */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between">
          <div>
            <CardTitle>Topic Progress & Strength Analysis</CardTitle>
            <CardDescription>
              Topics need at least {MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION} attempts across{' '}
              {MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION} problems before being classified as Strong or Weak
            </CardDescription>
          </div>
          <Button size="sm" variant="ghost" onClick={() => onNavigate('roadmaps')}>
            Open Roadmap <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="grid grid-cols-1 gap-x-8 gap-y-3 md:grid-cols-2">
            {analytics.topics.map((topic) => {
              const pct =
                topic.totalProblems > 0
                  ? Math.round((topic.solvedProblems / topic.totalProblems) * 100)
                  : 0;
              return (
                <div key={topic.categoryId} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <div className="flex items-center gap-2">
                      <span className="font-medium text-foreground">{topic.topicName}</span>
                      {topic.classification === 'Strong' && (
                        <Badge variant="success" className="text-[10px]">
                          Strong
                        </Badge>
                      )}
                      {topic.classification === 'Weak' && (
                        <Badge variant="danger" className="text-[10px]">
                          Weak
                        </Badge>
                      )}
                      {topic.classification === 'Balanced' && (
                        <Badge variant="info" className="text-[10px]">
                          Balanced
                        </Badge>
                      )}
                    </div>
                    <span className="font-mono text-muted-foreground">
                      {topic.solvedProblems}/{topic.totalProblems} ({pct}%)
                      {topic.avgConfidence !== null ? ` • C${topic.avgConfidence}` : ''}
                    </span>
                  </div>
                  <Progress value={pct} />
                </div>
              );
            })}
          </div>

          <div className="overflow-x-auto border-t border-border pt-4">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-border text-muted-foreground">
                <tr>
                  <th className="py-2 pr-3">Topic</th>
                  <th className="px-3 py-2">Sample Size</th>
                  <th className="px-3 py-2">Indep. Rate</th>
                  <th className="px-3 py-2">Assistance Rate</th>
                  <th className="px-3 py-2">Avg Confidence</th>
                  <th className="px-3 py-2">Avg Time</th>
                  <th className="pl-3 py-2">Assessment</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/50">
                {analytics.topics.map((t) => (
                  <tr key={t.categoryId} className="hover:bg-accent/20">
                    <td className="py-2 pr-3 font-medium text-foreground">
                      {t.topicName}
                    </td>
                    <td className="px-3 py-2 font-mono text-muted-foreground">
                      {t.attemptCount} att / {t.attemptedProblems} prob
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {t.independentSolveRate !== null ? `${t.independentSolveRate}%` : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {t.assistanceRate !== null ? `${t.assistanceRate}%` : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {t.avgConfidence !== null ? `${t.avgConfidence}/5` : '—'}
                    </td>
                    <td className="px-3 py-2 font-mono">
                      {t.avgTimeMinutes !== null ? `${t.avgTimeMinutes}m` : '—'}
                    </td>
                    <td className="pl-3 py-2">
                      {t.classification === 'Strong' && (
                        <Badge variant="success">Strong</Badge>
                      )}
                      {t.classification === 'Balanced' && (
                        <Badge variant="info">Balanced</Badge>
                      )}
                      {t.classification === 'Weak' && (
                        <Badge variant="danger">Weak</Badge>
                      )}
                      {t.classification === 'Insufficient Data' && (
                        <span
                          className="inline-flex items-center gap-1 text-muted-foreground"
                          title={t.insufficientReason ?? undefined}
                        >
                          <HelpCircle className="h-3.5 w-3.5" />
                          Insufficient Data
                        </span>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Trend Charts (Recharts) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Weekly Practice Time (Minutes)</CardTitle>
            <CardDescription>Last 8 calendar weeks</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="weekLabel" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="minutes" name="Minutes" fill="#10b981" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Independent vs Assisted Solves</CardTitle>
            <CardDescription>Weekly trend across all attempts</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={weeklyTrends}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="weekLabel" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis allowDecimals={false} stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Bar
                  dataKey="independentSolves"
                  name="Independent"
                  stackId="a"
                  fill="#10b981"
                />
                <Bar
                  dataKey="assistedSolves"
                  name="Assisted"
                  stackId="a"
                  fill="#f59e0b"
                  radius={[4, 4, 0, 0]}
                />
              </BarChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Confidence & Revision Success Trend</CardTitle>
            <CardDescription>Average confidence (1–5) and weekly revision pass rate</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart
                data={weeklyTrends.map((w, idx) => ({
                  ...w,
                  revisionSuccessRate: revisionTrends[idx]?.successRate ?? null,
                }))}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="weekLabel" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis
                  yAxisId="conf"
                  domain={[1, 5]}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                />
                <YAxis
                  yAxisId="pct"
                  orientation="right"
                  domain={[0, 100]}
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Line
                  yAxisId="conf"
                  type="monotone"
                  dataKey="avgConfidence"
                  name="Avg Confidence"
                  stroke="#38bdf8"
                  strokeWidth={2}
                  connectNulls
                />
                <Line
                  yAxisId="pct"
                  type="monotone"
                  dataKey="revisionSuccessRate"
                  name="Revision Success %"
                  stroke="#10b981"
                  strokeWidth={2}
                  connectNulls
                />
              </LineChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Monthly Learning Activity</CardTitle>
            <CardDescription>Attempts vs solved across the last 6 months</CardDescription>
          </CardHeader>
          <CardContent className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={monthlyActivity}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="label" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <YAxis allowDecimals={false} stroke="hsl(var(--muted-foreground))" fontSize={11} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    borderColor: 'hsl(var(--border))',
                    fontSize: '12px',
                  }}
                />
                <Legend wrapperStyle={{ fontSize: '11px' }} />
                <Area
                  type="monotone"
                  dataKey="attempts"
                  name="Attempts"
                  stroke="#6366f1"
                  fill="#6366f1"
                  fillOpacity={0.2}
                />
                <Area
                  type="monotone"
                  dataKey="solved"
                  name="Solved"
                  stroke="#10b981"
                  fill="#10b981"
                  fillOpacity={0.25}
                />
              </AreaChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      </div>

      {/* Weakness Tags, Repeatedly Forgotten & Recent Mistakes */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card>
          <CardHeader>
            <CardTitle>Most Common Weakness Tags</CardTitle>
            <CardDescription>Recurring bottlenecks across attempts</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.weaknessTagStats.length === 0 ? (
              <EmptyState
                icon={<ShieldAlert className="h-5 w-5" />}
                title="No weakness tags yet"
                description="Tag bottlenecks when logging attempts to reveal recurring blind spots."
              />
            ) : (
              <div className="space-y-2.5">
                {analytics.weaknessTagStats.slice(0, 8).map((stat) => (
                  <div key={stat.tagId} className="space-y-1 text-xs">
                    <div className="flex items-center justify-between">
                      <span className="font-medium">{stat.tagName}</span>
                      <span className="font-mono text-muted-foreground">
                        {stat.count} ({stat.percentageOfAttempts}%)
                      </span>
                    </div>
                    <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                      <div
                        className="h-full bg-amber-500"
                        style={{ width: `${Math.min(100, stat.percentageOfAttempts)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Repeat className="h-4 w-4 text-rose-500" />
              Repeatedly Forgotten
            </CardTitle>
            <CardDescription>Problems reset back to 1-day interval</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.repeatedlyForgotten.length === 0 ? (
              <EmptyState
                icon={<TrendingUp className="h-5 w-5 text-emerald-500" />}
                title="No interval resets yet"
                description="Problems that reset during spaced repetition reviews appear here."
              />
            ) : (
              <div className="space-y-2">
                {analytics.repeatedlyForgotten.slice(0, 8).map((item) => (
                  <div
                    key={item.problemId}
                    className="flex items-center justify-between rounded-md border border-border px-3 py-2 text-xs"
                  >
                    <div>
                      <p className="font-medium text-foreground">{item.title}</p>
                      <p className="text-muted-foreground">
                        {item.categoryName} • {item.attemptCount} attempts
                      </p>
                    </div>
                    <Badge variant="danger">{item.resetCount} resets</Badge>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <AlertCircle className="h-4 w-4 text-amber-500" />
              Recent Mistakes & Edge Cases
            </CardTitle>
            <CardDescription>From your deep problem reflections</CardDescription>
          </CardHeader>
          <CardContent>
            {analytics.recentMistakes.length === 0 ? (
              <EmptyState
                icon={<AlertCircle className="h-5 w-5" />}
                title="No mistakes logged yet"
                description="Record mistakes or missed edge cases inside the Deep Problem Journal."
              />
            ) : (
              <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
                {analytics.recentMistakes.map((m, idx) => (
                  <div
                    key={`${m.problemId}-${idx}`}
                    className="rounded-md border border-border bg-muted/20 p-2.5 text-xs"
                  >
                    <div className="mb-1 flex items-center justify-between">
                      <span className="font-medium text-foreground">{m.problemTitle}</span>
                      <Badge variant={m.kind === 'mistake' ? 'danger' : 'warning'}>
                        {m.kind === 'mistake' ? 'Mistake' : 'Edge Case'}
                      </Badge>
                    </div>
                    <p className="text-muted-foreground">{m.text}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Rule-Based Weekly Learning Report */}
      <Card>
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-primary" />
              Weekly Learning Report ({weeklyReport.weekStart} to {weeklyReport.weekEnd})
            </CardTitle>
            <CardDescription>
              Rule-based summary generated locally from your attempt and revision history
            </CardDescription>
          </div>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={() => void handleCopyReport()}>
              {copiedReport ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Copy Markdown
                </>
              )}
            </Button>
            <Button size="sm" variant="outline" onClick={handleDownloadReport}>
              <Download className="h-3.5 w-3.5" /> Export .md
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 rounded-lg border border-border bg-muted/25 p-3.5 text-xs sm:grid-cols-4">
            <div>
              <p className="text-muted-foreground">Problems Attempted</p>
              <p className="mt-0.5 font-mono text-lg font-semibold">
                {weeklyReport.problemsAttemptedCount}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Independent Solves</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-emerald-500">
                {weeklyReport.independentSolvesCount}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Practice Time</p>
              <p className="mt-0.5 font-mono text-lg font-semibold">
                {formatDuration(weeklyReport.totalPracticeMinutes)}
              </p>
            </div>
            <div>
              <p className="text-muted-foreground">Revisions Completed</p>
              <p className="mt-0.5 font-mono text-lg font-semibold text-sky-500">
                {weeklyReport.revisionsCompletedCount}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            <ReportListCard
              title="Most Frequent Weaknesses"
              items={weeklyReport.topWeaknesses.map((w) => `${w.name} (${w.count}x)`)}
              emptyText="No weakness tags logged this week."
            />
            <ReportListCard
              title="Areas of Improvement"
              items={weeklyReport.areasOfImprovement}
              emptyText="Log attempts across multiple weeks to surface improvements."
            />
            <ReportListCard
              title="Topics Requiring Additional Attention"
              items={weeklyReport.topicsRequiringAttention}
              emptyText="No weak topics identified yet with sufficient sample size."
            />
            <ReportListCard
              title="Recommended Focus for Next Week"
              items={weeklyReport.recommendedFocusNextWeek}
              emptyText="Stay consistent with daily practice and scheduled revisions."
            />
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
  onInspect,
}: {
  summary: ProblemProgressSummary;
  subtitle?: string;
  tag: React.ReactNode;
  actionLabel: string;
  onAction: () => void;
  onInspect: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-background/60 px-3.5 py-2.5 transition-colors hover:border-border/90 hover:bg-accent/30">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          {tag}
          <button
            type="button"
            onClick={onInspect}
            className="truncate text-left text-sm font-medium text-foreground hover:text-primary hover:underline"
          >
            {summary.problem.title}
          </button>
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
              <CheckCircle2 className="h-3 w-3" /> Last C{summary.latestConfidence}/5
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-2">
        <Button size="sm" variant="outline" asChild>
          <a
            href={summary.problem.leetcodeUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            LeetCode <ExternalLink className="h-3 w-3" />
          </a>
        </Button>
        <Button size="sm" onClick={onAction}>
          {actionLabel}
        </Button>
      </div>
    </div>
  );
}

function ReportListCard({
  title,
  items,
  emptyText,
}: {
  title: string;
  items: string[];
  emptyText: string;
}) {
  return (
    <div className="rounded-lg border border-border bg-background/50 p-3.5 text-xs">
      <h4 className="mb-2 font-semibold text-foreground">{title}</h4>
      {items.length === 0 ? (
        <p className="text-muted-foreground">{emptyText}</p>
      ) : (
        <ul className="list-disc space-y-1 pl-4 text-muted-foreground">
          {items.map((item, i) => (
            <li key={i}>{item}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
