import { useEffect, useMemo, useState } from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {
  BookOpen,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  History,
  Link2,
  PlayCircle,
  Plus,
  Sparkles,
  X,
  Zap,
} from 'lucide-react';
import { CodeEditor } from '@/components/code/CodeEditor';
import {
  DifficultyBadge,
  LearningStatusBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { Input, Textarea } from '@/components/ui/input';
import { getTodayLocalDate } from '@/domain/dates';
import { computeNextRevision } from '@/domain/srs';
import { computeAttemptXp } from '@/domain/xp';
import type { QuickLogInput } from '@/hooks/useAppState';
import {
  buildReferenceLink,
  detectReferenceKind,
  formatReferenceLabel,
} from '@/lib/referenceLinks';
import { cn } from '@/lib/utils';
import {
  CONFIDENCE_DESCRIPTIONS,
  type AssistanceLevel,
  type AttemptOutcome,
  type ConfidenceRating,
  type ProblemAttempt,
  type ProblemProgressSummary,
  type ReferenceLink,
  type ThemeMode,
} from '@/types/domain';

interface AttemptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: ProblemProgressSummary | null;
  pastAttempts: ProblemAttempt[];
  revisionIntervals: number[];
  theme?: ThemeMode;
  isRevisionMode?: boolean;
  onSubmit: (
    input: QuickLogInput,
    meta: { xpEarned: number; nextDays: number; isMastered: boolean },
  ) => Promise<void>;
}

const OUTCOMES: Array<{ value: AttemptOutcome; hint: string }> = [
  { value: 'Solved', hint: 'Passed all test cases' },
  { value: 'Partially solved', hint: 'Core idea worked, missed edge/time' },
  { value: 'Could not solve', hint: 'Got stuck before working solution' },
];

const ASSISTANCE_LEVELS: Array<{ value: AssistanceLevel; hint: string }> = [
  { value: 'Completely independent', hint: 'Zero hints or solution' },
  { value: 'Minor hint', hint: 'Tiny nudge or pattern reminder' },
  { value: 'Major hint', hint: 'Needed key algorithm step' },
  { value: 'Viewed solution', hint: 'Read or walked through code' },
];

const TIME_PRESETS = [10, 15, 25, 45, 60];
const CONFIDENCE_OPTIONS: ConfidenceRating[] = [1, 2, 3, 4, 5];

