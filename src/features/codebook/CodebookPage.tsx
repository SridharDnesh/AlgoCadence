import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  ArrowLeft,
  BookOpen,
  Calendar,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Code2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  Hash,
  LayoutGrid,
  LayoutList,
  Maximize2,
  NotebookPen,
  Plus,
  Search,
  Sparkles,
  Tag,
  X,
} from 'lucide-react';
import { CodeEditor } from '@/components/code/CodeEditor';
import type { NavSection } from '@/components/layout/SidebarShell';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { ReferenceLinkList } from '@/components/shared/ReferenceLinkList';
import { RichTextNoteEditor } from '@/components/shared/RichTextNoteEditor';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import { getLanguageOption, LANGUAGE_OPTIONS } from '@/data/languageOptions';
import { formatProblemTitle } from '@/data/leetcodeNumbers';
import { formatDisplayDate } from '@/domain/dates';
import type { LearningUnit } from '@/hooks/useAppState';
import { checkAiExplainerStatus } from '@/lib/aiExplain';
import { cn } from '@/lib/utils';
import type {
  CodeChatMessage,
  ProblemAttempt,
  ProblemProgressSummary,
  ProgrammingLanguage,
  ThemeMode,
} from '@/types/domain';
import { CodeAiChatPanel } from './CodeAiChatPanel';
import { CodebookZenView, type CodebookEntry } from './CodebookZenView';
import {
  getDifficultyTextClass,
  getLanguagePillClass,
  getTagPillClass,
} from './codebookTheme';

interface CodebookPageProps {
  attempts: ProblemAttempt[];
  units: LearningUnit[];
  summaryBySlug: Map<string, ProblemProgressSummary>;
  theme: ThemeMode;
  onUpdateAnnotations: (
    attemptId: string,
    patch: {
      shortNote?: string;
      customTags?: string[];
      aiSummary?: string;
      codeExplanation?: string;
      aiChat?: CodeChatMessage[];
      hiddenInCodebook?: boolean;
    },
  ) => Promise<void>;
  onOpenProblem: (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    attemptId?: string,
  ) => void;
  onNavigate: (section: NavSection) => void;
}

type CodebookViewMode = 'cards' | 'list' | 'single';

interface CodebookProblemGroup {
  problemId: string;
  problemTitle: string;
  meta: { summary: ProblemProgressSummary; categoryName: string } | null;
  submissions: CodebookEntry[];
  latestEntry: CodebookEntry;
  allTags: string[];
  languages: ProgrammingLanguage[];
  latestAt: string;
  firstAt: string;
}

