import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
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

export function CodebookPage({
  attempts,
  units,
  summaryBySlug,
  theme,
  onUpdateAnnotations,
  onOpenProblem,
  onNavigate,
}: CodebookPageProps) {
  // Default newest-first and JavaScript filter
  const [sortOrder, setSortOrder] = useState<'chronological' | 'latest'>('latest');
  const [viewMode, setViewMode] = useState<CodebookViewMode>('cards');
  const [search, setSearch] = useState('');
  const [selectedDate, setSelectedDate] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  const [selectedLang, setSelectedLang] = useState<ProgrammingLanguage | 'all'>('javascript');
  const [showHidden, setShowHidden] = useState(false);

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [monacoIds, setMonacoIds] = useState<Record<string, boolean>>({});
  const [singleFocusId, setSingleFocusId] = useState<string | null>(null);

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [tagInputById, setTagInputById] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const [zenAttemptId, setZenAttemptId] = useState<string | null>(null);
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

  // All attempts with code, numbered #1..#N in chronological solve order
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

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = visibleByHiddenState.filter(({ attempt, meta }) => {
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

    return sortOrder === 'latest' ? [...filtered].reverse() : filtered;
  }, [
    visibleByHiddenState,
    selectedTag,
    selectedLang,
    selectedDate,
    search,
    sortOrder,
  ]);

  const zenIndex = useMemo(() => {
    if (!zenAttemptId) return -1;
    return visibleEntries.findIndex((item) => item.attempt.id === zenAttemptId);
  }, [visibleEntries, zenAttemptId]);

  const singleIndex = useMemo(() => {
    if (visibleEntries.length === 0) return -1;
    if (!singleFocusId) return 0;
    const found = visibleEntries.findIndex((e) => e.attempt.id === singleFocusId);
    return found >= 0 ? found : 0;
  }, [visibleEntries, singleFocusId]);

  const singleEntry = singleIndex >= 0 ? visibleEntries[singleIndex] : undefined;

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

  const handleToggleHidden = async (attempt: ProblemAttempt, hidden: boolean) => {
    setActionError(null);
    try {
      await onUpdateAnnotations(attempt.id, { hiddenInCodebook: hidden });
      if (zenAttemptId === attempt.id && hidden) {
        const remaining = visibleEntries.filter((item) => item.attempt.id !== attempt.id);
        setZenAttemptId(remaining[0]?.attempt.id ?? null);
      }
      if (singleFocusId === attempt.id && hidden) {
        const remaining = visibleEntries.filter((item) => item.attempt.id !== attempt.id);
        setSingleFocusId(remaining[0]?.attempt.id ?? null);
      }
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
              {visibleEntries.length} solution{visibleEntries.length === 1 ? '' : 's'}
            </span>
            {showHidden && (
              <span className="rounded-full border border-amber-500/30 bg-amber-500/10 px-2.5 py-0.5 font-mono text-xs font-medium text-amber-400">
                Viewing Hidden
              </span>
            )}
          </div>
          <p className="text-sm text-muted-foreground">
            Browse in List, Cards, or Single Focus — or open Zen Mode for full-screen revision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* 3-Way View Switcher */}
          <div className="inline-flex items-center rounded-lg border border-border bg-muted/30 p-0.5">
            {(
              [
                { id: 'cards', label: 'Cards', icon: LayoutGrid },
                { id: 'list', label: 'List', icon: LayoutList },
                { id: 'single', label: 'Single Focus', icon: BookOpen },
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

          {visibleEntries.length > 0 && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 border-indigo-500/40 bg-indigo-500/15 text-xs text-indigo-300 hover:bg-indigo-500/25"
              onClick={() => {
                const targetId =
                  viewMode === 'single' && singleEntry
                    ? singleEntry.attempt.id
                    : visibleEntries[0]?.attempt.id;
                if (targetId) setZenAttemptId(targetId);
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
                  placeholder="Search problem, #tag, date (Dec 19), summary, or code..."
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
      {visibleEntries.length === 0 ? (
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
      ) : viewMode === 'single' && singleEntry ? (
        /* SINGLE FOCUS VIEW (Horizontal Nav Inside Page) */
        <SingleFocusPanel
          entry={singleEntry}
          activeIndex={singleIndex}
          totalCount={visibleEntries.length}
          theme={theme}
          copiedId={copiedId}
          editingNoteId={editingNoteId}
          noteDraft={noteDraft}
          savingNoteId={savingNoteId}
          tagDraft={tagInputById[singleEntry.attempt.id] ?? ''}
          onChangeIndex={(nextIdx) => {
            const target = visibleEntries[nextIdx];
            if (target) setSingleFocusId(target.attempt.id);
          }}
          onCopyCode={handleCopyCode}
          onStartEditNote={(a) => {
            setEditingNoteId(a.id);
            setNoteDraft(a.shortNote);
          }}
          onCancelEditNote={() => setEditingNoteId(null)}
          onChangeNoteDraft={setNoteDraft}
          onSaveNotes={handleSaveNotes}
          onChangeTagDraft={(val) =>
            setTagInputById((prev) => ({
              ...prev,
              [singleEntry.attempt.id]: val,
            }))
          }
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onToggleHidden={handleToggleHidden}
          onUpdateAnnotations={onUpdateAnnotations}
          onOpenZen={() => setZenAttemptId(singleEntry.attempt.id)}
          onOpenProblem={onOpenProblem}
        />
      ) : viewMode === 'list' ? (
        /* COMPACT LIST VIEW */
        <div className="overflow-hidden rounded-xl border border-border/80 bg-card/45 divide-y divide-border/60">
          {visibleEntries.map((entry) => {
            const { attempt, solveNumber, meta } = entry;
            const problem = meta?.summary.problem;
            const problemTitle = problem
              ? formatProblemTitle(problem.slug, problem.title)
              : formatProblemTitle(
                  attempt.problemId.replace(/^prob-/, ''),
                  attempt.problemId.replace(/^prob-/, ''),
                );
            const langOpt = getLanguageOption(attempt.language);
            const isExpanded = Boolean(expandedIds[attempt.id]);
            const isMonaco = monacoIds[attempt.id] ?? true;

            return (
              <div key={attempt.id} className="transition-colors hover:bg-muted/15">
                <div className="flex flex-col justify-between gap-3 px-4 py-3.5 sm:flex-row sm:items-center">
                  <div className="flex min-w-0 flex-wrap items-center gap-2.5">
                    <span className="shrink-0 rounded border border-sky-500/30 bg-sky-500/12 px-1.5 py-0.5 font-mono text-[11px] font-semibold text-sky-400">
                      #{solveNumber}
                    </span>

                    <button
                      type="button"
                      onClick={() => {
                        setSingleFocusId(attempt.id);
                        setViewMode('single');
                      }}
                      className="truncate text-left text-base font-semibold text-foreground hover:text-indigo-300"
                    >
                      {problemTitle}
                    </button>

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

                    <span
                      className={cn(
                        'rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                        getLanguagePillClass(attempt.language),
                      )}
                    >
                      {langOpt.label}
                    </span>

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

                    <span className="font-mono text-[11px] text-muted-foreground">
                      {formatDisplayDate(attempt.localDate)}
                    </span>

                    {(attempt.customTags ?? []).map((tag) => (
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
                      onClick={() => setZenAttemptId(attempt.id)}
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
                        setExpandedIds((prev) => ({
                          ...prev,
                          [attempt.id]: !prev[attempt.id],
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
                        attempt.hiddenInCodebook
                          ? 'text-amber-400'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                      onClick={() =>
                        void handleToggleHidden(attempt, !attempt.hiddenInCodebook)
                      }
                    >
                      {attempt.hiddenInCodebook ? (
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
                  <ExpandedSubmissionBody
                    entry={entry}
                    theme={theme}
                    isMonaco={isMonaco}
                    copiedId={copiedId}
                    isEditingNotes={editingNoteId === attempt.id}
                    noteDraft={noteDraft}
                    savingNoteId={savingNoteId}
                    onToggleMonaco={() =>
                      setMonacoIds((prev) => ({
                        ...prev,
                        [attempt.id]: !isMonaco,
                      }))
                    }
                    onCopyCode={handleCopyCode}
                    onStartEditNote={() => {
                      setEditingNoteId(attempt.id);
                      setNoteDraft(attempt.shortNote);
                    }}
                    onCancelEditNote={() => setEditingNoteId(null)}
                    onChangeNoteDraft={setNoteDraft}
                    onSaveNotes={handleSaveNotes}
                    onUpdateAnnotations={onUpdateAnnotations}
                    onOpenProblem={onOpenProblem}
                  />
                )}
              </div>
            );
          })}
        </div>
      ) : (
        /* BREATHABLE CARDS VIEW */
        <div className="space-y-4">
          {visibleEntries.map((entry) => {
            const { attempt, solveNumber, meta } = entry;
            const problem = meta?.summary.problem;
            const problemTitle = problem
              ? formatProblemTitle(problem.slug, problem.title)
              : formatProblemTitle(
                  attempt.problemId.replace(/^prob-/, ''),
                  attempt.problemId.replace(/^prob-/, ''),
                );
            const langOpt = getLanguageOption(attempt.language);
            const codeLines = (attempt.solutionCode ?? '').split('\n');
            const isExpanded = Boolean(expandedIds[attempt.id]);
            const isMonaco = monacoIds[attempt.id] ?? true;
            const tagDraft = tagInputById[attempt.id] ?? '';

            return (
              <article
                key={attempt.id}
                className="rounded-xl border border-border/80 bg-card/45 transition-colors hover:border-border"
              >
                <div className="space-y-3.5 p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-md border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 font-mono text-xs font-semibold text-sky-400">
                          #{solveNumber}
                        </span>

                        <button
                          type="button"
                          onClick={() => {
                            setSingleFocusId(attempt.id);
                            setViewMode('single');
                          }}
                          className="text-left text-lg font-semibold tracking-tight text-foreground transition-colors hover:text-indigo-300"
                        >
                          {problemTitle}
                        </button>

                        <span
                          className={cn(
                            'rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium',
                            getLanguagePillClass(attempt.language),
                          )}
                        >
                          {langOpt.label}
                        </span>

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
                        <span>{codeLines.length} lines</span>
                        <span>•</span>
                        <span>{formatDisplayDate(attempt.localDate)}</span>
                        {meta?.categoryName && (
                          <>
                            <span>•</span>
                            <span className="text-violet-400">{meta.categoryName}</span>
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
                        onClick={() => setZenAttemptId(attempt.id)}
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
                          setExpandedIds((prev) => ({
                            ...prev,
                            [attempt.id]: !prev[attempt.id],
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
                          attempt.hiddenInCodebook
                            ? 'text-amber-400 hover:text-amber-300'
                            : 'text-muted-foreground hover:text-foreground',
                        )}
                        onClick={() =>
                          void handleToggleHidden(attempt, !attempt.hiddenInCodebook)
                        }
                      >
                        {attempt.hiddenInCodebook ? (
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
                            aria-label={`Open ${problem.title} on LeetCode`}
                          >
                            <ExternalLink className="h-3.5 w-3.5" />
                          </a>
                        </Button>
                      )}
                    </div>
                  </div>

                  {attempt.aiSummary ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {attempt.aiSummary}
                    </p>
                  ) : !isExpanded && attempt.shortNote.trim() ? (
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {attempt.shortNote.replace(/[#>*`=-]/g, '').trim()}
                    </p>
                  ) : null}

                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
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
                          onClick={() => void handleRemoveTag(attempt, tag)}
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
                        void handleAddTag(attempt, tagDraft);
                      }}
                      className="inline-flex items-center gap-1"
                    >
                      <span className="inline-flex items-center text-muted-foreground">
                        <Hash className="h-3 w-3" />
                      </span>
                      <Input
                        value={tagDraft}
                        onChange={(e) =>
                          setTagInputById((prev) => ({
                            ...prev,
                            [attempt.id]: e.target.value,
                          }))
                        }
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
                </div>

                {isExpanded && (
                  <ExpandedSubmissionBody
                    entry={entry}
                    theme={theme}
                    isMonaco={isMonaco}
                    copiedId={copiedId}
                    isEditingNotes={editingNoteId === attempt.id}
                    noteDraft={noteDraft}
                    savingNoteId={savingNoteId}
                    onToggleMonaco={() =>
                      setMonacoIds((prev) => ({
                        ...prev,
                        [attempt.id]: !isMonaco,
                      }))
                    }
                    onCopyCode={handleCopyCode}
                    onStartEditNote={() => {
                      setEditingNoteId(attempt.id);
                      setNoteDraft(attempt.shortNote);
                    }}
                    onCancelEditNote={() => setEditingNoteId(null)}
                    onChangeNoteDraft={setNoteDraft}
                    onSaveNotes={handleSaveNotes}
                    onUpdateAnnotations={onUpdateAnnotations}
                    onOpenProblem={onOpenProblem}
                  />
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* Full-Screen VS Code Zen Mode */}
      {zenIndex >= 0 && (
        <CodebookZenView
          entries={visibleEntries}
          activeIndex={zenIndex}
          theme={theme}
          onChangeIndex={(nextIdx) => {
            const next = visibleEntries[nextIdx];
            if (next) setZenAttemptId(next.attempt.id);
          }}
          onClose={() => setZenAttemptId(null)}
          onUpdateAnnotations={onUpdateAnnotations}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onSaveNote={handleSaveNotes}
          onToggleHidden={handleToggleHidden}
          onOpenProblem={onOpenProblem}
        />
      )}
    </div>
  );
}

interface ExpandedSubmissionBodyProps {
  entry: CodebookEntry;
  theme: ThemeMode;
  isMonaco: boolean;
  copiedId: string | null;
  isEditingNotes: boolean;
  noteDraft: string;
  savingNoteId: string | null;
  onToggleMonaco: () => void;
  onCopyCode: (id: string, code: string) => Promise<void>;
  onStartEditNote: () => void;
  onCancelEditNote: () => void;
  onChangeNoteDraft: (next: string) => void;
  onSaveNotes: (id: string, text: string) => Promise<void>;
  onUpdateAnnotations: CodebookPageProps['onUpdateAnnotations'];
  onOpenProblem: CodebookPageProps['onOpenProblem'];
}

function ExpandedSubmissionBody({
  entry,
  theme,
  isMonaco,
  copiedId,
  isEditingNotes,
  noteDraft,
  savingNoteId,
  onToggleMonaco,
  onCopyCode,
  onStartEditNote,
  onCancelEditNote,
  onChangeNoteDraft,
  onSaveNotes,
  onUpdateAnnotations,
  onOpenProblem,
}: ExpandedSubmissionBodyProps) {
  const { attempt, meta } = entry;
  const problem = meta?.summary.problem;
  const problemTitle = problem?.title ?? attempt.problemId.replace(/^prob-/, '');
  const langOpt = getLanguageOption(attempt.language);
  const codeLines = (attempt.solutionCode ?? '').split('\n');

  return (
    <div className="grid grid-cols-1 gap-6 border-t border-border/60 px-5 py-6 sm:px-6 lg:grid-cols-12 lg:gap-8">
      {/* Code Column (Monaco Default) */}
      <div className="flex flex-col gap-3 lg:col-span-6">
        <div className="flex items-center justify-between text-xs">
          <span className="font-mono font-medium text-muted-foreground">
            {langOpt.label} Solution ({codeLines.length} lines)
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
          problemTitle={problemTitle}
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
  );
}

interface SingleFocusPanelProps {
  entry: CodebookEntry;
  activeIndex: number;
  totalCount: number;
  theme: ThemeMode;
  copiedId: string | null;
  editingNoteId: string | null;
  noteDraft: string;
  savingNoteId: string | null;
  tagDraft: string;
  onChangeIndex: (next: number) => void;
  onCopyCode: (id: string, code: string) => Promise<void>;
  onStartEditNote: (attempt: ProblemAttempt) => void;
  onCancelEditNote: () => void;
  onChangeNoteDraft: (val: string) => void;
  onSaveNotes: (id: string, text: string) => Promise<void>;
  onChangeTagDraft: (val: string) => void;
  onAddTag: (attempt: ProblemAttempt, raw: string) => Promise<void>;
  onRemoveTag: (attempt: ProblemAttempt, tag: string) => Promise<void>;
  onToggleHidden: (attempt: ProblemAttempt, hidden: boolean) => Promise<void>;
  onUpdateAnnotations: CodebookPageProps['onUpdateAnnotations'];
  onOpenZen: () => void;
  onOpenProblem: CodebookPageProps['onOpenProblem'];
}

function SingleFocusPanel({
  entry,
  activeIndex,
  totalCount,
  theme,
  copiedId,
  editingNoteId,
  noteDraft,
  savingNoteId,
  tagDraft,
  onChangeIndex,
  onCopyCode,
  onStartEditNote,
  onCancelEditNote,
  onChangeNoteDraft,
  onSaveNotes,
  onChangeTagDraft,
  onAddTag,
  onRemoveTag,
  onToggleHidden,
  onUpdateAnnotations,
  onOpenZen,
  onOpenProblem,
}: SingleFocusPanelProps) {
  const { attempt, solveNumber, meta } = entry;
  const problem = meta?.summary.problem;
  const problemTitle = problem
    ? formatProblemTitle(problem.slug, problem.title)
    : formatProblemTitle(
        attempt.problemId.replace(/^prob-/, ''),
        attempt.problemId.replace(/^prob-/, ''),
      );
  const langOpt = getLanguageOption(attempt.language);
  const isEditingNotes = editingNoteId === attempt.id;

  return (
    <div className="space-y-5 rounded-xl border border-border/80 bg-card/45 p-5 sm:p-6">
      {/* Single-Page Horizontal Navigation Header */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-border/60 pb-4">
        <div className="flex min-w-0 flex-wrap items-center gap-2.5">
          <span className="rounded-md border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 font-mono text-xs font-semibold text-sky-400">
            #{solveNumber}
          </span>
          <h2 className="text-xl font-bold tracking-tight">{problemTitle}</h2>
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
          <span className="font-mono text-xs text-muted-foreground">
            {formatDisplayDate(attempt.localDate)}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg border border-border bg-muted/30 p-0.5">
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              disabled={activeIndex <= 0}
              onClick={() => onChangeIndex(activeIndex - 1)}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              Prev
            </Button>
            <span className="px-2 font-mono text-xs text-muted-foreground">
              {activeIndex + 1} / {totalCount}
            </span>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              className="h-7 px-2 text-xs"
              disabled={activeIndex >= totalCount - 1}
              onClick={() => onChangeIndex(activeIndex + 1)}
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
              void onToggleHidden(attempt, !attempt.hiddenInCodebook)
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
            onClick={onOpenZen}
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Zen Mode
          </Button>
        </div>
      </div>

      {/* Main Split Workspace */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:gap-8">
        <div className="flex flex-col gap-3 lg:col-span-6">
          <div className="flex items-center justify-between text-xs">
            <span className="font-mono text-muted-foreground">
              {langOpt.label} • Confidence {attempt.confidence}/5
            </span>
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
          <CodeEditor
            value={attempt.solutionCode ?? ''}
            language={attempt.language ?? 'javascript'}
            theme={theme}
            readOnly
            height="540px"
          />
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
                onChange={(e) => onChangeTagDraft(e.target.value)}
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
            problemTitle={problemTitle}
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
