import { describe, expect, it } from 'vitest';
import { computeAttemptXp, computeTotalXp } from '@/domain/xp';

describe('XP scoring engine', () => {
  it('awards highest XP for independent high-confidence solves and revisions', () => {
    expect(
      computeAttemptXp({
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 5,
        isRevisionAttempt: false,
      }),
    ).toBe(30);

    expect(
      computeAttemptXp({
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 4,
        isRevisionAttempt: true,
      }),
    ).toBe(40);

    expect(
      computeAttemptXp({
        outcome: 'Could not solve',
        assistanceLevel: 'Viewed solution',
        confidence: 1,
        isRevisionAttempt: false,
      }),
    ).toBe(5);
  });

  it('sums total XP across multiple attempts', () => {
    const total = computeTotalXp([
      {
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 4,
        isRevisionAttempt: false,
      },
      {
        outcome: 'Partially solved',
        assistanceLevel: 'Minor hint',
        confidence: 2,
        isRevisionAttempt: false,
      },
    ]);
    expect(total).toBe(38);
  });
});
