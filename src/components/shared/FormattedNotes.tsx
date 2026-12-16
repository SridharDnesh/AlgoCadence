import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

interface FormattedNotesProps {
  content: string;
  className?: string;
}

/** Parses inline `code` and **bold** spans safely without HTML injection. */
function renderInline(text: string): ReactNode[] {
  const tokens = text.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
  return tokens.map((part, idx) => {
    if (part.startsWith('`') && part.endsWith('`') && part.length >= 2) {
      return (
        <code
          key={idx}
          className="rounded border border-border/70 bg-muted/70 px-1 py-0.5 font-mono text-[0.85em] text-foreground"
        >
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.startsWith('**') && part.endsWith('**') && part.length >= 4) {
      return (
        <strong key={idx} className="font-semibold text-foreground">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <span key={idx}>{part}</span>;
  });
}

/**
 * Renders multiline notes with preserved line breaks, headings, lists, code fences, and inline code.
 */
export function FormattedNotes({ content, className }: FormattedNotesProps) {
  const normalized = content.replace(/\r\n/g, '\n').trimEnd();
  if (!normalized) return null;

  const lines = normalized.split('\n');
  const blocks: ReactNode[] = [];

  let i = 0;
  let blockKey = 0;

  while (i < lines.length) {
    const line = lines[i] ?? '';

    // Fenced code block ```
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !(lines[i] ?? '').trim().startsWith('```')) {
        codeLines.push(lines[i] ?? '');
        i += 1;
      }
      i += 1; // skip closing fence
      blocks.push(
        <pre
          key={`code-${blockKey++}`}
          className="overflow-x-auto rounded-md border border-border bg-card p-2.5 font-mono text-xs text-foreground"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Blank line separator
    if (line.trim() === '') {
      i += 1;
      continue;
    }

    // Headings (# / ## / ###)
    const headingMatch = line.match(/^(#{1,3})\s+(.+)$/);
    if (headingMatch) {
      const level = headingMatch[1]?.length ?? 1;
      blocks.push(
        <p
          key={`h-${blockKey++}`}
          className={cn(
            'font-semibold text-foreground',
            level === 1 ? 'text-sm' : 'text-xs uppercase tracking-wide text-muted-foreground',
          )}
        >
          {renderInline(headingMatch[2] ?? '')}
        </p>,
      );
      i += 1;
      continue;
    }

    // Bullet list (- item or * item)
    if (/^\s*[-*]\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*[-*]\s+/.test(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*[-*]\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ul key={`ul-${blockKey++}`} className="list-disc space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx} className="whitespace-pre-wrap">
              {renderInline(item)}
            </li>
          ))}
        </ul>,
      );
      continue;
    }

    // Numbered list (1. item)
    if (/^\s*\d+\.\s+/.test(line)) {
      const items: string[] = [];
      while (i < lines.length && /^\s*\d+\.\s+/.test(lines[i] ?? '')) {
        items.push((lines[i] ?? '').replace(/^\s*\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol key={`ol-${blockKey++}`} className="list-decimal space-y-1 pl-5">
          {items.map((item, idx) => (
            <li key={idx} className="whitespace-pre-wrap">
              {renderInline(item)}
            </li>
          ))}
        </ol>,
      );
      continue;
    }

    // Paragraph preserving internal single line breaks
    const paraLines: string[] = [];
    while (
      i < lines.length &&
      (lines[i] ?? '').trim() !== '' &&
      !(lines[i] ?? '').trim().startsWith('```') &&
      !/^(#{1,3})\s+/.test(lines[i] ?? '') &&
      !/^\s*[-*]\s+/.test(lines[i] ?? '') &&
      !/^\s*\d+\.\s+/.test(lines[i] ?? '')
    ) {
      paraLines.push(lines[i] ?? '');
      i += 1;
    }

    blocks.push(
      <p key={`p-${blockKey++}`} className="whitespace-pre-wrap">
        {renderInline(paraLines.join('\n'))}
      </p>,
    );
  }

  return (
    <div className={cn('space-y-2 text-xs leading-relaxed text-foreground sm:text-sm', className)}>
      {blocks}
    </div>
  );
}
