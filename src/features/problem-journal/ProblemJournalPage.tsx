import { useMemo, useState } from 'react';
import {
  ArrowUpDown,
  BookOpen,
  ExternalLink,
  RotateCcw,
  Search,
} from 'lucide-react';
import {
  DifficultyBadge,
  LearningStatusBadge,
  RevisionBucketBadge,
  SolveClassificationBadge,
} from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { EmptyState } from '@/components/ui/feedback';
import { Input, SelectNative } from '@/components/ui/input';
import {
  DEFAULT_PROBLEM_FILTER,
  filterAndSortProblems,
  type LastAttemptedFilter,
  type ProblemFilterCriteria,
  type ProblemSortField,
  type RevisionFilter,
} from '@/domain/problemFilter';
import type {
  AssistanceLevel,
  ConfidenceRating,
  Difficulty,
  LearningStatus,
  ProblemProgressSummary,
  RoadmapCategory,
  RoadmapProblemWithContext,
  WeaknessTag,
} from '@/types/domain';

interface ProblemJournalPageProps {
  categories: RoadmapCategory[];
  roadmapProblems: RoadmapProblemWithContext[];
  weaknessTags: WeaknessTag[];
  today: string;
  onStartAttempt: (summary: ProblemProgressSummary, isRevision: boolean) => void;
  onOpenDetail: (summary: ProblemProgressSummary) => void;
}

