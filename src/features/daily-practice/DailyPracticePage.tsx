import { useEffect, useMemo, useState } from 'react';
import {
  BookText,
  Calendar,
  CheckCircle2,
  ExternalLink,
  Pause,
  Pencil,
  Play,
  RotateCcw,
  Save,
  Search,
  Timer,
} from 'lucide-react';
import {
  DifficultyBadge,
  LearningStatusBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Progress,
  Tabs,
  TabsList,
  TabsTrigger,
} from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { Input, Textarea } from '@/components/ui/input';
import { repository } from '@/db/repository';
import { formatDuration } from '@/domain/dates';
import type {
  DailyJournal,
  Problem,
  ProblemAttempt,
  ProblemProgressSummary,
  RoadmapProblemWithContext,
  UserSettings,
} from '@/types/domain';

interface DailyPracticePageProps {
  today: string;
  settings: UserSettings;
  overdueRevisions: ProblemProgressSummary[];
  dueTodayRevisions: ProblemProgressSummary[];
  recommendedNew: RoadmapProblemWithContext[];
  attempts: ProblemAttempt[];
  problems: Problem[];
  dailyJournals: DailyJournal[];
  onStartAttempt: (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    initialMinutes?: number,
  ) => void;
  onOpenDetail: (summary: ProblemProgressSummary) => void;
}

