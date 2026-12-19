import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  Edit3,
  ExternalLink,
  Hash,
  Maximize2,
  NotebookPen,
  Plus,
  RefreshCw,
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
import { formatDisplayDate } from '@/domain/dates';
import type { LearningUnit } from '@/hooks/useAppState';
import {
  checkAiExplainerStatus,
  generateCodeExplanation,
} from '@/lib/aiExplain';
import { cn } from '@/lib/utils';
import type {
  Difficulty,
  ProblemAttempt,
  ProblemProgressSummary,
  ProgrammingLanguage,
  ThemeMode,
} from '@/types/domain';
import { CodebookZenView, type CodebookEntry } from './CodebookZenView';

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
    },
  ) => Promise<void>;
  onOpenProblem: (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    attemptId?: string,
  ) => void;
  onNavigate: (section: NavSection) => void;
}

function difficultyColor(d?: Difficulty): string {
  if (d === 'Easy') return 'text-emerald-500';
  if (d === 'Medium') return 'text-amber-500';
  if (d === 'Hard') return 'text-rose-500';
  return 'text-muted-foreground';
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
  const [sortOrder, setSortOrder] = useState<'chronological' | 'latest'>('chronological');
  const [search, setSearch] = useState('');
  const [selectedTag, setSelectedTag] = useState<string>('all');
  // Primary language defaults to JavaScript as requested
  const [selectedLang, setSelectedLang] = useState<ProgrammingLanguage | 'all'>('javascript');

  const [expandedIds, setExpandedIds] = useState<Record<string, boolean>>({});
  const [monacoIds, setMonacoIds] = useState<Record<string, boolean>>({});
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);
  const [tagInputById, setTagInputById] = useState<Record<string, string>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const [zenAttemptId, setZenAttemptId] = useState<string | null>(null);
  const [explainingId, setExplainingId] = useState<string | null>(null);
  const [explainErrors, setExplainErrors] = useState<Record<string, string>>({});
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

  const langCounts = useMemo(() => {
    const counts = new Map<ProgrammingLanguage, number>();
    for (const item of codedEntries) {
      const lang = item.attempt.language ?? 'javascript';
      counts.set(lang, (counts.get(lang) ?? 0) + 1);
    }
    return counts;
  }, [codedEntries]);

  const languageTabs = useMemo(() => {
    return LANGUAGE_OPTIONS.filter(
      (opt) => opt.id === 'javascript' || (langCounts.get(opt.id) ?? 0) > 0,
    );
  }, [langCounts]);

  const allTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of codedEntries) {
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
  }, [codedEntries, selectedLang]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = codedEntries.filter(({ attempt, meta }) => {
      if (
        selectedLang !== 'all' &&
        (attempt.language ?? 'javascript') !== selectedLang
      ) {
        return false;
      }
      if (
        selectedTag !== 'all' &&
        !(attempt.customTags ?? []).includes(selectedTag)
      ) {
        return false;
      }
      if (q) {
        const haystack = [
          meta?.summary.problem.title ?? '',
          meta?.categoryName ?? '',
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
  }, [codedEntries, selectedTag, selectedLang, search, sortOrder]);

  const zenIndex = useMemo(() => {
    if (!zenAttemptId) return -1;
    return visibleEntries.findIndex((item) => item.attempt.id === zenAttemptId);
  }, [visibleEntries, zenAttemptId]);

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
    await onUpdateAnnotations(attempt.id, {
      customTags: [...existing, normalized],
    });
    setTagInputById((prev) => ({ ...prev, [attempt.id]: '' }));
  };

  const handleRemoveTag = async (attempt: ProblemAttempt, tagToRemove: string) => {
    const next = (attempt.customTags ?? []).filter((t) => t !== tagToRemove);
    await onUpdateAnnotations(attempt.id, { customTags: next });
  };

  const handleSaveNotes = async (attemptId: string, noteText: string) => {
    setSavingNoteId(attemptId);
    try {
      await onUpdateAnnotations(attemptId, { shortNote: noteText });
      setEditingNoteId(null);
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleExplainWithAi = async ({ attempt, meta }: CodebookEntry) => {
    if (!attempt.solutionCode?.trim()) return;
    setExplainingId(attempt.id);
    setExplainErrors((prev) => {
      const copy = { ...prev };
      delete copy[attempt.id];
      return copy;
    });
    try {
      const res = await generateCodeExplanation({
        problemTitle:
          meta?.summary.problem.title ?? attempt.problemId.replace(/^prob-/, ''),
        difficulty: meta?.summary.problem.difficulty,
        language: attempt.language ?? 'javascript',
        solutionCode: attempt.solutionCode,
        attemptId: attempt.id,
      });
      await onUpdateAnnotations(attempt.id, {
        aiSummary: res.shortDescription,
        codeExplanation: res.explanation,
      });
    } catch (err: unknown) {
      setExplainErrors((prev) => ({
        ...prev,
        [attempt.id]:
          err instanceof Error ? err.message : 'Failed to explain code',
      }));
    } finally {
      setExplainingId(null);
    }
  };

  const aiReady = aiStatus.serverConfigured || aiStatus.hasLocalKey;
  const activeLangLabel =
    selectedLang === 'all' ? 'All Languages' : getLanguageOption(selectedLang).label;

  return (
    <div className="mx-auto max-w-5xl space-y-7">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div className="space-y-1.5">
          <div className="flex flex-wrap items-center gap-2.5">
            <h1 className="text-2xl font-semibold tracking-tight">Codebook</h1>
            <span className="rounded-full border border-border/80 bg-muted/40 px-2.5 py-0.5 font-mono text-xs text-muted-foreground">
              {visibleEntries.length} solution{visibleEntries.length === 1 ? '' : 's'}
            </span>
          </div>
          <p className="text-sm text-muted-foreground">
            Your coded solutions in solve order — open any card in Zen Mode for distraction-free revision.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            type="button"
            size="sm"
            variant="outline"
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
              onClick={() => {
                const firstId = visibleEntries[0]?.attempt.id;
                if (firstId) setZenAttemptId(firstId);
              }}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              Zen Revise
            </Button>
          )}
        </div>
      </div>

      {/* Subtle Gemini Key Setup Notice */}
      {aiStatus.checked && !aiReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/30 bg-amber-500/5 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="text-muted-foreground">
              Add your free <strong className="text-foreground">Gemini 3.5 Flash Lite</strong> API key in Account to enable 1-click AI code explanations.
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

      {/* Clean Filter Bar */}
      {codedEntries.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search problem, #tag, AI summary, or code..."
                className="pl-9"
              />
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
                        ? 'border-primary/50 bg-primary/15 text-primary'
                        : 'border-border/80 bg-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <span>{lang.label}</span>
                    <span className="font-mono text-[10px] opacity-70">{count}</span>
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
                    ? 'border-primary/50 bg-primary/15 text-primary'
                    : 'border-border/80 bg-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <span>All</span>
                <span className="font-mono text-[10px] opacity-70">
                  {codedEntries.length}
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
                    ? 'bg-primary/15 text-primary'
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
                    'inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 font-mono text-xs transition-colors',
                    selectedTag === tag
                      ? 'bg-primary/15 text-primary'
                      : 'bg-muted/40 text-muted-foreground hover:text-foreground',
                  )}
                >
                  #{tag}
                  <span className="opacity-60">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Solutions List */}
      {visibleEntries.length === 0 ? (
        <EmptyState
          icon={<Code2 className="h-5 w-5 text-primary" />}
          title={
            codedEntries.length === 0
              ? 'No coded solutions saved yet'
              : `No ${activeLangLabel} solutions match`
          }
          description={
            codedEntries.length === 0
              ? 'Write or paste code inside any Problem Workspace (or sync via the LeetCode Chrome Extension) to build your Codebook.'
              : selectedLang !== 'all' && codedEntries.length > 0
                ? `You have ${codedEntries.length} coded solution${codedEntries.length === 1 ? '' : 's'} in other languages.`
                : 'Try clearing your search or tag filter.'
          }
          action={
            codedEntries.length === 0 ? (
              <Button size="sm" onClick={() => onNavigate('roadmap')}>
                Browse Roadmap
              </Button>
            ) : (
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setSearch('');
                  setSelectedTag('all');
                  setSelectedLang('all');
                }}
              >
                Show All Solutions ({codedEntries.length})
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-4">
          {visibleEntries.map((entry) => {
            const { attempt, solveNumber, meta } = entry;
            const problem = meta?.summary.problem;
            const langOpt = getLanguageOption(attempt.language);
            const codeLines = (attempt.solutionCode ?? '').split('\n');
            const isExpanded = Boolean(expandedIds[attempt.id]);
            const isMonaco = Boolean(monacoIds[attempt.id]);
            const isEditingNotes = editingNoteId === attempt.id;
            const isExplaining = explainingId === attempt.id;
            const explainError = explainErrors[attempt.id];
            const tagDraft = tagInputById[attempt.id] ?? '';

            return (
              <article
                key={attempt.id}
                className="rounded-xl border border-border/80 bg-card/45 transition-colors hover:border-border"
              >
                {/* Breathable Card Summary Row */}
                <div className="space-y-3.5 p-5 sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                    <div className="min-w-0 space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2.5">
                        <span className="rounded-md bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                          #{solveNumber}
                        </span>

                        {problem ? (
                          <button
                            type="button"
                            onClick={() => setZenAttemptId(attempt.id)}
                            className="text-left text-base font-semibold tracking-tight text-foreground transition-colors hover:text-primary"
                          >
                            {problem.title}
                          </button>
                        ) : (
                          <span className="text-base font-semibold text-foreground">
                            {attempt.problemId.replace(/^prob-/, '')}
                          </span>
                        )}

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
                          <span className={cn('font-semibold', difficultyColor(problem.difficulty))}>
                            {problem.difficulty}
                          </span>
                        )}
                        <span>•</span>
                        <span>{langOpt.label}</span>
                        <span>•</span>
                        <span>{codeLines.length} lines</span>
                        <span>•</span>
                        <span>{formatDisplayDate(attempt.localDate)}</span>
                        {meta?.categoryName && (
                          <>
                            <span>•</span>
                            <span>{meta.categoryName}</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Minimal Primary Actions */}
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        className="h-8 gap-1.5 text-xs"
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
                            Hide
                            <ChevronUp className="h-3.5 w-3.5" />
                          </>
                        ) : (
                          <>
                            Inspect
                            <ChevronDown className="h-3.5 w-3.5" />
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

                  {/* Clean AI Summary or Short Note Glance */}
                  {attempt.aiSummary ? (
                    <p className="text-sm leading-relaxed text-muted-foreground">
                      {attempt.aiSummary}
                    </p>
                  ) : !isExpanded && attempt.shortNote.trim() ? (
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {attempt.shortNote.replace(/[#>*`=-]/g, '').trim()}
                    </p>
                  ) : null}

                  {/* Minimal Tag Row */}
                  <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                    {(attempt.customTags ?? []).map((tag) => (
                      <span
                        key={tag}
                        className="inline-flex items-center gap-1 rounded-full bg-primary/10 px-2.5 py-0.5 font-mono text-[11px] text-primary"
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

                {/* Expanded Inline Detail (Clean Generous Spacing) */}
                {isExpanded && (
                  <div className="grid grid-cols-1 gap-6 border-t border-border/60 px-5 py-6 sm:px-6 lg:grid-cols-12 lg:gap-8">
                    {/* Code Column */}
                    <div className="flex flex-col gap-3 lg:col-span-6">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono font-medium text-muted-foreground">
                          {langOpt.label} Solution
                        </span>
                        <div className="flex items-center gap-1">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px]"
                            onClick={() =>
                              setMonacoIds((prev) => ({
                                ...prev,
                                [attempt.id]: !prev[attempt.id],
                              }))
                            }
                          >
                            {isMonaco ? 'Plain View' : 'Monaco View'}
                          </Button>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-[11px]"
                            onClick={() =>
                              void handleCopyCode(attempt.id, attempt.solutionCode!)
                            }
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
                          height="300px"
                        />
                      ) : (
                        <div className="max-h-[340px] overflow-auto rounded-lg bg-background/80 p-4 font-mono text-xs leading-relaxed">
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

                    {/* AI & Rich Revision Notes Column */}
                    <div className="flex flex-col gap-6 lg:col-span-6">
                      {/* AI Breakdown */}
                      <div className="space-y-2.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                            <Sparkles className="h-3.5 w-3.5" />
                            AI Walkthrough
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-primary"
                            disabled={isExplaining}
                            onClick={() => void handleExplainWithAi(entry)}
                          >
                            {isExplaining ? (
                              <>
                                <RefreshCw className="h-3 w-3 animate-spin" />
                                Generating...
                              </>
                            ) : attempt.codeExplanation ? (
                              'Regenerate'
                            ) : (
                              'Explain with Gemini'
                            )}
                          </Button>
                        </div>

                        {explainError && (
                          <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-400">
                            {explainError}
                          </p>
                        )}

                        {attempt.codeExplanation ? (
                          <FormattedNotes content={attempt.codeExplanation} />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Generate an AI walkthrough &amp; complexity note tailored to your exact code.
                          </p>
                        )}
                      </div>

                      {/* Rich Revision Notes */}
                      <div className="space-y-2.5 border-t border-border/60 pt-5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                            <NotebookPen className="h-3.5 w-3.5" />
                            My Revision Notes
                          </span>
                          {!isEditingNotes && (
                            <Button
                              type="button"
                              size="sm"
                              variant="ghost"
                              className="h-7 px-2 text-xs"
                              onClick={() => {
                                setEditingNoteId(attempt.id);
                                setNoteDraft(attempt.shortNote);
                              }}
                            >
                              <Edit3 className="h-3 w-3" />
                              {attempt.shortNote ? 'Edit' : 'Add Notes'}
                            </Button>
                          )}
                        </div>

                        {isEditingNotes ? (
                          <div className="space-y-2.5">
                            <RichTextNoteEditor
                              value={noteDraft}
                              onChange={setNoteDraft}
                              rows={5}
                            />
                            <div className="flex items-center justify-end gap-2">
                              <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setEditingNoteId(null)}
                              >
                                Cancel
                              </Button>
                              <Button
                                type="button"
                                size="sm"
                                disabled={savingNoteId === attempt.id}
                                onClick={() => void handleSaveNotes(attempt.id, noteDraft)}
                              >
                                {savingNoteId === attempt.id ? 'Saving...' : 'Save Notes'}
                              </Button>
                            </div>
                          </div>
                        ) : attempt.shortNote.trim() ? (
                          <FormattedNotes content={attempt.shortNote} />
                        ) : (
                          <p className="text-xs text-muted-foreground">
                            Add formatted notes, ==highlights==, or &gt; callouts to revise quickly days later.
                          </p>
                        )}
                      </div>

                      {problem && (
                        <div className="border-t border-border/60 pt-3">
                          <Button
                            type="button"
                            size="sm"
                            variant="ghost"
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                            onClick={() =>
                              onOpenProblem(meta!.summary, false, attempt.id)
                            }
                          >
                            Open in Problem Workspace →
                          </Button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* VS Code-style Full-Screen Zen Revision Mode */}
      {zenIndex >= 0 && (
        <CodebookZenView
          entries={visibleEntries}
          activeIndex={zenIndex}
          theme={theme}
          explainingId={explainingId}
          explainError={explainErrors[visibleEntries[zenIndex]?.attempt.id ?? '']}
          onChangeIndex={(nextIdx) => {
            const next = visibleEntries[nextIdx];
            if (next) setZenAttemptId(next.attempt.id);
          }}
          onClose={() => setZenAttemptId(null)}
          onExplainWithAi={handleExplainWithAi}
          onAddTag={handleAddTag}
          onRemoveTag={handleRemoveTag}
          onSaveNote={handleSaveNotes}
          onOpenProblem={onOpenProblem}
        />
      )}
    </div>
  );
}
