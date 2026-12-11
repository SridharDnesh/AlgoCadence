import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Calendar,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  History,
  Play,
  Sparkles,
} from 'lucide-react';
import {
  DifficultyBadge,
  LearningStatusBadge,
  SolveClassificationBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { repository } from '@/db/repository';
import { addDaysLocal } from '@/domain/dates';
import type {
  Problem,
  ProblemProgressSummary,
  RevisionHistory,
} from '@/types/domain';

interface RevisionQueuePageProps {
  overdue: ProblemProgressSummary[];
  dueToday: ProblemProgressSummary[];
  upcoming: ProblemProgressSummary[];
  revisionHistory: RevisionHistory[];
  problems: Problem[];
  today: string;
  onStartRevision: (summary: ProblemProgressSummary) => void;
  onOpenDetail: (summary: ProblemProgressSummary) => void;
}

export function RevisionQueuePage({
  overdue,
  dueToday,
  upcoming,
  revisionHistory,
  problems,
  today,
  onStartRevision,
  onOpenDetail,
}: RevisionQueuePageProps) {
  const [rescheduleTargetId, setRescheduleTargetId] = useState<string | null>(null);
  const [customDate, setCustomDate] = useState('');

  const problemMap = useMemo(
    () => new Map(problems.map((p) => [p.id, p])),
    [problems],
  );

  const completedHistory = useMemo(
    () =>
      [...revisionHistory]
        .filter((h) => h.action !== 'scheduled' && h.action !== 'rescheduled')
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt)),
    [revisionHistory],
  );

  const handleReschedule = async (problemId: string, newDate: string) => {
    if (!newDate) return;
    await repository.rescheduleRevision(problemId, newDate);
    setRescheduleTargetId(null);
    setCustomDate('');
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Revision Queue</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Active recall spaced repetition. Previous solutions stay hidden until you choose to reveal them.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Overdue</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-rose-500">
              {overdue.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Due Today</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-amber-500">
              {dueToday.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Upcoming</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-sky-500">
              {upcoming.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Completed Reviews</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-500">
              {completedHistory.length}
            </p>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue={overdue.length > 0 ? 'overdue' : 'due_today'} className="space-y-4">
        <TabsList className="flex-wrap">
          <TabsTrigger value="overdue">Overdue ({overdue.length})</TabsTrigger>
          <TabsTrigger value="due_today">Due Today ({dueToday.length})</TabsTrigger>
          <TabsTrigger value="upcoming">Upcoming ({upcoming.length})</TabsTrigger>
          <TabsTrigger value="completed">Completed ({completedHistory.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="overdue">
          {overdue.length === 0 ? (
            <EmptyState
              icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
              title="No overdue revisions"
              description="You're completely caught up on past scheduled reviews."
            />
          ) : (
            <RevisionList
              items={overdue}
              today={today}
              rescheduleTargetId={rescheduleTargetId}
              customDate={customDate}
              onToggleReschedule={(id, date) => {
                setRescheduleTargetId((prev) => (prev === id ? null : id));
                setCustomDate(date);
              }}
              onCustomDateChange={setCustomDate}
              onSaveReschedule={handleReschedule}
              onStartRevision={onStartRevision}
              onOpenDetail={onOpenDetail}
            />
          )}
        </TabsContent>

        <TabsContent value="due_today">
          {dueToday.length === 0 ? (
            <EmptyState
              icon={<CalendarClock className="h-5 w-5" />}
              title="Nothing due today"
              description="Any new problems you attempt today will automatically enter your 1-day review queue tomorrow."
            />
          ) : (
            <RevisionList
              items={dueToday}
              today={today}
              rescheduleTargetId={rescheduleTargetId}
              customDate={customDate}
              onToggleReschedule={(id, date) => {
                setRescheduleTargetId((prev) => (prev === id ? null : id));
                setCustomDate(date);
              }}
              onCustomDateChange={setCustomDate}
              onSaveReschedule={handleReschedule}
              onStartRevision={onStartRevision}
              onOpenDetail={onOpenDetail}
            />
          )}
        </TabsContent>

        <TabsContent value="upcoming">
          {upcoming.length === 0 ? (
            <EmptyState
              icon={<Calendar className="h-5 w-5" />}
              title="No upcoming scheduled revisions"
              description="Log an attempt on any problem to start its spaced repetition schedule."
            />
          ) : (
            <RevisionList
              items={upcoming}
              today={today}
              rescheduleTargetId={rescheduleTargetId}
              customDate={customDate}
              onToggleReschedule={(id, date) => {
                setRescheduleTargetId((prev) => (prev === id ? null : id));
                setCustomDate(date);
              }}
              onCustomDateChange={setCustomDate}
              onSaveReschedule={handleReschedule}
              onStartRevision={onStartRevision}
              onOpenDetail={onOpenDetail}
            />
          )}
        </TabsContent>

        <TabsContent value="completed">
          {completedHistory.length === 0 ? (
            <EmptyState
              icon={<History className="h-5 w-5" />}
              title="No completed reviews yet"
              description="Your full spaced repetition review history will appear here once you complete follow-up revisions."
            />
          ) : (
            <Card>
              <div className="divide-y divide-border/60">
                {completedHistory.map((h) => {
                  const problem = problemMap.get(h.problemId);
                  return (
                    <div
                      key={h.id}
                      className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div className="space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-sm font-medium text-foreground">
                            {problem?.title ?? h.problemId}
                          </span>
                          <Badge
                            variant={
                              h.action === 'mastered'
                                ? 'success'
                                : h.action === 'reset'
                                  ? 'danger'
                                  : 'info'
                            }
                          >
                            {h.action === 'mastered' && <Sparkles className="h-3 w-3" />}
                            {h.action}
                          </Badge>
                          {h.outcome && <Badge variant="outline">{h.outcome}</Badge>}
                          {h.confidence && (
                            <Badge variant="outline">C{h.confidence}/5</Badge>
                          )}
                        </div>
                        <p className="text-muted-foreground">
                          Completed {h.completedDate ?? '—'} (was due {h.scheduledForDate}) •
                          Interval {h.previousIntervalDays ?? '—'}d → {h.newIntervalDays}d
                        </p>
                      </div>
                      {h.assistanceLevel && (
                        <Badge variant="secondary">{h.assistanceLevel}</Badge>
                      )}
                    </div>
                  );
                })}
              </div>
            </Card>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}

function RevisionList({
  items,
  today,
  rescheduleTargetId,
  customDate,
  onToggleReschedule,
  onCustomDateChange,
  onSaveReschedule,
  onStartRevision,
  onOpenDetail,
}: {
  items: ProblemProgressSummary[];
  today: string;
  rescheduleTargetId: string | null;
  customDate: string;
  onToggleReschedule: (problemId: string, defaultDate: string) => void;
  onCustomDateChange: (date: string) => void;
  onSaveReschedule: (problemId: string, newDate: string) => Promise<void>;
  onStartRevision: (summary: ProblemProgressSummary) => void;
  onOpenDetail: (summary: ProblemProgressSummary) => void;
}) {
  return (
    <Card>
      <div className="divide-y divide-border/60">
        {items.map((item) => {
          const isRescheduling = rescheduleTargetId === item.problem.id;
          return (
            <div key={item.problem.id} className="space-y-2.5 px-4 py-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item)}
                      className="text-left text-sm font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {item.problem.title}
                    </button>
                    <DifficultyBadge difficulty={item.problem.difficulty} />
                    <LearningStatusBadge status={item.status} />
                    <SolveClassificationBadge classification={item.solveClassification} />
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    {item.daysOverdue > 0 ? (
                      <span className="inline-flex items-center gap-1 font-medium text-rose-500">
                        <AlertTriangle className="h-3 w-3" />
                        {item.daysOverdue}d overdue (due {item.nextRevisionDate})
                      </span>
                    ) : (
                      <span>Scheduled: {item.nextRevisionDate}</span>
                    )}
                    <span>•</span>
                    <span>
                      Current interval: {item.schedule?.currentIntervalDays ?? 1}d
                    </span>
                    {item.latestConfidence && (
                      <>
                        <span>•</span>
                        <span>Last confidence: {item.latestConfidence}/5</span>
                      </>
                    )}
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      onToggleReschedule(
                        item.problem.id,
                        item.nextRevisionDate ?? today,
                      )
                    }
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    Reschedule
                  </Button>
                  <Button size="sm" variant="outline" asChild>
                    <a
                      href={item.problem.leetcodeUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      LeetCode <ExternalLink className="h-3 w-3" />
                    </a>
                  </Button>
                  <Button size="sm" onClick={() => onStartRevision(item)}>
                    <Play className="h-3.5 w-3.5" />
                    Start Revision
                  </Button>
                </div>
              </div>

              {isRescheduling && (
                <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/30 p-2.5 text-xs">
                  <span className="text-muted-foreground">Move to:</span>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => void onSaveReschedule(item.problem.id, today)}
                  >
                    Today
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      void onSaveReschedule(
                        item.problem.id,
                        addDaysLocal(today, 1),
                      )
                    }
                  >
                    +1d
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() =>
                      void onSaveReschedule(
                        item.problem.id,
                        addDaysLocal(today, 3),
                      )
                    }
                  >
                    +3d
                  </Button>
                  <Input
                    type="date"
                    value={customDate}
                    onChange={(e) => onCustomDateChange(e.target.value)}
                    className="h-7 w-36 text-xs"
                  />
                  <Button
                    size="sm"
                    className="h-7 px-2.5 text-xs"
                    onClick={() => void onSaveReschedule(item.problem.id, customDate)}
                  >
                    Apply
                  </Button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </Card>
  );
}
