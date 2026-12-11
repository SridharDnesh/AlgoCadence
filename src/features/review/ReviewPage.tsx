import { useState } from 'react';
import {
  Calendar,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  Play,
} from 'lucide-react';
import {
  DifficultyBadge,
  LearningStatusBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { addDaysLocal } from '@/domain/dates';
import type { ProblemProgressSummary } from '@/types/domain';

interface ReviewPageProps {
  overdue: ProblemProgressSummary[];
  dueToday: ProblemProgressSummary[];
  upcoming: ProblemProgressSummary[];
  today: string;
  onStartRevision: (summary: ProblemProgressSummary) => void;
  onReschedule: (problemSlug: string, newDate: string) => Promise<void>;
}

export function ReviewPage({
  overdue,
  dueToday,
  upcoming,
  today,
  onStartRevision,
  onReschedule,
}: ReviewPageProps) {
  const [rescheduleSlug, setRescheduleSlug] = useState<string | null>(null);
  const [customDate, setCustomDate] = useState('');

  const dueNow = [...overdue, ...dueToday];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Revision Queue</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Spaced repetition active recall. Previous notes stay hidden until you reveal them.
        </p>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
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
      </div>

      {/* Due Now */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-foreground">
          Due Now ({dueNow.length})
        </h2>

        {dueNow.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
            title="All caught up"
            description="No overdue or scheduled reviews today. New attempts enter the 1-day review queue automatically."
          />
        ) : (
          <Card>
            <div className="divide-y divide-border/60">
              {dueNow.map((item) => (
                <ReviewRow
                  key={item.problem.id}
                  item={item}
                  today={today}
                  isRescheduling={rescheduleSlug === item.problem.slug}
                  customDate={customDate}
                  onToggleReschedule={() => {
                    setRescheduleSlug((prev) =>
                      prev === item.problem.slug ? null : item.problem.slug,
                    );
                    setCustomDate(item.nextRevisionDate ?? today);
                  }}
                  onCustomDateChange={setCustomDate}
                  onApplyReschedule={async (d) => {
                    await onReschedule(item.problem.slug, d);
                    setRescheduleSlug(null);
                  }}
                  onStart={() => onStartRevision(item)}
                />
              ))}
            </div>
          </Card>
        )}
      </section>

      {/* Upcoming */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-muted-foreground">
          Upcoming ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <Card className="p-4 text-xs text-muted-foreground">
            Log an attempt on any problem to start its spaced repetition schedule.
          </Card>
        ) : (
          <Card>
            <div className="divide-y divide-border/60">
              {upcoming.slice(0, 20).map((item) => (
                <ReviewRow
                  key={item.problem.id}
                  item={item}
                  today={today}
                  isRescheduling={rescheduleSlug === item.problem.slug}
                  customDate={customDate}
                  onToggleReschedule={() => {
                    setRescheduleSlug((prev) =>
                      prev === item.problem.slug ? null : item.problem.slug,
                    );
                    setCustomDate(item.nextRevisionDate ?? today);
                  }}
                  onCustomDateChange={setCustomDate}
                  onApplyReschedule={async (d) => {
                    await onReschedule(item.problem.slug, d);
                    setRescheduleSlug(null);
                  }}
                  onStart={() => onStartRevision(item)}
                />
              ))}
            </div>
          </Card>
        )}
      </section>
    </div>
  );
}

function ReviewRow({
  item,
  today,
  isRescheduling,
  customDate,
  onToggleReschedule,
  onCustomDateChange,
  onApplyReschedule,
  onStart,
}: {
  item: ProblemProgressSummary;
  today: string;
  isRescheduling: boolean;
  customDate: string;
  onToggleReschedule: () => void;
  onCustomDateChange: (d: string) => void;
  onApplyReschedule: (d: string) => Promise<void>;
  onStart: () => void;
}) {
  return (
    <div className="space-y-2.5 px-4 py-3 transition-colors hover:bg-accent/20">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-foreground">
              {item.problem.title}
            </span>
            <DifficultyBadge difficulty={item.problem.difficulty} />
            <LearningStatusBadge status={item.status} />
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            {item.daysOverdue > 0 ? (
              <Badge variant="danger">{item.daysOverdue}d overdue</Badge>
            ) : item.revisionBucket === 'due_today' ? (
              <Badge variant="warning">
                <CalendarClock className="h-3 w-3" /> Due today
              </Badge>
            ) : (
              <span>Next: {item.nextRevisionDate}</span>
            )}
            <span>• {item.schedule?.currentIntervalDays ?? 1}d interval</span>
            {item.latestConfidence && <span>• C{item.latestConfidence}/5</span>}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={onToggleReschedule}
            aria-label="Reschedule"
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
          <Button
            size="sm"
            className="transition-transform active:scale-95"
            onClick={onStart}
          >
            <Play className="h-3.5 w-3.5" />
            Revise
          </Button>
        </div>
      </div>

      {isRescheduling && (
        <div className="flex flex-wrap items-center gap-2 rounded-md border border-border bg-muted/40 p-2.5 text-xs">
          <span className="text-muted-foreground">Move to:</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => void onApplyReschedule(addDaysLocal(today, 1))}
          >
            +1d
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => void onApplyReschedule(addDaysLocal(today, 3))}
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
            onClick={() => void onApplyReschedule(customDate)}
          >
            Apply
          </Button>
        </div>
      )}
    </div>
  );
}
