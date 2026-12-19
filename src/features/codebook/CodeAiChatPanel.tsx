import { useState } from 'react';
import { RefreshCw, Send, Sparkles, Trash2 } from 'lucide-react';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { askCodeFollowUp, generateCodeExplanation } from '@/lib/aiExplain';
import type {
  CodeChatMessage,
  Difficulty,
  ProblemAttempt,
} from '@/types/domain';
import { cn } from '@/lib/utils';

interface CodeAiChatPanelProps {
  attempt: ProblemAttempt;
  problemTitle: string;
  difficulty?: Difficulty;
  onUpdateAnnotations: (
    attemptId: string,
    patch: {
      aiSummary?: string;
      codeExplanation?: string;
      aiChat?: CodeChatMessage[];
    },
  ) => Promise<void>;
}

const QUICK_QUESTIONS = [
  'Why this time/space complexity?',
  'What edge cases could break this?',
  'Dry run on a small input',
];

/**
 * Token-conscious Gemini AI assistant for each coded submission:
 * stores Summary / Walkthrough permanently and lets you ask follow-up questions in chat.
 */
export function CodeAiChatPanel({
  attempt,
  problemTitle,
  difficulty,
  onUpdateAnnotations,
}: CodeAiChatPanelProps) {
  const [busyMode, setBusyMode] = useState<'summary' | 'full' | 'chat' | null>(null);
  const [question, setQuestion] = useState('');
  const [error, setError] = useState<string | null>(null);

  const chatMessages = attempt.aiChat ?? [];
  const hasStoredSummary = Boolean(attempt.aiSummary?.trim());
  const hasStoredWalkthrough = Boolean(attempt.codeExplanation?.trim());

  const handleGenerate = async (mode: 'summary' | 'full') => {
    if (!attempt.solutionCode?.trim()) return;
    setBusyMode(mode);
    setError(null);
    try {
      const res = await generateCodeExplanation({
        problemTitle,
        difficulty,
        language: attempt.language ?? 'javascript',
        solutionCode: attempt.solutionCode,
        attemptId: attempt.id,
        mode,
      });
      await onUpdateAnnotations(attempt.id, {
        aiSummary: res.shortDescription,
        ...(mode === 'full' && res.explanation
          ? { codeExplanation: res.explanation }
          : {}),
      });
    } catch (err: unknown) {
      setError(
        err instanceof Error ? err.message : 'Failed to generate AI response.',
      );
    } finally {
      setBusyMode(null);
    }
  };

  const handleAsk = async (rawQuestion?: string) => {
    const q = (rawQuestion ?? question).trim();
    if (!q || !attempt.solutionCode?.trim()) return;
    setBusyMode('chat');
    setError(null);
    if (!rawQuestion) setQuestion('');

    try {
      const res = await askCodeFollowUp({
        problemTitle,
        difficulty,
        language: attempt.language ?? 'javascript',
        solutionCode: attempt.solutionCode,
        attemptId: attempt.id,
        aiSummary: attempt.aiSummary,
        codeExplanation: attempt.codeExplanation,
        history: chatMessages,
        question: q,
      });
      await onUpdateAnnotations(attempt.id, {
        aiChat: res.history,
      });
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'AI follow-up failed.');
    } finally {
      setBusyMode(null);
    }
  };

  const handleClearChat = async () => {
    await onUpdateAnnotations(attempt.id, { aiChat: [] });
  };

  return (
    <div className="space-y-3 rounded-xl border border-sky-500/25 bg-sky-500/5 p-4">
      {/* Header & Token-Saving Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-sky-400" />
          <span className="text-xs font-semibold uppercase tracking-wider text-sky-400">
            AI Coach &amp; Summary
          </span>
          {(hasStoredSummary || hasStoredWalkthrough) && (
            <span className="rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 font-mono text-[10px] text-emerald-400">
              Saved
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {!hasStoredSummary && (
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-7 border-sky-500/30 bg-sky-500/10 px-2.5 text-[11px] text-sky-300 hover:bg-sky-500/20"
              disabled={busyMode !== null}
              onClick={() => void handleGenerate('summary')}
              title="Generates and stores only a 1-2 line summary to save tokens"
            >
              {busyMode === 'summary' ? 'Summarizing...' : 'Summary Only'}
            </Button>
          )}

          <Button
            type="button"
            size="sm"
            variant="ghost"
            className="h-7 gap-1 px-2 text-[11px] text-sky-400 hover:text-sky-300"
            disabled={busyMode !== null}
            onClick={() => void handleGenerate('full')}
          >
            {busyMode === 'full' ? (
              <>
                <RefreshCw className="h-3 w-3 animate-spin" />
                Explaining...
              </>
            ) : hasStoredWalkthrough ? (
              'Regenerate'
            ) : (
              'Full Explain'
            )}
          </Button>
        </div>
      </div>

      {error && (
        <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-2.5 text-xs text-rose-400">
          {error}
        </p>
      )}

      {/* Saved Summary & Walkthrough */}
      {hasStoredSummary && (
        <p className="rounded-lg border border-sky-500/20 bg-background/50 px-3 py-2 text-xs font-medium leading-relaxed text-foreground">
          {attempt.aiSummary}
        </p>
      )}

      {hasStoredWalkthrough && (
        <div className="rounded-lg bg-background/40 p-3">
          <FormattedNotes content={attempt.codeExplanation!} className="text-xs" />
        </div>
      )}

      {!hasStoredSummary && !hasStoredWalkthrough && chatMessages.length === 0 && (
        <p className="text-xs leading-relaxed text-muted-foreground">
          Use <strong className="text-sky-300">Summary Only</strong> to cache a compact 1-line summary (minimum tokens), or ask any follow-up question below.
        </p>
      )}

      {/* Conversational Follow-Up Chat */}
      {chatMessages.length > 0 && (
        <div className="space-y-2 border-t border-sky-500/20 pt-3">
          <div className="flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-muted-foreground">
              Follow-up Thread ({chatMessages.length})
            </span>
            <button
              type="button"
              onClick={() => void handleClearChat()}
              className="inline-flex items-center gap-1 text-[10px] text-muted-foreground hover:text-rose-400"
            >
              <Trash2 className="h-3 w-3" />
              Clear chat
            </button>
          </div>

          <div className="max-h-72 space-y-2.5 overflow-y-auto pr-1">
            {chatMessages.map((msg, idx) => (
              <div
                key={`${idx}-${msg.role}`}
                className={cn(
                  'rounded-lg px-3 py-2 text-xs',
                  msg.role === 'user'
                    ? 'ml-6 border border-indigo-500/30 bg-indigo-500/12 text-foreground'
                    : 'mr-3 border border-border/70 bg-background/70 text-foreground',
                )}
              >
                {msg.role === 'user' ? (
                  <p className="font-medium leading-relaxed">{msg.content}</p>
                ) : (
                  <FormattedNotes content={msg.content} className="text-xs" />
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Quick Prompts when chat hasn't started yet */}
      {chatMessages.length === 0 && (
        <div className="flex flex-wrap gap-1.5 pt-0.5">
          {QUICK_QUESTIONS.map((q) => (
            <button
              key={q}
              type="button"
              disabled={busyMode !== null}
              onClick={() => void handleAsk(q)}
              className="rounded-full border border-sky-500/25 bg-background/40 px-2.5 py-0.5 text-[11px] text-sky-300 transition-colors hover:border-sky-400/50 hover:bg-sky-500/15 disabled:opacity-50"
            >
              {q}
            </button>
          ))}
        </div>
      )}

      {/* Ask Follow-Up Input */}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void handleAsk();
        }}
        className="flex items-center gap-2 pt-1"
      >
        <Input
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          disabled={busyMode !== null}
          placeholder="Ask Gemini a follow-up about this solution..."
          className="h-8 flex-1 border-sky-500/25 bg-background/70 text-xs"
        />
        <Button
          type="submit"
          size="sm"
          variant="outline"
          disabled={busyMode !== null || !question.trim()}
          className="h-8 gap-1 border-sky-500/35 bg-sky-500/15 px-3 text-xs text-sky-300 hover:bg-sky-500/25"
        >
          {busyMode === 'chat' ? (
            <RefreshCw className="h-3.5 w-3.5 animate-spin" />
          ) : (
            <Send className="h-3.5 w-3.5" />
          )}
          Ask
        </Button>
      </form>
    </div>
  );
}
