import { useEffect, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Code2,
  Columns2,
  Copy,
  Edit3,
  ExternalLink,
  Eye,
  EyeOff,
  FileText,
  Hash,
  Minimize2,
  NotebookPen,
  Plus,
  RefreshCw,
  Sparkles,
  X,
} from 'lucide-react';
import { CodeEditor } from '@/components/code/CodeEditor';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { ReferenceLinkList } from '@/components/shared/ReferenceLinkList';
import { RichTextNoteEditor } from '@/components/shared/RichTextNoteEditor';
import { DifficultyBadge } from '@/components/shared/StatusBadges';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { getLanguageOption } from '@/data/languageOptions';
import { formatDisplayDate } from '@/domain/dates';
import type { ProblemAttempt, ProblemProgressSummary, ThemeMode } from '@/types/domain';
import { cn } from '@/lib/utils';
import { getLanguagePillClass, getTagPillClass } from './codebookTheme';

export interface CodebookEntry {
  attempt: ProblemAttempt;
  solveNumber: number;
  meta: { summary: ProblemProgressSummary; categoryName: string } | null;
}

interface CodebookZenViewProps {
  entries: CodebookEntry[];
  activeIndex: number;
  theme: ThemeMode;
  explainingId: string | null;
  explainError?: string;
  onChangeIndex: (nextIndex: number) => void;
  onClose: () => void;
  onExplainWithAi: (entry: CodebookEntry) => Promise<void>;
  onAddTag: (attempt: ProblemAttempt, rawTag: string) => Promise<void>;
  onRemoveTag: (attempt: ProblemAttempt, tag: string) => Promise<void>;
  onSaveNote: (attemptId: string, note: string) => Promise<void>;
  onToggleHidden: (attempt: ProblemAttempt, hidden: boolean) => Promise<void>;
  onOpenProblem: (
    summary: ProblemProgressSummary,
    isRevision: boolean,
    attemptId?: string,
  ) => void;
}

type ZenLayout = 'split' | 'code' | 'notes';

/**
 * Full-screen distraction-free VS Code-style Zen Mode for revising saved
 * solutions, rich notes, custom tags, and AI explanations.
 */
