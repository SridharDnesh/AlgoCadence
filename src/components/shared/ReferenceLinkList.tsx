import { BookOpen, ExternalLink, PlayCircle, X } from 'lucide-react';
import {
  detectReferenceKind,
  formatReferenceLabel,
} from '@/lib/referenceLinks';
import { cn } from '@/lib/utils';
import type { ReferenceLink } from '@/types/domain';

interface ReferenceLinkListProps {
  links: ReferenceLink[];
  onRemove?: (url: string) => void;
}

export function ReferenceLinkList({ links, onRemove }: ReferenceLinkListProps) {
  return (
    <div className="flex flex-wrap gap-2">
      {links.map((link) => {
        const kind = link.kind ?? detectReferenceKind(link.url);
        const isYouTube = kind === 'youtube';
        return (
          <div
            key={link.url}
            className={cn(
              'inline-flex max-w-full items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs transition-colors',
              isYouTube
                ? 'border-rose-500/30 bg-rose-500/10 text-rose-400'
                : 'border-sky-500/30 bg-sky-500/10 text-sky-400',
            )}
          >
            {isYouTube ? (
              <PlayCircle className="h-3.5 w-3.5 shrink-0" />
            ) : (
              <BookOpen className="h-3.5 w-3.5 shrink-0" />
            )}
            <a
              href={link.url}
              target="_blank"
              rel="noopener noreferrer"
              title={link.url}
              className="inline-flex max-w-[220px] items-center gap-1 truncate font-medium hover:underline sm:max-w-[300px]"
            >
              <span className="truncate">{formatReferenceLabel(link)}</span>
              <ExternalLink className="h-3 w-3 shrink-0 opacity-75" />
            </a>
            {onRemove && (
              <button
                type="button"
                onClick={() => onRemove(link.url)}
                aria-label={`Remove ${formatReferenceLabel(link)}`}
                className="ml-0.5 rounded p-0.5 opacity-75 transition-opacity hover:bg-black/15 hover:opacity-100"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>
        );
      })}
    </div>
  );
}
