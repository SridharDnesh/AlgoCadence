import { useEffect, useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronUp,
  ExternalLink,
  Eye,
  EyeOff,
  Plus,
  Sparkles,
} from 'lucide-react';
import { CodeEditor } from '@/components/code/CodeEditor';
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
import { Input, SelectNative, Textarea } from '@/components/ui/input';
import { repository } from '@/db/repository';
import { formatLocalDate } from '@/domain/dates';
import { computeNextRevision } from '@/domain/srs';
import { cn } from '@/lib/utils';
import {
  CONFIDENCE_DESCRIPTIONS,
  type AssistanceLevel,
  type AttemptOutcome,
  type ConfidenceRating,
  type ProblemAttempt,
  type ProblemProgressSummary,
  type ProgrammingLanguage,
  type UserSettings,
  type WeaknessTag,
} from '@/types/domain';

interface AttemptModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: ProblemProgressSummary | null;
  pastAttempts: ProblemAttempt[];
  weaknessTags: WeaknessTag[];
  settings: UserSettings;
  isRevisionMode?: boolean;
  initialMinutes?: number;
  onSaved?: () => void;
}

const OUTCOMES: AttemptOutcome[] = ['Solved', 'Partially solved', 'Could not solve'];
const ASSISTANCE_LEVELS: AssistanceLevel[] = [
  'Completely independent',
  'Minor hint',
  'Major hint',
  'Viewed solution',
];
const CONFIDENCE_RATINGS: ConfidenceRating[] = [1, 2, 3, 4, 5];

