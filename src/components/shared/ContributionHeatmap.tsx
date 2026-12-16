import { useEffect, useMemo, useRef, useState } from 'react';
import { Flame, Trophy } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  addDaysLocal,
  formatDisplayDate,
  formatDuration,
  parseLocalDate,
} from '@/domain/dates';
import {
  buildHeatmapActivity,
  type DailyActivityCell,
} from '@/domain/streaks';
import { cn } from '@/lib/utils';
import type { ProblemAttempt } from '@/types/domain';

interface ContributionHeatmapProps {
  attempts: ProblemAttempt[];
  today: string;
  streaks: { currentStreak: number; longestStreak: number; activeToday: boolean };
  weeksCount?: number;
  selectedDate?: string | null;
  onSelectDate?: (date: string | null) => void;
  headerAction?: React.ReactNode;
}

const INTENSITY_CLASSES: Record<0 | 1 | 2 | 3 | 4, string> = {
  0: 'bg-muted/70 border-border/50 hover:border-border',
  1: 'bg-emerald-500/25 border-emerald-500/35 hover:border-emerald-400',
  2: 'bg-emerald-500/45 border-emerald-500/55 hover:border-emerald-400',
  3: 'bg-emerald-500/70 border-emerald-400/70 hover:border-emerald-300',
  4: 'bg-emerald-500 border-emerald-400 hover:border-emerald-200',
};

const WEEKDAY_LABELS = ['', 'Mon', '', 'Wed', '', 'Fri', ''];

interface HeatmapWeekColumn {
  weekStart: string;
  monthLabel: string | null;
  days: Array<DailyActivityCell | null>;
}

