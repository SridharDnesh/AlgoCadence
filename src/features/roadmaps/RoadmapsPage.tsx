import { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ExternalLink,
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
import { Progress, Tabs, TabsList, TabsTrigger } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import { Input, SelectNative } from '@/components/ui/input';
import {
  DEFAULT_PROBLEM_FILTER,
  filterAndSortProblems,
  type ProblemFilterCriteria,
} from '@/domain/problemFilter';
import type {
  Difficulty,
  LearningStatus,
  ProblemProgressSummary,
  Roadmap,
  RoadmapCategory,
  RoadmapProblemWithContext,
} from '@/types/domain';

interface RoadmapsPageProps {
  activeRoadmap: Roadmap | null;
  categories: RoadmapCategory[];
  roadmapProblems: RoadmapProblemWithContext[];
  today: string;
  onStartAttempt: (summary: ProblemProgressSummary, isRevision: boolean) => void;
  onOpenDetail: (summary: ProblemProgressSummary) => void;
}

export function RoadmapsPage({
  activeRoadmap,
  categories,
  roadmapProblems,
  today,
  onStartAttempt,
  onOpenDetail,
}: RoadmapsPageProps) {
  const [viewMode, setViewMode] = useState<'structured' | 'list'>('structured');
  const [collapsedCats, setCollapsedCats] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState<ProblemFilterCriteria>(DEFAULT_PROBLEM_FILTER);

  const filteredProblems = useMemo(
    () => filterAndSortProblems(roadmapProblems, filter, today),
    [roadmapProblems, filter, today],
  );

  const groupedByCategory = useMemo(() => {
    const map = new Map<string, RoadmapProblemWithContext[]>();
    for (const c of categories) {
      map.set(c.id, []);
    }
    for (const item of filteredProblems) {
      const list = map.get(item.categoryId);
      if (list) list.push(item);
    }
    return map;
  }, [categories, filteredProblems]);

  const solvedTotal = useMemo(
    () =>
      roadmapProblems.filter(
        (p) =>
          p.status === 'Solved' || p.status === 'Mastered' || p.status === 'Learning',
      ).length,
    [roadmapProblems],
  );

  const toggleCollapse = (catId: string) => {
    setCollapsedCats((prev) => ({ ...prev, [catId]: !prev[catId] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">
            {activeRoadmap?.name ?? 'NeetCode 150'} Roadmap
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            {activeRoadmap?.description ||
              'Complete curated 150-problem interview roadmap ordered by core DSA patterns.'}
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-mono text-xs">
          {solvedTotal}/{roadmapProblems.length} solved
        </Badge>
      </div>

      {/* Search, Filters & View Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={filter.search}
            onChange={(e) => setFilter((f) => ({ ...f, search: e.target.value }))}
            placeholder="Search problem title, topic, pattern, or tag..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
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
            aria-label="Filter by status"
          >
            <option value="all">All Status</option>
            <option value="Not Started">Not Started</option>
            <option value="Attempted">Attempted</option>
            <option value="Learning">Learning</option>
            <option value="Solved">Solved</option>
            <option value="Mastered">Mastered</option>
          </SelectNative>

          <Tabs
            value={viewMode}
            onValueChange={(v) => setViewMode(v as 'structured' | 'list')}
          >
            <TabsList>
              <TabsTrigger value="structured">By Topic</TabsTrigger>
              <TabsTrigger value="list">Searchable List</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {/* Roadmap Content */}
      {viewMode === 'structured' ? (
        <div className="space-y-4">
          {categories.map((category) => {
            const items = groupedByCategory.get(category.id) ?? [];
            const totalInCategory = roadmapProblems.filter(
              (p) => p.categoryId === category.id,
            );
            const solvedCount = totalInCategory.filter(
              (p) =>
                p.status === 'Solved' || p.status === 'Mastered' || p.status === 'Learning',
            ).length;
            const independentCount = totalInCategory.filter(
              (p) => p.independentSolveCount > 0,
            ).length;
            const pct =
              totalInCategory.length > 0
                ? Math.round((solvedCount / totalInCategory.length) * 100)
                : 0;
            const isCollapsed = collapsedCats[category.id] ?? false;

            if (
              items.length === 0 &&
              (filter.search || filter.difficulty !== 'all' || filter.status !== 'all')
            ) {
              return null;
            }

            return (
              <Card key={category.id}>
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(category.id)}
                    className="flex items-center gap-2 text-left"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{category.name}</span>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {solvedCount}/{totalInCategory.length}
                        </Badge>
                        {independentCount > 0 && (
                          <span className="text-[11px] text-emerald-500">
                            {independentCount} independent
                          </span>
                        )}
                      </div>
                      {category.description && (
                        <p className="text-xs text-muted-foreground">
                          {category.description}
                        </p>
                      )}
                    </div>
                  </button>

                  <div className="hidden w-32 sm:block">
                    <Progress value={pct} />
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-border/60">
                    {items.map((item) => (
                      <ProblemRow
                        key={item.membershipId}
                        item={item}
                        onLogAttempt={() =>
                          onStartAttempt(item, item.attemptCount > 0)
                        }
                        onOpenDetail={() => onOpenDetail(item)}
                      />
                    ))}
                  </div>
                )}
              </Card>
            );
          })}
        </div>
      ) : (
        <Card>
          <div className="divide-y divide-border/60">
            {filteredProblems.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Search className="h-5 w-5" />}
                  title="No matching problems"
                  description="Try clearing your search or adjusting difficulty/status filters."
                />
              </div>
            ) : (
              filteredProblems.map((item) => (
                <ProblemRow
                  key={item.membershipId}
                  item={item}
                  showCategory
                  onLogAttempt={() => onStartAttempt(item, item.attemptCount > 0)}
                  onOpenDetail={() => onOpenDetail(item)}
                />
              ))
            )}
          </div>
        </Card>
      )}
    </div>
  );
}

