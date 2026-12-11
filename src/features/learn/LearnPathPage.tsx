import { useMemo, useState } from 'react';
import {
  Check,
  ExternalLink,
  Play,
  RotateCw,
  Search,
  Sparkles,
} from 'lucide-react';
import { DifficultyBadge } from '@/components/shared/StatusBadges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import type { LearningUnit, UnitNode } from '@/hooks/useAppState';
import { cn } from '@/lib/utils';
import type { ProblemProgressSummary } from '@/types/domain';

interface LearnPathPageProps {
  units: LearningUnit[];
  continueTarget: {
    summary: ProblemProgressSummary;
    isRevision: boolean;
    label: string;
  } | null;
  totalSolved: number;
  onOpenProblem: (summary: ProblemProgressSummary, isRevision: boolean) => void;
}

const PATH_OFFSETS = [0, 34, 52, 34, 0, -34, -52, -34];

export function LearnPathPage({
  units,
  continueTarget,
  totalSolved,
  onOpenProblem,
}: LearnPathPageProps) {
  const [search, setSearch] = useState('');

  const filteredUnits = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return units;
    return units
      .map((u) => ({
        ...u,
        nodes: u.nodes.filter(
          (n) =>
            n.summary.problem.title.toLowerCase().includes(q) ||
            u.name.toLowerCase().includes(q),
        ),
      }))
      .filter((u) => u.nodes.length > 0);
  }, [units, search]);

  return (
    <div className="space-y-6">
      {/* Hero Continue Lesson Card */}
      {continueTarget && (
        <div className="rounded-2xl border-2 border-emerald-500/35 bg-gradient-to-br from-emerald-500/15 via-card to-card p-4 shadow-sm sm:p-5">
          <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
            <div className="space-y-1.5">
              <div className="flex flex-wrap items-center gap-2">
                <span className="rounded-full bg-emerald-500/20 px-2.5 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-500">
                  {continueTarget.isRevision ? 'Review Due' : 'Up Next'} •{' '}
                  {continueTarget.label}
                </span>
                <DifficultyBadge difficulty={continueTarget.summary.problem.difficulty} />
              </div>
              <h1 className="text-xl font-bold tracking-tight">
                {continueTarget.summary.problem.title}
              </h1>
              <p className="text-xs text-muted-foreground">
                {totalSolved}/150 NeetCode 150 solved • Solve on LeetCode, then tap Log
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <Button variant="outline" className="rounded-xl" asChild>
                <a
                  href={continueTarget.summary.problem.leetcodeUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  LeetCode <ExternalLink className="h-3.5 w-3.5" />
                </a>
              </Button>
              <Button
                onClick={() =>
                  onOpenProblem(continueTarget.summary, continueTarget.isRevision)
                }
                className="rounded-xl bg-emerald-500 px-5 font-bold text-white shadow-[0_4px_0_0_#047857] hover:bg-emerald-400 active:translate-y-0.5 active:shadow-none"
              >
                <Play className="h-4 w-4 fill-current" />
                Log Attempt
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Search Pill */}
      <div className="relative">
        <Search className="absolute left-3.5 top-3 h-4 w-4 text-muted-foreground" />
        <Input
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Jump to any problem or topic..."
          className="h-10 rounded-xl pl-10 text-sm"
        />
      </div>

      {/* Duolingo-style Vertical Stepping-Stone Path */}
      <div className="space-y-10">
        {filteredUnits.map((unit) => {
          const pct =
            unit.totalCount > 0
              ? Math.round((unit.solvedCount / unit.totalCount) * 100)
              : 0;
          const unitComplete = unit.solvedCount === unit.totalCount && unit.totalCount > 0;

          return (
            <section key={unit.id} className="space-y-6">
              {/* Unit Header Banner */}
              <div
                className={cn(
                  'rounded-2xl border p-4 text-white shadow-sm',
                  unitComplete
                    ? 'border-amber-400/40 bg-gradient-to-r from-amber-500 to-orange-500'
                    : 'border-emerald-500/30 bg-gradient-to-r from-emerald-600 to-teal-600',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold uppercase tracking-wider text-white/80">
                      Unit {unit.unitNumber}
                    </p>
                    <h2 className="text-base font-bold sm:text-lg">{unit.name}</h2>
                  </div>
                  <div className="text-right font-mono text-xs font-bold">
                    <span>
                      {unit.solvedCount}/{unit.totalCount}
                    </span>
                    <div className="mt-1 h-2 w-20 overflow-hidden rounded-full bg-black/25">
                      <div
                        className="h-full rounded-full bg-white transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                </div>
              </div>

              {/* Winding Path Nodes */}
              <div className="flex flex-col items-center gap-6 py-2">
                {unit.nodes.map((node, nodeIdx) => (
                  <PathNodeButton
                    key={node.slug}
                    node={node}
                    offsetPx={
                      search.trim()
                        ? 0
                        : PATH_OFFSETS[nodeIdx % PATH_OFFSETS.length] ?? 0
                    }
                    onClick={() =>
                      onOpenProblem(
                        node.summary,
                        node.summary.revisionBucket === 'overdue' ||
                          node.summary.revisionBucket === 'due_today',
                      )
                    }
                  />
                ))}
              </div>
            </section>
          );
        })}
      </div>
    </div>
  );
}

function PathNodeButton({
  node,
  offsetPx,
  onClick,
}: {
  node: UnitNode;
  offsetPx: number;
  onClick: () => void;
}) {
  const { status, revisionBucket, problem } = node.summary;
  const isDue = revisionBucket === 'overdue' || revisionBucket === 'due_today';

  const circleStyle =
    status === 'Mastered'
      ? 'bg-amber-400 text-amber-950 shadow-[0_6px_0_0_#b45309] ring-amber-300/50'
      : status === 'Solved'
        ? 'bg-emerald-500 text-white shadow-[0_6px_0_0_#047857]'
        : status === 'Learning' || status === 'Attempted'
          ? 'bg-sky-500 text-white shadow-[0_6px_0_0_#0369a1]'
          : node.isNextRecommended
            ? 'bg-emerald-500 text-white shadow-[0_6px_0_0_#047857] ring-4 ring-emerald-400/40'
            : 'bg-secondary text-muted-foreground shadow-[0_6px_0_0_hsl(var(--border))]';

  return (
    <div
      className="relative flex flex-col items-center"
      style={{ transform: `translateX(${offsetPx}px)` }}
    >
      {node.isNextRecommended && (
        <div className="mb-2 animate-bounce rounded-lg border border-emerald-500/40 bg-card px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-emerald-500 shadow-sm">
          Start
        </div>
      )}

      <button
        type="button"
        onClick={onClick}
        className={cn(
          'relative flex h-16 w-16 items-center justify-center rounded-full transition-transform hover:scale-105 active:translate-y-1 active:shadow-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          circleStyle,
        )}
        aria-label={`${problem.title} (${problem.difficulty}, ${status})`}
      >
        {status === 'Mastered' ? (
          <Sparkles className="h-7 w-7 fill-current" />
        ) : status === 'Solved' ? (
          <Check className="h-7 w-7 stroke-[3]" />
        ) : status === 'Learning' || status === 'Attempted' ? (
          <RotateCw className="h-6 w-6" />
        ) : (
          <Play className="h-6 w-6 fill-current" />
        )}

        {isDue && (
          <span
            className="absolute -right-0.5 -top-0.5 flex h-5 w-5 items-center justify-center rounded-full border-2 border-background bg-rose-500 text-[10px] font-bold text-white"
            title="Review due"
          >
            !
          </span>
        )}
      </button>

      <div className="mt-2.5 flex max-w-[165px] flex-col items-center text-center">
        <span className="line-clamp-2 text-xs font-semibold leading-tight text-foreground">
          {problem.title}
        </span>
        <span
          className={cn(
            'mt-0.5 text-[10px] font-bold',
            problem.difficulty === 'Easy'
              ? 'text-emerald-500'
              : problem.difficulty === 'Medium'
                ? 'text-amber-500'
                : 'text-rose-500',
          )}
        >
          {problem.difficulty}
        </span>
      </div>
    </div>
  );
}
