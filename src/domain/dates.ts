const MS_PER_DAY = 24 * 60 * 60 * 1000;

export function formatLocalDate(date: Date): string {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getTodayLocalDate(now: Date = new Date()): string {
  return formatLocalDate(now);
}

export function parseLocalDate(dateStr: string): Date {
  const parts = dateStr.split('-').map((p) => Number(p));
  const year = parts[0] ?? 1970;
  const month = (parts[1] ?? 1) - 1;
  const day = parts[2] ?? 1;
  return new Date(year, month, day, 0, 0, 0, 0);
}

export function addDaysLocal(dateStr: string, days: number): string {
  const date = parseLocalDate(dateStr);
  date.setDate(date.getDate() + days);
  return formatLocalDate(date);
}

/**
 * Returns (toDateStr - fromDateStr) in whole local calendar days.
 * Uses UTC midnight of each local Y/M/D tuple to avoid DST 23h/25h drift.
 */
export function diffDaysLocal(fromDateStr: string, toDateStr: string): number {
  const fromParts = fromDateStr.split('-').map(Number);
  const toParts = toDateStr.split('-').map(Number);
  const fromUtc = Date.UTC(fromParts[0] ?? 1970, (fromParts[1] ?? 1) - 1, fromParts[2] ?? 1);
  const toUtc = Date.UTC(toParts[0] ?? 1970, (toParts[1] ?? 1) - 1, toParts[2] ?? 1);
  return Math.round((toUtc - fromUtc) / MS_PER_DAY);
}

export function getCalendarWeekBoundsLocal(referenceDateStr: string): {
  start: string;
  end: string;
} {
  const ref = parseLocalDate(referenceDateStr);
  const dayOfWeek = ref.getDay(); // 0=Sun, 1=Mon, ...
  const diffToMonday = dayOfWeek === 0 ? -6 : 1 - dayOfWeek;
  const start = addDaysLocal(referenceDateStr, diffToMonday);
  const end = addDaysLocal(start, 6);
  return { start, end };
}

export function getLastNDaysDates(endDateStr: string, days: number): string[] {
  const result: string[] = [];
  for (let i = days - 1; i >= 0; i--) {
    result.push(addDaysLocal(endDateStr, -i));
  }
  return result;
}

export function formatDisplayDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function formatShortDate(dateStr: string): string {
  const d = parseLocalDate(dateStr);
  return d.toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
  });
}

export function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const rem = minutes % 60;
  return rem === 0 ? `${hours}h` : `${hours}h ${rem}m`;
}

/**
 * Returns the upcoming Sunday (or next Sunday if today is already Sunday)
 * for relaxed weekend review scheduling.
 */
export function getWeekendReviewSuggestion(todayLocalDate: string): {
  date: string;
  label: string;
  daysUntil: number;
} {
  const dow = parseLocalDate(todayLocalDate).getDay(); // 0=Sun..6=Sat
  const daysUntil = dow === 0 ? 7 : 7 - dow;
  return {
    date: addDaysLocal(todayLocalDate, daysUntil),
    label: dow === 0 ? 'Next Sunday' : 'This Sunday',
    daysUntil,
  };
}
