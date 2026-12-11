import { describe, expect, it } from 'vitest';
import { BUILT_IN_WEAKNESS_TAGS } from '@/data/weaknessTags';
import { computeAnalyticsSummary, generateWeeklyReport } from '@/domain/analytics';
import { buildProblemProgressSummary } from '@/domain/srs';
import type { Problem, ProblemAttempt, RoadmapProblemWithContext, WeaknessTag } from '@/types/domain';

function makeProblem(id: string, title: string): Problem {
  return {
    id,
    slug: id,
    title,
    difficulty: 'Medium',
    leetcodeUrl: `https://leetcode.com/problems/${id}/`,
    patterns: [],
    tags: [],
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
  };
}

function makeRoadmapContext(
  problem: Problem,
  categoryId: string,
  categoryName: string,
  attempts: ProblemAttempt[],
): RoadmapProblemWithContext {
  const summary = buildProblemProgressSummary(problem, attempts, null, '2026-12-11');
  return {
    ...summary,
    membershipId: `rmp-${problem.id}`,
    roadmapId: 'rm-1',
    categoryId,
    categoryName,
    categoryOrder: categoryId === 'cat-graphs' ? 0 : 1,
    order: 0,
  };
}

describe('Analytics and Weekly Report', () => {
  const tags: WeaknessTag[] = BUILT_IN_WEAKNESS_TAGS.map((t) => ({
    ...t,
    createdAt: '2026-12-01T00:00:00.000Z',
  }));

  it('refuses to classify topics as Weak or Strong when sample size is insufficient', () => {
    const p1 = makeProblem('p1', 'Number of Islands');
    const attempts: ProblemAttempt[] = [
      {
        id: 'a1',
        problemId: 'p1',
        attemptedAt: '2026-12-10T10:00:00.000Z',
        localDate: '2026-12-10',
        timeSpentMinutes: 40,
        outcome: 'Could not solve',
        assistanceLevel: 'Viewed solution',
        confidence: 1,
        weaknessTagIds: ['tag-pattern-recognition'],
        shortNote: 'Struggled with DFS visited marking',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
    ];

    const summary = computeAnalyticsSummary({
      roadmapProblems: [makeRoadmapContext(p1, 'cat-graphs', 'Graphs', attempts)],
      attempts,
      revisionHistory: [],
      weaknessTags: tags,
    });

    expect(summary.topics[0]?.classification).toBe('Insufficient Data');
    expect(summary.weakestTopics).toHaveLength(0);
  });

  it('classifies Weak and Strong topics once sample thresholds are met and generates weekly report', () => {
    const g1 = makeProblem('g1', 'Number of Islands');
    const g2 = makeProblem('g2', 'Course Schedule');
    const a1 = makeProblem('a1', 'Two Sum');
    const a2 = makeProblem('a2', 'Group Anagrams');

    const attempts: ProblemAttempt[] = [
      // Graphs: 3 attempts across 2 problems, all failed/assisted low confidence -> Weak
      {
        id: 'att-g1',
        problemId: 'g1',
        attemptedAt: '2026-12-08T10:00:00.000Z',
        localDate: '2026-12-08',
        timeSpentMinutes: 45,
        outcome: 'Could not solve',
        assistanceLevel: 'Viewed solution',
        confidence: 2,
        weaknessTagIds: ['tag-pattern-recognition'],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
      {
        id: 'att-g2',
        problemId: 'g2',
        attemptedAt: '2026-12-09T10:00:00.000Z',
        localDate: '2026-12-09',
        timeSpentMinutes: 50,
        outcome: 'Partially solved',
        assistanceLevel: 'Major hint',
        confidence: 2,
        weaknessTagIds: ['tag-pattern-recognition', 'tag-edge-cases'],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
      {
        id: 'att-g3',
        problemId: 'g2',
        attemptedAt: '2026-12-10T10:00:00.000Z',
        localDate: '2026-12-10',
        timeSpentMinutes: 35,
        outcome: 'Solved',
        assistanceLevel: 'Viewed solution',
        confidence: 3,
        weaknessTagIds: ['tag-edge-cases'],
        shortNote: '',
        isRevisionAttempt: true,
        revealedPreviousSolution: true,
      },
      // Arrays: 3 independent high-confidence solves across 2 problems -> Strong
      {
        id: 'att-a1',
        problemId: 'a1',
        attemptedAt: '2026-12-08T11:00:00.000Z',
        localDate: '2026-12-08',
        timeSpentMinutes: 12,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 5,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
      {
        id: 'att-a2',
        problemId: 'a2',
        attemptedAt: '2026-12-09T11:00:00.000Z',
        localDate: '2026-12-09',
        timeSpentMinutes: 18,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 4,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: false,
        revealedPreviousSolution: false,
      },
      {
        id: 'att-a3',
        problemId: 'a1',
        attemptedAt: '2026-12-11T11:00:00.000Z',
        localDate: '2026-12-11',
        timeSpentMinutes: 10,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 5,
        weaknessTagIds: [],
        shortNote: '',
        isRevisionAttempt: true,
        revealedPreviousSolution: false,
      },
    ];

    const roadmapProblems: RoadmapProblemWithContext[] = [
      makeRoadmapContext(g1, 'cat-graphs', 'Graphs', attempts.filter((a) => a.problemId === 'g1')),
      makeRoadmapContext(g2, 'cat-graphs', 'Graphs', attempts.filter((a) => a.problemId === 'g2')),
      makeRoadmapContext(a1, 'cat-arrays', 'Arrays & Hashing', attempts.filter((a) => a.problemId === 'a1')),
      makeRoadmapContext(a2, 'cat-arrays', 'Arrays & Hashing', attempts.filter((a) => a.problemId === 'a2')),
    ];

    const analytics = computeAnalyticsSummary({
      roadmapProblems,
      attempts,
      revisionHistory: [],
      weaknessTags: tags,
    });

    expect(analytics.weakestTopics.map((t) => t.topicName)).toEqual(['Graphs']);
    expect(analytics.strongestTopics.map((t) => t.topicName)).toEqual(['Arrays & Hashing']);
    expect(analytics.weaknessTagStats[0]?.tagName).toBe('Pattern recognition');

    const report = generateWeeklyReport({
      todayLocalDate: '2026-12-11',
      attempts,
      revisionHistory: [],
      analytics,
      weaknessTags: tags,
      overdueCount: 2,
    });

    expect(report.problemsAttemptedCount).toBe(4);
    expect(report.independentSolvesCount).toBe(3);
    expect(report.totalPracticeMinutes).toBe(170);
    expect(report.topicsRequiringAttention[0]).toContain('Graphs');
    expect(report.recommendedFocusNextWeek.some((r) => r.includes('overdue'))).toBe(true);
  });
});
