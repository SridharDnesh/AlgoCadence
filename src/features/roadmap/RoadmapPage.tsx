import { useMemo, useState } from 'react';
import {
  Bookmark,
  BookmarkCheck,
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
import type { LearningUnit, UnitNode } from '@/hooks/useAppState';
import type {
  Difficulty,
  LearningStatus,
  ProblemProgressSummary,
} from '@/types/domain';

interface RoadmapPageProps {
  units: LearningUnit[];
  totalSolved: number;
  onStartAttempt: (summary: ProblemProgressSummary, isRevision: boolean) => void;
  onSetManualRevision: (
    problemSlug: string,
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
  ) => Promise<void>;
}

export function RoadmapPage({
  units,
  totalSolved,
  onStartAttempt,
  onSetManualRevision,
}: RoadmapPageProps) {
  const [viewMode, setViewMode] = useState<'structured' | 'list'>('structured');
  const [search, setSearch] = useState('');
  const [difficulty, setDifficulty] = useState<Difficulty | 'all'>('all');
  const [status, setStatus] = useState<LearningStatus | 'all'>('all');
  const [collapsedUnits, setCollapsedUnits] = useState<Record<string, boolean>>({});

  const matchesFilter = (node: UnitNode): boolean => {
    const q = search.trim().toLowerCase();
    if (q) {
      const hay = `${node.summary.problem.title} ${node.categoryName} ${node.summary.problem.patterns.join(' ')}`.toLowerCase();
      if (!hay.includes(q)) return false;
    }
    if (difficulty !== 'all' && node.summary.problem.difficulty !== difficulty) {
      return false;
    }
    if (status !== 'all' && node.summary.status !== status) {
      return false;
    }
    return true;
  };

  const filteredList = useMemo(
    () => units.flatMap((u) => u.nodes).filter(matchesFilter),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [units, search, difficulty, status],
  );

  const toggleCollapse = (id: string) => {
    setCollapsedUnits((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">NeetCode 150 Roadmap</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Solve on LeetCode in a new tab, then log your attempt in under 30 seconds.
          </p>
        </div>
        <Badge variant="outline" className="w-fit font-mono text-xs">
          {totalSolved}/150 solved
        </Badge>
      </div>

      {/* Search & Filters */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border bg-card p-3.5">
        <div className="relative min-w-[220px] flex-1">
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <Input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search problem title, topic, or pattern..."
            className="pl-9"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <SelectNative
            value={difficulty}
            onChange={(e) => setDifficulty(e.target.value as Difficulty | 'all')}
            className="w-32"
            aria-label="Filter by difficulty"
          >
            <option value="all">All Diff</option>
            <option value="Easy">Easy</option>
            <option value="Medium">Medium</option>
            <option value="Hard">Hard</option>
          </SelectNative>

          <SelectNative
            value={status}
            onChange={(e) => setStatus(e.target.value as LearningStatus | 'all')}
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
              <TabsTrigger value="list">List</TabsTrigger>
            </TabsList>
          </Tabs>
        </div>
      </div>

      {viewMode === 'structured' ? (
        <div className="space-y-4">
          {units.map((unit) => {
            const visibleNodes = unit.nodes.filter(matchesFilter);
            if (visibleNodes.length === 0) return null;
            const pct =
              unit.totalCount > 0
                ? Math.round((unit.solvedCount / unit.totalCount) * 100)
                : 0;
            const isCollapsed = collapsedUnits[unit.id] ?? false;

            return (
              <Card key={unit.id} className="overflow-hidden transition-all">
                <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 px-4 py-3">
                  <button
                    type="button"
                    onClick={() => toggleCollapse(unit.id)}
                    className="flex items-center gap-2 text-left"
                  >
                    {isCollapsed ? (
                      <ChevronRight className="h-4 w-4 text-muted-foreground" />
                    ) : (
                      <ChevronDown className="h-4 w-4 text-muted-foreground" />
                    )}
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-semibold">{unit.name}</span>
                        <Badge variant="outline" className="font-mono text-[11px]">
                          {unit.solvedCount}/{unit.totalCount}
                        </Badge>
                      </div>
                      <p className="text-xs text-muted-foreground">{unit.description}</p>
                    </div>
                  </button>

                  <div className="hidden w-32 sm:block">
                    <Progress value={pct} barClassName="transition-all duration-500" />
                  </div>
                </div>

                {!isCollapsed && (
                  <div className="divide-y divide-border/60">
                    {visibleNodes.map((node) => (
                      <ProblemRow
                        key={node.slug}
                        node={node}
                        onLog={() =>
                          onStartAttempt(
                            node.summary,
                            node.summary.attemptCount > 0,
                          )
                        }
                        onTogglePin={() =>
                          void onSetManualRevision(
                            node.slug,
                            node.summary.revisionBucket === 'none'
                              ? { mode: 'pinned' }
                              : { mode: 'off' },
                          )
                        }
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
            {filteredList.length === 0 ? (
              <div className="p-6">
                <EmptyState
                  icon={<Search className="h-5 w-5" />}
                  title="No matching problems"
                  description="Try clearing your search or filters."
                />
              </div>
            ) : (
              filteredList.map((node) => (
                <ProblemRow
                  key={node.slug}
                  node={node}
                  showCategory
                  onLog={() =>
                    onStartAttempt(node.summary, node.summary.attemptCount > 0)
                  }
                  onTogglePin={() =>
                    void onSetManualRevision(
                      node.slug,
                      node.summary.revisionBucket === 'none'
                        ? { mode: 'pinned' }
                        : { mode: 'off' },
                    )
                  }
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
  node,
  showCategory = false,
  onLog,
  onTogglePin,
}: {
  node: UnitNode;
  showCategory?: boolean;
  onLog: () => void;
  onTogglePin: () => void;
}) {
  const { summary, categoryName } = node;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-2.5 transition-colors hover:bg-accent/25">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-medium text-foreground">
            {summary.problem.title}
          </span>
          <DifficultyBadge difficulty={summary.problem.difficulty} />
          <LearningStatusBadge status={summary.status} />
          <SolveClassificationBadge classification={summary.solveClassification} />
          {showCategory && (
            <Badge variant="outline" className="text-[11px]">
              {categoryName}
            </Badge>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
          {summary.problem.patterns.slice(0, 2).map((p) => (
            <span key={p} className="rounded bg-muted px-1.5 py-0.5 text-[11px]">
              {p}
            </span>
          ))}
          <RevisionBucketBadge
            bucket={summary.revisionBucket}
            daysOverdue={summary.daysOverdue}
            nextDate={summary.nextRevisionDate}
          />
          {summary.attemptCount > 0 && (
            <span>
              {summary.attemptCount} attempt{summary.attemptCount === 1 ? '' : 's'}
              {summary.latestConfidence ? ` • C${summary.latestConfidence}/5` : ''}
            </span>
          )}
        </div>
      </div>

      <div className="flex items-center gap-1.5">
        <Button
          size="sm"
          variant="ghost"
          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
          onClick={onTogglePin}
          title={
            summary.revisionBucket === 'none'
              ? 'Pin to Review Deck'
              : 'Remove from Review Deck'
          }
          aria-label={
            summary.revisionBucket === 'none'
              ? `Pin ${summary.problem.title} for review`
              : `Remove ${summary.problem.title} from review`
          }
        >
          {summary.revisionBucket === 'none' ? (
            <Bookmark className="h-3.5 w-3.5" />
          ) : (
            <BookmarkCheck className="h-3.5 w-3.5 text-emerald-500" />
          )}
        </Button>

        <Button
          size="sm"
          variant="outline"
          className="transition-transform active:scale-95"
          asChild
        >
          <a
            href={summary.problem.leetcodeUrl}
            target="_blank"
            rel="noopener noreferrer"
          >
            LeetCode <ExternalLink className="h-3 w-3" />
          </a>
        </Button>

        {summary.problem.neetcodeUrl && (
          <Button
            size="sm"
            variant="ghost"
            className="hidden sm:inline-flex"
            asChild
          >
            <a
              href={summary.problem.neetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
            >
              NeetCode
            </a>
          </Button>
        )}

        <Button
          size="sm"
          className="transition-transform active:scale-95"
          onClick={onLog}
        >
          Log Attempt
        </Button>
      </div>
    </div>
  );
}
