import { useMemo, useState } from 'react';
import { buildHeatmapActivity, type DailyActivityCell } from '@/domain/streaks';
import { cn } from '@/lib/utils';
import type { ProblemAttempt } from '@/types/domain';

interface ActivityHeatmapProps {
  attempts: ProblemAttempt[];
  todayLocalDate: string;
}

const INTENSITY_CLASSES: Record<DailyActivityCell['intensity'], string> = {
  0: 'bg-secondary/70 border-border/40',
  1: 'bg-emerald-500/30 border-emerald-500/40',
  2: 'bg-emerald-500/50 border-emerald-500/60',
  3: 'bg-emerald-500/75 border-emerald-400/70',
  4: 'bg-emerald-400 border-emerald-300',
};

export function ActivityHeatmap({ attempts, todayLocalDate }: ActivityHeatmapProps) {
  const cells = useMemo(
    () => buildHeatmapActivity(attempts, todayLocalDate, 168), // 24 weeks
    [attempts, todayLocalDate],
  );
  const [hovered, setHovered] = useState<DailyActivityCell | null>(null);

  const weeks = useMemo(() => {
    const grouped: DailyActivityCell[][] = [];
    for (let i = 0; i < cells.length; i += 7) {
      grouped.push(cells.slice(i, i + 7));
    }
    return grouped;
  }, [cells]);

  return (
    <div className="space-y-3">
      <div className="overflow-x-auto pb-1">
        <div className="inline-flex gap-1">
          {weeks.map((week, wIdx) => (
            <div key={wIdx} className="flex flex-col gap-1">
              {week.map((cell) => (
                <button
                  key={cell.date}
                  type="button"
                  onMouseEnter={() => setHovered(cell)}
                  onFocus={() => setHovered(cell)}
                  aria-label={`${cell.date}: ${cell.attemptCount} attempts, ${cell.totalMinutes} minutes`}
                  className={cn(
                    'h-3.5 w-3.5 rounded-[3px] border transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring',
                    INTENSITY_CLASSES[cell.intensity],
                  )}
                />
              ))}
            </div>
          ))}
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
        <span className="min-h-[16px]">
          {hovered
            ? `${hovered.date}: ${hovered.attemptCount} attempt${hovered.attemptCount === 1 ? '' : 's'} (${hovered.independentCount} independent, ${hovered.assistedCount} assisted) • ${hovered.totalMinutes}m`
            : 'Last 24 weeks of practice activity (hover any day for details)'}
        </span>
        <div className="flex items-center gap-1.5">
          <span>Less</span>
          {([0, 1, 2, 3, 4] as const).map((lvl) => (
            <span
              key={lvl}
              className={cn('inline-block h-3 w-3 rounded-[2px] border', INTENSITY_CLASSES[lvl])}
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}
