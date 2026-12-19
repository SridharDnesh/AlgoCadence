import { useRef, useState } from 'react';
import {
  Bold,
  Code,
  Heading2,
  Highlighter,
  Italic,
  List,
  ListOrdered,
  Quote,
} from 'lucide-react';
import { FormattedNotes } from '@/components/shared/FormattedNotes';
import { Textarea } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface RichTextNoteEditorProps {
  value: string;
  onChange: (next: string) => void;
  placeholder?: string;
  rows?: number;
  minHeightClass?: string;
}

/**
 * Rich text editor with formatting toolbar (bold, italic, highlight, code, heading, lists, callout)
 * and live rich-text preview.
 */
export function RichTextNoteEditor({
  value,
  onChange,
  placeholder = 'Write revision notes, edge cases, or key tricks...\n- **Invariant**: ...\n> Tip: ==Always check empty input==',
  rows = 8,
  minHeightClass = 'min-h-[220px]',
}: RichTextNoteEditorProps) {
  const [previewMode, setPreviewMode] = useState(false);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);

  const wrapSelection = (before: string, after: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${fallback}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || fallback;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      const cursorStart = start + before.length;
      el.setSelectionRange(cursorStart, cursorStart + selected.length);
    });
  };

  const prefixLine = (prefix: string, fallback: string) => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value ? `${value}\n` : ''}${prefix}${fallback}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const lineStart = value.lastIndexOf('\n', start - 1) + 1;
    const lineEndIdx = value.indexOf('\n', end);
    const lineEnd = lineEndIdx === -1 ? value.length : lineEndIdx;
    const block = value.slice(lineStart, lineEnd);

    const prefixed = block
      ? block
          .split('\n')
          .map((l) => (l.startsWith(prefix) ? l : `${prefix}${l}`))
          .join('\n')
      : `${prefix}${fallback}`;

    const next = `${value.slice(0, lineStart)}${prefixed}${value.slice(lineEnd)}`;
    onChange(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(lineStart + prefix.length, lineStart + prefixed.length);
    });
  };

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background/70">
      {/* Toolbar Header */}
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-muted/30 px-2.5 py-1.5">
        {!previewMode ? (
          <div className="flex flex-wrap items-center gap-0.5">
            <ToolbarBtn
              title="Bold (**text**)"
              onClick={() => wrapSelection('**', '**', 'bold note')}
            >
              <Bold className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Italic (*text*)"
              onClick={() => wrapSelection('*', '*', 'emphasis')}
            >
              <Italic className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Highlight key note (==text==)"
              onClick={() => wrapSelection('==', '==', 'key insight')}
            >
              <Highlighter className="h-3.5 w-3.5 text-amber-400" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Inline code (`code`)"
              onClick={() => wrapSelection('`', '`', 'O(n)')}
            >
              <Code className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <span className="mx-1 h-4 w-px bg-border" />
            <ToolbarBtn
              title="Section heading (## Heading)"
              onClick={() => prefixLine('## ', 'Key Approach')}
            >
              <Heading2 className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Bullet list (- item)"
              onClick={() => prefixLine('- ', 'List item')}
            >
              <List className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Numbered list (1. step)"
              onClick={() => prefixLine('1. ', 'Step one')}
            >
              <ListOrdered className="h-3.5 w-3.5" />
            </ToolbarBtn>
            <ToolbarBtn
              title="Callout block (> note)"
              onClick={() => prefixLine('> ', 'Remember this edge case')}
            >
              <Quote className="h-3.5 w-3.5 text-primary" />
            </ToolbarBtn>
          </div>
        ) : (
          <span className="text-[11px] font-medium text-muted-foreground">
            Rich Preview
          </span>
        )}

        <div className="flex items-center rounded-md border border-border bg-background/60 p-0.5 text-[11px]">
          <button
            type="button"
            onClick={() => setPreviewMode(false)}
            className={cn(
              'rounded px-2 py-0.5 font-medium transition-colors',
              !previewMode
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Edit
          </button>
          <button
            type="button"
            onClick={() => setPreviewMode(true)}
            className={cn(
              'rounded px-2 py-0.5 font-medium transition-colors',
              previewMode
                ? 'bg-primary text-primary-foreground'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            Preview
          </button>
        </div>
      </div>

      {previewMode ? (
        <div className={cn('p-4 overflow-y-auto max-h-[60vh]', minHeightClass)}>
          {value.trim() ? (
            <FormattedNotes content={value} />
          ) : (
            <p className="text-xs text-muted-foreground">
              Nothing written yet. Use the toolbar to format bold, highlights, lists, or callouts.
            </p>
          )}
        </div>
      ) : (
        <Textarea
          ref={textareaRef}
          rows={rows}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          className={cn(
            'resize-y rounded-none border-0 bg-transparent px-4 py-3 text-sm leading-relaxed focus-visible:ring-0',
            minHeightClass,
          )}
        />
      )}
    </div>
  );
}

function ToolbarBtn({
  title,
  onClick,
  children,
}: {
  title: string;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      title={title}
      aria-label={title}
      className="rounded p-1.5 text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
    >
      {children}
    </button>
  );
}