function ProblemRow({
  item,
  showCategory = false,
  onLogAttempt,
  onOpenDetail,
}: {
  item: RoadmapProblemWithContext;
  showCategory?: boolean;
  onLogAttempt: () => void;
  onOpenDetail: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-accent/25">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={onOpenDetail}
            className="text-left text-sm font-medium text-foreground hover:text-primary hover:underline"
          >
            {item.problem.title}
          </button>
          <DifficultyBadge difficulty={item.problem.difficulty} />
          <LearningStatusBadge status={item.status} />
          <SolveClassificationBadge classification={item.solveClassification} />
          {showCategory && (
            <Badge variant="outline" className="text-[11px]">
              {item.categoryName}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {item.problem.patterns.slice(0, 2).map((p) => (
            <span key={p} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
              {p}
            </span>
          ))}
          <RevisionBucketBadge
            bucket={item.revisionBucket}
            daysOverdue={item.daysOverdue}
            nextDate={item.nextRevisionDate}
          />
          {item.attemptCount > 0 && (
            <span>
              {item.attemptCount} attempt{item.attemptCount === 1 ? '' : 's'}
              {item.latestConfidence ? ` • C${item.latestConfidence}/5` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button size="sm" variant="outline" asChild>
          <a
            href={item.problem.leetcodeUrl}
            target="_blank"
            rel="noopener noreferrer"
            title="Open problem on LeetCode"
          >
            LeetCode <ExternalLink className="h-3 w-3" />
          </a>
        </Button>

        {item.problem.neetcodeUrl && (
          <Button size="sm" variant="ghost" asChild className="hidden sm:inline-flex">
            <a
              href={item.problem.neetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              title="Open NeetCode explanation"
            >
              NeetCode
            </a>
          </Button>
        )}

        <Button size="sm" onClick={onLogAttempt}>
          Log Attempt
        </Button>
      </div>
    </div>
  );
}