export function ContributionHeatmap({
  attempts,
  today,
  streaks,
  weeksCount = 26,
  selectedDate = null,
  onSelectDate,
  headerAction,
}: ContributionHeatmapProps) {
  const [hoveredCell, setHoveredCell] = useState<DailyActivityCell | null>(null);
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = scrollContainerRef.current;
    if (el) {
      el.scrollLeft = el.scrollWidth;
    }
  }, [weeksCount]);

  const { columns, totalAttemptsInWindow, activeDaysInWindow } = useMemo(() => {
    const todayDate = parseLocalDate(today);
    const todayDow = todayDate.getDay(); // 0=Sun..6=Sat
    const currentWeekSunday = addDaysLocal(today, -todayDow);
    const firstSunday = addDaysLocal(currentWeekSunday, -(weeksCount - 1) * 7);
    const totalDaysNeeded = weeksCount * 7;

    // Build lookup for all days from firstSunday..today using buildHeatmapActivity
    const spanDays = totalDaysNeeded;
    const rawCells = buildHeatmapActivity(attempts, today, spanDays);
    const cellMap = new Map(rawCells.map((c) => [c.date, c]));

    const weekColumns: HeatmapWeekColumn[] = [];
    let lastMonthSeen = '';
    let attemptsSum = 0;
    let activeDays = 0;

    for (let w = 0; w < weeksCount; w++) {
      const weekStart = addDaysLocal(firstSunday, w * 7);
      const startMonth = weekStart.slice(0, 7);
      const monthName = parseLocalDate(weekStart).toLocaleDateString(undefined, {
        month: 'short',
      });

      const showMonth = startMonth !== lastMonthSeen && (w === 0 || weekStart.slice(8, 10) <= '07');
      if (showMonth) {
        lastMonthSeen = startMonth;
      }

      const days: Array<DailyActivityCell | null> = [];
      for (let d = 0; d < 7; d++) {
        const dateStr = addDaysLocal(weekStart, d);
        if (dateStr > today) {
          days.push(null);
          continue;
        }
        const cell = cellMap.get(dateStr) ?? {
          date: dateStr,
          attemptCount: 0,
          totalMinutes: 0,
          solvedCount: 0,
          independentCount: 0,
          assistedCount: 0,
          intensity: 0 as const,
        };
        if (cell.attemptCount > 0) {
          attemptsSum += cell.attemptCount;
          activeDays += 1;
        }
        days.push(cell);
      }

      weekColumns.push({
        weekStart,
        monthLabel: showMonth ? monthName : null,
        days,
      });
    }

    return {
      columns: weekColumns,
      totalAttemptsInWindow: attemptsSum,
      activeDaysInWindow: activeDays,
    };
  }, [attempts, today, weeksCount]);

  const activePreview =
    hoveredCell ??
    (selectedDate
      ? columns.flatMap((c) => c.days).find((d) => d?.date === selectedDate) ?? null
      : null);

  return (
    <Card>
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <CardTitle>Practice Streak & Activity</CardTitle>
            <Badge
              variant={streaks.currentStreak > 0 ? 'warning' : 'outline'}
              className="gap-1 font-mono"
            >
              <Flame
                className={cn(
                  'h-3 w-3 text-amber-500',
                  streaks.activeToday && 'animate-streak-glow fill-amber-500/40',
                )}
              />
              {streaks.currentStreak}d streak
            </Badge>
          </div>
          <CardDescription className="mt-1">
            {totalAttemptsInWindow} attempt{totalAttemptsInWindow === 1 ? '' : 's'} across{' '}
            {activeDaysInWindow} active day{activeDaysInWindow === 1 ? '' : 's'} in the
            last {weeksCount} weeks
          </CardDescription>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 rounded-md border border-border bg-muted/40 px-2.5 py-1 text-xs">
            <Trophy className="h-3.5 w-3.5 text-emerald-500" />
            <span className="text-muted-foreground">Best:</span>
            <span className="font-mono font-semibold text-foreground">
              {streaks.longestStreak}d
            </span>
          </div>
          {headerAction}
        </div>
      </CardHeader>

      <CardContent className="space-y-3">
        {/* Scrollable GitHub-style Matrix */}
        <div ref={scrollContainerRef} className="overflow-x-auto pb-1">
          <div className="inline-flex min-w-full flex-col gap-1.5">
            {/* Month Labels */}
            <div className="flex items-center pl-8">
              <div className="flex gap-1">
                {columns.map((col) => (
                  <div
                    key={`m-${col.weekStart}`}
                    className="w-3 text-[10px] font-medium text-muted-foreground"
                  >
                    {col.monthLabel ?? ''}
                  </div>
                ))}
              </div>
            </div>

            {/* Day Rows + Columns */}
            <div className="flex gap-2">
              <div className="grid grid-rows-7 gap-1 pt-0.5 text-[10px] leading-3 text-muted-foreground">
                {WEEKDAY_LABELS.map((lbl, idx) => (
                  <span key={`dow-${idx}`} className="h-3 w-6 text-right pr-1">
                    {lbl}
                  </span>
                ))}
              </div>

              <div className="flex gap-1" role="grid" aria-label="Daily DSA practice heatmap">
                {columns.map((col) => (
                  <div key={col.weekStart} className="grid grid-rows-7 gap-1">
                    {col.days.map((cell, rowIdx) => {
                      if (!cell) {
                        return (
                          <div
                            key={`empty-${col.weekStart}-${rowIdx}`}
                            className="h-3 w-3 rounded-[2px] bg-transparent"
                            aria-hidden="true"
                          />
                        );
                      }

                      const isSelected = selectedDate === cell.date;
                      const isToday = cell.date === today;
                      const summaryText = `${formatDisplayDate(cell.date)}: ${cell.attemptCount} attempt${cell.attemptCount === 1 ? '' : 's'}, ${cell.solvedCount} solved (${formatDuration(cell.totalMinutes)})`;

                      return (
                        <button
                          key={cell.date}
                          type="button"
                          onMouseEnter={() => setHoveredCell(cell)}
                          onMouseLeave={() => setHoveredCell(null)}
                          onFocus={() => setHoveredCell(cell)}
                          onBlur={() => setHoveredCell(null)}
                          onClick={() => {
                            if (onSelectDate) {
                              onSelectDate(isSelected ? null : cell.date);
                            }
                          }}
                          title={summaryText}
                          aria-label={summaryText}
                          className={cn(
                            'h-3 w-3 rounded-[2px] border transition-transform',
                            INTENSITY_CLASSES[cell.intensity],
                            onSelectDate ? 'cursor-pointer hover:scale-125' : 'cursor-default',
                            isSelected && 'ring-2 ring-primary ring-offset-1 ring-offset-card',
                            isToday && !isSelected && 'ring-1 ring-foreground/60',
                          )}
                        />
                      );
                    })}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>

        {/* Footer Preview + Intensity Legend */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border/60 pt-2.5 text-[11px] text-muted-foreground">
          <p className="min-h-[16px]">
            {activePreview ? (
              <span>
                <strong className="font-mono text-foreground">
                  {formatDisplayDate(activePreview.date)}
                </strong>
                {' — '}
                {activePreview.attemptCount === 0
                  ? 'No attempts logged'
                  : `${activePreview.solvedCount} solved${
                      activePreview.attemptCount > activePreview.solvedCount
                        ? ` • ${activePreview.attemptCount - activePreview.solvedCount} wrong/partial`
                        : ''
                    } • ${formatDuration(activePreview.totalMinutes)}`}
              </span>
            ) : onSelectDate ? (
              'Hover any square for details, or click a day to filter the timeline.'
            ) : (
              'Hover any square to inspect daily practice details.'
            )}
          </p>

          <div className="flex items-center gap-1.5">
            <span>Less</span>
            {([0, 1, 2, 3, 4] as const).map((lvl) => (
              <span
                key={`legend-${lvl}`}
                className={cn('h-3 w-3 rounded-[2px] border', INTENSITY_CLASSES[lvl])}
              />
            ))}
            <span>More</span>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
