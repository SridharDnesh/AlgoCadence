import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Bookmark,
  BookmarkCheck,
  Calendar,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  ExternalLink,
  Eye,
  EyeOff,
  FileCode2,
  History,
  Link2,
  Loader2,
  NotebookPen,
  Pause,
  Play,
  Plus,
  RotateCcw,
  Sparkles,
  Tag,
  X,
  Zap,
} from 'lucide-react';
import { CodeEditor } from '@/components/code/CodeEditor';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { ReferenceLinkList } from '@/components/shared/ReferenceLinkList';
import { RichTextNoteEditor } from '@/components/shared/RichTextNoteEditor';
import {
  DifficultyBadge,
  LearningStatusBadge,
  RevisionBucketBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { getLanguageOption, LANGUAGE_OPTIONS } from '@/data/languageOptions';
import { formatProblemTitle } from '@/data/leetcodeNumbers';
import type { ManualRevisionPlan } from '@/db/repository';
import {
  addDaysLocal,
  formatDisplayDate,
  getTodayLocalDate,
  getWeekendReviewSuggestion,
} from '@/domain/dates';
import { computeAttemptXp } from '@/domain/xp';
import type { QuickLogInput } from '@/hooks/useAppState';
import { generateCodeExplanation } from '@/lib/aiExplain';
import { buildReferenceLink } from '@/lib/referenceLinks';
import { cn } from '@/lib/utils';
import {
  CONFIDENCE_DESCRIPTIONS,
  type AssistanceLevel,
  type AttemptOutcome,
  type ConfidenceRating,
  type ProblemAttempt,
  type ProblemProgressSummary,
  type ProgrammingLanguage,
  type ReferenceLink,
  type ThemeMode,
} from '@/types/domain';

interface ProblemWorkspaceProps {
  summary: ProblemProgressSummary;
  categoryName?: string;
  pastAttempts: ProblemAttempt[];
  preferredLanguage: ProgrammingLanguage;
  revisionIntervals: number[];
  theme: ThemeMode;
  isRevisionMode?: boolean;
  initialAttemptId?: string | null;
  backLabel: string;
  onBack: () => void;
  onSubmitAttempt: (
    input: QuickLogInput,
    meta: {
      xpEarned: number;
      nextDate: string | null;
      isPinned: boolean;
      isCleared: boolean;
    },
  ) => Promise<void>;
  onSetManualRevision: (
    problemSlug: string,
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
  ) => Promise<void>;
}

const OUTCOMES: Array<{ value: AttemptOutcome; hint: string }> = [
  { value: 'Solved', hint: 'Passed all test cases' },
  { value: 'Partially solved', hint: 'Core idea worked' },
  { value: 'Could not solve', hint: 'Got stuck' },
];

const ASSISTANCE_LEVELS: Array<{ value: AssistanceLevel; hint: string }> = [
  { value: 'Completely independent', hint: 'Zero hints' },
  { value: 'Minor hint', hint: 'Small nudge' },
  { value: 'Major hint', hint: 'Key step needed' },
  { value: 'Viewed solution', hint: 'Read solution' },
];

const TIME_PRESETS = [10, 15, 25, 45, 60];
const CONFIDENCE_OPTIONS: ConfidenceRating[] = [1, 2, 3, 4, 5];

type RevisionChoice = 'off' | 'pinned' | 'weekend' | 'tomorrow' | '3d' | '7d' | 'custom';

function formatStopwatch(totalSeconds: number): string {
  const mins = Math.floor(totalSeconds / 60);
  const secs = totalSeconds % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function needsRecallSuggestion(
  outcome: AttemptOutcome,
  assistance: AssistanceLevel,
  confidence: ConfidenceRating,
): boolean {
  return (
    outcome !== 'Solved' ||
    assistance === 'Major hint' ||
    assistance === 'Viewed solution' ||
    confidence <= 3
  );
}

export function ProblemWorkspace({
  summary,
  categoryName,
  pastAttempts,
  preferredLanguage,
  revisionIntervals,
  theme,
  isRevisionMode = false,
  initialAttemptId = null,
  backLabel,
  onBack,
  onSubmitAttempt,
  onSetManualRevision,
}: ProblemWorkspaceProps) {
  const today = getTodayLocalDate();
  const weekendSuggestion = useMemo(
    () => getWeekendReviewSuggestion(today),
    [today],
  );

  const orderedPast = useMemo(
    () => [...pastAttempts].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt)),
    [pastAttempts],
  );
  const targetInitialAttempt = useMemo(
    () =>
      initialAttemptId
        ? orderedPast.find((a) => a.id === initialAttemptId) ?? null
        : null,
    [initialAttemptId, orderedPast],
  );
  const latestPast = orderedPast[0] ?? null;

  const [mobilePane, setMobilePane] = useState<'details' | 'editor'>(() =>
    targetInitialAttempt?.solutionCode ? 'editor' : 'details',
  );
  const [leftTab, setLeftTab] = useState<'log' | 'notes' | 'history'>(() =>
    targetInitialAttempt ? 'history' : 'log',
  );
  const [selectedHistoryId, setSelectedHistoryId] = useState<string | null>(
    targetInitialAttempt?.id ?? latestPast?.id ?? null,
  );

  // Form & Editor State
  const [outcome, setOutcome] = useState<AttemptOutcome>(
    targetInitialAttempt?.outcome ?? 'Solved',
  );
  const [assistanceLevel, setAssistanceLevel] = useState<AssistanceLevel>(
    targetInitialAttempt?.assistanceLevel ?? 'Completely independent',
  );
  const [confidence, setConfidence] = useState<ConfidenceRating>(
    targetInitialAttempt?.confidence ?? 4,
  );
  const [timeSpentMinutes, setTimeSpentMinutes] = useState<number>(
    targetInitialAttempt?.timeSpentMinutes ?? 20,
  );
  const [shortNote, setShortNote] = useState<string>(
    targetInitialAttempt?.shortNote ?? '',
  );
  const [customTags, setCustomTags] = useState<string[]>(
    targetInitialAttempt?.customTags ?? [],
  );
  const [tagInput, setTagInput] = useState('');
  const [aiSummary, setAiSummary] = useState<string>(
    targetInitialAttempt?.aiSummary ?? '',
  );
  const [codeExplanation, setCodeExplanation] = useState<string>(
    targetInitialAttempt?.codeExplanation ?? '',
  );
  const [aiGenerating, setAiGenerating] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  const [referenceLinks, setReferenceLinks] = useState<ReferenceLink[]>(
    targetInitialAttempt?.referenceLinks ?? [],
  );
  const [refUrlInput, setRefUrlInput] = useState('');
  const [refLabelInput, setRefLabelInput] = useState('');
  const [refError, setRefError] = useState<string | null>(null);

  const [language, setLanguage] = useState<ProgrammingLanguage>(
    targetInitialAttempt?.language ??
      (!isRevisionMode ? latestPast?.language : undefined) ??
      preferredLanguage,
  );
  const [solutionCode, setSolutionCode] = useState<string>(
    targetInitialAttempt?.solutionCode ?? '',
  );

  const [revealedPrevious, setRevealedPrevious] = useState(!isRevisionMode);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Live Solve Timer
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedSeconds, setElapsedSeconds] = useState(0);

  // Manual Review Deck Choice
  const [revisionChoice, setRevisionChoice] = useState<RevisionChoice>('off');
  const [customRevisionDate, setCustomRevisionDate] = useState(() =>
    addDaysLocal(today, 2),
  );
  const [manualOverrideRevision, setManualOverrideRevision] = useState(false);

  // Quick Pin Popover in Top Bar
  const [pinBusy, setPinBusy] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Re-initialize cleanly if problem or requested attempt changes
  useEffect(() => {
    const picked = initialAttemptId
      ? orderedPast.find((a) => a.id === initialAttemptId) ?? null
      : null;

    setLeftTab(picked ? 'history' : 'log');
    setMobilePane(picked?.solutionCode ? 'editor' : 'details');
    setSelectedHistoryId(picked?.id ?? orderedPast[0]?.id ?? null);

    setOutcome(picked?.outcome ?? 'Solved');
    setAssistanceLevel(picked?.assistanceLevel ?? 'Completely independent');
    setConfidence(picked?.confidence ?? 4);
    setTimeSpentMinutes(picked?.timeSpentMinutes ?? 20);
    setShortNote(picked?.shortNote ?? '');
    setCustomTags(picked?.customTags ?? []);
    setTagInput('');
    setAiSummary(picked?.aiSummary ?? '');
    setCodeExplanation(picked?.codeExplanation ?? '');
    setAiGenerating(false);
    setAiError(null);
    setReferenceLinks(picked?.referenceLinks ?? []);
    setRefUrlInput('');
    setRefLabelInput('');
    setRefError(null);
    setLanguage(
      picked?.language ??
        (!isRevisionMode ? orderedPast[0]?.language : undefined) ??
        preferredLanguage,
    );
    setSolutionCode(picked?.solutionCode ?? '');
    setRevealedPrevious(!isRevisionMode);
    setTimerRunning(false);
    setElapsedSeconds(0);
    setManualOverrideRevision(false);
    setRevisionChoice('off');
    setCustomRevisionDate(addDaysLocal(today, 2));
    setError(null);
  }, [
    summary.problem.id,
    initialAttemptId,
    isRevisionMode,
    preferredLanguage,
    today,
    orderedPast,
  ]);

  // Stopwatch tick
  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  // Smart psychological revision suggestion: suggest This Sunday catch-up unless overridden
  useEffect(() => {
    if (manualOverrideRevision) return;
    if (needsRecallSuggestion(outcome, assistanceLevel, confidence)) {
      setRevisionChoice('weekend');
    } else {
      setRevisionChoice('off');
    }
  }, [outcome, assistanceLevel, confidence, manualOverrideRevision]);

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

  const quickPresetDays = useMemo(() => {
    const clean = revisionIntervals.filter((d) => d > 0).slice(0, 3);
    return clean.length >= 3 ? clean : [1, 3, 7];
  }, [revisionIntervals]);

  const resolvedRevisionPlan = useMemo((): {
    plan: ManualRevisionPlan;
    nextDate: string | null;
    summaryLabel: string;
  } => {
    if (revisionChoice === 'off') {
      return {
        plan: { mode: 'off' },
        nextDate: null,
        summaryLabel: summary.schedule
          ? 'Will clear from Review Deck'
          : 'Not scheduled for review',
      };
    }
    if (revisionChoice === 'pinned') {
      return {
        plan: { mode: 'pinned' },
        nextDate: null,
        summaryLabel: 'Pinned in Review Deck (anytime)',
      };
    }
    const targetDate =
      revisionChoice === 'weekend'
        ? weekendSuggestion.date
        : revisionChoice === 'tomorrow'
          ? addDaysLocal(today, quickPresetDays[0] ?? 1)
          : revisionChoice === '3d'
            ? addDaysLocal(today, quickPresetDays[1] ?? 3)
            : revisionChoice === '7d'
              ? addDaysLocal(today, quickPresetDays[2] ?? 7)
              : customRevisionDate || addDaysLocal(today, 1);

    return {
      plan: { mode: 'date', date: targetDate },
      nextDate: targetDate,
      summaryLabel: `Recall scheduled for ${formatDisplayDate(targetDate)}`,
    };
  }, [
    revisionChoice,
    customRevisionDate,
    today,
    quickPresetDays,
    weekendSuggestion.date,
    summary.schedule,
  ]);

  const activeLangOption = getLanguageOption(language);

  const handleReveal = () => {
    setRevealedPrevious(true);
    if (assistanceLevel === 'Completely independent') {
      setAssistanceLevel('Viewed solution');
    }
  };

  const handleCopyText = async (id: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopiedId(id);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === id ? null : prev));
    }, 1800);
  };

  const handleLoadAttemptIntoWorkspace = (attempt: ProblemAttempt) => {
    if (attempt.solutionCode !== undefined) {
      setSolutionCode(attempt.solutionCode);
    }
    if (attempt.language) {
      setLanguage(attempt.language);
    }
    if (attempt.shortNote) {
      setShortNote(attempt.shortNote);
    }
    if (attempt.customTags && attempt.customTags.length > 0) {
      setCustomTags(attempt.customTags);
    }
    if (attempt.aiSummary) {
      setAiSummary(attempt.aiSummary);
    }
    if (attempt.codeExplanation) {
      setCodeExplanation(attempt.codeExplanation);
    }
    if (attempt.referenceLinks && attempt.referenceLinks.length > 0) {
      setReferenceLinks(attempt.referenceLinks);
    }
    setLeftTab('log');
  };

  const handleAddTag = (raw?: string) => {
    const clean = (raw ?? tagInput)
      .trim()
      .replace(/^#/, '')
      .toLowerCase();
    if (!clean) return;
    setCustomTags((prev) =>
      prev.includes(clean) ? prev : [...prev, clean.slice(0, 32)],
    );
    if (!raw) setTagInput('');
  };

  const handleRemoveTag = (tag: string) => {
    setCustomTags((prev) => prev.filter((item) => item !== tag));
  };

  const handleGenerateAiExplanation = async () => {
    if (!solutionCode.trim()) return;
    setAiGenerating(true);
    setAiError(null);
    try {
      const result = await generateCodeExplanation({
        problemTitle: summary.problem.title,
        difficulty: summary.problem.difficulty,
        language,
        solutionCode,
      });
      setAiSummary(result.shortDescription);
      setCodeExplanation(result.explanation);
      setLeftTab('log');
      setMobilePane('details');
    } catch (err: unknown) {
      setAiError(
        err instanceof Error ? err.message : 'Failed to explain code with Gemini.',
      );
      setLeftTab('log');
      setMobilePane('details');
    } finally {
      setAiGenerating(false);
    }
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

  const handleQuickDeckToggle = async (
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
  ) => {
    setPinBusy(true);
    try {
      await onSetManualRevision(summary.problem.slug, plan);
    } finally {
      setPinBusy(false);
    }
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    e?.preventDefault();
    setError(null);
    setRefError(null);

    let finalReferences = referenceLinks;
    if (refUrlInput.trim()) {
      const pending = buildReferenceLink(refUrlInput, refLabelInput);
      if (!pending) {
        setRefError('Enter a valid YouTube or blog URL, or clear the field.');
        setLeftTab('log');
        setMobilePane('details');
        return;
      }
      if (!finalReferences.some((item) => item.url === pending.url)) {
        finalReferences = [...finalReferences, pending];
      }
    }

    const minutesToSave =
      elapsedSeconds >= 60 && timeSpentMinutes === 20
        ? Math.max(1, Math.round(elapsedSeconds / 60))
        : Number(timeSpentMinutes) || 0;

    setSaving(true);
    try {
      await onSubmitAttempt(
        {
          problemSlug: summary.problem.slug,
          timeSpentMinutes: minutesToSave,
          outcome,
          assistanceLevel,
          confidence,
          shortNote,
          customTags: customTags.length > 0 ? customTags : undefined,
          aiSummary: aiSummary.trim() || undefined,
          codeExplanation: codeExplanation.trim() || undefined,
          referenceLinks: finalReferences.length > 0 ? finalReferences : undefined,
          solutionCode: solutionCode.trim() ? solutionCode : undefined,
          language,
          isRevisionAttempt: isRevisionMode || pastAttempts.length > 0,
          revealedPreviousSolution: isRevisionMode && revealedPrevious,
          manualRevision: resolvedRevisionPlan.plan,
        },
        {
          xpEarned,
          nextDate: resolvedRevisionPlan.nextDate,
          isPinned: resolvedRevisionPlan.plan.mode === 'pinned',
          isCleared: resolvedRevisionPlan.plan.mode === 'off',
        },
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save attempt');
    } finally {
      setSaving(false);
    }
  };

  const latestNotesSource =
    orderedPast.find(
      (a) =>
        Boolean(a.shortNote?.trim()) || (a.referenceLinks?.length ?? 0) > 0,
    ) ?? latestPast;

  return (
    <div className="animate-fade-up flex flex-col gap-4">
      {/* Focused LeetCode-Style Header Bar */}
      <div className="flex flex-col justify-between gap-3 rounded-xl border border-border bg-card/80 px-4 py-3.5 sm:flex-row sm:items-center">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={onBack}
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              Back to {backLabel}
            </Button>
            <span className="text-border">•</span>
            {categoryName && (
              <span className="text-xs text-muted-foreground">{categoryName}</span>
            )}
            <DifficultyBadge difficulty={summary.problem.difficulty} />
            <LearningStatusBadge status={summary.status} />
            <RevisionBucketBadge
              bucket={summary.revisionBucket}
              daysOverdue={summary.daysOverdue}
              nextDate={summary.nextRevisionDate}
            />
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-bold tracking-tight text-foreground">
              {formatProblemTitle(summary.problem.slug, summary.problem.title)}
            </h1>
            {summary.problem.patterns.slice(0, 3).map((pat) => (
              <Badge key={pat} variant="outline" className="text-[11px]">
                {pat}
              </Badge>
            ))}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* Quick Manual Review Deck Toggle */}
          {summary.revisionBucket === 'none' ? (
            <Button
              type="button"
              size="sm"
              variant="outline"
              disabled={pinBusy}
              onClick={() => void handleQuickDeckToggle({ mode: 'pinned' })}
              title="Pin this problem to your manual Review Deck"
            >
              <Bookmark className="h-3.5 w-3.5" />
              Pin for Review
            </Button>
          ) : (
            <Button
              type="button"
              size="sm"
              variant="secondary"
              disabled={pinBusy}
              onClick={() => void handleQuickDeckToggle({ mode: 'off' })}
              title="Remove from Review Deck"
            >
              <BookmarkCheck className="h-3.5 w-3.5 text-emerald-500" />
              In Deck (Clear)
            </Button>
          )}

          <Button size="sm" variant="outline" asChild>
            <a
              href={summary.problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              LeetCode <ExternalLink className="h-3 w-3" />
            </a>
          </Button>
        </div>
      </div>

      {/* Mobile View Switcher (Details & Log vs Code Editor) */}
      <div className="flex items-center justify-between gap-2 rounded-lg border border-border bg-card p-1 lg:hidden">
        <button
          type="button"
          onClick={() => setMobilePane('details')}
          className={cn(
            'flex-1 rounded-md py-2 text-xs font-medium transition-colors',
            mobilePane === 'details'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          Details &amp; Log
        </button>
        <button
          type="button"
          onClick={() => setMobilePane('editor')}
          className={cn(
            'flex flex-1 items-center justify-center gap-1.5 rounded-md py-2 text-xs font-medium transition-colors',
            mobilePane === 'editor'
              ? 'bg-primary text-primary-foreground'
              : 'text-muted-foreground hover:text-foreground',
          )}
        >
          <Code2 className="h-3.5 w-3.5" />
          Code ({activeLangOption.shortLabel})
          {solutionCode.trim() && (
            <span className="rounded bg-black/20 px-1.5 py-0.5 font-mono text-[10px]">
              {solutionCode.split('\n').length}L
            </span>
          )}
        </button>
      </div>

      {/* Split-Pane LeetCode-Style Workspace */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
        {/* LEFT PANE: Problem Context, Notes, History & Log Form */}
        <div
          className={cn(
            'flex flex-col overflow-hidden rounded-xl border border-border bg-card lg:col-span-5 lg:max-h-[calc(100vh-12rem)]',
            mobilePane !== 'details' && 'hidden lg:flex',
          )}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
            <Tabs
              value={leftTab}
              onValueChange={(v) =>
                setLeftTab(v as 'log' | 'notes' | 'history')
              }
            >
              <TabsList>
                <TabsTrigger value="log">Log Attempt</TabsTrigger>
                <TabsTrigger value="notes">Notes &amp; Hints</TabsTrigger>
                <TabsTrigger value="history">
                  Attempts ({orderedPast.length})
                </TabsTrigger>
              </TabsList>
            </Tabs>

            {/* Stopwatch Badge */}
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setTimerRunning((r) => !r)}
                className={cn(
                  'inline-flex items-center gap-1 rounded-md border px-2 py-1 font-mono text-[11px] font-medium transition-colors',
                  timerRunning
                    ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                    : 'border-border bg-background text-muted-foreground hover:text-foreground',
                )}
                title={timerRunning ? 'Pause solve timer' : 'Start live solve timer'}
              >
                {timerRunning ? (
                  <Pause className="h-3 w-3" />
                ) : (
                  <Play className="h-3 w-3" />
                )}
                {formatStopwatch(elapsedSeconds)}
              </button>
              {elapsedSeconds >= 30 && (
                <button
                  type="button"
                  onClick={() =>
                    setTimeSpentMinutes(Math.max(1, Math.round(elapsedSeconds / 60)))
                  }
                  className="rounded border border-primary/30 bg-primary/10 px-1.5 py-1 text-[10px] font-medium text-primary hover:bg-primary/20"
                  title="Fill Time Spent from stopwatch"
                >
                  Use
                </button>
              )}
            </div>
          </div>

          <div className="flex-1 overflow-y-auto p-4 sm:p-5">
            {leftTab === 'log' && (
              <form
                id="workspace-attempt-form"
                onSubmit={(e) => void handleSubmit(e)}
                className="space-y-5"
              >
                {/* Active Recall Blur Gate in Revision Mode */}
                {isRevisionMode &&
                  latestPast &&
                  (latestPast.shortNote ||
                    latestPast.solutionCode ||
                    (latestPast.referenceLinks?.length ?? 0) > 0) && (
                    <div className="rounded-lg border border-amber-500/30 bg-amber-500/5 p-3.5 text-xs">
                      {!revealedPrevious ? (
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="flex items-center gap-2 text-muted-foreground">
                            <EyeOff className="h-4 w-4 text-amber-500" />
                            Recall the pattern &amp; invariant first before peeking.
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={handleReveal}
                          >
                            <Eye className="h-3.5 w-3.5" />
                            Reveal Past Hints
                          </Button>
                        </div>
                      ) : (
                        <div className="space-y-2.5">
                          <p className="font-medium text-amber-500">
                            Previous Attempt ({latestPast.localDate}):
                          </p>
                          {latestPast.shortNote && (
                            <FormattedNotes content={latestPast.shortNote} />
                          )}
                          {latestPast.referenceLinks &&
                            latestPast.referenceLinks.length > 0 && (
                              <ReferenceLinkList links={latestPast.referenceLinks} />
                            )}
                          {latestPast.solutionCode && (
                            <Button
                              type="button"
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSolutionCode(latestPast.solutionCode ?? '');
                                if (latestPast.language) setLanguage(latestPast.language);
                                setMobilePane('editor');
                              }}
                            >
                              Load Previous Code into Editor
                            </Button>
                          )}
                        </div>
                      )}
                    </div>
                  )}

                {/* Outcome */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    1. Outcome
                  </label>
                  <div className="grid grid-cols-3 gap-2">
                    {OUTCOMES.map((opt) => {
                      const active = outcome === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setOutcome(opt.value)}
                          className={cn(
                            'flex flex-col items-start rounded-lg border p-2.5 text-left transition-all active:scale-[0.99]',
                            active
                              ? opt.value === 'Solved'
                                ? 'border-emerald-500/60 bg-emerald-500/10 text-emerald-500'
                                : opt.value === 'Partially solved'
                                  ? 'border-amber-500/60 bg-amber-500/10 text-amber-500'
                                  : 'border-rose-500/60 bg-rose-500/10 text-rose-500'
                              : 'border-border bg-background/60 text-foreground hover:bg-accent/50',
                          )}
                        >
                          <span className="text-xs font-semibold">{opt.value}</span>
                          <span className="mt-0.5 text-[10px] text-muted-foreground">
                            {opt.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Assistance */}
                <div className="space-y-2">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    2. Assistance
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {ASSISTANCE_LEVELS.map((lvl) => {
                      const active = assistanceLevel === lvl.value;
                      return (
                        <button
                          key={lvl.value}
                          type="button"
                          onClick={() => setAssistanceLevel(lvl.value)}
                          className={cn(
                            'flex flex-col items-start rounded-lg border p-2.5 text-left transition-all active:scale-[0.99]',
                            active
                              ? 'border-primary bg-primary/10 text-primary'
                              : 'border-border bg-background/60 text-foreground hover:bg-accent/50',
                          )}
                        >
                          <span className="text-xs font-semibold">{lvl.value}</span>
                          <span className="mt-0.5 text-[10px] text-muted-foreground">
                            {lvl.hint}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Confidence + Time */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      3. Confidence (1–5)
                    </label>
                    <div className="grid grid-cols-5 gap-1.5">
                      {CONFIDENCE_OPTIONS.map((c) => (
                        <button
                          key={c}
                          type="button"
                          onClick={() => setConfidence(c)}
                          className={cn(
                            'rounded-md border py-2 font-mono text-sm font-semibold transition-all active:scale-95',
                            confidence === c
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-border bg-background/60 text-muted-foreground hover:bg-accent/50',
                          )}
                        >
                          {c}
                        </button>
                      ))}
                    </div>
                    <p className="text-[11px] text-muted-foreground">
                      {CONFIDENCE_DESCRIPTIONS[confidence]}
                    </p>
                  </div>

                  <div className="space-y-2">
                    <label className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Clock className="h-3.5 w-3.5" />
                      4. Time (min)
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {TIME_PRESETS.map((mins) => (
                        <button
                          key={mins}
                          type="button"
                          onClick={() => setTimeSpentMinutes(mins)}
                          className={cn(
                            'rounded-md border px-2 py-1.5 font-mono text-xs transition-colors',
                            timeSpentMinutes === mins
                              ? 'border-primary bg-primary/15 text-primary'
                              : 'border-border bg-background/60 text-muted-foreground hover:bg-accent/50',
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
                </div>

                {/* Hint / Learning References */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Link2 className="h-3.5 w-3.5" />
                    5. Hint / Study Links (YouTube or Blog)
                  </label>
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
                      placeholder="https://youtube.com/... or blog link"
                      className="flex-1 text-xs"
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
                      placeholder="Label"
                      className="sm:w-32 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleAddReferenceLink}
                      disabled={!refUrlInput.trim()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                  {refError && <p className="text-xs text-rose-500">{refError}</p>}
                  {referenceLinks.length > 0 && (
                    <ReferenceLinkList
                      links={referenceLinks}
                      onRemove={handleRemoveReferenceLink}
                    />
                  )}
                </div>

                {/* Rich Text Notes & Key Takeaways */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <NotebookPen className="h-3.5 w-3.5" />
                    6. Notes &amp; Key Takeaways
                  </label>
                  <RichTextNoteEditor
                    value={shortNote}
                    onChange={setShortNote}
                    rows={5}
                    placeholder={
                      '## Core Idea\n- **Invariant**: ...\n- ==Key trap to remember in 5 days==\n> Edge case: empty input or single element'
                    }
                  />
                </div>

                {/* Self-Tags for Codebook Filtering */}
                <div className="space-y-2">
                  <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <Tag className="h-3.5 w-3.5" />
                    7. Self-Tags (Codebook)
                  </label>
                  <div className="flex items-center gap-2">
                    <Input
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ',') {
                          e.preventDefault();
                          handleAddTag();
                        }
                      }}
                      placeholder="e.g. monotonic-stack, tricky-edge, revisit"
                      className="h-8 text-xs"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-8 shrink-0 text-xs"
                      onClick={() => handleAddTag()}
                      disabled={!tagInput.trim()}
                    >
                      <Plus className="h-3.5 w-3.5" />
                      Add
                    </Button>
                  </div>
                  {customTags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5">
                      {customTags.map((tag) => (
                        <span
                          key={tag}
                          className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2.5 py-0.5 text-[11px] font-medium text-primary"
                        >
                          #{tag}
                          <button
                            type="button"
                            onClick={() => handleRemoveTag(tag)}
                            aria-label={`Remove tag ${tag}`}
                            className="hover:text-foreground"
                          >
                            <X className="h-3 w-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Gemini 3.5 Flash Lite AI Summary & Explanation */}
                {(aiSummary || codeExplanation || aiError) && (
                  <div className="space-y-2 rounded-lg border border-sky-500/30 bg-sky-500/5 p-3">
                    <div className="flex items-center justify-between gap-2">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-sky-400">
                        <Sparkles className="h-3.5 w-3.5" />
                        Gemini AI Explanation
                      </span>
                      <button
                        type="button"
                        onClick={() => {
                          setAiSummary('');
                          setCodeExplanation('');
                          setAiError(null);
                        }}
                        className="text-[11px] text-muted-foreground hover:text-foreground"
                      >
                        Clear
                      </button>
                    </div>
                    {aiError && <p className="text-xs text-rose-400">{aiError}</p>}
                    {aiSummary && (
                      <p className="text-xs font-medium text-foreground">{aiSummary}</p>
                    )}
                    {codeExplanation && (
                      <FormattedNotes content={codeExplanation} className="text-xs" />
                    )}
                  </div>
                )}

                {/* Manual Review Deck Selector */}
                <div className="space-y-2 rounded-lg border border-border bg-muted/25 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <label className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      <Calendar className="h-3.5 w-3.5" />
                      8. Manual Review Deck
                    </label>
                    {!manualOverrideRevision &&
                      needsRecallSuggestion(outcome, assistanceLevel, confidence) && (
                        <span className="text-[10px] font-medium text-amber-500">
                          Suggested: {weekendSuggestion.label} catch-up
                        </span>
                      )}
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {(
                      [
                        {
                          id: 'off',
                          label: summary.schedule ? 'Nailed It (Clear)' : 'Off',
                        },
                        {
                          id: 'weekend',
                          label: `${weekendSuggestion.label} (+${weekendSuggestion.daysUntil}d)`,
                        },
                        {
                          id: 'tomorrow',
                          label: `+${quickPresetDays[0] ?? 1}d`,
                        },
                        {
                          id: '3d',
                          label: `+${quickPresetDays[1] ?? 3}d`,
                        },
                        {
                          id: '7d',
                          label: `+${quickPresetDays[2] ?? 7}d`,
                        },
                        { id: 'pinned', label: 'Pin (No Date)' },
                        { id: 'custom', label: 'Custom Date' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setManualOverrideRevision(true);
                          setRevisionChoice(opt.id);
                        }}
                        className={cn(
                          'rounded-md border px-2.5 py-1.5 text-xs font-medium transition-colors',
                          revisionChoice === opt.id
                            ? 'border-primary bg-primary/15 text-primary'
                            : 'border-border bg-background/60 text-muted-foreground hover:text-foreground',
                        )}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>

                  {revisionChoice === 'custom' && (
                    <Input
                      type="date"
                      value={customRevisionDate}
                      min={today}
                      onChange={(e) => setCustomRevisionDate(e.target.value)}
                      className="h-8 w-44 text-xs"
                    />
                  )}
                </div>

                {error && <p className="text-xs font-medium text-rose-500">{error}</p>}
              </form>
            )}

            {leftTab === 'notes' && (
              <div className="space-y-4">
                {isRevisionMode && !revealedPrevious ? (
                  <EmptyState
                    icon={<EyeOff className="h-5 w-5 text-amber-500" />}
                    title="Notes hidden for active recall"
                    description="Try recalling the pattern before revealing your saved notes and links."
                    action={
                      <Button size="sm" variant="outline" onClick={handleReveal}>
                        <Eye className="h-3.5 w-3.5" />
                        Reveal Notes &amp; Hints
                      </Button>
                    }
                  />
                ) : !latestNotesSource?.shortNote &&
                  !(latestNotesSource?.referenceLinks?.length) ? (
                  <EmptyState
                    icon={<NotebookPen className="h-5 w-5" />}
                    title="No notes or references saved yet"
                    description="Write notes or attach YouTube/blog links when logging an attempt."
                    action={
                      <Button size="sm" onClick={() => setLeftTab('log')}>
                        Write Notes
                      </Button>
                    }
                  />
                ) : (
                  <div className="space-y-4">
                    {latestNotesSource.shortNote && (
                      <div className="space-y-1.5 rounded-lg border border-border bg-background/60 p-4">
                        <p className="font-mono text-[11px] text-muted-foreground">
                          Latest Note ({latestNotesSource.localDate})
                        </p>
                        <FormattedNotes content={latestNotesSource.shortNote} />
                      </div>
                    )}
                    {latestNotesSource.referenceLinks &&
                      latestNotesSource.referenceLinks.length > 0 && (
                        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-4">
                          <p className="font-mono text-[11px] text-muted-foreground">
                            Saved References
                          </p>
                          <ReferenceLinkList links={latestNotesSource.referenceLinks} />
                        </div>
                      )}
                  </div>
                )}
              </div>
            )}

            {leftTab === 'history' && (
              <div className="space-y-3">
                {isRevisionMode && !revealedPrevious ? (
                  <EmptyState
                    icon={<EyeOff className="h-5 w-5 text-amber-500" />}
                    title="History hidden during active recall"
                    description="Test your recall first, or reveal previous attempts if needed."
                    action={
                      <Button size="sm" variant="outline" onClick={handleReveal}>
                        <Eye className="h-3.5 w-3.5" />
                        Reveal History
                      </Button>
                    }
                  />
                ) : orderedPast.length === 0 ? (
                  <EmptyState
                    icon={<History className="h-5 w-5" />}
                    title="No attempts logged yet"
                    description="Save your first attempt to start tracking code, notes, and confidence."
                  />
                ) : (
                  orderedPast.map((attempt, idx) => {
                    const isFocused = selectedHistoryId === attempt.id;
                    const langMeta = getLanguageOption(attempt.language);
                    return (
                      <div
                        key={attempt.id}
                        className={cn(
                          'space-y-2.5 rounded-lg border p-3.5 text-xs transition-colors',
                          isFocused
                            ? 'border-primary/50 bg-primary/5'
                            : 'border-border bg-background/60',
                        )}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedHistoryId(attempt.id);
                              if (attempt.solutionCode !== undefined) {
                                setSolutionCode(attempt.solutionCode);
                              }
                              if (attempt.language) {
                                setLanguage(attempt.language);
                              }
                            }}
                            className="font-mono font-semibold text-foreground hover:text-primary"
                          >
                            Attempt #{orderedPast.length - idx} • {attempt.localDate}
                          </button>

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
                          <div className="rounded-md border border-border/60 bg-card/70 p-2.5">
                            <FormattedNotes content={attempt.shortNote} />
                          </div>
                        )}

                        {attempt.customTags && attempt.customTags.length > 0 && (
                          <div className="flex flex-wrap gap-1.5">
                            {attempt.customTags.map((tag) => (
                              <span
                                key={tag}
                                className="rounded-full border border-primary/25 bg-primary/10 px-2 py-0.5 text-[10px] font-medium text-primary"
                              >
                                #{tag}
                              </span>
                            ))}
                          </div>
                        )}

                        {(attempt.aiSummary || attempt.codeExplanation) && (
                          <div className="space-y-1.5 rounded-md border border-sky-500/25 bg-sky-500/5 p-2.5">
                            <p className="flex items-center gap-1 text-[10px] font-semibold uppercase tracking-wider text-sky-400">
                              <Sparkles className="h-3 w-3" />
                              Gemini AI Summary
                            </p>
                            {attempt.aiSummary && (
                              <p className="text-xs font-medium text-foreground">
                                {attempt.aiSummary}
                              </p>
                            )}
                            {attempt.codeExplanation && (
                              <FormattedNotes
                                content={attempt.codeExplanation}
                                className="text-xs"
                              />
                            )}
                          </div>
                        )}

                        {attempt.referenceLinks && attempt.referenceLinks.length > 0 && (
                          <ReferenceLinkList links={attempt.referenceLinks} />
                        )}

                        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                          <span className="font-mono text-[11px] text-muted-foreground">
                            {attempt.solutionCode
                              ? `${langMeta.label} • ${attempt.solutionCode.split('\n').length} lines`
                              : 'No code attached'}
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="h-7 px-2.5 text-xs"
                            onClick={() => handleLoadAttemptIntoWorkspace(attempt)}
                          >
                            Load &amp; Log Follow-up
                          </Button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* RIGHT PANE: Full-Height LeetCode-Style Monaco Code Editor */}
        <div
          className={cn(
            'flex flex-col overflow-hidden rounded-xl border border-border bg-card lg:col-span-7 lg:min-h-[600px] lg:max-h-[calc(100vh-12rem)]',
            mobilePane !== 'editor' && 'hidden lg:flex',
          )}
        >
          {/* Editor Toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/20 px-4 py-2.5">
            <div className="flex items-center gap-2">
              <Code2 className="h-4 w-4 text-primary" />
              <select
                value={language}
                onChange={(e) => setLanguage(e.target.value as ProgrammingLanguage)}
                aria-label="Solution programming language"
                className="h-8 rounded-md border border-border bg-background px-2.5 font-mono text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                {LANGUAGE_OPTIONS.map((opt) => (
                  <option key={opt.id} value={opt.id}>
                    {opt.label}
                  </option>
                ))}
              </select>

              <span className="hidden font-mono text-[11px] text-muted-foreground sm:inline">
                {solutionCode.trim()
                  ? `${solutionCode.split('\n').length} lines`
                  : 'Blank'}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {latestPast?.solutionCode &&
                (!isRevisionMode || revealedPrevious) &&
                !solutionCode.trim() && (
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 px-2 text-xs"
                    onClick={() => {
                      setSolutionCode(latestPast.solutionCode ?? '');
                      if (latestPast.language) setLanguage(latestPast.language);
                    }}
                  >
                    Load Last
                  </Button>
                )}

              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => {
                  if (!solutionCode.trim()) {
                    setSolutionCode(activeLangOption.starter(summary.problem.title));
                  }
                }}
                disabled={Boolean(solutionCode.trim())}
                title="Insert starter template"
              >
                <FileCode2 className="h-3.5 w-3.5" />
                Starter
              </Button>

              {solutionCode.trim() && (
                <>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    className="h-7 gap-1 border-sky-500/30 bg-sky-500/10 px-2.5 text-xs text-sky-400 hover:bg-sky-500/20"
                    disabled={aiGenerating}
                    onClick={() => void handleGenerateAiExplanation()}
                    title="Generate short description & code breakdown with Gemini 3.5 Flash Lite"
                  >
                    {aiGenerating ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Explaining…
                      </>
                    ) : (
                      <>
                        <Sparkles className="h-3.5 w-3.5" />
                        AI Explain
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs"
                    onClick={() => void handleCopyText('editor', solutionCode)}
                  >
                    {copiedId === 'editor' ? (
                      <>
                        <Check className="h-3.5 w-3.5 text-emerald-500" />
                        Copied
                      </>
                    ) : (
                      <>
                        <Copy className="h-3.5 w-3.5" />
                        Copy
                      </>
                    )}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-muted-foreground hover:text-rose-500"
                    onClick={() => setSolutionCode('')}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Clear
                  </Button>
                </>
              )}
            </div>
          </div>

          {/* Monaco Canvas */}
          <div className="min-h-[380px] flex-1 p-2 sm:min-h-[460px]">
            <CodeEditor
              value={solutionCode}
              onChange={setSolutionCode}
              language={language}
              theme={theme}
              height="460px"
            />
          </div>
        </div>
      </div>

      {/* Shared Workspace Footer Action Bar (always visible on mobile & desktop) */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card/95 px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2.5 text-xs">
          <Sparkles className="h-4 w-4 shrink-0 text-primary" />
          <div>
            <p className="font-medium text-foreground">
              {resolvedRevisionPlan.summaryLabel}
            </p>
            <p className="flex items-center gap-1 font-mono text-[11px] text-sky-500">
              <Zap className="h-3 w-3" />+{xpEarned} XP • {activeLangOption.label}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" size="sm" onClick={onBack}>
            Cancel
          </Button>
          <Button
            type="button"
            size="sm"
            disabled={saving}
            onClick={() => void handleSubmit()}
            className="transition-transform active:scale-95"
          >
            <CheckCircle2 className="h-4 w-4" />
            {saving ? 'Saving...' : 'Save Attempt'}
          </Button>
        </div>
      </div>
    </div>
  );
}
