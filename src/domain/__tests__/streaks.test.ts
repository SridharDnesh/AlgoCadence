import { describe, expect, it } from 'vitest';
import { addDaysLocal, diffDaysLocal } from '@/domain/dates';
import { computeStreaks } from '@/domain/streaks';

describe('Local calendar dates and streaks', () => {
  it('computes calendar day differences cleanly across month boundaries', () => {
    expect(addDaysLocal('2026-12-30', 3)).toBe('2027-01-02');
    expect(diffDaysLocal('2026-12-28', '2027-01-02')).toBe(5);
  });

  it('calculates current and longest streaks accurately with deduplicated dates', () => {
    const attempts = [
      { localDate: '2026-12-01' },
      { localDate: '2026-12-02' },
      { localDate: '2026-12-03' },
      { localDate: '2026-12-04' },
      // gap on Dec 5
      { localDate: '2026-12-09' },
      { localDate: '2026-12-10' },
      { localDate: '2026-12-10' }, // duplicate same day
      { localDate: '2026-12-11' },
    ];

    const onDec11 = computeStreaks(attempts, '2026-12-11');
    expect(onDec11.currentStreak).toBe(3);
    expect(onDec11.longestStreak).toBe(4);
    expect(onDec11.activeToday).toBe(true);

    // Still preserves streak on Dec 12 before today's session if practiced yesterday (Dec 11)
    const onDec12 = computeStreaks(attempts, '2026-12-12');
    expect(onDec12.currentStreak).toBe(3);
    expect(onDec12.activeToday).toBe(false);

    // Resets current streak on Dec 13 after missing Dec 12
    const onDec13 = computeStreaks(attempts, '2026-12-13');
    expect(onDec13.currentStreak).toBe(0);
    expect(onDec13.longestStreak).toBe(4);
  });
});
