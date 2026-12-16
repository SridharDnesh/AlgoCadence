import { useMemo, useState } from 'react';
import {
  Bookmark,
  Calendar,
  CalendarClock,
  CheckCircle2,
  Code2,
  ExternalLink,
  Eye,
  EyeOff,
  Flame,
  Layers,
  Play,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { ReferenceLinkList } from '@/components/shared/ReferenceLinkList';
import {
  DifficultyBadge,
  LearningStatusBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Progress } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { getLanguageOption } from '@/data/languageOptions';
import { addDaysLocal, formatDisplayDate, getWeekendReviewSuggestion } from '@/domain/dates';
import type { ProblemAttempt, ProblemProgressSummary } from '@/types/domain';

interface ReviewPageProps {
  overdue: ProblemProgressSummary[];
  dueToday: ProblemProgressSummary[];
  pinned: ProblemProgressSummary[];
  upcoming: ProblemProgressSummary[];
  attemptsByProblem: Map<string, ProblemAttempt[]>;
  today: string;
  onStartRevision: (summary: ProblemProgressSummary) => void;
  onSetManualRevision: (
    problemSlug: string,
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
  ) => Promise<void>;
  onNavigateRoadmap: () => void;
}

export function ReviewPage({
  overdue,
  dueToday,
  pinned,
  upcoming,
  attemptsByProblem,
  today,
  onStartRevision,
  onSetManualRevision,
  onNavigateRoadmap,
}: ReviewPageProps) {
  const [rescheduleSlug, setRescheduleSlug] = useState<string | null>(null);
  const [customDate, setCustomDate] = useState('');
  const [sprintActive, setSprintActive] = useState(false);
  const [sprintIndex, setSprintIndex] = useState(0);
  const [cardRevealed, setCardRevealed] = useState(false);
  const [clearedInSprint, setClearedInSprint] = useState(0);
  const [busySlug, setBusySlug] = useState<string | null>(null);

  const readyNow = useMemo(() => [...overdue, ...dueToday], [overdue, dueToday]);
  const sprintPool = useMemo(() => [...readyNow, ...pinned], [readyNow, pinned]);
  const weekendSuggestion = useMemo(
    () => getWeekendReviewSuggestion(today),
    [today],
  );

  const activeSprintCard =
    sprintActive && sprintPool.length > 0
      ? sprintPool[Math.min(sprintIndex, sprintPool.length - 1)] ?? null
      : null;

  const activeCardLatestAttempt = useMemo(() => {
    if (!activeSprintCard) return null;
    const list = attemptsByProblem.get(activeSprintCard.problem.id) ?? [];
    return [...list].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt))[0] ?? null;
  }, [activeSprintCard, attemptsByProblem]);

  const handleSprintDecision = async (
    slug: string,
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
  ) => {
    setBusySlug(slug);
    try {
      await onSetManualRevision(slug, plan);
      if (plan.mode === 'off') {
        setClearedInSprint((c) => c + 1);
      }
      setCardRevealed(false);
      // If clearing/moving removed item from pool, keep index clamped; otherwise step forward
      if (plan.mode === 'pinned' || (plan.mode === 'date' && plan.date === today)) {
        setSprintIndex((i) => (i + 1) % Math.max(1, sprintPool.length));
      } else {
        setSprintIndex((i) => (i >= sprintPool.length - 1 ? 0 : i));
      }
    } finally {
      setBusySlug(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Manual Review Deck</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Your self-curated recall deck. Pin problems you struggled on and clear them once recalled.
          </p>
        </div>

        {sprintPool.length > 0 && (
          <Button
            onClick={() => {
              setSprintActive((prev) => !prev);
              setSprintIndex(0);
              setCardRevealed(false);
            }}
            variant={sprintActive ? 'outline' : 'default'}
            className="shrink-0"
          >
            <Flame className="h-4 w-4 text-amber-400" />
            {sprintActive
              ? 'Exit Recall Sprint'
              : `Start Recall Sprint (${sprintPool.length})`}
          </Button>
        )}
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-3 gap-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Ready Now</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-amber-500">
              {readyNow.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Pinned Anytime</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-sky-500">
              {pinned.length}
            </p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs text-muted-foreground">Scheduled Later</p>
            <p className="mt-1 font-mono text-2xl font-semibold text-emerald-500">
              {upcoming.length}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Interactive Flashcard Recall Sprint */}
      {sprintActive && (
        <Card className="border-primary/40 bg-primary/5">
          <CardContent className="space-y-4 p-5">
            {!activeSprintCard ? (
              <div className="flex flex-col items-center gap-2 py-4 text-center">
                <Sparkles className="h-6 w-6 text-emerald-500" />
                <p className="text-sm font-semibold text-foreground">
                  Recall Sprint Complete!
                </p>
                <p className="text-xs text-muted-foreground">
                  {clearedInSprint > 0
                    ? `Cleared ${clearedInSprint} problem${clearedInSprint === 1 ? '' : 's'} from your Review Deck.`
                    : 'Your manual deck is clear.'}
                </p>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setSprintActive(false)}
                >
                  Back to Deck List
                </Button>
              </div>
            ) : (
              <>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Badge variant="info" className="font-mono">
                      Card {Math.min(sprintIndex + 1, sprintPool.length)} /{' '}
                      {sprintPool.length}
                    </Badge>
                    <DifficultyBadge difficulty={activeSprintCard.problem.difficulty} />
                    {clearedInSprint > 0 && (
                      <Badge variant="success">{clearedInSprint} cleared</Badge>
                    )}
                  </div>
                  <div className="w-28">
                    <Progress
                      value={Math.round(
                        ((Math.min(sprintIndex + 1, sprintPool.length)) /
                          sprintPool.length) *
                          100,
                      )}
                    />
                  </div>
                </div>

                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-foreground">
                    {activeSprintCard.problem.title}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    Can you explain the optimal pattern, key invariant, and time/space complexity before peeking?
                  </p>
                </div>

                {!cardRevealed ? (
                  <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card/80 p-4">
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      <EyeOff className="h-4 w-4 text-amber-500" />
                      Pattern tags, saved notes, hint links, and code stay hidden until you reveal.
                    </span>
                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setCardRevealed(true)}
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Reveal Recall Answer
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        onClick={() => onStartRevision(activeSprintCard)}
                      >
                        Open Workspace
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="space-y-3 rounded-lg border border-border bg-card p-4">
                    {activeSprintCard.problem.patterns.length > 0 && (
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                          Patterns:
                        </span>
                        {activeSprintCard.problem.patterns.map((p) => (
                          <Badge key={p} variant="outline" className="text-xs">
                            {p}
                          </Badge>
                        ))}
                      </div>
                    )}

                    {activeCardLatestAttempt?.shortNote ? (
                      <div className="rounded-md border border-border/60 bg-muted/30 p-3">
                        <FormattedNotes content={activeCardLatestAttempt.shortNote} />
                      </div>
                    ) : (
                      <p className="text-xs text-muted-foreground">
                        No note saved on the latest attempt.
                      </p>
                    )}

                    {activeCardLatestAttempt?.referenceLinks &&
                      activeCardLatestAttempt.referenceLinks.length > 0 && (
                        <ReferenceLinkList
                          links={activeCardLatestAttempt.referenceLinks}
                        />
                      )}

                    {activeCardLatestAttempt?.solutionCode && (
                      <div className="space-y-1">
                        <p className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                          <Code2 className="h-3 w-3" />
                          Saved{' '}
                          {getLanguageOption(activeCardLatestAttempt.language).label}{' '}
                          Snippet
                        </p>
                        <pre className="max-h-48 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs text-foreground">
                          <code>{activeCardLatestAttempt.solutionCode}</code>
                        </pre>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-3">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      disabled={busySlug === activeSprintCard.problem.slug}
                      onClick={() =>
                        void handleSprintDecision(activeSprintCard.problem.slug, {
                          mode: 'off',
                        })
                      }
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Nailed It (Clear)
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busySlug === activeSprintCard.problem.slug}
                      onClick={() =>
                        void handleSprintDecision(activeSprintCard.problem.slug, {
                          mode: 'date',
                          date: addDaysLocal(today, 1),
                        })
                      }
                    >
                      +1d
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busySlug === activeSprintCard.problem.slug}
                      onClick={() =>
                        void handleSprintDecision(activeSprintCard.problem.slug, {
                          mode: 'date',
                          date: addDaysLocal(today, 3),
                        })
                      }
                    >
                      +3d
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busySlug === activeSprintCard.problem.slug}
                      onClick={() =>
                        void handleSprintDecision(activeSprintCard.problem.slug, {
                          mode: 'date',
                          date: addDaysLocal(today, 7),
                        })
                      }
                    >
                      +7d
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busySlug === activeSprintCard.problem.slug}
                      onClick={() =>
                        void handleSprintDecision(activeSprintCard.problem.slug, {
                          mode: 'date',
                          date: weekendSuggestion.date,
                        })
                      }
                    >
                      {weekendSuggestion.label}
                    </Button>
                  </div>

                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => onStartRevision(activeSprintCard)}
                  >
                    Open Workspace
                  </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Ready Now */}
      <DeckSection
        title={`Ready for Recall (${readyNow.length})`}
        emptyContent={
          pinned.length === 0 && upcoming.length === 0 ? (
            <EmptyState
              icon={<Layers className="h-5 w-5 text-emerald-500" />}
              title="Your Review Deck is empty"
              description="Revision is 100% manual now. Pin any problem from the Problem Workspace or Roadmap whenever you want to revisit it."
              action={
                <Button size="sm" variant="outline" onClick={onNavigateRoadmap}>
                  Browse Roadmap
                </Button>
              }
            />
          ) : (
            <Card className="p-4 text-xs text-muted-foreground">
              Nothing scheduled for today. Check your pinned backlog or scheduled cards below.
            </Card>
          )
        }
        items={readyNow}
        today={today}
        rescheduleSlug={rescheduleSlug}
        customDate={customDate}
        onToggleReschedule={(slug, date) => {
          setRescheduleSlug((prev) => (prev === slug ? null : slug));
          setCustomDate(date ?? addDaysLocal(today, 1));
        }}
        onCustomDateChange={setCustomDate}
        onSetManualRevision={async (slug, plan) => {
          await onSetManualRevision(slug, plan);
          setRescheduleSlug(null);
        }}
        onStart={onStartRevision}
      />

      {/* Pinned Anytime */}
      {pinned.length > 0 && (
        <DeckSection
          title={`Pinned Anytime (${pinned.length})`}
          items={pinned}
          today={today}
          rescheduleSlug={rescheduleSlug}
          customDate={customDate}
          onToggleReschedule={(slug, date) => {
            setRescheduleSlug((prev) => (prev === slug ? null : slug));
            setCustomDate(date ?? addDaysLocal(today, 1));
          }}
          onCustomDateChange={setCustomDate}
          onSetManualRevision={async (slug, plan) => {
            await onSetManualRevision(slug, plan);
            setRescheduleSlug(null);
          }}
          onStart={onStartRevision}
        />
      )}

      {/* Scheduled Later */}
      {upcoming.length > 0 && (
        <DeckSection
          title={`Scheduled Later (${upcoming.length})`}
          items={upcoming.slice(0, 30)}
          today={today}
          rescheduleSlug={rescheduleSlug}
          customDate={customDate}
          onToggleReschedule={(slug, date) => {
            setRescheduleSlug((prev) => (prev === slug ? null : slug));
            setCustomDate(date ?? addDaysLocal(today, 1));
          }}
          onCustomDateChange={setCustomDate}
          onSetManualRevision={async (slug, plan) => {
            await onSetManualRevision(slug, plan);
            setRescheduleSlug(null);
          }}
          onStart={onStartRevision}
        />
      )}
    </div>
  );
}

function DeckSection({
  title,
  items,
  emptyContent,
  today,
  rescheduleSlug,
  customDate,
  onToggleReschedule,
  onCustomDateChange,
  onSetManualRevision,
  onStart,
}: {
  title: string;
  items: ProblemProgressSummary[];
  emptyContent?: React.ReactNode;
  today: string;
  rescheduleSlug: string | null;
  customDate: string;
  onToggleReschedule: (slug: string, current: string | null) => void;
  onCustomDateChange: (d: string) => void;
  onSetManualRevision: (
    slug: string,
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
  ) => Promise<void>;
  onStart: (item: ProblemProgressSummary) => void;
}) {
  return (
    <section className="space-y-3">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      {items.length === 0 ? (
        emptyContent
      ) : (
        <Card>
          <div className="divide-y divide-border/60">
            {items.map((item) => (
              <ReviewRow
                key={item.problem.id}
                item={item}
                today={today}
                isRescheduling={rescheduleSlug === item.problem.slug}
                customDate={customDate}
                onToggleReschedule={() =>
                  onToggleReschedule(item.problem.slug, item.nextRevisionDate)
                }
                onCustomDateChange={onCustomDateChange}
                onSetManualRevision={(plan) =>
                  onSetManualRevision(item.problem.slug, plan)
                }
                onStart={() => onStart(item)}
              />
            ))}
          </div>
        </Card>
      )}
    </section>
  );
}

function ReviewRow({
  item,
  today,
  isRescheduling,
  customDate,
  onToggleReschedule,
  onCustomDateChange,
  onSetManualRevision,
  onStart,
}: {
  item: ProblemProgressSummary;
  today: string;
  isRescheduling: boolean;
  customDate: string;
  onToggleReschedule: () => void;
  onCustomDateChange: (d: string) => void;
  onSetManualRevision: (plan: {
    mode: 'off' | 'pinned' | 'date';
    date?: string;
  }) => Promise<void>;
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
            {item.revisionBucket === 'pinned' ? (
              <Badge variant="info">
                <Bookmark className="h-3 w-3" /> Pinned Anytime
              </Badge>
            ) : item.daysOverdue > 0 ? (
              <Badge variant="warning">
                Ready ({item.daysOverdue}d ago)
              </Badge>
            ) : item.revisionBucket === 'due_today' ? (
              <Badge variant="info">
                <CalendarClock className="h-3 w-3" /> Scheduled Today
              </Badge>
            ) : item.nextRevisionDate ? (
              <span>Scheduled: {formatDisplayDate(item.nextRevisionDate)}</span>
            ) : null}
            {item.latestConfidence && <span>• C{item.latestConfidence}/5</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <Button
            size="sm"
            variant="ghost"
            onClick={() => void onSetManualRevision({ mode: 'off' })}
            title="Clear from Review Deck"
          >
            <Trash2 className="h-3.5 w-3.5 text-muted-foreground" />
            <span className="hidden sm:inline">Clear</span>
          </Button>
          <Button
            size="sm"
            variant="ghost"
            onClick={onToggleReschedule}
            aria-label="Set review date"
          >
            <Calendar className="h-3.5 w-3.5" />
            Date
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
          <span className="text-muted-foreground">Set date:</span>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() =>
              void onSetManualRevision({
                mode: 'date',
                date: addDaysLocal(today, 1),
              })
            }
          >
            Tomorrow
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() =>
              void onSetManualRevision({
                mode: 'date',
                date: addDaysLocal(today, 3),
              })
            }
          >
            +3d
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() =>
              void onSetManualRevision({
                mode: 'date',
                date: addDaysLocal(today, 7),
              })
            }
          >
            +7d
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() =>
              void onSetManualRevision({
                mode: 'date',
                date: getWeekendReviewSuggestion(today).date,
              })
            }
          >
            {getWeekendReviewSuggestion(today).label}
          </Button>
          <Button
            size="sm"
            variant="outline"
            className="h-7 px-2 text-xs"
            onClick={() => void onSetManualRevision({ mode: 'pinned' })}
          >
            Pin (No Date)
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
            onClick={() =>
              void onSetManualRevision({ mode: 'date', date: customDate })
            }
          >
            Apply
          </Button>
        </div>
      )}
    </div>
  );
}
