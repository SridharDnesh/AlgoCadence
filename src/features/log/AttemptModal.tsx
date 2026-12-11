import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Sparkles,
  Zap,
} from 'lucide-react';
import {
  DifficultyBadge,
  LearningStatusBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input, Textarea } from '@/components/ui/input';
import { getTodayLocalDate } from '@/domain/dates';
import { computeNextRevision } from '@/domain/srs';
import { computeAttemptXp } from '@/domain/xp';
import type { QuickLogInput } from '@/hooks/useAppState';
import { cn } from '@/lib/utils';
import {
  CONFIDENCE_DESCRIPTIONS,
  type AssistanceLevel,
  type AttemptOutcome,
  type ConfidenceRating,
  type ProblemAttempt,
  type ProblemProgressSummary,
} from '@/types/domain';

interface AttemptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: ProblemProgressSummary | null;
  pastAttempts: ProblemAttempt[];
  revisionIntervals: number[];
  isRevisionMode?: boolean;
  onSubmit: (
    input: QuickLogInput,
    meta: { xpEarned: number; nextDays: number; isMastered: boolean },
  ) => Promise<void>;
}

const OUTCOMES: AttemptOutcome[] = ['Solved', 'Partially solved', 'Could not solve'];
const ASSISTANCE_LEVELS: AssistanceLevel[] = [
  'Completely independent',
  'Minor hint',
  'Major hint',
  'Viewed solution',
];
const TIME_PRESETS = [10, 15, 25, 45];
const CONFIDENCE_OPTIONS: ConfidenceRating[] = [1, 2, 3, 4, 5];

