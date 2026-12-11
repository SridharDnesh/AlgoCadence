import { useMemo, useState } from 'react';
import {
  Calendar,
  Columns2,
  ExternalLink,
  History,
  Plus,
} from 'lucide-react';
import { CodeEditor } from '@/components/code/CodeEditor';
import {
  DifficultyBadge,
  LearningStatusBadge,
  RevisionBucketBadge,
  SolveClassificationBadge,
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
import { Input, SelectNative } from '@/components/ui/input';
import { EmptyState } from '@/components/ui/feedback';
import { repository } from '@/db/repository';
import { formatDuration } from '@/domain/dates';
import type {
  ProblemAttempt,
  ProblemProgressSummary,
  UserSettings,
  WeaknessTag,
} from '@/types/domain';

interface ProblemDetailDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  summary: ProblemProgressSummary | null;
  attempts: ProblemAttempt[];
  weaknessTags: WeaknessTag[];
  settings: UserSettings;
  onLogAttempt: (summary: ProblemProgressSummary) => void;
}

export function ProblemDetailDialog({
  open,
  onOpenChange,
  summary,
  attempts,
  weaknessTags,
  settings,
  onLogAttempt,
}: ProblemDetailDialogProps) {
  const ordered = useMemo(
    () => [...attempts].sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt)),
    [attempts],
  );

  const [leftId, setLeftId] = useState<string>('');
  const [rightId, setRightId] = useState<string>('');
  const [compareMode, setCompareMode] = useState(false);
  const [rescheduleDate, setRescheduleDate] = useState('');

  if (!summary) return null;

  const tagMap = new Map(weaknessTags.map((t) => [t.id, t.name]));
  const leftAttempt =
    ordered.find((a) => a.id === leftId) ?? ordered[1] ?? ordered[0] ?? null;
  const rightAttempt =
    ordered.find((a) => a.id === rightId) ?? ordered[0] ?? null;

  const handleReschedule = async () => {
    if (!rescheduleDate) return;
    await repository.rescheduleRevision(summary.problem.id, rescheduleDate);
    setRescheduleDate('');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-4xl">
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <DifficultyBadge difficulty={summary.problem.difficulty} />
            <LearningStatusBadge status={summary.status} />
            <SolveClassificationBadge classification={summary.solveClassification} />
            <RevisionBucketBadge
              bucket={summary.revisionBucket}
              daysOverdue={summary.daysOverdue}
              nextDate={summary.nextRevisionDate}
            />
          </div>
          <DialogTitle className="pt-1 text-xl">{summary.problem.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-3 pt-1">
            <a
              href={summary.problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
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
                NeetCode Explanation <ExternalLink className="h-3 w-3" />
              </a>
            )}
            {summary.problem.patterns.map((p) => (
              <Badge key={p} variant="secondary" className="text-[11px]">
                {p}
              </Badge>
            ))}
          </DialogDescription>
        </DialogHeader>

        {/* Quick Actions & Reschedule Bar */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-muted/30 p-3">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span>
              Attempts: <strong className="text-foreground">{summary.attemptCount}</strong>
            </span>
            <span>•</span>
            <span>
              Independent:{' '}
              <strong className="text-emerald-500">
                {summary.independentSolveCount}
              </strong>
            </span>
            <span>•</span>
            <span>
              Assisted:{' '}
              <strong className="text-amber-500">{summary.assistedSolveCount}</strong>
            </span>
            {summary.schedule && (
              <>
                <span>•</span>
                <span>
                  Interval:{' '}
                  <strong className="text-foreground">
                    {summary.schedule.currentIntervalDays}d
                  </strong>
                </span>
              </>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center gap-1.5">
              <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
              <Input
                type="date"
                value={rescheduleDate || summary.nextRevisionDate || ''}
                onChange={(e) => setRescheduleDate(e.target.value)}
                className="h-8 w-36 text-xs"
                aria-label="Reschedule revision date"
              />
              {rescheduleDate && (
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => void handleReschedule()}
                >
                  Save Date
                </Button>
              )}
            </div>

            {ordered.length >= 2 && (
              <Button
                size="sm"
                variant={compareMode ? 'secondary' : 'outline'}
                onClick={() => setCompareMode((v) => !v)}
              >
                <Columns2 className="h-3.5 w-3.5" />
                {compareMode ? 'Timeline View' : 'Compare Attempts'}
              </Button>
            )}

            <Button size="sm" onClick={() => onLogAttempt(summary)}>
              <Plus className="h-3.5 w-3.5" />
              Log Attempt
            </Button>
          </div>
        </div>

        {/* Attempt History or Side-by-Side Comparison */}
        {ordered.length === 0 ? (
          <EmptyState
            icon={<History className="h-5 w-5" />}
            title="No attempts recorded yet"
            description="Open this problem on LeetCode, solve or attempt it, and log your attempt to begin spaced repetition tracking."
            action={
              <Button size="sm" onClick={() => onLogAttempt(summary)}>
                Log First Attempt
              </Button>
            }
          />
        ) : compareMode && leftAttempt && rightAttempt ? (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Baseline Attempt
                </label>
                <SelectNative
                  value={leftAttempt.id}
                  onChange={(e) => setLeftId(e.target.value)}
                >
                  {ordered.map((a, idx) => (
                    <option key={a.id} value={a.id}>
                      #{ordered.length - idx} — {a.localDate} ({a.outcome}, C{a.confidence})
                    </option>
                  ))}
                </SelectNative>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Comparison Attempt
                </label>
                <SelectNative
                  value={rightAttempt.id}
                  onChange={(e) => setRightId(e.target.value)}
                >
                  {ordered.map((a, idx) => (
                    <option key={a.id} value={a.id}>
                      #{ordered.length - idx} — {a.localDate} ({a.outcome}, C{a.confidence})
                    </option>
                  ))}
                </SelectNative>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
              {[leftAttempt, rightAttempt].map((att, colIdx) => (
                <div
                  key={`${att.id}-${colIdx}`}
                  className="space-y-3 rounded-lg border border-border bg-background/60 p-4 text-xs"
                >
                  <div className="flex items-center justify-between">
                    <span className="font-mono font-semibold">{att.localDate}</span>
                    <div className="flex gap-1.5">
                      <Badge
                        variant={
                          att.outcome === 'Solved'
                            ? 'success'
                            : att.outcome === 'Partially solved'
                              ? 'warning'
                              : 'danger'
                        }
                      >
                        {att.outcome}
                      </Badge>
                      <Badge variant="outline">C{att.confidence}/5</Badge>
                    </div>
                  </div>
                  <p className="text-muted-foreground">
                    {att.assistanceLevel} • {formatDuration(att.timeSpentMinutes)}
                  </p>
                  {(att.timeComplexity || att.spaceComplexity) && (
                    <p className="font-mono text-[11px] text-foreground">
                      Time: {att.timeComplexity || '—'} | Space: {att.spaceComplexity || '—'}
                    </p>
                  )}
                  {att.shortNote && (
                    <div>
                      <p className="font-medium text-foreground">Note</p>
                      <p className="text-muted-foreground">{att.shortNote}</p>
                    </div>
                  )}
                  {att.optimizedApproach && (
                    <div>
                      <p className="font-medium text-foreground">Optimized Approach</p>
                      <p className="text-muted-foreground">{att.optimizedApproach}</p>
                    </div>
                  )}
                  {att.mistakesMade && (
                    <div>
                      <p className="font-medium text-rose-400">Mistakes</p>
                      <p className="text-muted-foreground">{att.mistakesMade}</p>
                    </div>
                  )}
                  {att.solutionCode ? (
                    <CodeEditor
                      value={att.solutionCode}
                      language={att.language ?? 'javascript'}
                      theme={settings.theme}
                      readOnly
                      height="200px"
                    />
                  ) : (
                    <p className="italic text-muted-foreground">No solution code saved.</p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {ordered.map((att, idx) => (
              <div
                key={att.id}
                className="space-y-2.5 rounded-lg border border-border bg-background/60 p-4 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-foreground">
                      Attempt #{ordered.length - idx}
                    </span>
                    <span className="text-muted-foreground">
                      {new Date(att.attemptedAt).toLocaleString()}
                    </span>
                    {att.isRevisionAttempt && <Badge variant="info">Revision</Badge>}
                    {att.revealedPreviousSolution && (
                      <Badge variant="warning">Revealed solution</Badge>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Badge
                      variant={
                        att.outcome === 'Solved'
                          ? 'success'
                          : att.outcome === 'Partially solved'
                            ? 'warning'
                            : 'danger'
                      }
                    >
                      {att.outcome}
                    </Badge>
                    <Badge variant="secondary">{att.assistanceLevel}</Badge>
                    <Badge variant="outline">Confidence {att.confidence}/5</Badge>
                    <Badge variant="outline">{formatDuration(att.timeSpentMinutes)}</Badge>
                  </div>
                </div>

                {att.weaknessTagIds.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {att.weaknessTagIds.map((tid) => (
                      <Badge key={tid} variant="warning" className="text-[11px]">
                        {tagMap.get(tid) ?? tid}
                      </Badge>
                    ))}
                  </div>
                )}

                {att.shortNote && (
                  <p className="text-sm text-foreground">{att.shortNote}</p>
                )}

                {(att.patternRecognition ||
                  att.timeComplexity ||
                  att.spaceComplexity ||
                  att.optimizedApproach ||
                  att.mistakesMade ||
                  att.edgeCasesMissed ||
                  att.keyLearnings) && (
                  <div className="grid grid-cols-1 gap-2 rounded-md border border-border/60 bg-muted/20 p-3 sm:grid-cols-2">
                    {att.patternRecognition && (
                      <p>
                        <strong className="text-foreground">Pattern:</strong>{' '}
                        <span className="text-muted-foreground">
                          {att.patternRecognition}
                        </span>
                      </p>
                    )}
                    {(att.timeComplexity || att.spaceComplexity) && (
                      <p className="font-mono">
                        <strong className="font-sans text-foreground">Complexity:</strong>{' '}
                        <span className="text-muted-foreground">
                          T: {att.timeComplexity || '—'} / S: {att.spaceComplexity || '—'}
                        </span>
                      </p>
                    )}
                    {att.initialThoughtProcess && (
                      <p>
                        <strong className="text-foreground">Initial Thought:</strong>{' '}
                        <span className="text-muted-foreground">
                          {att.initialThoughtProcess}
                        </span>
                      </p>
                    )}
                    {att.bruteForceApproach && (
                      <p>
                        <strong className="text-foreground">Brute Force:</strong>{' '}
                        <span className="text-muted-foreground">
                          {att.bruteForceApproach}
                        </span>
                      </p>
                    )}
                    {att.optimizedApproach && (
                      <p>
                        <strong className="text-foreground">Optimized:</strong>{' '}
                        <span className="text-muted-foreground">
                          {att.optimizedApproach}
                        </span>
                      </p>
                    )}
                    {att.mistakesMade && (
                      <p>
                        <strong className="text-rose-400">Mistakes:</strong>{' '}
                        <span className="text-muted-foreground">{att.mistakesMade}</span>
                      </p>
                    )}
                    {att.edgeCasesMissed && (
                      <p>
                        <strong className="text-amber-400">Edge Cases Missed:</strong>{' '}
                        <span className="text-muted-foreground">
                          {att.edgeCasesMissed}
                        </span>
                      </p>
                    )}
                    {att.keyLearnings && (
                      <p className="sm:col-span-2">
                        <strong className="text-emerald-400">Key Learnings:</strong>{' '}
                        <span className="text-muted-foreground">{att.keyLearnings}</span>
                      </p>
                    )}
                  </div>
                )}

                {att.solutionCode && (
                  <CodeEditor
                    value={att.solutionCode}
                    language={att.language ?? 'javascript'}
                    theme={settings.theme}
                    readOnly
                    height="200px"
                  />
                )}
              </div>
            ))}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}