export function CodebookPage({
  attempts,
  units,
  summaryBySlug,
  theme,
  onUpdateAnnotations,
  onOpenProblem,
  onNavigate,
}: CodebookPageProps) {
  const [sortOrder, setSortOrder] = useState<'chronological' | 'latest'>('latest');
  const [viewMode, setViewMode] = useState<CodebookViewMode>('cards');
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedLang, setSelectedLang] = useState<ProgrammingLanguage | 'all'>('javascript');
  const [showHidden, setShowHidden] = useState(false);

  const [expandedProblemIds, setExpandedProblemIds] = useState<Record<string, boolean>>({});
  const [selectedAttemptByProblem, setSelectedAttemptByProblem] = useState<
    Record<string, string>
  >({});
  const [monacoIds, setMonacoIds] = useState<Record<string, boolean>>({});
  const [focusedProblemId, setFocusedProblemId] = useState<string | null>(null);

  const [zenState, setZenState] = useState<{
    problemId: string;
    attemptId: string;
  } | null>(null);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [tagInputById, setTagInputById] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [aiStatus, setAiStatus] = useState<{
    serverConfigured: boolean;
    hasLocalKey: boolean;
    checked: boolean;
  }>({ serverConfigured: false, hasLocalKey: false, checked: false });

  useEffect(() => {
    checkAiExplainerStatus()
      .then((res) =>
        setAiStatus({
          serverConfigured: res.serverConfigured,
          hasLocalKey: res.hasLocalKey,
          checked: true,
        }),
      )
      .catch(() =>
        setAiStatus((prev) => ({ ...prev, checked: true })),
      );
  }, []);

  const metaByProblemId = useMemo(() => {
    const map = new Map<
      string,
      { summary: ProblemProgressSummary; categoryName: string }
    >();
    for (const unit of units) {
      for (const node of unit.nodes) {
        map.set(node.problemId, {
          summary: node.summary,
          categoryName: unit.name,
        });
      }
    }
    for (const summary of summaryBySlug.values()) {
      if (!map.has(summary.problem.id)) {
        map.set(summary.problem.id, { summary, categoryName: 'NeetCode 150' });
      }
    }
    return map;
  }, [units, summaryBySlug]);

  // All attempts with code, numbered chronologically #1..#N overall
  const codedEntries = useMemo<CodebookEntry[]>(() => {
    const chronological = [...attempts]
      .filter((a) => Boolean(a.solutionCode?.trim()))
      .sort((a, b) => a.attemptedAt.localeCompare(b.attemptedAt));

    return chronological.map((attempt, index) => ({
      attempt,
      solveNumber: index + 1,
      meta: metaByProblemId.get(attempt.problemId) ?? null,
    }));
  }, [attempts, metaByProblemId]);

  const hiddenCount = useMemo(
    () => codedEntries.filter((e) => Boolean(e.attempt.hiddenInCodebook)).length,
    [codedEntries],
  );

  const visibleByHiddenState = useMemo(
    () =>
      codedEntries.filter((e) =>
        showHidden ? Boolean(e.attempt.hiddenInCodebook) : !e.attempt.hiddenInCodebook,
      ),
    [codedEntries, showHidden],
  );

  const langCounts = useMemo(() => {
    const counts = new Map<ProgrammingLanguage, number>();
    for (const item of visibleByHiddenState) {
      const lang = item.attempt.language ?? 'javascript';
      counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
    return counts;
  }, [visibleByHiddenState]);

  const languageTabs = useMemo(() => {
    return LANGUAGE_OPTIONS.filter(
      (opt) => opt.id === 'javascript' || (langCounts.get(opt.id) ?? 0) > 0,
    );
  }, [langCounts]);

  const allTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of visibleByHiddenState) {
      if (
        selectedLang !== 'all' &&
        (item.attempt.language ?? 'javascript') !== selectedLang
      ) {
        continue;
      }
      for (const tag of item.attempt.customTags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [visibleByHiddenState, selectedLang]);

  const filteredSubmissions = useMemo(() => {
    const q = search.trim().toLowerCase();
    return visibleByHiddenState.filter(({ attempt, meta }) => {
      if (
        selectedLang !== 'all' &&
        (attempt.language ?? 'javascript') !== selectedLang
      ) {
        return false;
      }
      if (selectedDate && attempt.localDate !== selectedDate) {
        return false;
      }
      if (
        selectedTag !== 'all' &&
        !(attempt.customTags ?? []).includes(selectedTag)
      ) {
        return false;
      }
      if (q) {
        const displayDate = formatDisplayDate(attempt.localDate);
        const numberedTitle = meta?.summary.problem
          ? formatProblemTitle(
              meta.summary.problem.slug,
              meta.summary.problem.title,
            )
          : '';
        const haystack = [
          numberedTitle,
          meta?.summary.problem.title ?? '',
          meta?.categoryName ?? '',
          attempt.localDate,
          displayDate,
          attempt.shortNote,
          attempt.aiSummary ?? '',
          attempt.codeExplanation ?? '',
          attempt.solutionCode ?? '',
          ...(attempt.customTags ?? []),
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) return false;
      }
      return true;
    });
  }, [
    visibleByHiddenState,
    selectedTag,
    selectedLang,
    selectedDate,
    search,
  ]);

  // Group filtered submissions by Problem
  const problemGroups = useMemo<CodebookProblemGroup[]>(() => {
    const byProblem = new Map<string, CodebookEntry[]>();
    for (const entry of filteredSubmissions) {
      const list = byProblem.get(entry.attempt.problemId) ?? [];
      list.push(entry);
      byProblem.set(entry.attempt.problemId, list);
    }

    const groups: CodebookProblemGroup[] = [];
    for (const [problemId, list] of byProblem.entries()) {
      // Order submissions inside the problem newest-first (or chronological)
      const chronologicalList = [...list].sort((a, b) =>
        a.attempt.attemptedAt.localeCompare(b.attempt.attemptedAt),
      );
      const newestFirstList = [...chronologicalList].reverse();
      const firstEntry = chronologicalList[0]!;
      const latestEntry = newestFirstList[0]!;
      const problem = latestEntry.meta?.summary.problem;
      const fallbackSlug = problemId.replace(/^prob-/, '');
      const problemTitle = problem
        ? formatProblemTitle(problem.slug, problem.title)
        : formatProblemTitle(fallbackSlug, fallbackSlug);

      const tagSet = new Set<string>();
      const langSet = new Set<ProgrammingLanguage>();
      for (const item of newestFirstList) {
        langSet.add(item.attempt.language ?? 'javascript');
        for (const t of item.attempt.customTags ?? []) {
          tagSet.add(t);
        }
      }

      groups.push({
        problemId,
        problemTitle,
        meta: latestEntry.meta,
        submissions: sortOrder === 'latest' ? newestFirstList : chronologicalList,
        latestEntry,
        allTags: Array.from(tagSet),
        languages: Array.from(langSet),
        latestAt: latestEntry.attempt.attemptedAt,
        firstAt: firstEntry.attempt.attemptedAt,
      });
    }

    return groups.sort((a, b) =>
      sortOrder === 'latest'
        ? b.latestAt.localeCompare(a.latestAt)
        : a.firstAt.localeCompare(b.firstAt),
    );
  }, [filteredSubmissions, sortOrder]);

  const singleGroup = useMemo(() => {
    if (problemGroups.length === 0) return undefined;
    if (!focusedProblemId) return problemGroups[0];
    return (
      problemGroups.find((g) => g.problemId === focusedProblemId) ??
      problemGroups[0]
    );
  }, [problemGroups, focusedProblemId]);

  const zenGroup = useMemo(() => {
    if (!zenState) return undefined;
    return problemGroups.find((g) => g.problemId === zenState.problemId);
  }, [problemGroups, zenState]);

  const zenSubIndex = useMemo(() => {
    if (!zenGroup || !zenState) return -1;
    const found = zenGroup.submissions.findIndex(
      (s) => s.attempt.id === zenState.attemptId,
    );
    return found >= 0 ? found : 0;
  }, [zenGroup, zenState]);

  const getActiveAttemptForGroup = (group: CodebookProblemGroup): CodebookEntry => {
    const selectedId = selectedAttemptByProblem[group.problemId];
    return (
      group.submissions.find((s) => s.attempt.id === selectedId) ??
      group.submissions[0]!
    );
  };

  const handleOpenProblemFocus = (
    group: CodebookProblemGroup,
    mode: 'single' | 'zen',
    specificAttemptId?: string,
  ) => {
    const targetAttemptId =
      specificAttemptId ?? getActiveAttemptForGroup(group).attempt.id;
    setSelectedAttemptByProblem((prev) => ({
      ...prev,
      [group.problemId]: targetAttemptId,
    }));
    if (mode === 'zen') {
      setZenState({ problemId: group.problemId, attemptId: targetAttemptId });
    } else {
      setFocusedProblemId(group.problemId);
      setViewMode('single');
    }
  };

  const handleCopyCode = async (attemptId: string, code: string) => {
    await navigator.clipboard.writeText(code);
    setCopiedId(attemptId);
    window.setTimeout(() => {
      setCopiedId((prev) => (prev === attemptId ? null : prev));
    }, 1800);
  };

  const handleAddTag = async (attempt: ProblemAttempt, rawTag: string) => {
    const normalized = rawTag.trim().toLowerCase().replace(/^#+/, '');
    if (!normalized) return;
    const existing = attempt.customTags ?? [];
    if (existing.includes(normalized)) {
      setTagInputById((prev) => ({ ...prev, [attempt.id]: '' }));
      return;
    }
    setActionError(null);
    try {
      await onUpdateAnnotations(attempt.id, {
        customTags: [...existing, normalized],
      });
      setTagInputById((prev) => ({ ...prev, [attempt.id]: '' }));
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to save tag');
    }
  };

  const handleRemoveTag = async (attempt: ProblemAttempt, tagToRemove: string) => {
    setActionError(null);
    try {
      const next = (attempt.customTags ?? []).filter((t) => t !== tagToRemove);
      await onUpdateAnnotations(attempt.id, { customTags: next });
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to remove tag');
    }
  };

  const handleSaveNotes = async (attemptId: string, noteText: string) => {
    setSavingNoteId(attemptId);
    setActionError(null);
    try {
      await onUpdateAnnotations(attemptId, { shortNote: noteText });
      setEditingNoteId(null);
    } catch (err: unknown) {
      setActionError(err instanceof Error ? err.message : 'Failed to save notes');
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleToggleHiddenSingle = async (
    attempt: ProblemAttempt,
    hidden: boolean,
  ) => {
    setActionError(null);
    try {
      await onUpdateAnnotations(attempt.id, { hiddenInCodebook: hidden });
      // Keep focus within the same problem's remaining submissions if any remain
      if (zenState?.attemptId === attempt.id && hidden && zenGroup) {
        const remaining = zenGroup.submissions.filter(
          (s) => s.attempt.id !== attempt.id,
        );
        if (remaining.length > 0) {
          setZenState({
            problemId: zenGroup.problemId,
            attemptId: remaining[0]!.attempt.id,
          });
        } else {
          setZenState(null);
        }
      }
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update hidden status',
      );
    }
  };

  const handleToggleHiddenGroup = async (
    group: CodebookProblemGroup,
    hidden: boolean,
  ) => {
    setActionError(null);
    try {
      await Promise.all(
        group.submissions.map((sub) =>
          onUpdateAnnotations(sub.attempt.id, { hiddenInCodebook: hidden }),
        ),
      );
    } catch (err: unknown) {
      setActionError(
        err instanceof Error ? err.message : 'Failed to update hidden status',
      );
    }
  };

  const aiReady = aiStatus.serverConfigured || aiStatus.hasLocalKey;
  const activeLangLabel =
    selectedLang === 'all' ? 'All Languages' : getLanguageOption(selectedLang).label;

  return (
    <div className="mx-auto max-w-6xl space-y-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Codebook</h1>
            <span className="rounded-full border border-sky-500/30 bg-sky-500/10 px-2.5 py-0.5 font-mono text-xs font-medium text-sky-400">
              {problemGroups.length} problem{problemGroups.length === 1 ? '' : 's'}
            </span>
            <span className="rounded-full border border-border/70 bg-muted/40 px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
              {filteredSubmissions.length} submission{filteredSubmissions.length === 1 ? '' : 's'}
            </span>
            {showHidden && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-xs font-medium text-amber-400">
                Viewing Hidden
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Submissions are grouped by problem — open any problem to focus exclusively on its attempts in List, Cards, Single Focus, or full-screen Zen Mode.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-Way View Switcher */}
          <div className="inline-flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
            {(
              [
                { id: 'cards', label: 'Cards', icon: LayoutGrid },
                { id: 'list', label: 'List', icon: LayoutList },
                { id: 'single', label: 'Focus', icon: BookOpen },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              const active = viewMode === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setViewMode(opt.id)}
                  className={cn(
                    'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                    active
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-3.5 w-3.5" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          {(hiddenCount > 0 || showHidden) && (
            <Button
              type="button"
              size="sm"
              variant={showHidden ? 'secondary' : 'outline'}
              className="h-8 text-xs"
              onClick={() => setShowHidden((prev) => !prev)}
            >
              {showHidden ? (
                <>
                  <Eye className="h-3.5 w-3.5 text-sky-400" />
                  Visible ({codedEntries.length - hiddenCount})
                </>
              ) : (
                <>
                  <EyeOff className="h-3.5 w-3.5" />
                  Hidden ({hiddenCount})
                </>
              )}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 text-xs"
            onClick={() =>
              setSortOrder((prev) =>
                prev === 'chronological' ? 'latest' : 'chronological',
              )
            }
          >
            <ArrowDownUp className="h-3.5 w-3.5" />
            {sortOrder === 'chronological'
              ? 'Solve Order (1 → N)'
              : 'Newest First'}
          </Button>

          {problemGroups.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-indigo-500/40 bg-indigo-500/15 text-xs text-indigo-300 hover:bg-indigo-500/25"
              onClick={() => {
                const targetGroup =
                  viewMode === 'single' && singleGroup
                    ? singleGroup
                    : problemGroups[0];
                if (targetGroup) handleOpenProblemFocus(targetGroup, 'zen');
              }}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Zen Mode
            </Button>
          )}
        </div>
      </div>

      {actionError && (
        <div className="rounded-lg border border-rose-500/35 bg-rose-500/10 px-4 py-2.5 text-xs text-rose-400">
          Could not update submission: {actionError}
        </div>
      )}

      {/* Subtle Gemini Key Setup Notice */}
      {aiStatus.checked && !aiReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="text-muted-foreground">
              Add your free <strong className="text-foreground">Gemini 3.5 Flash Lite</strong> API key in Account to enable AI summaries and coach chat.
            </span>
          </div>
          <Button
            size="sm"
            variant="outline"
            onClick={() => onNavigate('account')}
          >
            Set Up Gemini AI
          </Button>
        </div>
      )}

      {/* Search + Date Filter + Language & Tag Filters */}
      {codedEntries.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] max-w-md flex-1">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search #, problem, #tag, date (Dec 19), summary, or code..."
                  className="pl-9"
                />
              </div>

              <div className="flex items-center gap-1.5">
                <div className="relative flex items-center">
                  <Calendar className="pointer-events-none absolute left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                  <Input
                    type="date"
                    value={selectedDate}
                    onChange={(e) => setSelectedDate(e.target.value)}
                    aria-label="Filter by submission date"
                    className="h-9 w-40 pl-8 text-xs"
                  />
                </div>
                {selectedDate && (
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => setSelectedDate('')}
                  >
                    <X className="h-3.5 w-3.5" />
                    Clear Date
                  </Button>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              {languageTabs.map((lang) => {
                const count = langCounts.get(lang.id) ?? 0;
                const active = selectedLang === lang.id;
                return (
                  <button
                    key={lang.id}
                    type="button"
                    onClick={() => {
                      setSelectedLang(lang.id);
                      setSelectedTag('all');
                    }}
                    className={cn(
                      'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                      active
                        ? getLanguagePillClass(lang.id)
                        : 'border-border/80 bg-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>{lang.label}</span>
                    <span className="font-mono text-[10px] opacity-75">{count}</span>
                  </button>
                );
              })}

              <button
                type="button"
                onClick={() => {
                  setSelectedLang('all');
                  setSelectedTag('all');
                }}
                className={cn(
                  'inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                  selectedLang === 'all'
                    ? 'border-sky-500/40 bg-sky-500/15 text-sky-300'
                    : 'border-border/80 bg-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span>All</span>
                <span className="font-mono text-[10px] opacity-75">
                  {visibleByHiddenState.length}
                </span>
              </button>
            </div>
          </div>

          {allTagCounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="mr-1 inline-flex items-center gap-1 text-xs text-muted-foreground">
                <Tag className="h-3 w-3" />
                Tags:
              </span>
              <button
                type="button"
                onClick={() => setSelectedTag('all')}
                className={cn(
                  'rounded-full px-2.5 py-0.5 text-xs font-medium transition-colors',
                  selectedTag === 'all'
                    ? 'bg-sky-500/15 text-sky-300'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                All
              </button>
              {allTagCounts.map(([tag, count]) => (
                <button
                  key={tag}
                  type="button"
                  onClick={() =>
                    setSelectedTag((prev) => (prev === tag ? 'all' : tag))
                  }
                  className={cn(
                    'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs transition-colors',
                    selectedTag === tag
                      ? getTagPillClass(tag)
                      : 'border-border/60 bg-muted/30 text-muted-foreground hover:text-foreground',
                  )}
                >
                  #{tag}
                  <span className="opacity-65">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Empty State */}
      {problemGroups.length === 0 ? (
        <EmptyState
          icon={<Code2 className="h-5 w-5 text-sky-400" />}
          title={
            codedEntries.length === 0
              ? 'No coded solutions saved yet'
              : showHidden
                ? 'No hidden submissions'
                : visibleByHiddenState.length === 0
                  ? 'All submissions are hidden'
                  : `No ${activeLangLabel} solutions match`
          }
          description={
            codedEntries.length === 0
              ? 'Write or paste code inside any Problem Workspace (or sync via the LeetCode Chrome Extension) to build your Codebook.'
              : showHidden
                ? 'Submissions you hide in Codebook appear here if you ever want to restore them.'
                : visibleByHiddenState.length === 0
                  ? `You hid ${hiddenCount} coded submission${hiddenCount === 1 ? '' : 's'} from your main Codebook.`
                  : selectedDate
                    ? `No solutions found for ${formatDisplayDate(selectedDate)} with the active filters.`
                    : selectedLang !== 'all' && visibleByHiddenState.length > 0
                      ? `You have ${visibleByHiddenState.length} coded solution${visibleByHiddenState.length === 1 ? '' : 's'} across all languages.`
                      : 'Try clearing your search, date, or tag filter.'
          }
          action={
            codedEntries.length === 0 ? (
              <Button size="sm" onClick={() => onNavigate('roadmap')}>
                Browse Roadmap
              </Button>
            ) : showHidden || visibleByHiddenState.length === 0 ? (
              <Button
                size="sm"
                variant="outline"
                onClick={() => setShowHidden((prev) => !prev)}
              >
                {showHidden
                  ? `Back to Codebook (${codedEntries.length - hiddenCount})`
                  : `View Hidden (${hiddenCount})`}
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setSelectedDate('');
                  setSelectedTag('all');
                  setSelectedLang('all');
                }}
              >
                Show All Solutions ({visibleByHiddenState.length})
              </Button>
            )
          }
        />
      ) : viewMode === 'single' && singleGroup ? (
        /* SINGLE PROBLEM FOCUS VIEW — Strictly focused on ONLY this problem's submissions */
        <SingleProblemFocusPanel
          group={singleGroup}
          activeEntry={getActiveAttemptForGroup(singleGroup)}
          theme={theme}
          copiedId={copiedId}
          editingNoteId={editingNoteId}
          noteDraft={noteDraft}
          savingNoteId={savingNoteId}
          tagInputById={tagInputById}
          monacoIds={monacoIds}
          onBackToAll={() => setViewMode('cards')}
          onSelectSubmission={(attemptId) =>
            setSelectedAttemptByProblem((prev) => ({
              ...prev,
              [singleGroup.problemId]: attemptId,
            }))
          }
          onToggleMonaco={(attemptId, curMonaco) =>
            setMonacoIds((prev) => ({ ...prev, [attemptId]: !curMonaco }))
          }
          onCopyCode={handleCopyCode}
          onStartEditNote={(a) => {
            setEditingNoteId(a.id);
            setNoteDraft(a.shortNote);
          }}
          onCancelEditNote={() => setEditingNoteId(null)}
          onChangeNoteDraft={setNoteDraft}
          onSaveNotes={handleSaveNotes}
          onChangeTagDraft={(attemptId, val) =>
            setTagInputById((prev) => ({ ...prev, [attemptId]: val }))
          }
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onToggleHiddenSingle={handleToggleHiddenSingle}
          onUpdateAnnotations={onUpdateAnnotations}
          onOpenZen={(attemptId) =>
            handleOpenProblemFocus(singleGroup, 'zen', attemptId)
          }
          onOpenProblem={onOpenProblem}
        />
      ) : viewMode === 'list' ? (
        /* GROUPED LIST VIEW (1 Row per Problem) */
        <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/80 bg-card/45">
          {problemGroups.map((group) => {
            const problem = group.meta?.summary.problem;
            const activeEntry = getActiveAttemptForGroup(group);
            const activeAttempt = activeEntry.attempt;
            const isExpanded = Boolean(expandedProblemIds[group.problemId]);

            return (
              <div key={group.problemId} className="transition-colors hover:bg-muted/15">
                <div className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => handleOpenProblemFocus(group, 'single')}
                      className="truncate text-left text-base font-semibold text-foreground hover:text-indigo-300"
                    >
                      {group.problemTitle}
                    </button>

                    <span className="rounded-full border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 font-mono text-[11px] font-medium text-sky-400">
                      {group.submissions.length} sub
                      {group.submissions.length === 1 ? '' : 's'}
                    </span>

                    {problem && (
                      <span
                        className={cn(
                          'font-mono text-[11px] font-semibold',
                          getDifficultyTextClass(problem.difficulty),
                        )}
                      >
                        {problem.difficulty}
                      </span>
                    )}

                    {group.languages.map((lang) => (
                      <span
                        key={lang}
                        className={cn(
                          'rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                          getLanguagePillClass(lang),
                        )}
                      >
                        {getLanguageOption(lang).label}
                      </span>
                    ))}

                    <span className="font-mono text-[11px] text-muted-foreground">
                      {formatDisplayDate(group.latestEntry.attempt.localDate)}
                    </span>

                    {group.allTags.map((tag) => (
                      <span
                        key={tag}
                        className={cn(
                          'rounded-full border px-2 py-0 font-mono text-[10px]',
                          getTagPillClass(tag),
                        )}
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>

                  <div className="flex shrink-0 items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs text-indigo-300 hover:bg-indigo-500/15"
                      onClick={() => handleOpenProblemFocus(group, 'zen')}
                    >
                      <Maximize2 className="h-3.5 w-3.5" />
                      Zen
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      className="h-7 px-2.5 text-xs"
                      onClick={() =>
                        setExpandedProblemIds((prev) => ({
                          ...prev,
                          [group.problemId]: !prev[group.problemId],
                        }))
                      }
                    >
                      {isExpanded ? 'Hide Code' : 'Inspect'}
                    </Button>
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className={cn(
                        'h-7 gap-1 px-2 text-xs',
                        showHidden
                          ? 'text-amber-400'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                      onClick={() =>
                        void handleToggleHiddenGroup(group, !showHidden)
                      }
                    >
                      {showHidden ? (
                        <>
                          <Eye className="h-3.5 w-3.5" />
                          Unhide
                        </>
                      ) : (
                        <>
                          <EyeOff className="h-3.5 w-3.5" />
                          Hide
                        </>
                      )}
                    </Button>
                  </div>
                </div>

                {isExpanded && (
                  <ExpandedGroupedBody
                    group={group}
                    activeEntry={activeEntry}
                    theme={theme}
                    isMonaco={monacoIds[activeAttempt.id] ?? true}
                    copiedId={copiedId}
                    isEditingNotes={editingNoteId === activeAttempt.id}
                    noteDraft={noteDraft}
                    savingNoteId={savingNoteId}
                    tagDraft={tagInputById[activeAttempt.id] ?? ''}
                    onSelectSubmission={(attemptId) =>
                      setSelectedAttemptByProblem((prev) => ({
                        ...prev,
                        [group.problemId]: attemptId,
                      }))
                    }
                    onToggleMonaco={() =>
                      setMonacoIds((prev) => ({
                        ...prev,
                        [activeAttempt.id]: !(monacoIds[activeAttempt.id] ?? true),
                      }))
                    }
                    onCopyCode={handleCopyCode}
                    onStartEditNote={() => {
                      setEditingNoteId(activeAttempt.id);
                      setNoteDraft(activeAttempt.shortNote);
                    }}
                    onCancelEditNote={() => setEditingNoteId(null)}
                    onChangeNoteDraft={setNoteDraft}
                    onSaveNotes={handleSaveNotes}
                    onChangeTagDraft={(val) =>
                      setTagInputById((prev) => ({
                        ...prev,
                        [activeAttempt.id]: val,
                      }))
                    }
                    onAddTag={handleAddTag}
                    onRemoveTag={handleRemoveTag}
                    onToggleHiddenSingle={handleToggleHiddenSingle}
                    onUpdateAnnotations={onUpdateAnnotations}
                    onOpenProblem={onOpenProblem}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* GROUPED BREATHABLE CARDS VIEW (1 Card per Problem) */
        <div className="space-y-4">
          {problemGroups.map((group) => {
            const problem = group.meta?.summary.problem;
            const activeEntry = getActiveAttemptForGroup(group);
            const activeAttempt = activeEntry.attempt;
            const latestAttempt = group.latestEntry.attempt;
            const isExpanded = Boolean(expandedProblemIds[group.problemId]);

            return (
              <article
                key={group.problemId}
                className="rounded-xl border border-border/80 bg-card/45 transition-colors hover:border-border"
              >
                <div className="space-y-3.5 p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => handleOpenProblemFocus(group, 'single')}
                          className="text-left text-lg font-semibold tracking-tight text-foreground transition-colors hover:text-indigo-300"
                        >
                          {group.problemTitle}
                        </button>

                        <span className="rounded-full border border-sky-500/30 bg-sky-500/12 px-2.5 py-0.5 font-mono text-[11px] font-medium text-sky-400">
                          {group.submissions.length} submission
                          {group.submissions.length === 1 ? '' : 's'}
                        </span>

                        {group.languages.map((lang) => (
                          <span
                            key={lang}
                            className={cn(
                              'rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium',
                              getLanguagePillClass(lang),
                            )}
                          >
                            {getLanguageOption(lang).label}
                          </span>
                        ))}

                        <Badge
                          variant={
                            latestAttempt.outcome === 'Solved'
                              ? 'success'
                              : latestAttempt.outcome === 'Partially solved'
                                ? 'warning'
                                : 'danger'
                          }
                        >
                          {latestAttempt.outcome}
                        </Badge>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 font-mono text-[11px] text-muted-foreground">
                        {problem && (
                          <span
                            className={cn(
                              'font-semibold',
                              getDifficultyTextClass(problem.difficulty),
                            )}
                          >
                            {problem.difficulty}
                          </span>
                        )}
                        <span>•</span>
                        <span>
                          Latest {formatDisplayDate(latestAttempt.localDate)}
                        </span>
                        {group.meta?.categoryName && (
                          <>
                            <span>•</span>
                            <span className="text-violet-400">
                              {group.meta.categoryName}
                            </span>
                          </>
                        )}
                      </div>
                    </div>

                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1.5 border-indigo-500/35 bg-indigo-500/10 text-xs text-indigo-300 hover:bg-indigo-500/20"
                        onClick={() => handleOpenProblemFocus(group, 'zen')}
                      >
                        <Maximize2 className="h-3.5 w-3.5" />
                        Zen Mode
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        className="h-8 gap-1 text-xs"
                        onClick={() =>
                          setExpandedProblemIds((prev) => ({
                            ...prev,
                            [group.problemId]: !prev[group.problemId],
                          }))
                        }
                      >
                        {isExpanded ? (
                          <>
                            Hide Code
                            <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Inspect
                            <ChevronDown className="h-3.5 w-3.5" />
                          </>
                        )}
                      </Button>

                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className={cn(
                          'h-8 gap-1 px-2.5 text-xs',
                          showHidden
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                        onClick={() =>
                          void handleToggleHiddenGroup(group, !showHidden)
                        }
                        title={
                          showHidden
                            ? 'Restore all submissions of this problem'
                            : 'Hide all submissions of this problem from Codebook'
                        }
                      >
                        {showHidden ? (
                          <>
                            <Eye className="h-3.5 w-3.5" />
                            Unhide
                          </>
                        ) : (
                          <>
                            <EyeOff className="h-3.5 w-3.5" />
                            Hide
                          </>
                        )}
                      </Button>

                      {problem && (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
                          asChild
                          title="Open on LeetCode"
                        >
                          <a
                            href={problem.leetcodeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label={`Open ${group.problemTitle} on LeetCode`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>

                  {latestAttempt.aiSummary ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {latestAttempt.aiSummary}
                    </p>
                  ) : !isExpanded && latestAttempt.shortNote.trim() ? (
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {latestAttempt.shortNote.replace(/[#>*`=-]/g, '').trim()}
                    </p>
                  ) : null}

                  {group.allTags.length > 0 && (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      {group.allTags.map((tag) => (
                        <span
                          key={tag}
                          className={cn(
                            'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px]',
                            getTagPillClass(tag),
                          )}
                        >
                          #{tag}
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {isExpanded && (
                  <ExpandedGroupedBody
                    group={group}
                    activeEntry={activeEntry}
                    theme={theme}
                    isMonaco={monacoIds[activeAttempt.id] ?? true}
                    copiedId={copiedId}
                    isEditingNotes={editingNoteId === activeAttempt.id}
                    noteDraft={noteDraft}
                    savingNoteId={savingNoteId}
                    tagDraft={tagInputById[activeAttempt.id] ?? ''}
                    onSelectSubmission={(attemptId) =>
                      setSelectedAttemptByProblem((prev) => ({
                        ...prev,
                        [group.problemId]: attemptId,
                      }))
                    }
                    onToggleMonaco={() =>
                      setMonacoIds((prev) => ({
                        ...prev,
                        [activeAttempt.id]: !(monacoIds[activeAttempt.id] ?? true),
                      }))
                    }
                    onCopyCode={handleCopyCode}
                    onStartEditNote={() => {
                      setEditingNoteId(activeAttempt.id);
                      setNoteDraft(activeAttempt.shortNote);
                    }}
                    onCancelEditNote={() => setEditingNoteId(null)}
                    onChangeNoteDraft={setNoteDraft}
                    onSaveNotes={handleSaveNotes}
                    onChangeTagDraft={(val) =>
                      setTagInputById((prev) => ({
                        ...prev,
                        [activeAttempt.id]: val,
                      }))
                    }
                    onAddTag={handleAddTag}
                    onRemoveTag={handleRemoveTag}
                    onToggleHiddenSingle={handleToggleHiddenSingle}
                    onUpdateAnnotations={onUpdateAnnotations}
                    onOpenProblem={onOpenProblem}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Screen VS Code Zen Mode — strictly scoped to THIS problem's submissions */}
      {zenGroup && zenSubIndex >= 0 && (
        <CodebookZenView
          entries={zenGroup.submissions}
          activeIndex={zenSubIndex}
          theme={theme}
          onChangeIndex={(nextIdx) => {
            const nextSub = zenGroup.submissions[nextIdx];
            if (nextSub) {
              setZenState({
                problemId: zenGroup.problemId,
                attemptId: nextSub.attempt.id,
              });
            }
          }}
          onClose={() => setZenState(null)}
          onUpdateAnnotations={onUpdateAnnotations}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onSaveNote={handleSaveNotes}
          onToggleHidden={handleToggleHiddenSingle}
          onOpenProblem={onOpenProblem}
        />
      )}
    </div>
  );
}

function SubmissionSelectorStrip({
  group,
  activeAttemptId,
  onSelectSubmission,
}: {
  group: CodebookProblemGroup;
  activeAttemptId: string;
  onSelectSubmission: (attemptId: string) => void;
}) {
  if (group.submissions.length <= 1) return null;

  return (
    <div className="flex flex-wrap items-center gap-1.5 pb-2">
      <span className="mr-1 font-mono text-[11px] text-muted-foreground">
        Submissions:
      </span>
      {group.submissions.map((sub, idx) => {
        const a = sub.attempt;
        const active = a.id === activeAttemptId;
        const lang = getLanguageOption(a.language).label;
        return (
          <button
            key={a.id}
            type="button"
            onClick={() => onSelectSubmission(a.id)}
            className={cn(
              'inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-mono text-[11px] transition-colors',
              active
                ? 'border-sky-500/45 bg-sky-500/15 text-sky-300'
                : 'border-border/70 bg-background/40 text-muted-foreground hover:text-foreground',
            )}
          >
            <span>Sub {idx + 1}</span>
            <span>•</span>
            <span>{formatDisplayDate(a.localDate)}</span>
            <span>•</span>
            <span>{lang}</span>
            {a.outcome !== 'Solved' && (
              <span className="text-amber-400">({a.outcome})</span>
            )}
          </button>
        );
      })}
    </div>
  );
}

interface ExpandedGroupedBodyProps {
  group: CodebookProblemGroup;
  activeEntry: CodebookEntry;
  theme: ThemeMode;
  isMonaco: boolean;
  copiedId: string | null;
  isEditingNotes: boolean;
  noteDraft: string;
  savingNoteId: string | null;
  tagDraft: string;
  onSelectSubmission: (attemptId: string) => void;
  onToggleMonaco: () => void;
  onCopyCode: (id: string, code: string) => Promise<void>;
  onStartEditNote: () => void;
  onCancelEditNote: () => void;
  onChangeNoteDraft: (next: string) => void;
  onSaveNotes: (id: string, text: string) => Promise<void>;
  onChangeTagDraft: (val: string) => void;
  onAddTag: (attempt: ProblemAttempt, raw: string) => Promise<void>;
  onRemoveTag: (attempt: ProblemAttempt, tag: string) => Promise<void>;
  onToggleHiddenSingle: (attempt: ProblemAttempt, hidden: boolean) => Promise<void>;
  onUpdateAnnotations: CodebookPageProps['onUpdateAnnotations'];
  onOpenProblem: CodebookPageProps['onOpenProblem'];
}

function ExpandedGroupedBody({
  group,
  activeEntry,
  theme,
  isMonaco,
  copiedId,
  isEditingNotes,
  noteDraft,
  savingNoteId,
  tagDraft,
  onSelectSubmission,
  onToggleMonaco,
  onCopyCode,
  onStartEditNote,
  onCancelEditNote,
  onChangeNoteDraft,
  onSaveNotes,
  onChangeTagDraft,
  onAddTag,
  onRemoveTag,
  onToggleHiddenSingle,
  onUpdateAnnotations,
  onOpenProblem,
}: ExpandedGroupedBodyProps) {
  const { attempt, meta } = activeEntry;
  const problem = meta?.summary.problem;
  const langOpt = getLanguageOption(attempt.language);
  const codeLines = (attempt.solutionCode ?? '').split('\n');

  return (
    <div className="space-y-4 border-t border-border/60 px-5 py-6 sm:px-6">
      <SubmissionSelectorStrip
        group={group}
        activeAttemptId={attempt.id}
        onSelectSubmission={onSelectSubmission}
      />

      {/* Active submission tags + Hide single attempt */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(attempt.customTags ?? []).map((tag) => (
            <span
              key={tag}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-[11px]',
                getTagPillClass(tag),
              )}
            >
              #{tag}
              <button
                type="button"
                onClick={() => void onRemoveTag(attempt, tag)}
                aria-label={`Remove tag ${tag}`}
                className="rounded-full p-0.5 hover:bg-black/20"
              >
                <X className="h-2.5 w-2.5" />
              </button>
            </span>
          ))}

          <form
            onSubmit={(e) => {
              e.preventDefault();
              void onAddTag(attempt, tagDraft);
            }}
            className="inline-flex items-center gap-1"
          >
            <span className="inline-flex items-center text-muted-foreground">
              <Hash className="h-3 w-3" />
            </span>
            <Input
              value={tagDraft}
              onChange={(e) => onChangeTagDraft(e.target.value)}
              placeholder="add tag"
              className="h-6 w-24 border-transparent bg-muted/35 px-2 font-mono text-[11px] focus:border-border"
            />
            {tagDraft.trim() && (
              <Button
                type="submit"
                size="sm"
                variant="ghost"
                className="h-6 w-6 p-0"
                aria-label="Add tag"
              >
                <Plus className="h-3 w-3" />
              </Button>
            )}
          </form>
        </div>

        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-7 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
          onClick={() =>
            void onToggleHiddenSingle(attempt, !attempt.hiddenInCodebook)
          }
        >
          {attempt.hiddenInCodebook ? (
            <>
              <Eye className="h-3.5 w-3.5 text-amber-400" />
              Unhide Attempt
            </>
          ) : (
            <>
              <EyeOff className="h-3.5 w-3.5" />
              Hide This Attempt
            </>
          )}
        </Button>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        {/* Code Column (Monaco Default) */}
        <div className="flex flex-col gap-3 lg:col-span-6">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono font-medium text-muted-foreground">
              {langOpt.label} • {codeLines.length} lines • {formatDisplayDate(attempt.localDate)}
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={onToggleMonaco}
              >
                {isMonaco ? 'Plain View' : 'Monaco View'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-[11px]"
                onClick={() => void onCopyCode(attempt.id, attempt.solutionCode!)}
              >
                {copiedId === attempt.id ? (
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
          </div>

          {isMonaco ? (
            <CodeEditor
              value={attempt.solutionCode ?? ''}
              language={attempt.language ?? 'javascript'}
              theme={theme}
              readOnly
              height="360px"
            />
          ) : (
            <div className="max-h-[380px] overflow-auto rounded-lg border border-border/60 bg-background/85 p-4 font-mono text-xs leading-relaxed">
              {codeLines.map((lineText, idx) => (
                <div key={idx} className="flex gap-3">
                  <span className="w-6 shrink-0 select-none text-right text-muted-foreground/45">
                    {idx + 1}
                  </span>
                  <span className="whitespace-pre text-foreground">
                    {lineText || ' '}
                  </span>
                </div>
              ))}
            </div>
          )}

          {attempt.referenceLinks && attempt.referenceLinks.length > 0 && (
            <ReferenceLinkList links={attempt.referenceLinks} />
          )}
        </div>

        {/* Right Column: Large Revision Notes + AI Coach Chat */}
        <div className="flex flex-col gap-5 lg:col-span-6">
          <div className="space-y-2.5 rounded-xl border border-amber-500/25 bg-amber-500/5 p-4">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <NotebookPen className="h-3.5 w-3.5" />
                My Revision Notes
              </span>
              {!isEditingNotes && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={onStartEditNote}
                >
                  <Edit3 className="h-3 w-3" />
                  {attempt.shortNote ? 'Edit Notes' : 'Write Notes'}
                </Button>
              )}
            </div>

            {isEditingNotes ? (
              <div className="space-y-3">
                <RichTextNoteEditor
                  value={noteDraft}
                  onChange={onChangeNoteDraft}
                  rows={10}
                  minHeightClass="min-h-[250px]"
                />
                <div className="flex items-center justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onCancelEditNote}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingNoteId === attempt.id}
                    onClick={() => void onSaveNotes(attempt.id, noteDraft)}
                  >
                    {savingNoteId === attempt.id ? 'Saving...' : 'Save Notes'}
                  </Button>
                </div>
              </div>
            ) : attempt.shortNote.trim() ? (
              <div className="rounded-lg bg-background/40 p-3.5">
                <FormattedNotes content={attempt.shortNote} />
              </div>
            ) : (
              <p className="text-xs text-muted-foreground">
                Click <strong className="text-foreground">Write Notes</strong> for a full-size editor with highlights, callouts, and code blocks.
              </p>
            )}
          </div>

          <CodeAiChatPanel
            attempt={attempt}
            problemTitle={group.problemTitle}
            difficulty={problem?.difficulty}
            onUpdateAnnotations={onUpdateAnnotations}
          />

          {problem && (
            <div>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                onClick={() => onOpenProblem(meta!.summary, false, attempt.id)}
              >
                Open in Problem Workspace →
              </Button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

interface SingleProblemFocusPanelProps {
  group: CodebookProblemGroup;
  activeEntry: CodebookEntry;
  theme: ThemeMode;
  copiedId: string | null;
  editingNoteId: string | null;
  noteDraft: string;
  savingNoteId: string | null;
  tagInputById: Record<string, string>;
  monacoIds: Record<string, boolean>;
  onBackToAll: () => void;
  onSelectSubmission: (attemptId: string) => void;
  onToggleMonaco: (attemptId: string, curMonaco: boolean) => void;
  onCopyCode: (id: string, code: string) => Promise<void>;
  onStartEditNote: (attempt: ProblemAttempt) => void;
  onCancelEditNote: () => void;
  onChangeNoteDraft: (val: string) => void;
  onSaveNotes: (id: string, text: string) => Promise<void>;
  onChangeTagDraft: (attemptId: string, val: string) => void;
  onAddTag: (attempt: ProblemAttempt, raw: string) => Promise<void>;
  onRemoveTag: (attempt: ProblemAttempt, tag: string) => Promise<void>;
  onToggleHiddenSingle: (attempt: ProblemAttempt, hidden: boolean) => Promise<void>;
  onUpdateAnnotations: CodebookPageProps['onUpdateAnnotations'];
  onOpenZen: (attemptId: string) => void;
  onOpenProblem: CodebookPageProps['onOpenProblem'];
}

function SingleProblemFocusPanel({
  group,
  activeEntry,
  theme,
  copiedId,
  editingNoteId,
  noteDraft,
  savingNoteId,
  tagInputById,
  monacoIds,
  onBackToAll,
  onSelectSubmission,
  onToggleMonaco,
  onCopyCode,
  onStartEditNote,
  onCancelEditNote,
  onChangeNoteDraft,
  onSaveNotes,
  onChangeTagDraft,
  onAddTag,
  onRemoveTag,
  onToggleHiddenSingle,
  onUpdateAnnotations,
  onOpenZen,
  onOpenProblem,
}: SingleProblemFocusPanelProps) {
  const { attempt, meta } = activeEntry;
  const problem = meta?.summary.problem;
  const langOpt = getLanguageOption(attempt.language);
  const isEditingNotes = editingNoteId === attempt.id;
  const isMonaco = monacoIds[attempt.id] ?? true;
  const tagDraft = tagInputById[attempt.id] ?? '';
  const subIndex = Math.max(
    0,
    group.submissions.findIndex((s) => s.attempt.id === attempt.id),
  );
  const codeLines = (attempt.solutionCode ?? '').split('\n');

  return (
    <div className="space-y-5 rounded-xl border border-border/80 bg-card/45 p-5 sm:p-6">
      {/* Focused Problem Header — ONLY THIS PROBLEM & ITS SUBMISSIONS */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 gap-1 px-2 text-xs text-muted-foreground hover:text-foreground"
            onClick={onBackToAll}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            All Problems
          </Button>
          <span className="text-border">|</span>
          <h2 className="text-xl font-bold tracking-tight">
            {group.problemTitle}
          </h2>
          {problem && (
            <span
              className={cn(
                'font-mono text-xs font-semibold',
                getDifficultyTextClass(problem.difficulty),
              )}
            >
              {problem.difficulty}
            </span>
          )}
          <span
            className={cn(
              'rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium',
              getLanguagePillClass(attempt.language),
            )}
          >
            {langOpt.label}
          </span>
        </div>

        {/* Horizontal Navigation strictly across THIS problem's submissions */}
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/30 p-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              disabled={subIndex <= 0}
              onClick={() => {
                const prev = group.submissions[subIndex - 1];
                if (prev) onSelectSubmission(prev.attempt.id);
              }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <span className="px-2 font-mono text-xs text-muted-foreground">
              Sub {subIndex + 1} / {group.submissions.length}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              disabled={subIndex >= group.submissions.length - 1}
              onClick={() => {
                const next = group.submissions[subIndex + 1];
                if (next) onSelectSubmission(next.attempt.id);
              }}
            >
              Next
              <ChevronRight className="h-3.5 w-3.5" />
            </Button>
          </div>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-8 gap-1 px-2.5 text-xs text-muted-foreground hover:text-foreground"
            onClick={() =>
              void onToggleHiddenSingle(attempt, !attempt.hiddenInCodebook)
            }
          >
            {attempt.hiddenInCodebook ? (
              <>
                <Eye className="h-3.5 w-3.5 text-amber-400" />
                Unhide
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                Hide
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 border-indigo-500/35 bg-indigo-500/10 text-xs text-indigo-300 hover:bg-indigo-500/20"
            onClick={() => onOpenZen(attempt.id)}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Zen Mode
          </Button>
        </div>
      </div>

      <SubmissionSelectorStrip
        group={group}
        activeAttemptId={attempt.id}
        onSelectSubmission={onSelectSubmission}
      />

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="flex flex-col gap-3 lg:col-span-6">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-muted-foreground">
              {langOpt.label} • {formatDisplayDate(attempt.localDate)} • C{attempt.confidence}/5
            </span>
            <div className="flex items-center gap-1">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => onToggleMonaco(attempt.id, isMonaco)}
              >
                {isMonaco ? 'Plain View' : 'Monaco View'}
              </Button>
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 px-2 text-xs"
                onClick={() => void onCopyCode(attempt.id, attempt.solutionCode!)}
              >
                {copiedId === attempt.id ? (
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
            </div>
          </div>

          {isMonaco ? (
            <CodeEditor
              value={attempt.solutionCode ?? ''}
              language={attempt.language ?? 'javascript'}
              theme={theme}
              readOnly
              height="540px"
            />
          ) : (
            <div className="max-h-[540px] overflow-auto rounded-lg border border-border/60 bg-background/85 p-4 font-mono text-xs leading-relaxed">
              {codeLines.map((lineText, idx) => (
                <div key={idx} className="flex gap-3">
                  <span className="w-6 shrink-0 select-none text-right text-muted-foreground/45">
                    {idx + 1}
                  </span>
                  <span className="whitespace-pre text-foreground">
                    {lineText || ' '}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="flex flex-col gap-5 lg:col-span-6">
          {/* Tags */}
          <div className="flex flex-wrap items-center gap-1.5">
            {(attempt.customTags ?? []).map((tag) => (
              <span
                key={tag}
                className={cn(
                  'inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 font-mono text-xs',
                  getTagPillClass(tag),
                )}
              >
                #{tag}
                <button
                  type="button"
                  onClick={() => void onRemoveTag(attempt, tag)}
                  aria-label={`Remove tag ${tag}`}
                  className="rounded-full p-0.5 hover:bg-black/20"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}

            <form
              onSubmit={(e) => {
                e.preventDefault();
                void onAddTag(attempt, tagDraft);
              }}
              className="inline-flex items-center gap-1"
            >
              <Input
                value={tagDraft}
                onChange={(e) => onChangeTagDraft(attempt.id, e.target.value)}
                placeholder="+ add tag"
                className="h-7 w-28 border-dashed bg-transparent px-2 font-mono text-xs"
              />
              {tagDraft.trim() && (
                <Button
                  type="submit"
                  size="sm"
                  variant="ghost"
                  className="h-7 w-7 p-0"
                >
                  <Plus className="h-3.5 w-3.5" />
                </Button>
              )}
            </form>
          </div>

          {/* Spacious Notes */}
          <div className="space-y-3 rounded-xl border border-amber-500/25 bg-amber-500/5 p-5">
            <div className="flex items-center justify-between gap-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-amber-400">
                <NotebookPen className="h-3.5 w-3.5" />
                My Revision Notes
              </span>
              {!isEditingNotes && (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  className="h-7 px-2.5 text-xs"
                  onClick={() => onStartEditNote(attempt)}
                >
                  <Edit3 className="h-3 w-3" />
                  {attempt.shortNote ? 'Edit Notes' : 'Write Notes'}
                </Button>
              )}
            </div>

            {isEditingNotes ? (
              <div className="space-y-3">
                <RichTextNoteEditor
                  value={noteDraft}
                  onChange={onChangeNoteDraft}
                  rows={12}
                  minHeightClass="min-h-[280px]"
                />
                <div className="flex justify-end gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={onCancelEditNote}
                  >
                    Cancel
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    disabled={savingNoteId === attempt.id}
                    onClick={() => void onSaveNotes(attempt.id, noteDraft)}
                  >
                    {savingNoteId === attempt.id ? 'Saving...' : 'Save Notes'}
                  </Button>
                </div>
              </div>
            ) : attempt.shortNote.trim() ? (
              <div className="rounded-lg bg-background/40 p-4">
                <FormattedNotes content={attempt.shortNote} />
              </div>
            ) : (
              <button
                type="button"
                onClick={() => onStartEditNote(attempt)}
                className="w-full rounded-lg border border-dashed border-amber-500/30 bg-background/30 p-5 text-left text-xs text-muted-foreground hover:border-amber-400/50 hover:text-foreground"
              >
                Click to write detailed revision notes in a spacious rich-text pad...
              </button>
            )}
          </div>

          <CodeAiChatPanel
            attempt={attempt}
            problemTitle={group.problemTitle}
            difficulty={problem?.difficulty}
            onUpdateAnnotations={onUpdateAnnotations}
          />

          {meta && (
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="w-fit px-2 text-xs text-muted-foreground hover:text-foreground"
              onClick={() => onOpenProblem(meta.summary, false, attempt.id)}
            >
              Open in Problem Workspace →
            </Button>
          )}
        </div>
      </div>
    </div>
  );
}
