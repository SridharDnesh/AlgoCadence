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
import { Card } from '@/components/ui/card';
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
        <h1 className="text-xl font-bold tracking-tight">Spaced Repetition</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Active recall keeps patterns sharp. Past notes stay hidden until you reveal them.
        </p>
      </div>

      {/* Due Now Section */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-bold">Due Now ({dueNow.length})</h2>
        </div>

        {dueNow.length === 0 ? (
          <EmptyState
            icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
            title="All caught up!"
            description="No reviews due today. Complete new problems on your Learn path to keep your queue active."
          />
        ) : (
          <div className="space-y-2.5">
            {dueNow.map((item) => (
              <ReviewCard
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
        )}
      </section>

      {/* Upcoming Section */}
      <section className="space-y-3">
        <h2 className="text-sm font-bold text-muted-foreground">
          Upcoming ({upcoming.length})
        </h2>
        {upcoming.length === 0 ? (
          <Card className="p-4 text-xs text-muted-foreground">
            Log an attempt on any problem to schedule its first 1-day review.
          </Card>
        ) : (
          <div className="space-y-2">
            {upcoming.slice(0, 15).map((item) => (
              <ReviewCard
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
        )}
      </section>
    </div>
  );
}

function ReviewCard({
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
    <Card className="space-y-2.5 rounded-2xl p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="min-w-0 flex-1 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-bold text-foreground">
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
          </Button>
          <Button size="sm" variant="outline" className="rounded-xl" asChild>
            <a
              href={item.problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </Button>
          <Button
            size="sm"
            onClick={onStart}
            className="rounded-xl bg-emerald-500 font-bold text-white shadow-[0_3px_0_0_#047857] hover:bg-emerald-400 active:translate-y-0.5 active:shadow-none"
          >
            <Play className="h-3.5 w-3.5 fill-current" />
            Revise
          </Button>
        </div>
      </div>

      {isRescheduling && (
        <div className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-muted/40 p-2 text-xs">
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
            Move
          </Button>
        </div>
      )}
    </Card>
  );
}