export function AttemptModal({
  open,
  onOpenChange,
  summary,
  pastAttempts,
  revisionIntervals,
  theme = 'dark',
  isRevisionMode = false,
  onSubmit,
}: AttemptModalProps) {
  const [activeTab, setActiveTab] = useState<'log' | 'history'>('log');
  const [outcome, setOutcome] = useState<AttemptOutcome>('Solved');
  const [assistanceLevel, setAssistanceLevel] =
    useState<AssistanceLevel>('Completely independent');
  const [confidence, setConfidence] = useState<ConfidenceRating>(4);
  const [timeSpentMinutes, setTimeSpentMinutes] = useState<number>(20);
  const [shortNote, setShortNote] = useState('');
  const [referenceLinks, setReferenceLinks] = useState<ReferenceLink[]>([]);
  const [refUrlInput, setRefUrlInput] = useState('');
  const [refLabelInput, setRefLabelInput] = useState('');
  const [refError, setRefError] = useState<string | null>(null);
  const [solutionCode, setSolutionCode] = useState('');
  const [showCodeEditor, setShowCodeEditor] = useState(false);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [revealedPrevious, setRevealedPrevious] = useState(!isRevisionMode);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setActiveTab('log');
      setOutcome('Solved');
      setAssistanceLevel('Completely independent');
      setConfidence(4);
      setTimeSpentMinutes(20);
      setShortNote('');
      setReferenceLinks([]);
      setRefUrlInput('');
      setRefLabelInput('');
      setRefError(null);
      setSolutionCode('');
      setShowCodeEditor(false);
      setCopiedId(null);
      setRevealedPrevious(!isRevisionMode);
      setError(null);
    }
  }, [open, isRevisionMode, summary?.problem.id]);

  const orderedPast = useMemo(
    () => [...pastAttempts].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt)),
    [pastAttempts],
  );
  const latestPast = orderedPast[0] ?? null;
  const latestPastWithCode = useMemo(
    () => orderedPast.find((a) => Boolean(a.solutionCode?.trim())) ?? null,
    [orderedPast],
  );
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

  const handleCopyCode = async (id: string, code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const handleAddReferenceLink = () => {
    setRefError(null);
    if (!refUrlInput.trim()) return;
    const built = buildReferenceLink(refUrlInput, refLabelInput);
    if (!built) {
      setRefError('Enter a valid YouTube or blog URL (e.g. https://youtube.com/...).');
      return;
    }
    setReferenceLinks((prev) =>
      prev.some((item) => item.url === built.url) ? prev : [...prev, built],
    );
    setRefUrlInput('');
    setRefLabelInput('');
  };

  const handleRemoveReferenceLink = (url: string) => {
    setReferenceLinks((prev) => prev.filter((item) => item.url !== url));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setRefError(null);

    let finalReferences = referenceLinks;
    if (refUrlInput.trim()) {
      const pending = buildReferenceLink(refUrlInput, refLabelInput);
      if (!pending) {
        setRefError('Enter a valid YouTube or blog URL, or clear the input field.');
        return;
      }
      if (!finalReferences.some((item) => item.url === pending.url)) {
        finalReferences = [...finalReferences, pending];
      }
    }

    setSaving(true);
    try {
      await onSubmit(
        {
          problemSlug: summary.problem.slug,
          timeSpentMinutes: Number(timeSpentMinutes) || 0,
          outcome,
          assistanceLevel,
          confidence,
          shortNote,
          referenceLinks: finalReferences.length > 0 ? finalReferences : undefined,
          solutionCode: solutionCode.trim() ? solutionCode : undefined,
          language: 'javascript',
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
    <DialogPrimitive.Root open={open} onOpenChange={onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
        <DialogPrimitive.Content
          aria-describedby={undefined}
          className="animate-drawer-in fixed inset-y-0 right-0 z-50 flex h-[100dvh] w-full flex-col border-l border-border bg-card shadow-2xl sm:max-w-2xl"
        >
          {/* Sticky Drawer Header */}
          <div className="shrink-0 border-b border-border px-5 py-4 sm:px-6">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2">
                  <DifficultyBadge difficulty={summary.problem.difficulty} />
                  <LearningStatusBadge status={summary.status} />
                  {isRevisionMode && <Badge variant="info">Active Recall Review</Badge>}
                </div>
                <DialogPrimitive.Title className="text-lg font-semibold tracking-tight text-foreground sm:text-xl">
                  {summary.problem.title}
                </DialogPrimitive.Title>
                <div className="flex flex-wrap items-center gap-3 pt-0.5">
                  <a
                    href={summary.problem.leetcodeUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-md border border-border bg-secondary/70 px-2.5 py-1 text-xs font-medium text-foreground transition-colors hover:bg-secondary"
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
                </div>
              </div>

              <DialogPrimitive.Close
                className="rounded-md p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
                aria-label="Close drawer"
              >
                <X className="h-5 w-5" />
              </DialogPrimitive.Close>
            </div>

            {orderedPast.length > 0 && (
              <div className="mt-3">
                <Tabs
                  value={activeTab}
                  onValueChange={(v) => setActiveTab(v as 'log' | 'history')}
                >
                  <TabsList>
                    <TabsTrigger value="log">Log Attempt</TabsTrigger>
                    <TabsTrigger value="history">
                      Past Attempts ({orderedPast.length})
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
              </div>
            )}
          </div>

          {/* Scrollable Body */}
          {activeTab === 'log' ? (
            <form
              id="attempt-drawer-form"
              onSubmit={handleSubmit}
              className="flex-1 space-y-6 overflow-y-auto px-5 py-5 sm:px-6"
            >
              {/* Active Recall Box during Revision */}
              {isRevisionMode &&
                latestPast &&
                (latestPast.shortNote ||
                  latestPast.solutionCode ||
                  (latestPast.referenceLinks?.length ?? 0) > 0) && (
                  <div className="rounded-lg border border-border bg-muted/40 p-3.5 text-xs">
                    {!revealedPrevious ? (
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="flex items-center gap-2 text-muted-foreground">
                          <EyeOff className="h-4 w-4 text-amber-500" />
                          Previous note, hint links, and code hidden for active recall.
                        </span>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={handleReveal}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Reveal Solution & Hints
                        </Button>
                      </div>
                    ) : (
                      <div className="space-y-3">
                        <p className="font-medium text-amber-500">
                          Previous Attempt ({latestPast.localDate}):
                        </p>
                        {latestPast.shortNote && (
                          <p className="text-sm text-foreground">{latestPast.shortNote}</p>
                        )}
                        {latestPast.referenceLinks && latestPast.referenceLinks.length > 0 && (
                          <ReferenceLinkList links={latestPast.referenceLinks} />
                        )}
                        {latestPast.solutionCode && (
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between">
                              <span className="font-mono text-[11px] text-muted-foreground">
                                Saved JavaScript Solution
                              </span>
                              <Button
                                type="button"
                                size="sm"
                                variant="ghost"
                                className="h-7 px-2 text-xs"
                                onClick={() =>
                                  void handleCopyCode('recall-prev', latestPast.solutionCode!)
                                }
                              >
                                {copiedId === 'recall-prev' ? (
                                  <>
                                    <Check className="h-3 w-3 text-emerald-500" />
                                    Copied
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3 w-3" />
                                    Copy
                                  </>
                                )}
                              </Button>
                            </div>
                            <pre className="max-h-48 overflow-auto rounded-md border border-border bg-background p-3 font-mono text-xs text-foreground">
                              <code>{latestPast.solutionCode}</code>
                            </pre>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

              {/* 1. Outcome */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  1. Attempt Outcome
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                  {OUTCOMES.map((opt) => {
                    const active = outcome === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setOutcome(opt.value)}
                        className={cn(
                          'flex flex-col items-start rounded-lg border p-3 text-left transition-all active:scale-[0.99]',
                          active
                            ? opt.value === 'Solved'
                              ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-500'
                              : opt.value === 'Partially solved'
                                ? 'border-amber-500/60 bg-amber-500/10 text-amber-500'
                                : 'border-rose-500/60 bg-rose-500/10 text-rose-500'
                            : 'border-border bg-background/60 text-foreground hover:bg-accent/50',
                        )}
                      >
                        <span className="text-sm font-semibold">{opt.value}</span>
                        <span className="mt-0.5 text-[11px] text-muted-foreground">
                          {opt.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 2. Assistance Level */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  2. Assistance Used
                </label>
                <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                  {ASSISTANCE_LEVELS.map((lvl) => {
                    const active = assistanceLevel === lvl.value;
                    return (
                      <button
                        key={lvl.value}
                        type="button"
                        onClick={() => setAssistanceLevel(lvl.value)}
                        className={cn(
                          'flex flex-col items-start rounded-lg border p-3 text-left transition-all active:scale-[0.99]',
                          active
                            ? 'border-primary bg-primary/10 text-primary'
                            : 'border-border bg-background/60 text-foreground hover:bg-accent/50',
                        )}
                      >
                        <span className="text-sm font-semibold">{lvl.value}</span>
                        <span className="mt-0.5 text-[11px] text-muted-foreground">
                          {lvl.hint}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* 3. Confidence Rating */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  3. Confidence Rating (1–5)
                </label>
                <div className="grid grid-cols-5 gap-2">
                  {CONFIDENCE_OPTIONS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setConfidence(c)}
                      className={cn(
                        'rounded-lg border py-2.5 font-mono text-base font-semibold transition-all active:scale-95',
                        confidence === c
                          ? 'border-primary bg-primary/15 text-primary shadow-sm'
                          : 'border-border bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                      )}
                    >
                      {c}
                    </button>
                  ))}
                </div>
                <p className="rounded-md border border-border/60 bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                  <strong className="text-foreground">Level {confidence}:</strong>{' '}
                  {CONFIDENCE_DESCRIPTIONS[confidence]}
                </p>
              </div>

              {/* 4. Time Spent */}
              <div className="space-y-2">
                <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" />
                  4. Time Spent
                </label>
                <div className="flex flex-wrap items-center gap-2">
                  {TIME_PRESETS.map((mins) => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => setTimeSpentMinutes(mins)}
                      className={cn(
                        'rounded-md border px-3 py-2 font-mono text-xs font-medium transition-colors',
                        timeSpentMinutes === mins
                          ? 'border-primary bg-primary/15 text-primary'
                          : 'border-border bg-background/60 text-muted-foreground hover:bg-accent/50 hover:text-foreground',
                      )}
                    >
                      {mins} min
                    </button>
                  ))}
                  <div className="flex items-center gap-1.5">
                    <Input
                      type="number"
                      min={0}
                      max={360}
                      value={timeSpentMinutes}
                      onChange={(e) => setTimeSpentMinutes(Number(e.target.value))}
                      className="h-9 w-20 font-mono text-xs"
                      aria-label="Custom minutes"
                    />
                    <span className="text-xs text-muted-foreground">min</span>
                  </div>
                </div>
              </div>

              {/* 5. Hint / Study References (YouTube or Blog) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Link2 className="h-3.5 w-3.5" />
                    5. Hint / Learning References (Optional)
                  </label>
                  {referenceLinks.length > 0 && (
                    <span className="font-mono text-[11px] text-muted-foreground">
                      {referenceLinks.length} saved
                    </span>
                  )}
                </div>
                <p className="text-xs text-muted-foreground">
                  Attach a YouTube video or blog post where you got a hint or learned the approach.
                </p>

                <div className="flex flex-col gap-2 sm:flex-row">
                  <Input
                    type="url"
                    value={refUrlInput}
                    onChange={(e) => {
                      setRefUrlInput(e.target.value);
                      if (refError) setRefError(null);
                    }}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddReferenceLink();
                      }
                    }}
                    placeholder="https://youtube.com/... or blog article URL"
                    className="flex-1 text-xs"
                    aria-label="Reference URL"
                  />
                  <Input
                    value={refLabelInput}
                    onChange={(e) => setRefLabelInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        handleAddReferenceLink();
                      }
                    }}
                    placeholder="Label (e.g. NeetCode video)"
                    className="sm:w-44 text-xs"
                    aria-label="Reference label"
                  />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={handleAddReferenceLink}
                    disabled={!refUrlInput.trim()}
                    className="shrink-0"
                  >
                    <Plus className="h-4 w-4" />
                    Add
                  </Button>
                </div>

                {refError && <p className="text-xs font-medium text-rose-500">{refError}</p>}

                {referenceLinks.length > 0 && (
                  <ReferenceLinkList
                    links={referenceLinks}
                    onRemove={handleRemoveReferenceLink}
                  />
                )}
              </div>

              {/* 6. Takeaway Note */}
              <div className="space-y-2">
                <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                  6. Key Takeaway / Mistake (Optional)
                </label>
                <Textarea
                  rows={3}
                  value={shortNote}
                  onChange={(e) => setShortNote(e.target.value)}
                  placeholder="Pattern recognized, edge case missed, or invariant to recall next time..."
                />
              </div>

              {/* 7. Solution Code (Monaco Editor) */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Code2 className="h-3.5 w-3.5" />
                    7. Solution Code — JavaScript (Optional)
                  </label>
                  <div className="flex items-center gap-2">
                    {latestPastWithCode &&
                      (!isRevisionMode || revealedPrevious) &&
                      !solutionCode.trim() && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-xs"
                          onClick={() => {
                            setSolutionCode(latestPastWithCode.solutionCode ?? '');
                            setShowCodeEditor(true);
                          }}
                        >
                          Load Previous Code
                        </Button>
                      )}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      onClick={() => setShowCodeEditor((prev) => !prev)}
                    >
                      {showCodeEditor ? (
                        <>
                          <ChevronUp className="h-3.5 w-3.5" />
                          Hide Editor
                        </>
                      ) : (
                        <>
                          <ChevronDown className="h-3.5 w-3.5" />
                          {solutionCode.trim() ? 'Edit Code' : 'Open Code Editor'}
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {!showCodeEditor && solutionCode.trim() && (
                  <div className="flex items-center justify-between rounded-md border border-border bg-muted/30 px-3 py-2 text-xs text-muted-foreground">
                    <span className="font-mono">
                      {solutionCode.split('\n').length} line
                      {solutionCode.split('\n').length === 1 ? '' : 's'} of JavaScript attached
                    </span>
                    <button
                      type="button"
                      onClick={() => setShowCodeEditor(true)}
                      className="font-medium text-primary hover:underline"
                    >
                      Expand editor
                    </button>
                  </div>
                )}

                {showCodeEditor && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                      <span className="font-mono text-[11px]">
                        JavaScript • Monaco Editor
                      </span>
                      <div className="flex items-center gap-1.5">
                        {solutionCode.trim() && (
                          <>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px]"
                              onClick={() => void handleCopyCode('draft-code', solutionCode)}
                            >
                              {copiedId === 'draft-code' ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-6 px-2 text-[11px] text-muted-foreground hover:text-rose-500"
                              onClick={() => setSolutionCode('')}
                            >
                              Clear
                            </Button>
                          </>
                        )}
                      </div>
                    </div>
                    <CodeEditor
                      value={solutionCode}
                      onChange={setSolutionCode}
                      language="javascript"
                      theme={theme}
                      height="240px"
                    />
                  </div>
                )}
              </div>

              {error && <p className="text-xs font-medium text-rose-500">{error}</p>}
            </form>
          ) : (
            <div className="flex-1 space-y-3 overflow-y-auto px-5 py-5 sm:px-6">
              {isRevisionMode && !revealedPrevious ? (
                <EmptyState
                  icon={<EyeOff className="h-5 w-5 text-amber-500" />}
                  title="History hidden during active recall"
                  description="Try recalling the pattern first, or reveal your past attempts if you need a reminder."
                  action={
                    <Button size="sm" variant="outline" onClick={handleReveal}>
                      <Eye className="h-3.5 w-3.5" />
                      Reveal Past Attempts
                    </Button>
                  }
                />
              ) : orderedPast.length === 0 ? (
                <EmptyState
                  icon={<History className="h-5 w-5" />}
                  title="No past attempts"
                  description="Save your first attempt to start building history for this problem."
                />
              ) : (
                orderedPast.map((a, idx) => (
                  <div
                    key={a.id}
                    className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5 text-xs"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono font-semibold text-foreground">
                        Attempt #{orderedPast.length - idx} • {a.localDate}
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <Badge
                          variant={
                            a.outcome === 'Solved'
                              ? 'success'
                              : a.outcome === 'Partially solved'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {a.outcome}
                        </Badge>
                        <Badge variant="secondary">{a.assistanceLevel}</Badge>
                        <Badge variant="outline">C{a.confidence}/5</Badge>
                        <Badge variant="outline">{a.timeSpentMinutes}m</Badge>
                      </div>
                    </div>
                    {a.shortNote && (
                      <p className="text-sm text-foreground">{a.shortNote}</p>
                    )}
                    {a.referenceLinks && a.referenceLinks.length > 0 && (
                      <ReferenceLinkList links={a.referenceLinks} />
                    )}
                    {a.solutionCode && (
                      <div className="space-y-1.5 pt-1">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-1 font-mono text-[11px] text-muted-foreground">
                            <Code2 className="h-3 w-3" />
                            {a.language ?? 'javascript'} • {a.solutionCode.split('\n').length} lines
                          </span>
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() => void handleCopyCode(a.id, a.solutionCode!)}
                            >
                              {copiedId === a.id ? (
                                <>
                                  <Check className="h-3 w-3 text-emerald-500" />
                                  Copied
                                </>
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" />
                                  Copy
                                </>
                              )}
                            </Button>
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setSolutionCode(a.solutionCode ?? '');
                                setShowCodeEditor(true);
                                setActiveTab('log');
                              }}
                            >
                              Reuse in New Attempt
                            </Button>
                          </div>
                        </div>
                        <pre className="max-h-56 overflow-auto rounded-md border border-border bg-card p-3 font-mono text-xs text-foreground">
                          <code>{a.solutionCode}</code>
                        </pre>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          )}

          {/* Sticky Drawer Footer */}
          <div className="shrink-0 border-t border-border bg-card/95 px-5 py-3.5 sm:px-6">
            <div className="flex flex-wrap items-center justify-between gap-3">
              {srsPreview ? (
                <div className="flex items-center gap-2.5 text-xs">
                  <Sparkles className="h-4 w-4 shrink-0 text-primary" />
                  <div>
                    <p className="font-medium text-foreground">
                      {srsPreview.nextSchedule.status === 'mastered_maintenance'
                        ? `Mastered! Next review in ${srsPreview.nextSchedule.currentIntervalDays}d`
                        : `Next review: ${srsPreview.nextSchedule.nextRevisionDate} (+${srsPreview.nextSchedule.currentIntervalDays}d)`}
                    </p>
                    <p className="flex items-center gap-1 font-mono text-[11px] text-sky-500">
                      <Zap className="h-3 w-3" />+{xpEarned} XP
                    </p>
                  </div>
                </div>
              ) : (
                <div />
              )}

              <div className="flex items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => onOpenChange(false)}
                >
                  Cancel
                </Button>
                {activeTab === 'log' ? (
                  <Button
                    type="submit"
                    form="attempt-drawer-form"
                    disabled={saving}
                    className="transition-transform active:scale-95"
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    {saving ? 'Saving...' : 'Save Attempt'}
                  </Button>
                ) : (
                  <Button type="button" onClick={() => setActiveTab('log')}>
                    Back to Log Form
                  </Button>
                )}
              </div>
            </div>
          </div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

interface ReferenceLinkListProps {
  links: ReferenceLink[];
  onRemove?: (url: string) => void;
}

function ReferenceLinkList({ links, onRemove }: ReferenceLinkListProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((link) => {
        const kind = link.kind ?? detectReferenceKind(link.url);
        const isYouTube = kind === 'youtube';
        return (
          <div
            key={link.url}
            className={cn(
              'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors',
              isYouTube
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-400',
            )}
          >
            {isYouTube ? (
              <PlayCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
            )}
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              title={link.url}
              className="inline-flex max-w-[220px] items-center gap-1 truncate font-medium hover:underline sm:max-w-[300px]"
            >
              <span className="truncate">{formatReferenceLabel(link)}</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
            </a>
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(link.url)}
                aria-label={`Remove ${formatReferenceLabel(link)}`}
                className="ml-0.5 rounded p-0.5 opacity-75 transition-opacity hover:bg-black/15 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