export function AttemptModal({
  open,
  onOpenChange,
  summary,
  pastAttempts,
  revisionIntervals,
  isRevisionMode = false,
  onSubmit,
}: AttemptModalProps) {
  const [outcome, setOutcome] = useState<AttemptOutcome>('Solved');
  const [assistanceLevel, setAssistanceLevel] =
    useState<AssistanceLevel>('Completely independent');
  const [confidence, setConfidence] = useState<ConfidenceRating>(4);
  const [timeSpentMinutes, setTimeSpentMinutes] = useState<number>(20);
  const [shortNote, setShortNote] = useState('');
  const [revealedPrevious, setRevealedPrevious] = useState(!isRevisionMode);
  const [showHistory, setShowHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setOutcome('Solved');
      setAssistanceLevel('Completely independent');
      setConfidence(4);
      setTimeSpentMinutes(20);
      setShortNote('');
      setRevealedPrevious(!isRevisionMode);
      setShowHistory(false);
      setError(null);
    }
  }, [open, isRevisionMode, summary?.problem.id]);

  const orderedPast = useMemo(
    () => [...pastAttempts].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt)),
    [pastAttempts],
  );
  const latestPast = orderedPast[0] ?? null;

  const today = getTodayLocalDate();

  const xpEarned = useMemo(
    () =>
      computeAttemptXp({
        outcome,
        assistanceLevel,
        confidence,
        isRevisionAttempt: isRevisionMode || pastAttempts.length > 0,
      }),
    [outcome, assistanceLevel, confidence, isRevisionMode, pastAttempts.length],
  );

  const srsPreview = useMemo(() => {
    if (!summary) return null;
    return computeNextRevision({
      problemId: summary.problem.id,
      localDate: today,
      outcome,
      assistanceLevel,
      confidence,
      currentSchedule: summary.schedule,
      intervalsDays: revisionIntervals,
      masteryCriteria: {
        minConfidence: 4,
        requireIndependent: true,
        maintenanceIntervalDays: 30,
      },
      nowIso: new Date().toISOString(),
    });
  }, [summary, today, outcome, assistanceLevel, confidence, revisionIntervals]);

  if (!summary) return null;

  const handleReveal = () => {
    setRevealedPrevious(true);
    if (assistanceLevel === 'Completely independent') {
      setAssistanceLevel('Viewed solution');
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit(
        {
          problemSlug: summary.problem.slug,
          timeSpentMinutes: Number(timeSpentMinutes) || 0,
          outcome,
          assistanceLevel,
          confidence,
          shortNote,
          isRevisionAttempt: isRevisionMode || pastAttempts.length > 0,
          revealedPreviousSolution: isRevisionMode && revealedPrevious,
        },
        {
          xpEarned,
          nextDays: srsPreview?.nextSchedule.currentIntervalDays ?? 1,
          isMastered: srsPreview?.nextSchedule.status === 'mastered_maintenance',
        },
      );
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save attempt');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={summary.problem.difficulty} />
            <LearningStatusBadge status={summary.status} />
            {isRevisionMode && <Badge variant="info">Active Recall Review</Badge>}
          </div>
          <DialogTitle className="pt-1 text-xl">{summary.problem.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={summary.problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
            >
              Open on LeetCode <ExternalLink className="h-3 w-3" />
            </a>
            {summary.problem.neetcodeUrl && (
              <a
                href={summary.problem.neetcodeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
              >
                NeetCode Reference <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Active Recall Mask during Review */}
        {isRevisionMode && latestPast?.shortNote && (
          <div className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
            {!revealedPrevious ? (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <EyeOff className="h-3.5 w-3.5 text-amber-500" />
                  Previous note hidden for active recall
                </span>
                <Button type="button" size="sm" variant="outline" onClick={handleReveal}>
                  <Eye className="h-3.5 w-3.5" />
                  Reveal
                </Button>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="font-medium text-amber-500">
                  Last note ({latestPast.localDate}):
                </p>
                <p className="text-foreground">{latestPast.shortNote}</p>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          {/* Outcome */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Outcome
            </label>
            <div className="grid grid-cols-3 gap-2">
              {OUTCOMES.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setOutcome(opt)}
                  className={cn(
                    'rounded-md border px-3 py-2 text-xs font-medium transition-all active:scale-95',
                    outcome === opt
                      ? opt === 'Solved'
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-500'
                        : opt === 'Partially solved'
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-500'
                          : 'border-rose-500/60 bg-rose-500/15 text-rose-500'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {opt}
                </button>
              ))}
            </div>
          </div>

          {/* Assistance Level */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Assistance Level
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ASSISTANCE_LEVELS.map((lvl) => (
                <button
                  key={lvl}
                  type="button"
                  onClick={() => setAssistanceLevel(lvl)}
                  className={cn(
                    'rounded-md border px-2 py-2 text-xs font-medium transition-all active:scale-95',
                    assistanceLevel === lvl
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {lvl}
                </button>
              ))}
            </div>
          </div>

          {/* Confidence */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-medium text-muted-foreground">
                Confidence (1–5)
              </label>
              <span className="truncate text-xs text-foreground">
                {confidence}/5 — {CONFIDENCE_DESCRIPTIONS[confidence]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {CONFIDENCE_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setConfidence(c)}
                  className={cn(
                    'rounded-md border py-2 font-mono text-sm font-semibold transition-all active:scale-95',
                    confidence === c
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {c}
                </button>
              ))}
            </div>
          </div>

          {/* Time & Note */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Minutes Spent
              </label>
              <div className="flex items-center gap-1.5">
                {TIME_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setTimeSpentMinutes(mins)}
                    className={cn(
                      'rounded-md border px-2 py-1.5 font-mono text-xs',
                      timeSpentMinutes === mins
                        ? 'border-primary bg-primary/15 text-primary'
                        : 'border-border text-muted-foreground hover:bg-accent',
                    )}
                  >
                    {mins}m
                  </button>
                ))}
                <Input
                  type="number"
                  min={0}
                  max={360}
                  value={timeSpentMinutes}
                  onChange={(e) => setTimeSpentMinutes(Number(e.target.value))}
                  className="h-8 w-16 font-mono text-xs"
                  aria-label="Custom minutes"
                />
              </div>
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Short Note (optional)
              </label>
              <Textarea
                rows={1}
                value={shortNote}
                onChange={(e) => setShortNote(e.target.value)}
                placeholder="Pattern, bug, or takeaway..."
                className="min-h-[34px] text-xs"
              />
            </div>
          </div>

          {/* Live SRS + XP Preview */}
          {srsPreview && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>
                  {srsPreview.nextSchedule.status === 'mastered_maintenance'
                    ? `Mastered! Next review in ${srsPreview.nextSchedule.currentIntervalDays}d`
                    : `Next review on ${srsPreview.nextSchedule.nextRevisionDate} (+${srsPreview.nextSchedule.currentIntervalDays}d)`}
                </span>
              </div>
              <span className="inline-flex items-center gap-1 font-mono font-semibold text-sky-500">
                <Zap className="h-3.5 w-3.5" />+{xpEarned} XP
              </span>
            </div>
          )}

          {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button
              type="submit"
              disabled={saving}
              className="transition-transform active:scale-95"
            >
              {saving ? 'Saving...' : 'Save Attempt'}
            </Button>
          </div>
        </form>

        {/* Collapsible Past Attempts */}
        {orderedPast.length > 0 && (
          <div className="border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              className="flex w-full items-center justify-between text-xs font-medium text-muted-foreground hover:text-foreground"
            >
              <span>Past attempts ({orderedPast.length})</span>
              {showHistory ? (
                <ChevronUp className="h-3.5 w-3.5" />
              ) : (
                <ChevronDown className="h-3.5 w-3.5" />
              )}
            </button>
            {showHistory && (
              <div className="mt-2 max-h-36 space-y-1.5 overflow-y-auto pr-1">
                {orderedPast.map((a) => (
                  <div
                    key={a.id}
                    className="rounded-md border border-border bg-muted/30 px-2.5 py-1.5 text-xs"
                  >
                    <div className="flex items-center justify-between font-mono text-[11px] text-muted-foreground">
                      <span>{a.localDate}</span>
                      <span>
                        {a.outcome} • {a.assistanceLevel} • C{a.confidence}
                      </span>
                    </div>
                    {a.shortNote && (
                      <p className="mt-0.5 text-foreground">{a.shortNote}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
