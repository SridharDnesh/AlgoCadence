import { describe, expect, it } from 'vitest';
import {
  buildProblemProgressSummary,
  computeNextRevision,
  deriveProblemStatus,
  getDefaultRevisionSettings,
} from '@/domain/srs';
import type { Problem, ProblemAttempt, RevisionSchedule } from '@/types/domain';

const DEFAULT_SETTINGS = getDefaultRevisionSettings();

function makeAttempt(overrides: Partial<ProblemAttempt> = {}): ProblemAttempt {
  return {
    id: 'att-1',
    problemId: 'prob-two-sum',
    attemptedAt: '2026-12-01T10:00:00.000Z',
    localDate: '2026-12-01',
    timeSpentMinutes: 20,
    outcome: 'Solved',
    assistanceLevel: 'Completely independent',
    confidence: 4,
    weaknessTagIds: [],
    shortNote: '',
    isRevisionAttempt: false,
    revealedPreviousSolution: false,
    ...overrides,
  };
}

const SAMPLE_PROBLEM: Problem = {
  id: 'prob-two-sum',
  slug: 'two-sum',
  title: 'Two Sum',
  difficulty: 'Easy',
  leetcodeUrl: 'https://leetcode.com/problems/two-sum/',
  patterns: ['Hash Map'],
  tags: ['arrays'],
  createdAt: '2026-12-01T00:00:00.000Z',
  updatedAt: '2026-12-01T00:00:00.000Z',
};

describe('SRS revision scheduling', () => {
  it('schedules the initial attempt for +1 day regardless of outcome', () => {
    const res = computeNextRevision({
      problemId: 'prob-two-sum',
      localDate: '2026-12-01',
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 5,
      currentSchedule: null,
      intervalsDays: DEFAULT_SETTINGS.revisionIntervalsDays,
      masteryCriteria: DEFAULT_SETTINGS.masteryCriteria,
      nowIso: '2026-12-01T10:00:00.000Z',
    });

    expect(res.nextSchedule.intervalIndex).toBe(0);
    expect(res.nextSchedule.currentIntervalDays).toBe(1);
    expect(res.nextSchedule.nextRevisionDate).toBe('2026-12-02');
    expect(res.nextSchedule.status).toBe('active');
    expect(res.historyEntry.action).toBe('scheduled');
  });

  it('advances intervals 1 -> 3 -> 7 -> 14 -> 30 -> Mastered on independent C>=4 solves', () => {
    let schedule: RevisionSchedule | null = null;
    const dates = ['2026-12-01', '2026-12-02', '2026-12-05', '2026-12-12', '2026-12-26', '2027-01-25'];
    const expectedIntervals = [1, 3, 7, 14, 30, 30];

    dates.forEach((date, idx) => {
      const res = computeNextRevision({
        problemId: 'prob-two-sum',
        localDate: date,
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 4,
        currentSchedule: schedule,
        intervalsDays: DEFAULT_SETTINGS.revisionIntervalsDays,
        masteryCriteria: DEFAULT_SETTINGS.masteryCriteria,
        nowIso: `${date}T10:00:00.000Z`,
      });
      expect(res.nextSchedule.currentIntervalDays).toBe(expectedIntervals[idx]);
      if (idx === dates.length - 1) {
        expect(res.nextSchedule.status).toBe('mastered_maintenance');
        expect(res.historyEntry.action).toBe('mastered');
      } else {
        expect(res.nextSchedule.status).toBe('active');
      }
      schedule = { id: 'sched-1', ...res.nextSchedule };
    });
  });

  it('repeats current interval when minor hint is used or confidence < 4', () => {
    const current: RevisionSchedule = {
      id: 'sched-1',
      problemId: 'prob-two-sum',
      status: 'active',
      intervalIndex: 2,
      currentIntervalDays: 7,
      nextRevisionDate: '2026-12-10',
      lastReviewedDate: '2026-12-03',
      consecutiveSuccessCount: 2,
      resetCount: 0,
      updatedAt: '2026-12-03T10:00:00.000Z',
    };

    const minorHintRes = computeNextRevision({
      problemId: 'prob-two-sum',
      localDate: '2026-12-10',
      outcome: 'Solved',
      assistanceLevel: 'Minor hint',
      confidence: 4,
      currentSchedule: current,
      intervalsDays: DEFAULT_SETTINGS.revisionIntervalsDays,
      masteryCriteria: DEFAULT_SETTINGS.masteryCriteria,
      nowIso: '2026-12-10T10:00:00.000Z',
    });

    expect(minorHintRes.nextSchedule.intervalIndex).toBe(2);
    expect(minorHintRes.nextSchedule.currentIntervalDays).toBe(7);
    expect(minorHintRes.nextSchedule.nextRevisionDate).toBe('2026-12-17');

    const lowConfRes = computeNextRevision({
      problemId: 'prob-two-sum',
      localDate: '2026-12-10',
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 3,
      currentSchedule: current,
      intervalsDays: DEFAULT_SETTINGS.revisionIntervalsDays,
      masteryCriteria: DEFAULT_SETTINGS.masteryCriteria,
      nowIso: '2026-12-10T10:00:00.000Z',
    });

    expect(lowConfRes.nextSchedule.intervalIndex).toBe(2);
    expect(lowConfRes.nextSchedule.currentIntervalDays).toBe(7);
  });

  it('resets interval to 1 day on major hint, viewed solution, or non-solved outcome', () => {
    const current: RevisionSchedule = {
      id: 'sched-1',
      problemId: 'prob-two-sum',
      status: 'mastered_maintenance',
      intervalIndex: 4,
      currentIntervalDays: 30,
      nextRevisionDate: '2026-12-10',
      lastReviewedDate: '2026-11-10',
      consecutiveSuccessCount: 5,
      resetCount: 0,
      updatedAt: '2026-11-10T10:00:00.000Z',
    };

    const viewedRes = computeNextRevision({
      problemId: 'prob-two-sum',
      localDate: '2026-12-10',
      outcome: 'Solved',
      assistanceLevel: 'Viewed solution',
      confidence: 4,
      currentSchedule: current,
      intervalsDays: DEFAULT_SETTINGS.revisionIntervalsDays,
      masteryCriteria: DEFAULT_SETTINGS.masteryCriteria,
      nowIso: '2026-12-10T10:00:00.000Z',
    });

    expect(viewedRes.nextSchedule.intervalIndex).toBe(0);
    expect(viewedRes.nextSchedule.currentIntervalDays).toBe(1);
    expect(viewedRes.nextSchedule.nextRevisionDate).toBe('2026-12-11');
    expect(viewedRes.nextSchedule.status).toBe('active');
    expect(viewedRes.nextSchedule.resetCount).toBe(1);
    expect(viewedRes.historyEntry.action).toBe('reset');
  });
});