export function CodebookZenView({
  entries,
  activeIndex,
  theme,
  explainingId,
  explainError,
  onChangeIndex,
  onClose,
  onExplainWithAi,
  onAddTag,
  onRemoveTag,
  onSaveNote,
  onToggleHidden,
  onOpenProblem,
}: CodebookZenViewProps) {
  const entry = entries[activeIndex];
  const [layout, setLayout] = useState<ZenLayout>('split');
  const [hideCode, setHideCode] = useState(false);
  const [copied, setCopied] = useState(false);
  const [tagInput, setTagInput] = useState('');
  const [editingNote, setEditingNote] = useState(false);
  const [noteDraft, setNoteDraft] = useState(entry?.attempt.shortNote ?? '');
  const [savingNote, setSavingNote] = useState(false);

  const attemptId = entry?.attempt.id;
  const attemptNote = entry?.attempt.shortNote ?? '';

  useEffect(() => {
    setEditingNote(false);
    setNoteDraft(attemptNote);
    setTagInput('');
  }, [attemptId, attemptNote]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const tagName = target?.tagName?.toLowerCase();
      const isTyping =
        tagName === 'input' ||
        tagName === 'textarea' ||
        Boolean(target?.closest('.monaco-editor'));

      if (e.key === 'Escape') {
        if (editingNote) {
          setEditingNote(false);
          return;
        }
        onClose();
        return;
      }

      if (isTyping) return;

      if (e.key === 'ArrowLeft' && activeIndex > 0) {
        e.preventDefault();
        onChangeIndex(activeIndex - 1);
      } else if (e.key === 'ArrowRight' && activeIndex < entries.length - 1) {
        e.preventDefault();
        onChangeIndex(activeIndex + 1);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeIndex, editingNote, entries.length, onChangeIndex, onClose]);

  if (!entry) return null;

  const { attempt, solveNumber, meta } = entry;
  const problem = meta?.summary.problem;
  const langOpt = getLanguageOption(attempt.language);
  const isExplaining = explainingId === attempt.id;

  const handleCopy = async () => {
    if (!attempt.solutionCode) return;
    await navigator.clipboard.writeText(attempt.solutionCode);
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  const handleSave = async () => {
    setSavingNote(true);
    try {
      await onSaveNote(attempt.id, noteDraft);
      setEditingNote(false);
    } finally {
      setSavingNote(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-background text-foreground animate-fade-up"
      role="dialog"
      aria-modal="true"
      aria-label="Zen Revision Mode"
    >
      {/* Minimal Zen Header */}
      <header className="flex h-14 shrink-0 items-center justify-between gap-3 border-b border-border/60 bg-background/95 px-4 backdrop-blur sm:px-8">
        <div className="flex min-w-0 items-center gap-2.5">
          <span className="rounded-md border border-sky-500/30 bg-sky-500/12 px-2 py-0.5 font-mono text-xs font-semibold text-sky-400">
            #{solveNumber}
          </span>
          <h2 className="truncate text-sm font-semibold tracking-tight sm:text-base">
            {problem?.title ?? attempt.problemId.replace(/^prob-/, '')}
          </h2>
          {problem && (
            <span className="hidden sm:inline-flex">
              <DifficultyBadge difficulty={problem.difficulty} />
            </span>
          )}
          <span
            className={cn(
              'hidden rounded-md border px-2 py-0.5 font-mono text-[11px] font-medium md:inline-flex',
              getLanguagePillClass(attempt.language),
            )}
          >
            {langOpt.label}
          </span>
          {problem && (
            <a
              href={problem.leetcodeUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="hidden items-center gap-1 text-xs text-muted-foreground hover:text-foreground lg:inline-flex"
              title="Open on LeetCode"
            >
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>

        {/* Center Pager */}
        <div className="flex items-center gap-1 rounded-lg border border-border/70 bg-muted/30 p-0.5">
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={activeIndex <= 0}
            onClick={() => onChangeIndex(activeIndex - 1)}
            title="Previous solution (←)"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Prev</span>
          </Button>
          <span className="px-2 font-mono text-[11px] tabular-nums text-muted-foreground">
            {activeIndex + 1} / {entries.length}
          </span>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 px-2 text-xs"
            disabled={activeIndex >= entries.length - 1}
            onClick={() => onChangeIndex(activeIndex + 1)}
            title="Next solution (→)"
          >
            <span className="hidden sm:inline">Next</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        </div>

        {/* Right Controls */}
        <div className="flex items-center gap-1.5">
          <div className="hidden items-center rounded-lg border border-border/70 bg-muted/30 p-0.5 md:flex">
            {(
              [
                { id: 'split', label: 'Split', icon: Columns2 },
                { id: 'code', label: 'Code', icon: Code2 },
                { id: 'notes', label: 'Notes', icon: FileText },
              ] as const
            ).map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setLayout(opt.id)}
                  className={cn(
                    'inline-flex items-center gap-1 rounded-md px-2 py-1 text-[11px] font-medium transition-colors',
                    layout === opt.id
                      ? 'bg-background text-foreground shadow-sm'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  <Icon className="h-3 w-3" />
                  {opt.label}
                </button>
              );
            })}
          </div>

          <Button
            type="button"
            size="sm"
            variant={hideCode ? 'secondary' : 'ghost'}
            className="h-8 px-2.5 text-xs"
            onClick={() => setHideCode((prev) => !prev)}
            title="Hide code for active recall"
          >
            {hideCode ? (
              <>
                <Eye className="h-3.5 w-3.5 text-amber-400" />
                <span className="hidden sm:inline">Reveal</span>
              </>
            ) : (
              <>
                <EyeOff className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Recall Veil</span>
              </>
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className={cn(
              'h-8 px-2 text-xs',
              attempt.hiddenInCodebook
                ? 'text-amber-400 hover:text-amber-300'
                : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() =>
              void onToggleHidden(attempt, !attempt.hiddenInCodebook)
            }
            title={
              attempt.hiddenInCodebook
                ? 'Unhide submission'
                : 'Hide submission from Codebook'
            }
          >
            {attempt.hiddenInCodebook ? (
              <Eye className="h-3.5 w-3.5" />
            ) : (
              <EyeOff className="h-3.5 w-3.5" />
            )}
          </Button>

          <Button
            type="button"
            size="sm"
            variant="outline"
            className="h-8 gap-1.5 text-xs"
            onClick={onClose}
            title="Exit Zen Mode (Esc)"
          >
            <Minimize2 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Exit Zen</span>
          </Button>
        </div>
      </header>

      {/* Centered Breathable Zen Workspace */}
      <div className="mx-auto flex w-full max-w-7xl flex-1 flex-col overflow-hidden px-4 py-5 sm:px-8 sm:py-7">
        <div
          className={cn(
            'grid h-full min-h-0 gap-6 lg:gap-10',
            layout === 'split' ? 'grid-cols-1 lg:grid-cols-12' : 'grid-cols-1',
          )}
        >
          {/* Code Column */}
          {layout !== 'notes' && (
            <section
              className={cn(
                'flex min-h-[320px] flex-col overflow-hidden rounded-xl border border-border/70 bg-card/40',
                layout === 'split' ? 'lg:col-span-7' : 'mx-auto w-full max-w-5xl',
              )}
            >
              <div className="flex items-center justify-between border-b border-border/60 px-4 py-2.5 text-xs">
                <div className="flex items-center gap-2 font-mono text-muted-foreground">
                  <Code2 className="h-3.5 w-3.5 text-emerald-500" />
                  <span>{langOpt.label}</span>
                  <span>•</span>
                  <span>{formatDisplayDate(attempt.localDate)}</span>
                  <span>•</span>
                  <span>Confidence {attempt.confidence}/5</span>
                </div>
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  className="h-7 px-2 text-xs"
                  onClick={() => void handleCopy()}
                >
                  {copied ? (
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

              {hideCode ? (
                <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
                  <EyeOff className="h-8 w-8 text-amber-400/80" />
                  <div className="max-w-sm space-y-1">
                    <p className="text-sm font-medium text-foreground">
                      Code hidden for active recall
                    </p>
                    <p className="text-xs text-muted-foreground">
                      Walk through the invariant, edge cases, and complexity in your head before revealing your code.
                    </p>
                  </div>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() => setHideCode(false)}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    Reveal Code
                  </Button>
                </div>
              ) : (
                <div className="min-h-0 flex-1">
                  <CodeEditor
                    value={attempt.solutionCode ?? ''}
                    language={attempt.language ?? 'javascript'}
                    theme={theme}
                    readOnly
                    height="100%"
                  />
                </div>
              )}
            </section>
          )}

          {/* Notes & AI Column */}
          {layout !== 'code' && (
            <section
              className={cn(
                'flex min-h-0 flex-col gap-6 overflow-y-auto pr-1',
                layout === 'split'
                  ? 'lg:col-span-5'
                  : 'mx-auto w-full max-w-3xl',
              )}
            >
              {/* Self-Tags */}
              <div className="space-y-2.5">
                <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  <Hash className="h-3.5 w-3.5" />
                  Tags
                </p>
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
                      if (!tagInput.trim()) return;
                      void onAddTag(attempt, tagInput).then(() => setTagInput(''));
                    }}
                    className="inline-flex items-center gap-1"
                  >
                    <Input
                      value={tagInput}
                      onChange={(e) => setTagInput(e.target.value)}
                      placeholder="+ add tag"
                      className="h-7 w-28 border-dashed bg-transparent px-2 font-mono text-xs"
                    />
                    {tagInput.trim() && (
                      <Button
                        type="submit"
                        size="sm"
                        variant="ghost"
                        className="h-7 w-7 p-0"
                        aria-label="Add tag"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                    )}
                  </form>
                </div>
              </div>

              {/* AI Breakdown */}
              <div className="space-y-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-sky-400">
                    <Sparkles className="h-3.5 w-3.5" />
                    AI Summary &amp; Walkthrough
                  </p>
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-7 px-2 text-xs text-sky-400 hover:text-sky-300"
                    disabled={isExplaining}
                    onClick={() => void onExplainWithAi(entry)}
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
                  <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 text-xs text-rose-400">
                    {explainError}
                  </p>
                )}

                {attempt.aiSummary && (
                  <p className="text-sm font-medium leading-relaxed text-foreground">
                    {attempt.aiSummary}
                  </p>
                )}

                {attempt.codeExplanation ? (
                  <FormattedNotes content={attempt.codeExplanation} />
                ) : (
                  !attempt.aiSummary && (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Generate a concise summary and step-by-step code walkthrough whenever you want a quick refresher.
                    </p>
                  )
                )}
              </div>

              {/* Rich Text Revision Notes */}
              <div className="space-y-3 rounded-xl border border-amber-500/20 bg-amber-500/5 p-4">
                <div className="flex items-center justify-between gap-2">
                  <p className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-amber-400">
                    <NotebookPen className="h-3.5 w-3.5" />
                    My Revision Notes
                  </p>
                  {!editingNote && (
                    <Button
                      type="button"
                      size="sm"
                      variant="ghost"
                      className="h-7 px-2 text-xs"
                      onClick={() => {
                        setNoteDraft(attempt.shortNote);
                        setEditingNote(true);
                      }}
                    >
                      <Edit3 className="h-3 w-3" />
                      {attempt.shortNote ? 'Edit' : 'Write Notes'}
                    </Button>
                  )}
                </div>

                {editingNote ? (
                  <div className="space-y-3">
                    <RichTextNoteEditor
                      value={noteDraft}
                      onChange={setNoteDraft}
                      rows={6}
                    />
                    <div className="flex justify-end gap-2">
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={() => setEditingNote(false)}
                      >
                        Cancel
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingNote}
                        onClick={() => void handleSave()}
                      >
                        {savingNote ? 'Saving...' : 'Save Notes'}
                      </Button>
                    </div>
                  </div>
                ) : attempt.shortNote.trim() ? (
                  <FormattedNotes content={attempt.shortNote} />
                ) : (
                  <p className="text-xs leading-relaxed text-muted-foreground">
                    Jot down ==key invariants==, pitfalls, or mental cues here so future revisions click in seconds.
                  </p>
                )}
              </div>

              {attempt.referenceLinks && attempt.referenceLinks.length > 0 && (
                <div className="space-y-2 border-t border-border/60 pt-5">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Study Links
                  </p>
                  <ReferenceLinkList links={attempt.referenceLinks} />
                </div>
              )}

              {meta && (
                <div className="border-t border-border/60 pt-4">
                  <Button
                    type="button"
                    size="sm"
                    variant="ghost"
                    className="h-8 px-2 text-xs text-muted-foreground hover:text-foreground"
                    onClick={() => {
                      onClose();
                      onOpenProblem(meta.summary, false, attempt.id);
                    }}
                  >
                    Open full attempt in Problem Workspace →
                  </Button>
                </div>
              )}
            </section>
          )}
        </div>
      </div>
    </div>
  );
}
