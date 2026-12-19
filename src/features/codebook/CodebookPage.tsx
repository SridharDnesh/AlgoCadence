import { useEffect, useMemo, useState } from 'react';
import {
  ArrowDownUp,
  Check,
  Code2,
  Copy,
  Edit3,
  ExternalLink,
  Hash,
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
import { DifficultyBadge } from '@/components/shared/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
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
  ProblemAttempt,
  ProblemProgressSummary,
  ProgrammingLanguage,
  ThemeMode,
} from '@/types/domain';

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

const SUGGESTED_TAGS = ['clean', 'revisit', 'optimal', 'tricky', 'interview-ready'];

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
  const [selectedLang, setSelectedLang] = useState<ProgrammingLanguage | 'all'>('all');

  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');
  const [savingNoteId, setSavingNoteId] = useState<string | null>(null);

  const [tagInputById, setTagInputById] = useState<Record<string, string>>({});
  const [monacoExpandedIds, setMonacoExpandedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);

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

  // All attempts with actual code, numbered #1..#N in chronological solve order
  const codedEntries = useMemo(() => {
    const chronological = [...attempts]
      .filter((a) => Boolean(a.solutionCode?.trim()))
      .sort((a, b) => a.attemptedAt.localeCompare(b.attemptedAt));

    return chronological.map((attempt, index) => ({
      attempt,
      solveNumber: index + 1,
      meta: metaByProblemId.get(attempt.problemId) ?? null,
    }));
  }, [attempts, metaByProblemId]);

  const allTagCounts = useMemo(() => {
    const counts = new Map<string, number>();
    for (const item of codedEntries) {
      for (const tag of item.attempt.customTags ?? []) {
        counts.set(tag, (counts.get(tag) ?? 0) + 1);
      }
    }
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [codedEntries]);

  const availableLanguages = useMemo(() => {
    const langs = new Set<ProgrammingLanguage>();
    for (const item of codedEntries) {
      if (item.attempt.language) langs.add(item.attempt.language);
    }
    return LANGUAGE_OPTIONS.filter((opt) => langs.has(opt.id));
  }, [codedEntries]);

  const visibleEntries = useMemo(() => {
    const q = search.trim().toLowerCase();
    const filtered = codedEntries.filter(({ attempt, meta }) => {
      if (
        selectedTag !== 'all' &&
        !(attempt.customTags ?? []).includes(selectedTag)
      ) {
        return false;
      }
      if (
        selectedLang !== 'all' &&
        (attempt.language ?? 'javascript') !== selectedLang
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

  const handleSaveNotes = async (attemptId: string) => {
    setSavingNoteId(attemptId);
    try {
      await onUpdateAnnotations(attemptId, { shortNote: noteDraft });
      setEditingNoteId(null);
    } finally {
      setSavingNoteId(null);
    }
  };

  const handleExplainWithAi = async (
    attempt: ProblemAttempt,
    meta: { summary: ProblemProgressSummary; categoryName: string } | null,
  ) => {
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

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-2xl font-semibold tracking-tight">Codebook</h1>
            <Badge variant="outline" className="font-mono">
              {codedEntries.length} coded solution{codedEntries.length === 1 ? '' : 's'}
            </Badge>
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            Your submitted code in solve order with Gemini 3.5 Flash Lite explanations, self-tags, and rich revision notes.
          </p>
        </div>

        <div className="flex items-center gap-2">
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
        </div>
      </div>

      {/* Gemini Key Setup Banner when neither server nor local key is configured */}
      {aiStatus.checked && !aiReady && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-xs">
          <div className="flex items-center gap-2.5">
            <Sparkles className="h-4 w-4 shrink-0 text-amber-400" />
            <span className="text-foreground">
              Add your free <strong>Gemini 3.5 Flash Lite</strong> API key in Account to enable 1-click AI code explanations and short summaries.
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

      {/* Search & Tag / Language Filters */}
      {codedEntries.length > 0 && (
        <div className="space-y-3">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="relative max-w-md flex-1">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search coded solutions, tags, AI summary, or notes..."
                className="pl-9"
              />
            </div>

            {availableLanguages.length > 1 && (
              <div className="flex flex-wrap items-center gap-1.5">
                <Button
                  type="button"
                  size="sm"
                  variant={selectedLang === 'all' ? 'default' : 'outline'}
                  className="h-8 text-xs"
                  onClick={() => setSelectedLang('all')}
                >
                  All Languages
                </Button>
                {availableLanguages.map((lang) => (
                  <Button
                    key={lang.id}
                    type="button"
                    size="sm"
                    variant={selectedLang === lang.id ? 'default' : 'outline'}
                    className="h-8 text-xs"
                    onClick={() => setSelectedLang(lang.id)}
                  >
                    {lang.label}
                  </Button>
                ))}
              </div>
            )}
          </div>

          {allTagCounts.length > 0 && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="inline-flex items-center gap-1 text-xs text-muted-foreground mr-1">
                <Tag className="h-3 w-3" />
                Tags:
              </span>
              <button
                type="button"
                onClick={() => setSelectedTag('all')}
                className={cn(
                  'rounded-full border px-2.5 py-0.5 text-xs font-medium transition-colors',
                  selectedTag === 'all'
                    ? 'border-primary bg-primary/15 text-primary'
                    : 'border-border text-muted-foreground hover:text-foreground',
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
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border bg-muted/30 text-muted-foreground hover:text-foreground',
                  )}
                >
                  #{tag}
                  <span className="opacity-70">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Solutions Feed */}
      {visibleEntries.length === 0 ? (
        <EmptyState
          icon={<Code2 className="h-5 w-5 text-primary" />}
          title={
            codedEntries.length === 0
              ? 'No coded solutions saved yet'
              : 'No matching solutions'
          }
          description={
            codedEntries.length === 0
              ? 'Write or paste code inside any Problem Workspace (or sync via the LeetCode Chrome Extension) to build your personal Codebook.'
              : 'Try clearing your search, language filter, or tag filter.'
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
                Clear Filters
              </Button>
            )
          }
        />
      ) : (
        <div className="space-y-5">
          {visibleEntries.map(({ attempt, solveNumber, meta }) => {
            const problem = meta?.summary.problem;
            const langOpt = getLanguageOption(attempt.language);
            const codeLines = (attempt.solutionCode ?? '').split('\n');
            const isEditingNotes = editingNoteId === attempt.id;
            const isMonaco = Boolean(monacoExpandedIds[attempt.id]);
            const isExplaining = explainingId === attempt.id;
            const explainError = explainErrors[attempt.id];
            const tagDraft = tagInputById[attempt.id] ?? '';
            const timeLabel = new Date(attempt.attemptedAt).toLocaleTimeString(
              undefined,
              { hour: 'numeric', minute: '2-digit' },
            );

            return (
              <Card
                key={attempt.id}
                className="overflow-hidden border-border transition-colors hover:border-border/90"
              >
                {/* Card Header */}
                <div className="flex flex-col justify-between gap-3 border-b border-border bg-muted/20 px-4 py-3 sm:flex-row sm:items-center">
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-xs font-semibold text-primary">
                        #{solveNumber}
                      </span>
                      {problem ? (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenProblem(meta!.summary, false, attempt.id)
                          }
                          className="text-left text-base font-semibold tracking-tight text-foreground hover:text-primary hover:underline"
                        >
                          {problem.title}
                        </button>
                      ) : (
                        <span className="text-base font-semibold text-foreground">
                          {attempt.problemId.replace(/^prob-/, '')}
                        </span>
                      )}
                      {problem && <DifficultyBadge difficulty={problem.difficulty} />}
                      <Badge variant="outline" className="font-mono text-[11px]">
                        {langOpt.label}
                      </Badge>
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

                    <p className="font-mono text-[11px] text-muted-foreground">
                      {formatDisplayDate(attempt.localDate)} • {timeLabel}
                      {meta?.categoryName ? ` • ${meta.categoryName}` : ''}
                      {` • C${attempt.confidence}/5`}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-1.5">
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={isExplaining}
                      onClick={() => void handleExplainWithAi(attempt, meta)}
                    >
                      {isExplaining ? (
                        <>
                          <RefreshCw className="h-3.5 w-3.5 animate-spin text-primary" />
                          Explaining...
                        </>
                      ) : attempt.codeExplanation ? (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                          Regenerate AI
                        </>
                      ) : (
                        <>
                          <Sparkles className="h-3.5 w-3.5 text-primary" />
                          Explain with Gemini AI
                        </>
                      )}
                    </Button>

                    {problem && (
                      <>
                        <Button size="sm" variant="ghost" asChild>
                          <a
                            href={problem.leetcodeUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                          >
                            LeetCode <ExternalLink className="h-3 w-3" />
                          </a>
                        </Button>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          onClick={() =>
                            onOpenProblem(meta!.summary, false, attempt.id)
                          }
                        >
                          Open Workspace
                        </Button>
                      </>
                    )}
                  </div>
                </div>

                {/* Self-Tagging Bar */}
                <div className="flex flex-wrap items-center gap-2 border-b border-border/60 bg-background/40 px-4 py-2 text-xs">
                  <span className="inline-flex items-center gap-1 text-[11px] font-medium text-muted-foreground">
                    <Hash className="h-3 w-3" />
                    Tags:
                  </span>

                  {(attempt.customTags ?? []).map((tag) => (
                    <span
                      key={tag}
                      className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/10 px-2 py-0.5 font-mono text-[11px] text-primary"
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
                    <Input
                      value={tagDraft}
                      onChange={(e) =>
                        setTagInputById((prev) => ({
                          ...prev,
                          [attempt.id]: e.target.value,
                        }))
                      }
                      placeholder="+ add tag"
                      className="h-6 w-28 px-2 font-mono text-[11px]"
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

                  {/* Quick suggested tags not yet added */}
                  <div className="hidden flex-wrap items-center gap-1 sm:flex">
                    {SUGGESTED_TAGS.filter(
                      (s) => !(attempt.customTags ?? []).includes(s),
                    )
                      .slice(0, 3)
                      .map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => void handleAddTag(attempt, sug)}
                          className="rounded-full border border-dashed border-border px-2 py-0.5 font-mono text-[10px] text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                        >
                          +{sug}
                        </button>
                      ))}
                  </div>
                </div>

                {/* Main Split Content: Code (Left) + AI Explanation & Rich Notes (Right) */}
                <CardContent className="grid grid-cols-1 gap-4 p-4 lg:grid-cols-12">
                  {/* Left: Submitted Code */}
                  <div className="flex flex-col gap-2 lg:col-span-6">
                    <div className="flex items-center justify-between text-xs">
                      <span className="inline-flex items-center gap-1.5 font-mono font-medium text-muted-foreground">
                        <Code2 className="h-3.5 w-3.5 text-emerald-500" />
                        {langOpt.label} • {codeLines.length} lines
                      </span>

                      <div className="flex items-center gap-1.5">
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          className="h-7 px-2 text-[11px]"
                          onClick={() =>
                            setMonacoExpandedIds((prev) => ({
                              ...prev,
                              [attempt.id]: !prev[attempt.id],
                            }))
                          }
                        >
                          {isMonaco ? 'Compact View' : 'Monaco View'}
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
                      <div className="max-h-[340px] overflow-auto rounded-lg border border-border bg-background/90 p-3 font-mono text-xs leading-relaxed">
                        {codeLines.map((lineText, idx) => (
                          <div key={idx} className="flex gap-3">
                            <span className="w-6 shrink-0 select-none text-right text-muted-foreground/50">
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
                      <div className="pt-1">
                        <ReferenceLinkList links={attempt.referenceLinks} />
                      </div>
                    )}
                  </div>

                  {/* Right: AI Explanation + Rich Revision Notes */}
                  <div className="flex flex-col gap-3 lg:col-span-6">
                    {/* AI Summary & Explanation */}
                    <div className="rounded-lg border border-border bg-muted/20 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-primary">
                          <Sparkles className="h-3.5 w-3.5" />
                          AI Code Explanation
                        </p>
                        {attempt.aiSummary && (
                          <span className="font-mono text-[10px] text-muted-foreground">
                            gemini-3.5-flash-lite
                          </span>
                        )}
                      </div>

                      {explainError && (
                        <p className="mt-2 rounded border border-rose-500/30 bg-rose-500/10 p-2 text-xs text-rose-400">
                          {explainError}
                        </p>
                      )}

                      {attempt.aiSummary || attempt.codeExplanation ? (
                        <div className="mt-2.5 space-y-2.5">
                          {attempt.aiSummary && (
                            <p className="rounded-md border border-primary/25 bg-primary/5 px-3 py-2 text-xs font-medium leading-relaxed text-foreground">
                              {attempt.aiSummary}
                            </p>
                          )}
                          {attempt.codeExplanation && (
                            <FormattedNotes content={attempt.codeExplanation} />
                          )}
                        </div>
                      ) : (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                          <span>
                            No AI summary generated for this code yet.
                          </span>
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={isExplaining}
                            onClick={() => void handleExplainWithAi(attempt, meta)}
                          >
                            <Sparkles className="h-3.5 w-3.5 text-primary" />
                            {isExplaining ? 'Generating...' : 'Generate Explanation'}
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* User's Rich Revision Notes */}
                    <div className="flex-1 rounded-lg border border-border bg-background/60 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <p className="flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                          <NotebookPen className="h-3.5 w-3.5" />
                          My Revision Notes
                        </p>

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
                        <div className="mt-2.5 space-y-2.5">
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
                              onClick={() => void handleSaveNotes(attempt.id)}
                            >
                              {savingNoteId === attempt.id ? 'Saving...' : 'Save Notes'}
                            </Button>
                          </div>
                        </div>
                      ) : attempt.shortNote.trim() ? (
                        <div className="mt-2.5">
                          <FormattedNotes content={attempt.shortNote} />
                        </div>
                      ) : (
                        <p className="mt-2 text-xs text-muted-foreground">
                          Add formatted notes, ==key tricks==, or &gt; reminders so revising 5 days later is effortless.
                        </p>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}
