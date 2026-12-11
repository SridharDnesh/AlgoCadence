import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Zap,
} from 'lucide-react';
import {
  DifficultyBadge,
  LearningStatusBadge,
} from '@/components/shared/StatusBadges';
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

interface QuickLogSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: ProblemProgressSummary | null;
  pastAttempts: ProblemAttempt[];
  revisionIntervals: number[];
  isRevisionMode?: boolean;
  onSubmit: (input: QuickLogInput) => Promise<void>;
}

const OUTCOMES: Array<{ value: AttemptOutcome; label: string }> = [
  { value: 'Solved', label: 'Solved ✓' },
  { value: 'Partially solved', label: 'Partial ~' },
  { value: 'Could not solve', label: 'Stuck ✕' },
];

const ASSISTANCE_LEVELS: Array<{ value: AssistanceLevel; label: string }> = [
  { value: 'Completely independent', label: 'Independent' },
  { value: 'Minor hint', label: 'Minor hint' },
  { value: 'Major hint', label: 'Major hint' },
  { value: 'Viewed solution', label: 'Solution' },
];

const TIME_PRESETS = [10, 15, 25, 45];
const CONFIDENCE_OPTIONS: ConfidenceRating[] = [1, 2, 3, 4, 5];

export function QuickLogSheet({
  open,
  onOpenChange,
  summary,
  pastAttempts,
  revisionIntervals,
  isRevisionMode = false,
  onSubmit,
}: QuickLogSheetProps) {
  const [outcome, setOutcome] = useState<AttemptOutcome>('Solved');
  const [assistanceLevel, setAssistanceLevel] =
    useState<AssistanceLevel>('Completely independent');
  const [confidence, setConfidence] = useState<ConfidenceRating>(4);
  const [timeSpentMinutes, setTimeSpentMinutes] = useState<number>(15);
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
      setTimeSpentMinutes(15);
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

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmit({
        problemSlug: summary.problem.slug,
        timeSpentMinutes: Number(timeSpentMinutes) || 0,
        outcome,
        assistanceLevel,
        confidence,
        shortNote,
        isRevisionAttempt: isRevisionMode || pastAttempts.length > 0,
        revealedPreviousSolution: isRevisionMode && revealedPrevious,
      });
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save attempt');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg rounded-2xl p-5">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={summary.problem.difficulty} />
            <LearningStatusBadge status={summary.status} />
          </div>
          <DialogTitle className="pt-1 text-lg font-bold">
            {summary.problem.title}
          </DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={summary.problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-secondary/60 px-2.5 py-1 text-xs font-semibold text-foreground hover:bg-secondary"
            >
              Solve on LeetCode <ExternalLink className="h-3 w-3" />
            </a>
            {summary.problem.neetcodeUrl && (
              <a
                href={summary.problem.neetcodeUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground hover:underline"
              >
                NeetCode <ExternalLink className="h-3 w-3" />
              </a>
            )}
          </DialogDescription>
        </DialogHeader>

        {/* Active Recall Mask during Review */}
        {isRevisionMode && latestPast?.shortNote && (
          <div className="rounded-xl border border-border bg-muted/40 p-3 text-xs">
            {!revealedPrevious ? (
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <EyeOff className="h-3.5 w-3.5 text-amber-500" />
                  Last note hidden for active recall
                </span>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleReveal}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Reveal
                </Button>
              </div>
            ) : (
              <div className="space-y-1">
                <p className="font-semibold text-amber-500">
                  Last note ({latestPast.localDate}):
                </p>
                <p className="text-foreground">{latestPast.shortNote}</p>
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleFormSubmit} className="space-y-4">
          {/* Outcome */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
              1. How did it go?
            </label>
            <div className="grid grid-cols-3 gap-2">
              {OUTCOMES.map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setOutcome(opt.value)}
                  className={cn(
                    'rounded-xl border-2 py-2.5 text-xs font-bold transition-all active:scale-95',
                    outcome === opt.value
                      ? opt.value === 'Solved'
                        ? 'border-emerald-500 bg-emerald-500/15 text-emerald-500'
                        : opt.value === 'Partially solved'
                          ? 'border-amber-500 bg-amber-500/15 text-amber-500'
                          : 'border-rose-500 bg-rose-500/15 text-rose-500'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* Help Used */}
          <div>
            <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
              2. Any help used?
            </label>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {ASSISTANCE_LEVELS.map((lvl) => (
                <button
                  key={lvl.value}
                  type="button"
                  onClick={() => setAssistanceLevel(lvl.value)}
                  className={cn(
                    'rounded-xl border-2 px-2 py-2 text-xs font-semibold transition-all active:scale-95',
                    assistanceLevel === lvl.value
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {lvl.label}
                </button>
              ))}
            </div>
          </div>

          {/* Confidence */}
          <div>
            <div className="mb-1.5 flex items-center justify-between gap-2">
              <label className="text-xs font-semibold text-muted-foreground">
                3. Confidence (1–5)
              </label>
              <span className="truncate text-[11px] text-foreground">
                {CONFIDENCE_DESCRIPTIONS[confidence]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {CONFIDENCE_OPTIONS.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setConfidence(c)}
                  className={cn(
                    'rounded-xl border-2 py-2 font-mono text-sm font-bold transition-all active:scale-95',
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

          {/* Time Spent + Optional Note */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                Minutes spent
              </label>
              <div className="flex items-center gap-1.5">
                {TIME_PRESETS.map((mins) => (
                  <button
                    key={mins}
                    type="button"
                    onClick={() => setTimeSpentMinutes(mins)}
                    className={cn(
                      'rounded-lg border px-2 py-1.5 font-mono text-xs font-semibold',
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
              <label className="mb-1.5 block text-xs font-semibold text-muted-foreground">
                Quick takeaway (optional)
              </label>
              <Textarea
                rows={1}
                value={shortNote}
                onChange={(e) => setShortNote(e.target.value)}
                placeholder="Pattern or edge case to remember..."
                className="min-h-[34px] text-xs"
              />
            </div>
          </div>

          {/* Reward & Next Review Preview */}
          {srsPreview && (
            <div className="flex items-center justify-between rounded-xl border border-emerald-500/25 bg-emerald-500/10 px-3.5 py-2.5 text-xs">
              <span className="font-medium text-foreground">
                {srsPreview.nextSchedule.status === 'mastered_maintenance'
                  ? `Mastered! Next check in ${srsPreview.nextSchedule.currentIntervalDays}d`
                  : `Next review in ${srsPreview.nextSchedule.currentIntervalDays} day${srsPreview.nextSchedule.currentIntervalDays === 1 ? '' : 's'}`}
              </span>
              <span className="inline-flex items-center gap-1 font-mono font-bold text-sky-500">
                <Zap className="h-3.5 w-3.5 fill-sky-500/30" />+{xpEarned} XP
              </span>
            </div>
          )}

          {error && <p className="text-xs font-medium text-rose-500">{error}</p>}

          <Button
            type="submit"
            disabled={saving}
            className="h-11 w-full rounded-xl bg-emerald-500 text-sm font-bold text-white shadow-[0_4px_0_0_#047857] hover:bg-emerald-400 active:translate-y-0.5 active:shadow-none"
          >
            {saving ? 'Saving...' : 'Complete & Save'}
          </Button>
        </form>

        {/* Collapsible Mini Attempt History */}
        {orderedPast.length > 0 && (
          <div className="border-t border-border pt-3">
            <button
              type="button"
              onClick={() => setShowHistory((s) => !s)}
              className="flex w-full items-center justify-between text-xs font-semibold text-muted-foreground hover:text-foreground"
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
                    className="rounded-lg border border-border bg-muted/30 px-2.5 py-1.5 text-xs"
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
