import { useEffect, useState } from 'react';
import { History, Sparkles } from 'lucide-react';
import { LogoMark } from '@/components/Logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  APP_VERSION,
  CHANGELOG_ENTRIES,
  type ChangelogChange,
} from '@/data/changelog';
import { cn } from '@/lib/utils';

interface ChangelogModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initialShowAll?: boolean;
}

const CHANGE_BADGE_STYLE: Record<
  ChangelogChange['type'],
  { label: string; className: string }
> = {
  added: {
    label: 'Added',
    className: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500',
  },
  improved: {
    label: 'Improved',
    className: 'border-sky-500/30 bg-sky-500/10 text-sky-500',
  },
  fixed: {
    label: 'Fixed',
    className: 'border-amber-500/30 bg-amber-500/10 text-amber-500',
  },
};

export function ChangelogModal({
  open,
  onOpenChange,
  initialShowAll = false,
}: ChangelogModalProps) {
  const [showAll, setShowAll] = useState(initialShowAll);

  useEffect(() => {
    if (open) {
      setShowAll(initialShowAll);
    }
  }, [open, initialShowAll]);

  const visibleEntries = showAll ? CHANGELOG_ENTRIES : CHANGELOG_ENTRIES.slice(0, 1);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <LogoMark size={30} />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <DialogTitle>
                  {showAll ? 'Changelog & Releases' : "What's New in AlgoCadence"}
                </DialogTitle>
                <Badge variant="success" className="font-mono text-[11px]">
                  v{APP_VERSION}
                </Badge>
              </div>
              <DialogDescription className="mt-1">
                {showAll
                  ? 'Full release history and feature updates for AlgoCadence.'
                  : 'New updates in the latest release.'}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-4">
          {visibleEntries.map((entry, idx) => (
            <section
              key={entry.version}
              className={cn(
                'rounded-lg border p-4',
                idx === 0
                  ? 'border-primary/35 bg-primary/5'
                  : 'border-border bg-background/60',
              )}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <span className="font-mono text-sm font-semibold text-foreground">
                    v{entry.version}
                  </span>
                  {idx === 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] font-medium text-emerald-500">
                      <Sparkles className="h-2.5 w-2.5" />
                      Latest
                    </span>
                  )}
                </div>
                <span className="font-mono text-xs text-muted-foreground">
                  {entry.date}
                </span>
              </div>

              <h3 className="mt-2 text-sm font-semibold text-foreground">
                {entry.title}
              </h3>
              <p className="mt-1 text-xs text-muted-foreground">{entry.summary}</p>

              <ul className="mt-3 space-y-2">
                {entry.changes.map((change, cIdx) => {
                  const meta = CHANGE_BADGE_STYLE[change.type];
                  return (
                    <li
                      key={`${entry.version}-${cIdx}`}
                      className="flex items-start gap-2 text-xs text-foreground"
                    >
                      <span
                        className={cn(
                          'mt-0.5 shrink-0 rounded border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide',
                          meta.className,
                        )}
                      >
                        {meta.label}
                      </span>
                      <span className="leading-relaxed text-muted-foreground">
                        {change.text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
          {CHANGELOG_ENTRIES.length > 1 ? (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              className="text-xs text-muted-foreground"
              onClick={() => setShowAll((prev) => !prev)}
            >
              <History className="h-3.5 w-3.5" />
              {showAll
                ? 'Show Latest Only'
                : `View All Changelogs (${CHANGELOG_ENTRIES.length})`}
            </Button>
          ) : (
            <div />
          )}

          <Button type="button" size="sm" onClick={() => onOpenChange(false)}>
            Got it
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
