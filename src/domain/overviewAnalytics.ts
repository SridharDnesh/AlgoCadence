import type { LearningUnit } from '@/hooks/useAppState';
import type { Difficulty, ProblemAttempt, ProblemProgressSummary } from '@/types/domain';
import {
  MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION,
  MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION,
} from './analytics';
import { isIndependentSolve } from './srs';

export interface OverviewTopicInsight {
  id: string;
  name: string;
  attemptCount: number;
  attemptedProblems: number;
  solvedCount: number;
  totalCount: number;
  independentSolveRate: number;
  avgConfidence: number;
  strengthScore: number;
}

export interface DifficultyAverageTime {
  difficulty: Difficulty;
  attemptCount: number;
  avgMinutes: number | null;
}

export interface OverviewAnalyticsSnapshot {
  totalAttempts: number;
  solvedAttemptCount: number;
  partialAttemptCount: number;
  wrongAttemptCount: number;
  unsolvedProblemCount: number;
  totalMinutes: number;
  activeDaysCount: number;
  independentSolveRate: number | null;
  avgConfidence: number | null;
  avgMinutesPerAttempt: number | null;
  difficultyTimes: DifficultyAverageTime[];
  strongestTopics: OverviewTopicInsight[];
  focusTopics: OverviewTopicInsight[];
  classifiedTopicCount: number;
}

/**
 * Computes sample-size-aware Overview analytics directly from actual units, summaries, and attempts.
 */
export function computeOverviewAnalytics(params: {
  units: LearningUnit[];
  allSummaries: ProblemProgressSummary[];
  attempts: ProblemAttempt[];
}): OverviewAnalyticsSnapshot {
  const { units, allSummaries, attempts } = params;
  const totalAttempts = attempts.length;
  const solvedAttemptCount = attempts.filter((a) => a.outcome === 'Solved').length;
  const partialAttemptCount = attempts.filter(
    (a) => a.outcome === 'Partially solved',
  ).length;
  const wrongAttemptCount = attempts.filter(
    (a) => a.outcome === 'Could not solve',
  ).length;
  const unsolvedProblemCount = allSummaries.filter(
    (s) => s.status === 'Attempted',
  ).length;
  const totalMinutes = attempts.reduce((sum, a) => sum + a.timeSpentMinutes, 0);
  const activeDaysCount = new Set(attempts.map((a) => a.localDate)).size;

  const independentAttempts = attempts.filter((a) =>
    isIndependentSolve(a.outcome, a.assistanceLevel),
  ).length;
  const independentSolveRate =
    totalAttempts > 0 ? Math.round((independentAttempts / totalAttempts) * 100) : null;

  const avgConfidence =
    totalAttempts > 0
      ? Number(
          (
            attempts.reduce((sum, a) => sum + a.confidence, 0) / totalAttempts
          ).toFixed(1),
        )
      : null;

  const avgMinutesPerAttempt =
    totalAttempts > 0 ? Math.round(totalMinutes / totalAttempts) : null;

  const difficultyMap = new Map<string, Difficulty>(
    allSummaries.map((s) => [s.problem.id, s.problem.difficulty]),
  );

  const difficultyTimes: DifficultyAverageTime[] = (
    ['Easy', 'Medium', 'Hard'] as Difficulty[]
  ).map((difficulty) => {
    const solvedMatching = attempts.filter(
      (a) => a.outcome === 'Solved' && difficultyMap.get(a.problemId) === difficulty,
    );
    return {
      difficulty,
      attemptCount: solvedMatching.length,
      avgMinutes:
        solvedMatching.length > 0
          ? Math.round(
              solvedMatching.reduce((s, a) => s + a.timeSpentMinutes, 0) /
                solvedMatching.length,
            )
          : null,
    };
  });

  const attemptsByProblem = new Map<string, ProblemAttempt[]>();
  for (const a of attempts) {
    const arr = attemptsByProblem.get(a.problemId) ?? [];
    arr.push(a);
    attemptsByProblem.set(a.problemId, arr);
  }

  const classifiedTopics: OverviewTopicInsight[] = [];
  for (const unit of units) {
    const topicAttempts: ProblemAttempt[] = [];
    let attemptedProblems = 0;

    for (const node of unit.nodes) {
      const list = attemptsByProblem.get(node.problemId) ?? [];
      if (list.length > 0) {
        attemptedProblems += 1;
        topicAttempts.push(...list);
      }
    }

    if (
      topicAttempts.length < MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION ||
      attemptedProblems < MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION
    ) {
      continue;
    }

    const indep = topicAttempts.filter((a) =>
      isIndependentSolve(a.outcome, a.assistanceLevel),
    ).length;
    const independentRate = Math.round((indep / topicAttempts.length) * 100);
    const avgConf = Number(
      (
        topicAttempts.reduce((s, a) => s + a.confidence, 0) / topicAttempts.length
      ).toFixed(2),
    );
    const confNorm = ((avgConf - 1) / 4) * 100;
    const strengthScore = Math.round(independentRate * 0.6 + confNorm * 0.4);

    classifiedTopics.push({
      id: unit.id,
      name: unit.name,
      attemptCount: topicAttempts.length,
      attemptedProblems,
      solvedCount: unit.solvedCount,
      totalCount: unit.totalCount,
      independentSolveRate: independentRate,
      avgConfidence: avgConf,
      strengthScore,
    });
  }

  const strongestTopics = classifiedTopics
    .filter(
      (t) =>
        t.strengthScore >= 75 &&
        t.independentSolveRate >= 65 &&
        t.avgConfidence >= 3.8,
    )
    .sort((a, b) => b.strengthScore - a.strengthScore)
    .slice(0, 3);

  const focusTopics = classifiedTopics
    .filter(
      (t) =>
        t.strengthScore < 65 ||
        t.independentSolveRate < 55 ||
        t.avgConfidence < 3.4,
    )
    .sort((a, b) => a.strengthScore - b.strengthScore)
    .slice(0, 3);

  return {
    totalAttempts,
    solvedAttemptCount,
    partialAttemptCount,
    wrongAttemptCount,
    unsolvedProblemCount,
    totalMinutes,
    activeDaysCount,
    independentSolveRate,
    avgConfidence,
    avgMinutesPerAttempt,
    difficultyTimes,
    strongestTopics,
    focusTopics,
    classifiedTopicCount: classifiedTopics.length,
  };
}