function toDatetimeLocalValue(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function AttemptModal({
  open,
  onOpenChange,
  summary,
  pastAttempts,
  weaknessTags,
  settings,
  isRevisionMode = false,
  initialMinutes,
  onSaved,
}: AttemptModalProps) {
  const [attemptedAtLocal, setAttemptedAtLocal] = useState(() =>
    toDatetimeLocalValue(new Date()),
  );
  const [timeSpentMinutes, setTimeSpentMinutes] = useState<number>(25);
  const [outcome, setOutcome] = useState<AttemptOutcome>('Solved');
  const [assistanceLevel, setAssistanceLevel] =
    useState<AssistanceLevel>('Completely independent');
  const [confidence, setConfidence] = useState<ConfidenceRating>(4);
  const [selectedTagIds, setSelectedTagIds] = useState<string[]>([]);
  const [shortNote, setShortNote] = useState('');

  // Active recall gate
  const [revealedPrevious, setRevealedPrevious] = useState(!isRevisionMode);

  // Optional deep reflection fields
  const [showDeepReflection, setShowDeepReflection] = useState(false);
  const [initialThoughtProcess, setInitialThoughtProcess] = useState('');
  const [problemUnderstanding, setProblemUnderstanding] = useState('');
  const [bruteForceApproach, setBruteForceApproach] = useState('');
  const [optimizedApproach, setOptimizedApproach] = useState('');
  const [timeComplexity, setTimeComplexity] = useState('');
  const [spaceComplexity, setSpaceComplexity] = useState('');
  const [mistakesMade, setMistakesMade] = useState('');
  const [edgeCasesMissed, setEdgeCasesMissed] = useState('');
  const [keyLearnings, setKeyLearnings] = useState('');
  const [patternRecognition, setPatternRecognition] = useState('');
  const [solutionCode, setSolutionCode] = useState('');
  const [language, setLanguage] = useState<ProgrammingLanguage>(settings.defaultLanguage);
  const [additionalNotes, setAdditionalNotes] = useState('');

  // Custom weakness tag inline
  const [newTagName, setNewTagName] = useState('');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setAttemptedAtLocal(toDatetimeLocalValue(new Date()));
      setTimeSpentMinutes(initialMinutes && initialMinutes > 0 ? initialMinutes : 25);
      setOutcome('Solved');
      setAssistanceLevel('Completely independent');
      setConfidence(4);
      setSelectedTagIds([]);
      setShortNote('');
      setRevealedPrevious(!isRevisionMode);
      setShowDeepReflection(false);
      setInitialThoughtProcess('');
      setProblemUnderstanding('');
      setBruteForceApproach('');
      setOptimizedApproach('');
      setTimeComplexity('');
      setSpaceComplexity('');
      setMistakesMade('');
      setEdgeCasesMissed('');
      setKeyLearnings('');
      setPatternRecognition('');
      setSolutionCode('');
      setLanguage(settings.defaultLanguage);
      setAdditionalNotes('');
      setNewTagName('');
      setError(null);
    }
  }, [open, isRevisionMode, initialMinutes, settings.defaultLanguage, summary?.problem.id]);

  const parsedLocalDate = useMemo(() => {
    const dt = new Date(attemptedAtLocal);
    return Number.isNaN(dt.getTime()) ? formatLocalDate(new Date()) : formatLocalDate(dt);
  }, [attemptedAtLocal]);

  const srsPreview = useMemo(() => {
    if (!summary) return null;
    return computeNextRevision({
      problemId: summary.problem.id,
      localDate: parsedLocalDate,
      outcome,
      assistanceLevel,
      confidence,
      currentSchedule: summary.schedule,
      intervalsDays: settings.revisionIntervalsDays,
      masteryCriteria: settings.masteryCriteria,
      nowIso: new Date().toISOString(),
    });
  }, [
    summary,
    parsedLocalDate,
    outcome,
    assistanceLevel,
    confidence,
    settings.revisionIntervalsDays,
    settings.masteryCriteria,
  ]);

  if (!summary) return null;

  const latestPast =
    pastAttempts.length > 0
      ? [...pastAttempts].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt))[0]
      : null;

  const toggleTag = (tagId: string) => {
    setSelectedTagIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId],
    );
  };

  const handleAddCustomTag = async () => {
    const trimmed = newTagName.trim();
    if (!trimmed) return;
    const tag = await repository.createWeaknessTag(trimmed);
    setSelectedTagIds((prev) => (prev.includes(tag.id) ? prev : [...prev, tag.id]));
    setNewTagName('');
  };

  const handleRevealPrevious = () => {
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
      const parsedDate = new Date(attemptedAtLocal);
      const attemptedAtIso = Number.isNaN(parsedDate.getTime())
        ? new Date().toISOString()
        : parsedDate.toISOString();

      await repository.recordAttempt({
        problemId: summary.problem.id,
        attemptedAt: attemptedAtIso,
        localDate: parsedLocalDate,
        timeSpentMinutes: Number(timeSpentMinutes) || 0,
        outcome,
        assistanceLevel,
        confidence,
        weaknessTagIds: selectedTagIds,
        shortNote,
        isRevisionAttempt: isRevisionMode || summary.attemptCount > 0,
        revealedPreviousSolution: isRevisionMode && revealedPrevious,
        initialThoughtProcess,
        problemUnderstanding,
        bruteForceApproach,
        optimizedApproach,
        timeComplexity,
        spaceComplexity,
        mistakesMade,
        edgeCasesMissed,
        keyLearnings,
        patternRecognition,
        solutionCode,
        language,
        additionalNotes,
      });
      onSaved?.();
      onOpenChange(false);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to save attempt');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-3xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={summary.problem.difficulty} />
            <LearningStatusBadge status={summary.status} />
            {isRevisionMode && (
              <Badge variant="info">Active Recall Revision</Badge>
            )}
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

        {/* Active Recall Mask during Revision */}
        {isRevisionMode && latestPast && (
          <div className="rounded-lg border border-border bg-muted/40 p-3.5">
            {!revealedPrevious ? (
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs text-muted-foreground">
                  <EyeOff className="h-4 w-4 text-amber-500" />
                  <span>
                    Previous notes & solution are hidden to encourage active recall.
                  </span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={handleRevealPrevious}
                >
                  <Eye className="h-3.5 w-3.5" />
                  Reveal Previous Notes & Solution
                </Button>
              </div>
            ) : (
              <div className="space-y-2 text-xs">
                <div className="flex items-center justify-between">
                  <span className="font-medium text-amber-500">
                    Previous attempt revealed ({latestPast.localDate}) — assistance recorded
                  </span>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    onClick={() => setRevealedPrevious(false)}
                  >
                    Hide
                  </Button>
                </div>
                {latestPast.shortNote && (
                  <p className="text-muted-foreground">
                    <strong className="text-foreground">Note:</strong> {latestPast.shortNote}
                  </p>
                )}
                {latestPast.keyLearnings && (
                  <p className="text-muted-foreground">
                    <strong className="text-foreground">Key learning:</strong>{' '}
                    {latestPast.keyLearnings}
                  </p>
                )}
                {latestPast.solutionCode && (
                  <CodeEditor
                    value={latestPast.solutionCode}
                    language={latestPast.language ?? 'javascript'}
                    theme={settings.theme}
                    readOnly
                    height="160px"
                  />
                )}
              </div>
            )}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Quick Attempt Grid */}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Attempt Date & Time
              </label>
              <Input
                type="datetime-local"
                value={attemptedAtLocal}
                onChange={(e) => setAttemptedAtLocal(e.target.value)}
                required
              />
            </div>

            <div>
              <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
                Time Spent (minutes)
              </label>
              <Input
                type="number"
                min={0}
                max={600}
                value={timeSpentMinutes}
                onChange={(e) => setTimeSpentMinutes(Number(e.target.value))}
                required
              />
            </div>
          </div>

          {/* Outcome */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Attempt Outcome
            </label>
            <div className="grid grid-cols-3 gap-2">
              {OUTCOMES.map((opt) => (
                <button
                  key={opt}
                  type="button"
                  onClick={() => setOutcome(opt)}
                  className={cn(
                    'rounded-md border px-3 py-2 text-xs font-medium transition-colors',
                    outcome === opt
                      ? opt === 'Solved'
                        ? 'border-emerald-500/60 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                        : opt === 'Partially solved'
                          ? 'border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                          : 'border-rose-500/60 bg-rose-500/15 text-rose-600 dark:text-rose-300'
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
                    'rounded-md border px-2.5 py-2 text-xs font-medium transition-colors',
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

          {/* Confidence Rating */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                Confidence Rating (1–5)
              </label>
              <span className="text-xs text-foreground">
                {confidence}/5 — {CONFIDENCE_DESCRIPTIONS[confidence]}
              </span>
            </div>
            <div className="grid grid-cols-5 gap-2">
              {CONFIDENCE_RATINGS.map((rating) => (
                <button
                  key={rating}
                  type="button"
                  onClick={() => setConfidence(rating)}
                  title={CONFIDENCE_DESCRIPTIONS[rating]}
                  className={cn(
                    'rounded-md border py-2 font-mono text-sm font-semibold transition-colors',
                    confidence === rating
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-background text-muted-foreground hover:bg-accent',
                  )}
                >
                  {rating}
                </button>
              ))}
            </div>
          </div>

          {/* Weakness Tags */}
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="text-xs font-medium text-muted-foreground">
                Weakness Tags (optional)
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  value={newTagName}
                  onChange={(e) => setNewTagName(e.target.value)}
                  placeholder="Custom tag..."
                  className="h-7 w-36 text-xs"
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      void handleAddCustomTag();
                    }
                  }}
                />
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2"
                  onClick={() => void handleAddCustomTag()}
                >
                  <Plus className="h-3 w-3" />
                </Button>
              </div>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {weaknessTags.map((tag) => {
                const active = selectedTagIds.includes(tag.id);
                return (
                  <button
                    key={tag.id}
                    type="button"
                    onClick={() => toggleTag(tag.id)}
                    className={cn(
                      'rounded-md border px-2.5 py-1 text-xs transition-colors',
                      active
                        ? 'border-amber-500/60 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                        : 'border-border bg-background text-muted-foreground hover:bg-accent',
                    )}
                  >
                    {tag.name}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Quick Learning Note */}
          <div>
            <label className="mb-1.5 block text-xs font-medium text-muted-foreground">
              Short Learning Note (optional)
            </label>
            <Textarea
              value={shortNote}
              onChange={(e) => setShortNote(e.target.value)}
              placeholder="Key insight, invariant, or why you got stuck..."
              rows={2}
            />
          </div>

          {/* Collapsible Deep Reflection + Monaco Editor */}
          <div className="rounded-lg border border-border bg-muted/20">
            <button
              type="button"
              onClick={() => setShowDeepReflection((v) => !v)}
              className="flex w-full items-center justify-between px-4 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-accent/40"
            >
              <span>Deep Problem Journal & Solution Code (Optional)</span>
              {showDeepReflection ? (
                <ChevronUp className="h-4 w-4 text-muted-foreground" />
              ) : (
                <ChevronDown className="h-4 w-4 text-muted-foreground" />
              )}
            </button>

            {showDeepReflection && (
              <div className="space-y-4 border-t border-border p-4">
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Pattern Recognition
                    </label>
                    <Input
                      value={patternRecognition}
                      onChange={(e) => setPatternRecognition(e.target.value)}
                      placeholder="e.g. Monotonic decreasing stack"
                    />
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        Time Complexity
                      </label>
                      <Input
                        value={timeComplexity}
                        onChange={(e) => setTimeComplexity(e.target.value)}
                        placeholder="O(n log n)"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        Space Complexity
                      </label>
                      <Input
                        value={spaceComplexity}
                        onChange={(e) => setSpaceComplexity(e.target.value)}
                        placeholder="O(n)"
                      />
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Initial Thought Process
                    </label>
                    <Textarea
                      value={initialThoughtProcess}
                      onChange={(e) => setInitialThoughtProcess(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Problem Understanding
                    </label>
                    <Textarea
                      value={problemUnderstanding}
                      onChange={(e) => setProblemUnderstanding(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Brute-Force Approach
                    </label>
                    <Textarea
                      value={bruteForceApproach}
                      onChange={(e) => setBruteForceApproach(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Optimized Approach
                    </label>
                    <Textarea
                      value={optimizedApproach}
                      onChange={(e) => setOptimizedApproach(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Mistakes Made
                    </label>
                    <Textarea
                      value={mistakesMade}
                      onChange={(e) => setMistakesMade(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Edge Cases Missed
                    </label>
                    <Textarea
                      value={edgeCasesMissed}
                      onChange={(e) => setEdgeCasesMissed(e.target.value)}
                      rows={2}
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Key Learnings
                    </label>
                    <Textarea
                      value={keyLearnings}
                      onChange={(e) => setKeyLearnings(e.target.value)}
                      rows={2}
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Additional Notes
                    </label>
                    <Textarea
                      value={additionalNotes}
                      onChange={(e) => setAdditionalNotes(e.target.value)}
                      rows={2}
                    />
                  </div>
                </div>

                <div>
                  <div className="mb-1.5 flex items-center justify-between">
                    <label className="text-xs font-medium text-muted-foreground">
                      Solution Code (paste from LeetCode to archive & compare)
                    </label>
                    <SelectNative
                      value={language}
                      onChange={(e) =>
                        setLanguage(e.target.value as ProgrammingLanguage)
                      }
                      className="h-7 w-36 text-xs"
                    >
                      <option value="javascript">JavaScript</option>
                      <option value="typescript">TypeScript</option>
                      <option value="python">Python</option>
                      <option value="java">Java</option>
                      <option value="cpp">C++</option>
                      <option value="go">Go</option>
                    </SelectNative>
                  </div>
                  <CodeEditor
                    value={solutionCode}
                    onChange={setSolutionCode}
                    language={language}
                    theme={settings.theme}
                    height="220px"
                  />
                </div>
              </div>
            )}
          </div>

          {/* SRS Schedule Preview */}
          {srsPreview && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/25 bg-primary/5 px-3.5 py-2.5 text-xs">
              <div className="flex items-center gap-2">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>
                  {srsPreview.nextSchedule.status === 'mastered_maintenance'
                    ? `Mastered! Maintenance review scheduled for ${srsPreview.nextSchedule.nextRevisionDate} (+${srsPreview.nextSchedule.currentIntervalDays}d)`
                    : `Next revision scheduled for ${srsPreview.nextSchedule.nextRevisionDate} (+${srsPreview.nextSchedule.currentIntervalDays} day${srsPreview.nextSchedule.currentIntervalDays === 1 ? '' : 's'})`}
                </span>
              </div>
              <Badge variant="outline" className="text-[11px]">
                {srsPreview.historyEntry.action}
              </Badge>
            </div>
          )}

          {error && (
            <p className="text-xs font-medium text-rose-500">{error}</p>
          )}

          <div className="flex justify-end gap-2 pt-1">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Attempt'}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
