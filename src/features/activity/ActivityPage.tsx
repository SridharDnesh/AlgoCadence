import { useMemo, useState } from 'react';
import {
  Calendar,
  Clock,
  Code2,
  ExternalLink,
  Link2,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import type { NavSection } from '@/components/layout/SidebarShell';
import { ContributionHeatmap } from '@/components/shared/ContributionHeatmap';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { ReferenceLinkList } from '@/components/shared/ReferenceLinkList';
import { DifficultyBadge } from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { getLanguageOption } from '@/data/languageOptions';
import {
  addDaysLocal,
  formatDisplayDate,
  formatDuration,
} from '@/domain/dates';
import { isIndependentSolve } from '@/domain/srs';
import type { LearningUnit } from '@/hooks/useAppState';
import type { ProblemAttempt, ProblemProgressSummary } from '@/types/domain';

interface ActivityPageProps {
  attempts: ProblemAttempt[];
  units: LearningUnit[];
  summaryBySlug: Map<string, ProblemProgressSummary>;
  streaks: { currentStreak: number; longestStreak: number; activeToday: boolean };
  today: string;
  onOpenProblem: (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    attemptId?: string,
  ) => void;
  onNavigate: (section: NavSection) => void;
}

type TimelineFilter = 'all' | 'solved' | 'unsolved' | 'independent' | 'code' | 'links';

const FILTER_OPTIONS: Array<{ id: TimelineFilter; label: string }> = [
  { id: 'all', label: 'All Attempts' },
  { id: 'solved', label: 'Solved' },
  { id: 'unsolved', label: 'Wrong / Partial' },
  { id: 'independent', label: 'Independent' },
  { id: 'code', label: 'With Code' },
  { id: 'links', label: 'With References' },
];

export function ActivityPage({
  attempts,
  units,
  summaryBySlug,
  streaks,
  today,
  onOpenProblem,
  onNavigate,
}: ActivityPageProps) {
  const [search, setSearch] = useState('');
  const [filter, setFilter] = useState<TimelineFilter>('all');
  const [selectedDate, setSelectedDate] = useState<string | null>(null);

  const metaByProblemId = useMemo(() => {
    const map = new Map<
      string,
      { summary: ProblemProgressSummary; categoryName: string }
    >();
    for (const unit of units) {
      for (const node of unit.nodes) {
        map.set(node.problemId, {
          summary: node.summary,
          categoryName: unit.name,
        });
      }
    }
    for (const summary of summaryBySlug.values()) {
      if (!map.has(summary.problem.id)) {
        map.set(summary.problem.id, { summary, categoryName: 'NeetCode 150' });
      }
    }
    return map;
  }, [units, summaryBySlug]);

  const totals = useMemo(() => {
    const distinctSolved = new Set(
      attempts.filter((a) => a.outcome === 'Solved').map((a) => a.problemId),
    ).size;
    const unsolvedAttempts = attempts.filter((a) => a.outcome !== 'Solved').length;
    const totalMinutes = attempts.reduce((sum, a) => sum + a.timeSpentMinutes, 0);
    const activeDays = new Set(attempts.map((a) => a.localDate)).size;
    return {
      totalAttempts: attempts.length,
      distinctSolved,
      unsolvedAttempts,
      totalMinutes,
      activeDays,
    };
  }, [attempts]);

  const filteredAttempts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return [...attempts]
      .filter((a) => {
        if (selectedDate && a.localDate !== selectedDate) return false;
        if (filter === 'solved' && a.outcome !== 'Solved') return false;
        if (filter === 'unsolved' && a.outcome === 'Solved') return false;
        if (
          filter === 'independent' &&
          !isIndependentSolve(a.outcome, a.assistanceLevel)
        ) {
          return false;
        }
        if (filter === 'code' && !a.solutionCode?.trim()) return false;
        if (filter === 'links' && !(a.referenceLinks && a.referenceLinks.length > 0)) {
          return false;
        }
        if (q) {
          const meta = metaByProblemId.get(a.problemId);
          const haystack = [
            meta?.summary.problem.title ?? '',
            meta?.categoryName ?? '',
            a.shortNote,
            ...(a.referenceLinks?.map((r) => `${r.label ?? ''} ${r.url}`) ?? []),
          ]
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt));
  }, [attempts, selectedDate, filter, search, metaByProblemId]);

  const groupedDays = useMemo(() => {
    const groups = new Map<string, ProblemAttempt[]>();
    for (const attempt of filteredAttempts) {
      const list = groups.get(attempt.localDate) ?? [];
      list.push(attempt);
      groups.set(attempt.localDate, list);
    }

    const yesterday = addDaysLocal(today, -1);
    return Array.from(groups.entries()).map(([date, dayAttempts]) => {
      const solvedCount = dayAttempts.filter((a) => a.outcome === 'Solved').length;
      const unsolvedCount = dayAttempts.length - solvedCount;
      const minutes = dayAttempts.reduce((sum, a) => sum + a.timeSpentMinutes, 0);
      const label =
        date === today
          ? `Today • ${formatDisplayDate(date)}`
          : date === yesterday
            ? `Yesterday • ${formatDisplayDate(date)}`
            : formatDisplayDate(date);

      return {
        date,
        label,
        attempts: dayAttempts,
        solvedCount,
        unsolvedCount,
        minutes,
      };
    });
  }, [filteredAttempts, today]);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Solve Timeline</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Chronological log of every problem attempt, hint reference, and streak milestone.
        </p>
      </div>

      {/* Compact Summary Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Problems Solved</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-emerald-500">
              {totals.distinctSolved}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Wrong / Partial</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-rose-500">
              {totals.unsolvedAttempts}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Practice Time</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums">
              {formatDuration(totals.totalMinutes)}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Active Days</p>
            <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-sky-500">
              {totals.activeDays}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive GitHub Streak Heatmap */}
      <ContributionHeatmap
        attempts={attempts}
        today={today}
        streaks={streaks}
        weeksCount={26}
        selectedDate={selectedDate}
        onSelectDate={setSelectedDate}
      />

      {/* Search & Filter Bar */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="relative max-w-sm flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Filter timeline by problem, topic, or note..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {FILTER_OPTIONS.map((opt) => (
            <Button
              key={opt.id}
              type="button"
              size="sm"
              variant={filter === opt.id ? 'default' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setFilter(opt.id)}
            >
              {opt.label}
            </Button>
          ))}
        </div>
      </div>

      {selectedDate && (
        <div className="flex items-center gap-2 text-xs">
          <Badge variant="info" className="gap-1.5">
            <Calendar className="h-3 w-3" />
            Showing {formatDisplayDate(selectedDate)}
            <button
              type="button"
              onClick={() => setSelectedDate(null)}
              aria-label="Clear date filter"
              className="ml-1 rounded hover:bg-black/15"
            >
              <X className="h-3 w-3" />
            </button>
          </Badge>
        </div>
      )}

      {/* Date-grouped Timeline */}
      {groupedDays.length === 0 ? (
        <EmptyState
          icon={<Sparkles className="h-5 w-5 text-primary" />}
          title={attempts.length === 0 ? 'No problems logged yet' : 'No matching attempts'}
          description={
            attempts.length === 0
              ? 'Log your first problem from Overview or Roadmap to start building your timeline and streak.'
              : 'Try clearing your search, filter pill, or selected calendar date.'
          }
          action={
            attempts.length === 0 ? (
              <Button size="sm" onClick={() => onNavigate('roadmap')}>
                Open Roadmap
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setFilter('all');
                  setSelectedDate(null);
                }}
              >
                Reset Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-6">
          {groupedDays.map((group) => (
            <section key={group.date} className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="flex items-center gap-2 text-sm font-semibold text-foreground">
                  <span className="h-2 w-2 rounded-full bg-primary" />
                  {group.label}
                </h2>
                <span className="font-mono text-xs text-muted-foreground">
                  {group.solvedCount} solved
                  {group.unsolvedCount > 0
                    ? ` • ${group.unsolvedCount} wrong/partial`
                    : ''}
                  {' • '}
                  {formatDuration(group.minutes)}
                </span>
              </div>

              <div className="ml-1 space-y-3 border-l border-border pl-4 sm:pl-5">
                {group.attempts.map((attempt) => {
                  const meta = metaByProblemId.get(attempt.problemId);
                  const problem = meta?.summary.problem;
                  const timeLabel = new Date(attempt.attemptedAt).toLocaleTimeString(
                    undefined,
                    { hour: 'numeric', minute: '2-digit' },
                  );

                  return (
                    <Card
                      key={attempt.id}
                      className={
                        attempt.outcome !== 'Solved'
                          ? 'border-l-2 border-l-rose-500/70 transition-colors hover:border-border/90'
                          : 'transition-colors hover:border-border/90'
                      }
                    >
                      <CardContent className="space-y-2.5 p-4">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-start">
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                                <Clock className="h-3 w-3" />
                                {timeLabel}
                              </span>
                              {problem ? (
                                <button
                                  type="button"
                                  onClick={() =>
                                    onOpenProblem(
                                      meta.summary,
                                      attempt.isRevisionAttempt,
                                      attempt.id,
                                    )
                                  }
                                  className="text-left text-sm font-semibold text-foreground hover:text-primary hover:underline"
                                >
                                  {problem.title}
                                </button>
                              ) : (
                                <span className="text-sm font-semibold text-foreground">
                                  {attempt.problemId.replace(/^prob-/, '')}
                                </span>
                              )}
                              {problem && (
                                <DifficultyBadge difficulty={problem.difficulty} />
                              )}
                              {attempt.isRevisionAttempt && (
                                <Badge variant="info">Review</Badge>
                              )}
                            </div>

                            {meta?.categoryName && (
                              <p className="text-xs text-muted-foreground">
                                {meta.categoryName}
                              </p>
                            )}
                          </div>

                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                              variant={
                                attempt.outcome === 'Solved'
                                  ? 'success'
                                  : attempt.outcome === 'Partially solved'
                                    ? 'warning'
                                    : 'danger'
                              }
                            >
                              {attempt.outcome}
                            </Badge>
                            <Badge variant="secondary">{attempt.assistanceLevel}</Badge>
                            <Badge variant="outline">C{attempt.confidence}/5</Badge>
                            <Badge variant="outline">{attempt.timeSpentMinutes}m</Badge>
                          </div>
                        </div>

                        {attempt.shortNote && (
                          <div className="rounded-md border border-border/60 bg-muted/30 px-3 py-2">
                            <FormattedNotes content={attempt.shortNote} />
                          </div>
                        )}

                        {attempt.referenceLinks && attempt.referenceLinks.length > 0 && (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="inline-flex items-center gap-1 text-[11px] text-muted-foreground">
                              <Link2 className="h-3 w-3" />
                              Refs:
                            </span>
                            <ReferenceLinkList links={attempt.referenceLinks} />
                          </div>
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
                          <div className="flex items-center gap-2 text-muted-foreground">
                            {attempt.solutionCode && (
                              <span className="inline-flex items-center gap-1 rounded border border-border bg-muted/40 px-2 py-0.5 font-mono text-[11px] text-foreground">
                                <Code2 className="h-3 w-3 text-emerald-500" />
                                {getLanguageOption(attempt.language).label} (
                                {attempt.solutionCode.split('\n').length} lines)
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {problem && (
                              <>
                                <a
                                  href={problem.leetcodeUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  className="inline-flex items-center gap-1 text-muted-foreground hover:text-foreground hover:underline"
                                >
                                  LeetCode <ExternalLink className="h-3 w-3" />
                                </a>
                                <Button
                                  type="button"
                                  size="sm"
                                  variant="outline"
                                  className="h-7 px-2.5 text-xs"
                                  onClick={() =>
                                    onOpenProblem(meta.summary, false, attempt.id)
                                  }
                                >
                                  Open Workspace
                                </Button>
                              </>
                            )}
                          </div>
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
}