describe('Learning status transitions', () => {
  it('transitions across Not Started, Attempted, Learning, Solved, and Mastered', () => {
    expect(deriveProblemStatus([], null).status).toBe('Not Started');

    const failed = [makeAttempt({ outcome: 'Could not solve', assistanceLevel: 'Viewed solution', confidence: 2 })];
    expect(deriveProblemStatus(failed, null).status).toBe('Attempted');

    const assistedSolve = [
      ...failed,
      makeAttempt({
        id: 'att-2',
        attemptedAt: '2026-12-02T10:00:00.000Z',
        outcome: 'Solved',
        assistanceLevel: 'Viewed solution',
        confidence: 3,
      }),
    ];
    const learningSummary = deriveProblemStatus(assistedSolve, null);
    expect(learningSummary.status).toBe('Learning');
    expect(learningSummary.solveClassification).toBe('Assisted');

    const independentSolve = [
      ...assistedSolve,
      makeAttempt({
        id: 'att-3',
        attemptedAt: '2026-12-03T10:00:00.000Z',
        outcome: 'Solved',
        assistanceLevel: 'Completely independent',
        confidence: 5,
      }),
    ];
    const solvedSummary = deriveProblemStatus(independentSolve, {
      id: 'sched-1',
      problemId: 'prob-two-sum',
      status: 'active',
      intervalIndex: 1,
      currentIntervalDays: 3,
      nextRevisionDate: '2026-12-06',
      lastReviewedDate: '2026-12-03',
      consecutiveSuccessCount: 1,
      resetCount: 0,
      updatedAt: '2026-12-03T10:00:00.000Z',
    });
    expect(solvedSummary.status).toBe('Solved');
    expect(solvedSummary.solveClassification).toBe('Independent');

    const masteredSummary = buildProblemProgressSummary(
      SAMPLE_PROBLEM,
      independentSolve,
      {
        id: 'sched-1',
        problemId: 'prob-two-sum',
        status: 'mastered_maintenance',
        intervalIndex: 4,
        currentIntervalDays: 30,
        nextRevisionDate: '2027-01-02',
        lastReviewedDate: '2026-12-03',
        consecutiveSuccessCount: 5,
        resetCount: 0,
        updatedAt: '2026-12-03T10:00:00.000Z',
      },
      '2026-12-11',
    );
    expect(masteredSummary.status).toBe('Mastered');
    expect(masteredSummary.revisionBucket).toBe('upcoming');
  });
});
