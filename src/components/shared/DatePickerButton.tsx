import { useMemo, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Calendar, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  addDaysLocal,
  formatDisplayDate,
  formatLocalDate,
  getTodayLocalDate,
  parseLocalDate,
} from '@/domain/dates';
import { cn } from '@/lib/utils';

interface DatePickerButtonProps {
  value: string;
  onChange: (nextDate: string) => void;
  highlightedDates?: Set<string>;
  placeholder?: string;
}

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

/**
 * Interactive visual calendar date picker popover with quick presets
 * and subtle markers on dates that have coded submissions.
 */
export function DatePickerButton({
  value,
  onChange,
  highlightedDates,
  placeholder = 'Pick date',
}: DatePickerButtonProps) {
  const today = getTodayLocalDate();
  const yesterday = addDaysLocal(today, -1);

  const [open, setOpen] = useState(false);
  const [cursorDate, setCursorDate] = useState(() =>
    parseLocalDate(value || today),
  );

  const year = cursorDate.getFullYear();
  const month = cursorDate.getMonth();

  const monthTitle = useMemo(
    () =>
      cursorDate.toLocaleDateString(undefined, {
        month: 'long',
        year: 'numeric',
      }),
    [cursorDate],
  );

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(year, month, 1);
    const startWeekday = firstOfMonth.getDay();
    const daysInMonth = new Date(year, month + 1, 0).getDate();

    const cells: Array<{ dateStr: string; day: number } | null> = [];
    for (let i = 0; i < startWeekday; i += 1) {
      cells.push(null);
    }
    for (let day = 1; day <= daysInMonth; day += 1) {
      const dateStr = formatLocalDate(new Date(year, month, day));
      cells.push({ dateStr, day });
    }
    return cells;
  }, [year, month]);

  const handleOpenChange = (nextOpen: boolean) => {
    if (nextOpen) {
      setCursorDate(parseLocalDate(value || today));
    }
    setOpen(nextOpen);
  };

  const handlePick = (nextDate: string) => {
    onChange(nextDate);
    setOpen(false);
  };

  return (
    <div className="inline-flex items-center gap-1">
      <Popover.Root open={open} onOpenChange={handleOpenChange}>
        <Popover.Trigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            aria-label="Filter by submission date"
            className={cn(
              'h-9 gap-2 px-3 text-xs font-medium',
              value
                ? 'border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/15'
                : 'text-muted-foreground hover:text-foreground',
            )}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            <span>{value ? formatDisplayDate(value) : placeholder}</span>
          </Button>
        </Popover.Trigger>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            className="z-50 w-72 rounded-xl border border-border bg-card p-3.5 text-card-foreground shadow-xl outline-none animate-fade-up"
          >
            {/* Month Header */}
            <div className="mb-3 flex items-center justify-between">
              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setCursorDate(new Date(year, month - 1, 1))}
                aria-label="Previous month"
              >
                <ChevronLeft className="h-4 w-4" />
              </Button>

              <span className="text-xs font-semibold text-foreground">
                {monthTitle}
              </span>

              <Button
                type="button"
                size="sm"
                variant="ghost"
                className="h-7 w-7 p-0"
                onClick={() => setCursorDate(new Date(year, month + 1, 1))}
                aria-label="Next month"
              >
                <ChevronRight className="h-4 w-4" />
              </Button>
            </div>

            {/* Weekday Strip */}
            <div className="mb-1 grid grid-cols-7 text-center font-mono text-[10px] font-medium text-muted-foreground">
              {WEEKDAYS.map((wd) => (
                <div key={wd} className="py-1">
                  {wd}
                </div>
              ))}
            </div>

            {/* Calendar Grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarCells.map((cell, idx) => {
                if (!cell) {
                  return <div key={`blank-${idx}`} className="h-8" />;
                }
                const isSelected = value === cell.dateStr;
                const isToday = today === cell.dateStr;
                const hasActivity = highlightedDates?.has(cell.dateStr) ?? false;

                return (
                  <button
                    key={cell.dateStr}
                    type="button"
                    onClick={() => handlePick(cell.dateStr)}
                    className={cn(
                      'relative flex h-8 flex-col items-center justify-center rounded-md font-mono text-xs transition-colors',
                      isSelected
                        ? 'bg-sky-500 font-semibold text-slate-950'
                        : isToday
                          ? 'border border-sky-500/40 bg-sky-500/10 text-sky-300 hover:bg-sky-500/20'
                          : 'text-foreground hover:bg-muted',
                    )}
                  >
                    <span>{cell.day}</span>
                    {hasActivity && (
                      <span
                        className={cn(
                          'absolute bottom-1 h-1 w-1 rounded-full',
                          isSelected ? 'bg-slate-950' : 'bg-emerald-400',
                        )}
                      />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Quick Presets */}
            <div className="mt-3 flex items-center justify-between gap-1.5 border-t border-border/70 pt-2.5">
              <div className="flex items-center gap-1">
                <button
                  type="button"
                  onClick={() => handlePick(today)}
                  className="rounded-md bg-muted/60 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Today
                </button>
                <button
                  type="button"
                  onClick={() => handlePick(yesterday)}
                  className="rounded-md bg-muted/60 px-2 py-1 text-[11px] font-medium text-foreground transition-colors hover:bg-muted"
                >
                  Yesterday
                </button>
              </div>
              {value && (
                <button
                  type="button"
                  onClick={() => handlePick('')}
                  className="rounded-md px-2 py-1 text-[11px] text-muted-foreground transition-colors hover:text-rose-400"
                >
                  Clear
                </button>
              )}
            </div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      {value && (
        <Button
          type="button"
          size="sm"
          variant="ghost"
          className="h-8 w-8 p-0 text-muted-foreground hover:text-foreground"
          onClick={() => onChange('')}
          title="Clear date filter"
          aria-label="Clear date filter"
        >
          <X className="h-3.5 w-3.5" />
        </Button>
      )}
    </div>
  );
}