export function DailyPracticePage({
  today,
  settings,
  overdueRevisions,
  dueTodayRevisions,
  recommendedNew,
  attempts,
  problems,
  dailyJournals,
  onStartAttempt,
  onOpenDetail,
}: DailyPracticePageProps) {
  // Optional non-intrusive session stopwatch
  const [secondsElapsed, setSecondsElapsed] = useState(0);
  const [timerRunning, setTimerRunning] = useState(false);

  useEffect(() => {
    if (!timerRunning) return;
    const id = window.setInterval(() => {
      setSecondsElapsed((s) => s + 1);
    }, 1000);
    return () => window.clearInterval(id);
  }, [timerRunning]);

  const elapsedMinutes = Math.max(1, Math.round(secondsElapsed / 60));
  const timerMinutesPart = String(Math.floor(secondsElapsed / 60)).padStart(2, '0');
  const timerSecondsPart = String(secondsElapsed % 60).padStart(2, '0');

  // Daily Learning Journal state
  const [selectedJournalDate, setSelectedJournalDate] = useState(today);
  const [journalTab, setJournalTab] = useState<'write' | 'history'>('write');
  const [journalSearch, setJournalSearch] = useState('');
  const existingEntry = useMemo(
    () => dailyJournals.find((j) => j.dateKey === selectedJournalDate) ?? null,
    [dailyJournals, selectedJournalDate],
  );

  const [learnedToday, setLearnedToday] = useState('');
  const [whatWasDifficult, setWhatWasDifficult] = useState('');
  const [mistakesMade, setMistakesMade] = useState('');
  const [understoodBetter, setUnderstoodBetter] = useState('');
  const [shouldRevisit, setShouldRevisit] = useState('');
  const [nextAction, setNextAction] = useState('');
  const [journalSavedBanner, setJournalSavedBanner] = useState(false);

  useEffect(() => {
    setLearnedToday(existingEntry?.learnedToday ?? '');
    setWhatWasDifficult(existingEntry?.whatWasDifficult ?? '');
    setMistakesMade(existingEntry?.mistakesMade ?? '');
    setUnderstoodBetter(existingEntry?.understoodBetter ?? '');
    setShouldRevisit(existingEntry?.shouldRevisit ?? '');
    setNextAction(existingEntry?.nextAction ?? '');
    setJournalSavedBanner(false);
  }, [existingEntry, selectedJournalDate]);

  const problemMap = useMemo(
    () => new Map(problems.map((p) => [p.id, p])),
    [problems],
  );

  const todayAttempts = useMemo(
    () => attempts.filter((a) => a.localDate === today),
    [attempts, today],
  );
  const todayMinutes = todayAttempts.reduce((s, a) => s + a.timeSpentMinutes, 0);
  const timeGoalPct = Math.min(
    100,
    Math.round((todayMinutes / settings.dailyTimeTargetMinutes) * 100),
  );

  const selectedDateAttempts = useMemo(
    () =>
      attempts
        .filter((a) => a.localDate === selectedJournalDate)
        .sort((a, b) => b.attemptedAt.localeCompare(a.attemptedAt)),
    [attempts, selectedJournalDate],
  );

  // Saved journal entries (non-empty reflections across all 6 fields)
  const savedJournals = useMemo(() => {
    const q = journalSearch.trim().toLowerCase();
    return [...dailyJournals]
      .filter((j) =>
        Boolean(
          j.learnedToday.trim() ||
            j.whatWasDifficult.trim() ||
            j.mistakesMade.trim() ||
            j.understoodBetter.trim() ||
            j.shouldRevisit.trim() ||
            j.nextAction.trim(),
        ),
      )
      .filter((j) => {
        if (!q) return true;
        return [
          j.dateKey,
          j.learnedToday,
          j.whatWasDifficult,
          j.mistakesMade,
          j.understoodBetter,
          j.shouldRevisit,
          j.nextAction,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort((a, b) => b.dateKey.localeCompare(a.dateKey));
  }, [dailyJournals, journalSearch]);

  // Timeline combining journal dates & attempt dates
  const timelineDates = useMemo(() => {
    const dateSet = new Set<string>([today]);
    for (const j of dailyJournals) dateSet.add(j.dateKey);
    for (const a of attempts) dateSet.add(a.localDate);
    return Array.from(dateSet).sort((a, b) => b.localeCompare(a));
  }, [dailyJournals, attempts, today]);

  const handleSaveJournal = async (e: React.FormEvent) => {
    e.preventDefault();
    await repository.saveDailyJournal(selectedJournalDate, {
      learnedToday,
      whatWasDifficult,
      mistakesMade,
      understoodBetter,
      shouldRevisit,
      nextAction,
    });
    setJournalSavedBanner(true);
    window.setTimeout(() => setJournalSavedBanner(false), 2500);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Daily Practice</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {today} • Work through your prioritized queue and log an optional reflection.
          </p>
        </div>

        {/* Optional Practice Stopwatch */}
        <Card className="w-full lg:w-auto">
          <CardContent className="flex flex-wrap items-center gap-3 p-3">
            <div className="flex items-center gap-2">
              <Timer className="h-4 w-4 text-primary" />
              <span className="font-mono text-lg font-semibold tabular-nums">
                {timerMinutesPart}:{timerSecondsPart}
              </span>
            </div>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant={timerRunning ? 'secondary' : 'default'}
                onClick={() => setTimerRunning((r) => !r)}
              >
                {timerRunning ? (
                  <>
                    <Pause className="h-3.5 w-3.5" /> Pause
                  </>
                ) : (
                  <>
                    <Play className="h-3.5 w-3.5" /> Start Timer
                  </>
                )}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setTimerRunning(false);
                  setSecondsElapsed(0);
                }}
                aria-label="Reset timer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Today's Goal Progress */}
      <Card>
        <CardContent className="grid grid-cols-1 gap-4 p-4 sm:grid-cols-3">
          <div>
            <p className="text-xs text-muted-foreground">Today&apos;s Practice Time</p>
            <p className="mt-1 font-mono text-xl font-semibold">
              {formatDuration(todayMinutes)}{' '}
              <span className="text-xs font-normal text-muted-foreground">
                / {formatDuration(settings.dailyTimeTargetMinutes)} goal
              </span>
            </p>
            <Progress value={timeGoalPct} className="mt-2" />
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Attempts Logged Today</p>
            <p className="mt-1 font-mono text-xl font-semibold">
              {todayAttempts.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {todayAttempts.filter((a) => a.outcome === 'Solved').length} solved today
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Queue Remaining</p>
            <p className="mt-1 font-mono text-xl font-semibold">
              {overdueRevisions.length + dueTodayRevisions.length + recommendedNew.length}
            </p>
            <p className="mt-1 text-xs text-muted-foreground">
              {overdueRevisions.length} overdue • {dueTodayRevisions.length} due •{' '}
              {recommendedNew.length} new
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Queue + Daily Journal Split */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-5">
        {/* Practice Queue */}
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Practice Queue</CardTitle>
            <CardDescription>
              Solve on LeetCode, then log with your timer duration
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {overdueRevisions.length === 0 &&
            dueTodayRevisions.length === 0 &&
            recommendedNew.length === 0 ? (
              <EmptyState
                icon={<CheckCircle2 className="h-5 w-5 text-emerald-500" />}
                title="Queue complete"
                description="Great work today! You can still pick any problem from Roadmaps or write a reflection."
              />
            ) : (
              <>
                {overdueRevisions.map((item) => (
                  <PracticeQueueCard
                    key={`ov-${item.problem.id}`}
                    summary={item}
                    badge={<Badge variant="danger">Overdue {item.daysOverdue}d</Badge>}
                    onOpenDetail={() => onOpenDetail(item)}
                    onLog={() =>
                      onStartAttempt(
                        item,
                        true,
                        secondsElapsed > 0 ? elapsedMinutes : undefined,
                      )
                    }
                  />
                ))}
                {dueTodayRevisions.map((item) => (
                  <PracticeQueueCard
                    key={`due-${item.problem.id}`}
                    summary={item}
                    badge={<Badge variant="warning">Due Today</Badge>}
                    onOpenDetail={() => onOpenDetail(item)}
                    onLog={() =>
                      onStartAttempt(
                        item,
                        true,
                        secondsElapsed > 0 ? elapsedMinutes : undefined,
                      )
                    }
                  />
                ))}
                {recommendedNew.map((item) => (
                  <PracticeQueueCard
                    key={`new-${item.problem.id}`}
                    summary={item}
                    badge={<Badge variant="info">New • {item.categoryName}</Badge>}
                    onOpenDetail={() => onOpenDetail(item)}
                    onLog={() =>
                      onStartAttempt(
                        item,
                        false,
                        secondsElapsed > 0 ? elapsedMinutes : undefined,
                      )
                    }
                  />
                ))}
              </>
            )}
          </CardContent>
        </Card>

        {/* Daily Learning Journal + Saved Journals History */}
        <Card className="lg:col-span-3">
          <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <BookText className="h-4 w-4 text-primary" />
                Daily Learning Journal
              </CardTitle>
              <CardDescription>
                Optional reflection automatically linked to that day&apos;s attempts
              </CardDescription>
            </div>
            <div className="flex items-center gap-2">
              <Tabs
                value={journalTab}
                onValueChange={(v) => setJournalTab(v as 'write' | 'history')}
              >
                <TabsList>
                  <TabsTrigger value="write">Write / Edit</TabsTrigger>
                  <TabsTrigger value="history">
                    Saved Journals ({savedJournals.length})
                  </TabsTrigger>
                </TabsList>
              </Tabs>
              {journalTab === 'write' && (
                <div className="flex items-center gap-1.5">
                  <Calendar className="h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="date"
                    value={selectedJournalDate}
                    onChange={(e) => setSelectedJournalDate(e.target.value)}
                    className="h-8 w-36 text-xs"
                  />
                </div>
              )}
            </div>
          </CardHeader>
          <CardContent className="space-y-5">
            {journalTab === 'write' ? (
              <>
                {/* Attempts Linked to Selected Date */}
                <div className="rounded-lg border border-border bg-muted/25 p-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Attempts on {selectedJournalDate} ({selectedDateAttempts.length})
                  </p>
                  {selectedDateAttempts.length === 0 ? (
                    <p className="text-xs text-muted-foreground">
                      No problem attempts logged on this date.
                    </p>
                  ) : (
                    <div className="flex flex-wrap gap-1.5">
                      {selectedDateAttempts.map((a) => (
                        <Badge
                          key={a.id}
                          variant={
                            a.outcome === 'Solved'
                              ? a.assistanceLevel === 'Completely independent'
                                ? 'success'
                                : 'warning'
                              : 'danger'
                          }
                          className="text-[11px]"
                        >
                          {problemMap.get(a.problemId)?.title ?? a.problemId} • {a.outcome} (C
                          {a.confidence})
                        </Badge>
                      ))}
                    </div>
                  )}
                </div>

                <form onSubmit={handleSaveJournal} className="space-y-3">
                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        What did I learn today?
                      </label>
                      <Textarea
                        rows={2}
                        value={learnedToday}
                        onChange={(e) => setLearnedToday(e.target.value)}
                        placeholder="Core patterns or takeaways..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        What was difficult?
                      </label>
                      <Textarea
                        rows={2}
                        value={whatWasDifficult}
                        onChange={(e) => setWhatWasDifficult(e.target.value)}
                        placeholder="Concepts or transitions that slowed you down..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        What mistakes did I make?
                      </label>
                      <Textarea
                        rows={2}
                        value={mistakesMade}
                        onChange={(e) => setMistakesMade(e.target.value)}
                        placeholder="Off-by-one, missed base cases, wrong DS..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        What did I understand better than yesterday?
                      </label>
                      <Textarea
                        rows={2}
                        value={understoodBetter}
                        onChange={(e) => setUnderstoodBetter(e.target.value)}
                        placeholder="Moments of clarity..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        What should I revisit?
                      </label>
                      <Textarea
                        rows={2}
                        value={shouldRevisit}
                        onChange={(e) => setShouldRevisit(e.target.value)}
                        placeholder="Topics or patterns to review..."
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-muted-foreground">
                        What is my next action?
                      </label>
                      <Textarea
                        rows={2}
                        value={nextAction}
                        onChange={(e) => setNextAction(e.target.value)}
                        placeholder="Tomorrow's focus..."
                      />
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-1">
                    <span className="text-xs text-emerald-500">
                      {journalSavedBanner ? 'Reflection saved locally.' : ''}
                    </span>
                    <Button type="submit" size="sm">
                      <Save className="h-3.5 w-3.5" />
                      Save Reflection
                    </Button>
                  </div>
                </form>

                {/* Quick Practice Timeline */}
                <div className="border-t border-border pt-4">
                  <div className="mb-2.5 flex items-center justify-between">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                      Recent Journal & Practice Timeline
                    </p>
                    <button
                      type="button"
                      onClick={() => setJournalTab('history')}
                      className="text-xs font-medium text-primary hover:underline"
                    >
                      View all saved journals ({savedJournals.length})
                    </button>
                  </div>
                  <div className="max-h-56 space-y-2 overflow-y-auto pr-1">
                    {timelineDates.slice(0, 14).map((dKey) => {
                      const j = dailyJournals.find((entry) => entry.dateKey === dKey);
                      const dayAtts = attempts.filter((a) => a.localDate === dKey);
                      const hasNotes = Boolean(
                        j &&
                          (j.learnedToday.trim() ||
                            j.whatWasDifficult.trim() ||
                            j.mistakesMade.trim() ||
                            j.understoodBetter.trim() ||
                            j.shouldRevisit.trim() ||
                            j.nextAction.trim()),
                      );
                      const previewText =
                        j?.learnedToday.trim() ||
                        j?.understoodBetter.trim() ||
                        j?.whatWasDifficult.trim() ||
                        j?.mistakesMade.trim() ||
                        j?.shouldRevisit.trim() ||
                        j?.nextAction.trim();
                      return (
                        <button
                          key={dKey}
                          type="button"
                          onClick={() => setSelectedJournalDate(dKey)}
                          className={`flex w-full items-start justify-between gap-3 rounded-lg border px-3 py-2 text-left text-xs transition-colors ${
                            selectedJournalDate === dKey
                              ? 'border-primary bg-primary/10'
                              : 'border-border bg-background/50 hover:bg-accent/40'
                          }`}
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <div className="flex items-center gap-2">
                              <span className="font-mono font-semibold text-foreground">
                                {dKey}
                              </span>
                              {hasNotes && <Badge variant="success">Journaled</Badge>}
                            </div>
                            {previewText ? (
                              <p className="truncate text-muted-foreground">
                                {previewText}
                              </p>
                            ) : (
                              <p className="text-muted-foreground">
                                {dayAtts.length > 0
                                  ? `${dayAtts.length} attempt${dayAtts.length === 1 ? '' : 's'} logged`
                                  : 'No reflection yet'}
                              </p>
                            )}
                          </div>
                          <span className="shrink-0 font-mono text-[11px] text-muted-foreground">
                            {dayAtts.reduce((s, a) => s + a.timeSpentMinutes, 0)}m
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </>
            ) : (
              <div className="space-y-4">
                <div className="relative">
                  <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                  <Input
                    value={journalSearch}
                    onChange={(e) => setJournalSearch(e.target.value)}
                    placeholder="Search saved daily reflections by topic, mistake, or date..."
                    className="pl-9"
                  />
                </div>

                {savedJournals.length === 0 ? (
                  <EmptyState
                    icon={<BookText className="h-5 w-5" />}
                    title="No saved daily journals yet"
                    description="Fill out any of the optional reflection prompts on the Write / Edit tab and click Save Reflection to build your learning log."
                    action={
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setJournalTab('write')}
                      >
                        Write Today&apos;s Reflection
                      </Button>
                    }
                  />
                ) : (
                  <div className="max-h-[540px] space-y-3 overflow-y-auto pr-1">
                    {savedJournals.map((entry) => {
                      const dayAtts = attempts.filter(
                        (a) => a.localDate === entry.dateKey,
                      );
                      return (
                        <div
                          key={entry.id}
                          className="space-y-2.5 rounded-lg border border-border bg-background/60 p-3.5 text-xs"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <div className="flex items-center gap-2">
                              <span className="font-mono text-sm font-semibold text-foreground">
                                {entry.dateKey}
                              </span>
                              <Badge variant="outline">
                                {dayAtts.length} attempt{dayAtts.length === 1 ? '' : 's'}
                              </Badge>
                              <span className="font-mono text-[11px] text-muted-foreground">
                                {formatDuration(
                                  dayAtts.reduce((s, a) => s + a.timeSpentMinutes, 0),
                                )}
                              </span>
                            </div>
                            <Button
                              size="sm"
                              variant="outline"
                              onClick={() => {
                                setSelectedJournalDate(entry.dateKey);
                                setJournalTab('write');
                              }}
                            >
                              <Pencil className="h-3 w-3" />
                              Edit
                            </Button>
                          </div>

                          {dayAtts.length > 0 && (
                            <div className="flex flex-wrap gap-1.5">
                              {dayAtts.map((a) => (
                                <Badge
                                  key={a.id}
                                  variant={
                                    a.outcome === 'Solved'
                                      ? a.assistanceLevel === 'Completely independent'
                                        ? 'success'
                                        : 'warning'
                                      : 'danger'
                                  }
                                  className="text-[11px]"
                                >
                                  {problemMap.get(a.problemId)?.title ?? a.problemId} •{' '}
                                  {a.outcome}
                                </Badge>
                              ))}
                            </div>
                          )}

                          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                            {entry.learnedToday.trim() && (
                              <p>
                                <strong className="text-foreground">Learned:</strong>{' '}
                                <span className="text-muted-foreground">
                                  {entry.learnedToday}
                                </span>
                              </p>
                            )}
                            {entry.whatWasDifficult.trim() && (
                              <p>
                                <strong className="text-foreground">Difficult:</strong>{' '}
                                <span className="text-muted-foreground">
                                  {entry.whatWasDifficult}
                                </span>
                              </p>
                            )}
                            {entry.mistakesMade.trim() && (
                              <p>
                                <strong className="text-rose-400">Mistakes:</strong>{' '}
                                <span className="text-muted-foreground">
                                  {entry.mistakesMade}
                                </span>
                              </p>
                            )}
                            {entry.understoodBetter.trim() && (
                              <p>
                                <strong className="text-emerald-400">
                                  Understood better:
                                </strong>{' '}
                                <span className="text-muted-foreground">
                                  {entry.understoodBetter}
                                </span>
                              </p>
                            )}
                            {entry.shouldRevisit.trim() && (
                              <p>
                                <strong className="text-amber-400">Revisit:</strong>{' '}
                                <span className="text-muted-foreground">
                                  {entry.shouldRevisit}
                                </span>
                              </p>
                            )}
                            {entry.nextAction.trim() && (
                              <p>
                                <strong className="text-sky-400">Next action:</strong>{' '}
                                <span className="text-muted-foreground">
                                  {entry.nextAction}
                                </span>
                              </p>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function PracticeQueueCard({
  summary,
  badge,
  onOpenDetail,
  onLog,
}: {
  summary: ProblemProgressSummary;
  badge: React.ReactNode;
  onOpenDetail: () => void;
  onLog: () => void;
}) {
  return (
    <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {badge}
        <DifficultyBadge difficulty={summary.problem.difficulty} />
      </div>
      <button
        type="button"
        onClick={onOpenDetail}
        className="block text-left text-sm font-medium text-foreground hover:text-primary hover:underline"
      >
        {summary.problem.title}
      </button>
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <LearningStatusBadge status={summary.status} />
        <div className="flex items-center gap-1.5">
          <Button size="sm" variant="outline" asChild>
            <a
              href={summary.problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              LeetCode <ExternalLink className="h-3 w-3" />
            </a>
          </Button>
          <Button size="sm" onClick={onLog}>
            Log Attempt
          </Button>
        </div>
      </div>
    </div>
  );
}