export function ProblemJournalPage({
  categories,
  roadmapProblems,
  weaknessTags,
  today,
  onStartAttempt,
  onOpenDetail,
}: ProblemJournalPageProps) {
  const [filter, setFilter] = useState<ProblemFilterCriteria>(DEFAULT_PROBLEM_FILTER);

  const filtered = useMemo(
    () => filterAndSortProblems(roadmapProblems, filter, today),
    [roadmapProblems, filter, today],
  );

  const tagMap = useMemo(
    () => new Map(weaknessTags.map((t) => [t.id, t.name])),
    [weaknessTags],
  );

  const resetFilters = () => {
    setFilter(DEFAULT_PROBLEM_FILTER);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Problem Journal</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          Global searchable history across all problems. Inspect past reflections, compare JavaScript solutions, and filter by weaknesses.
        </p>
      </div>

      {/* Comprehensive Filter Bar */}
      <Card className="space-y-3 p-4">
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[240px] flex-1">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              value={filter.search}
              onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
              placeholder="Search any problem, pattern, or tag..."
              className="pl-9"
            />
          </div>

          <SelectNative
            value={filter.categoryId}
            onChange={(e) =>
              setFilter((f) => ({ ...f, categoryId: e.target.value }))
            }
            className="w-48"
            aria-label="Filter by topic"
          >
            <option value="all">All Topics</option>
            {categories.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </SelectNative>

          <SelectNative
            value={filter.difficulty}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                difficulty: e.target.value as Difficulty | 'all',
              }))
            }
            className="w-32"
            aria-label="Filter by difficulty"
          >
            <option value="all">All Diff</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </SelectNative>

          <SelectNative
            value={filter.status}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                status: e.target.value as LearningStatus | 'all',
              }))
            }
            className="w-36"
            aria-label="Filter by learning status"
          >
            <option value="all">All Status</option>
            <option value="Not Started">Not Started</option>
            <option value="Attempted">Attempted</option>
            <option value="Learning">Learning</option>
            <option value="Solved">Solved</option>
            <option value="Mastered">Mastered</option>
          </SelectNative>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectNative
            value={String(filter.confidence)}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                confidence:
                  e.target.value === 'all'
                    ? 'all'
                    : (Number(e.target.value) as ConfidenceRating),
              }))
            }
            className="w-36"
            aria-label="Filter by confidence"
          >
            <option value="all">All Confidence</option>
            {[1, 2, 3, 4, 5].map((c) => (
              <option key={c} value={c}>
                Confidence {c}/5
              </option>
            ))}
          </SelectNative>

          <SelectNative
            value={filter.assistance}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                assistance: e.target.value as AssistanceLevel | 'all',
              }))
            }
            className="w-48"
            aria-label="Filter by assistance level"
          >
            <option value="all">All Assistance Levels</option>
            <option value="Completely independent">Completely independent</option>
            <option value="Minor hint">Minor hint</option>
            <option value="Major hint">Major hint</option>
            <option value="Viewed solution">Viewed solution</option>
          </SelectNative>

          <SelectNative
            value={filter.weaknessTagId}
            onChange={(e) =>
              setFilter((f) => ({ ...f, weaknessTagId: e.target.value }))
            }
            className="w-48"
            aria-label="Filter by weakness tag"
          >
            <option value="all">All Weakness Tags</option>
            {weaknessTags.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name}
              </option>
            ))}
          </SelectNative>

          <SelectNative
            value={filter.revisionStatus}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                revisionStatus: e.target.value as RevisionFilter,
              }))
            }
            className="w-40"
            aria-label="Filter by revision status"
          >
            <option value="all">All Revision States</option>
            <option value="overdue">Overdue</option>
            <option value="due_today">Due Today</option>
            <option value="upcoming">Upcoming</option>
            <option value="none">Unscheduled</option>
          </SelectNative>

          <SelectNative
            value={filter.lastAttempted}
            onChange={(e) =>
              setFilter((f) => ({
                ...f,
                lastAttempted: e.target.value as LastAttemptedFilter,
              }))
            }
            className="w-40"
            aria-label="Filter by last attempted date"
          >
            <option value="all">Any Attempt Date</option>
            <option value="today">Today</option>
            <option value="last_7_days">Last 7 Days</option>
            <option value="last_30_days">Last 30 Days</option>
            <option value="never">Never Attempted</option>
          </SelectNative>

          <div className="ml-auto flex items-center gap-1.5">
            <SelectNative
              value={filter.sortBy}
              onChange={(e) =>
                setFilter((f) => ({
                  ...f,
                  sortBy: e.target.value as ProblemSortField,
                }))
              }
              className="w-40"
              aria-label="Sort problems by"
            >
              <option value="roadmapOrder">Roadmap Order</option>
              <option value="lastAttemptDate">Last Attempted</option>
              <option value="nextRevisionDate">Next Revision</option>
              <option value="confidence">Confidence</option>
              <option value="difficulty">Difficulty</option>
              <option value="title">Title</option>
            </SelectNative>
            <Button
              size="icon"
              variant="outline"
              onClick={() =>
                setFilter((f) => ({
                  ...f,
                  sortDir: f.sortDir === 'asc' ? 'desc' : 'asc',
                }))
              }
              title={`Sort direction: ${filter.sortDir}`}
              aria-label="Toggle sort direction"
            >
              <ArrowUpDown className="h-4 w-4" />
            </Button>
            <Button size="sm" variant="ghost" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" />
              Reset
            </Button>
          </div>
        </div>
      </Card>

      {/* Results */}
      <div className="text-xs text-muted-foreground">
        Showing <strong className="text-foreground">{filtered.length}</strong> of{' '}
        {roadmapProblems.length} problems
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="h-5 w-5" />}
          title="No problems match your filters"
          description="Try clearing one or more filters to view your problems and attempt history."
          action={
            <Button size="sm" variant="outline" onClick={resetFilters}>
              Clear All Filters
            </Button>
          }
        />
      ) : (
        <Card>
          <div className="divide-y divide-border/60">
            {filtered.map((item) => (
              <div
                key={item.problem.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 transition-colors hover:bg-accent/25"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onOpenDetail(item)}
                      className="text-left text-sm font-medium text-foreground hover:text-primary hover:underline"
                    >
                      {item.problem.title}
                    </button>
                    <DifficultyBadge difficulty={item.problem.difficulty} />
                    <LearningStatusBadge status={item.status} />
                    <SolveClassificationBadge classification={item.solveClassification} />
                  </div>

                  <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
                    <span>
                      {item.attemptCount} attempt{item.attemptCount === 1 ? '' : 's'}
                    </span>
                    {item.lastAttemptDate && (
                      <>
                        <span>•</span>
                        <span>Last: {item.lastAttemptDate}</span>
                      </>
                    )}
                    {item.latestConfidence && (
                      <>
                        <span>•</span>
                        <span>Confidence: {item.latestConfidence}/5</span>
                      </>
                    )}
                    <RevisionBucketBadge
                      bucket={item.revisionBucket}
                      daysOverdue={item.daysOverdue}
                      nextDate={item.nextRevisionDate}
                    />
                    {item.weaknessTagIds.slice(0, 3).map((tid) => (
                      <Badge key={tid} variant="warning" className="text-[10px]">
                        {tagMap.get(tid) ?? tid}
                      </Badge>
                    ))}
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => onOpenDetail(item)}
                  >
                    Journal & Compare
                  </Button>
                  <Button size="sm" variant="ghost" asChild>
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
                    onClick={() => onStartAttempt(item, item.attemptCount > 0)}
                  >
                    Log Attempt
                  </Button>
                </div>
              </div>
            ))}
          </div>
        </Card>
      )}
    </div>
  );
}
