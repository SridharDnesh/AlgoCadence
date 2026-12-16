import { describe, expect, it } from 'vitest';
import { getWeekendReviewSuggestion } from '@/domain/dates';
import type { LearningUnit } from '@/hooks/useAppState';
import type { ProblemAttempt, ProblemProgressSummary } from '@/types/domain';
import { computeOverviewAnalytics } from '../overviewAnalytics';

function makeSummary(id: string, slug: string, title: string, difficulty: 'Easy' | 'Medium' | 'Hard'): ProblemProgressSummary {
  return {
    problem: {
      id,
      slug,
      title,
      difficulty,
      leetcodeUrl: `https://leetcode.com/problems/${slug}/`,
      patterns: [],
      tags: [],
      createdAt: '2026-12-01T00:00:00Z',
      updatedAt: '2026-12-01T00:00:00Z',
    },
    status: 'Solved',
    solveClassification: 'Independent',
    attemptCount: 1,
    independentSolveCount: 1,
    assistedSolveCount: 0,
    latestAttempt: null,
    latestConfidence: 4,
    latestAssistance: 'Completely independent',
    lastAttemptDate: '2026-12-12',
    weaknessTagIds: [],
    nextRevisionDate: null,
    schedule: null,
    revisionBucket: 'none',
    daysOverdue: 0,
  };
}

describe('computeOverviewAnalytics', () => {
  it('computes solo solve rate, difficulty timing, and guards low-sample topics', () => {
    const p1 = makeSummary('prob-two-sum', 'two-sum', 'Two Sum', 'Easy');
    const p2 = makeSummary('prob-anagram', 'valid-anagram', 'Valid Anagram', 'Easy');
    const p3 = makeSummary('prob-3sum', '3sum', '3Sum', 'Medium');

    const units: LearningUnit[] = [
      {
        id: 'cat-arrays',
        unitNumber: 1,
        name: 'Arrays & Hashing',
        description: '',
        solvedCount: 2,
        masteredCount: 0,
        totalCount: 9,
        nodes: [
          {
            slug: 'two-sum',
            problemId: 'prob-two-sum',
            summary: p1,
            categoryName: 'Arrays & Hashing',
            unitNumber: 1,
            isNextRecommended: false,
          },
          {
            slug: 'valid-anagram',
            problemId: 'prob-anagram',
            summary: p2,
            categoryName: 'Arrays & Hashing',
            unitNumber: 1,
            isNextRecommended: false,
          },
        ],
      },
      {
        id: 'cat-two-pointers',
        unitNumber: 2,
        name: 'Two Pointers',
        description: '',
        solvedCount: 0,
        masteredCount: 0,
        totalCount: 5,
        nodes: [
          {
            slug: '3sum',
            problemId: 'prob-3sum',
            summary: p3,
            categoryName: 'Two Pointers',
            unitNumber: 2,
            isNextRecommended: false,
          },
        ],
      },
    ];

    const attempts: ProblemAttempt[] = [
      {
        id: 'a1',
        problemId: 'prob-two-sum',
        attemptedAt: '2026-12-10T10:00:00Z',
        localDate: '2026-12-10',
        timeSpentMinutes: 10,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 5,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
      {
        id: 'a2',
        problemId: 'prob-anagram',
        attemptedAt: '2026-12-11T10:00:00Z',
        localDate: '2026-12-11',
        timeSpentMinutes: 20,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 4,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
      {
        id: 'a3',
        problemId: 'prob-two-sum',
        attemptedAt: '2026-12-12T10:00:00Z',
        localDate: '2026-12-12',
        timeSpentMinutes: 15,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 5,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: true,
        revealedPreviousSolution: false,
      },
      {
        id: 'a4',
        problemId: 'prob-3sum',
        attemptedAt: '2026-12-12T11:00:00Z',
        localDate: '2026-12-12',
        timeSpentMinutes: 40,
        outcome: 'Partially solved',
        assistanceLevel: 'Major hint',
        confidence: 2,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
    ];

    const result = computeOverviewAnalytics({
      units,
      allSummaries: [p1, p2, p3],
      attempts,
    });

    expect(result.totalAttempts).toBe(4);
    expect(result.solvedAttemptCount).toBe(3);
    expect(result.partialAttemptCount).toBe(1);
    expect(result.wrongAttemptCount).toBe(0);
    expect(result.totalMinutes).toBe(85);
    expect(result.activeDaysCount).toBe(3);
    expect(result.independentSolveRate).toBe(75);
    expect(result.avgConfidence).toBe(4);
    expect(result.difficultyTimes[0]).toEqual({
      difficulty: 'Easy',
      attemptCount: 3,
      avgMinutes: 15,
    });
    expect(result.difficultyTimes[1]).toEqual({
      difficulty: 'Medium',
      attemptCount: 0,
      avgMinutes: null,
    });
    expect(result.classifiedTopicCount).toBe(1);
    expect(result.strongestTopics[0]?.name).toBe('Arrays & Hashing');
    expect(result.focusTopics).toHaveLength(0);
  });

  it('computes weekend Sunday suggestion cleanly from any weekday', () => {
    // 2026-12-16 is Wednesday -> This Sunday is 2026-12-20 (+4d)
    expect(getWeekendReviewSuggestion('2026-12-16')).toEqual({
      date: '2026-12-20',
      label: 'This Sunday',
      daysUntil: 4,
    });
    // 2026-12-20 is Sunday -> Next Sunday is 2026-12-27 (+7d)
    expect(getWeekendReviewSuggestion('2026-12-20')).toEqual({
      date: '2026-12-27',
      label: 'Next Sunday',
      daysUntil: 7,
    });
  });
});
