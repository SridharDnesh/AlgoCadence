import type {
  Difficulty,
  ProblemAttempt,
  RevisionHistory,
  RoadmapProblemWithContext,
  WeaknessTag,
} from '@/types/domain';
import { addDaysLocal, getCalendarWeekBoundsLocal } from './dates';
import { isAssistedSolve, isIndependentSolve } from './srs';

export const MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION = 3;
export const MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION = 2;

export type TopicClassification = 'Strong' | 'Balanced' | 'Weak' | 'Insufficient Data';

export interface TopicAnalytics {
  categoryId: string;
  topicName: string;
  totalProblems: number;
  attemptedProblems: number;
  solvedProblems: number;
  independentSolvedProblems: number;
  assistedSolvedProblems: number;
  masteredProblems: number;
  attemptCount: number;
  avgConfidence: number | null;
  avgTimeMinutes: number | null;
  independentSolveRate: number | null; // % of attempts solved independently
  assistanceRate: number | null; // % of attempts requiring minor/major/viewed solution
  strengthScore: number | null; // 0..100 composite when sufficient data
  classification: TopicClassification;
  insufficientReason: string | null;
}

export interface WeaknessTagStat {
  tagId: string;
  tagName: string;
  count: number;
  percentageOfAttempts: number;
}

export interface DifficultyTimingStat {
  difficulty: Difficulty;
  attemptCount: number;
  solvedCount: number;
  independentCount: number;
  avgMinutes: number | null;
}

export interface MistakeEntry {
  problemId: string;
  problemTitle: string;
  text: string;
  kind: 'mistake' | 'edge_case';
  localDate: string;
}

export interface RepeatedlyForgottenProblem {
  problemId: string;
  title: string;
  difficulty: Difficulty;
  categoryName: string;
  resetCount: number;
  attemptCount: number;
  latestConfidence: number | null;
}

export interface AnalyticsSummary {
  totalAttempts: number;
  overallIndependentSolveRate: number | null;
  revisionSuccessRate: number | null;
  revisionSampleSize: number;
  topics: TopicAnalytics[];
  weakestTopics: TopicAnalytics[];
  strongestTopics: TopicAnalytics[];
  topicsNeedingPractice: TopicAnalytics[];
  topicsRequiringMostAssistance: TopicAnalytics[];
  weaknessTagStats: WeaknessTagStat[];
  difficultyTiming: DifficultyTimingStat[];
  recentMistakes: MistakeEntry[];
  repeatedlyForgotten: RepeatedlyForgottenProblem[];
}

export function computeAnalyticsSummary(params: {
  roadmapProblems: RoadmapProblemWithContext[];
  attempts: ProblemAttempt[];
  revisionHistory: RevisionHistory[];
  weaknessTags: WeaknessTag[];
}): AnalyticsSummary {
  const { roadmapProblems, attempts, revisionHistory, weaknessTags } = params;
  const tagMap = new Map(weaknessTags.map((t) => [t.id, t.name]));

  // Map problemId -> attempts
  const attemptsByProblem = new Map<string, ProblemAttempt[]>();
  for (const a of attempts) {
    const list = attemptsByProblem.get(a.problemId) ?? [];
    list.push(a);
    attemptsByProblem.set(a.problemId, list);
  }

  // Group roadmap problems by category
  const byCategory = new Map<
    string,
    { categoryId: string; topicName: string; order: number; items: RoadmapProblemWithContext[] }
  >();
  for (const item of roadmapProblems) {
    const existing = byCategory.get(item.categoryId);
    if (existing) {
      existing.items.push(item);
    } else {
      byCategory.set(item.categoryId, {
        categoryId: item.categoryId,
        topicName: item.categoryName,
        order: item.categoryOrder,
        items: [item],
      });
    }
  }

  const topics: TopicAnalytics[] = [];

  for (const group of Array.from(byCategory.values()).sort((a, b) => a.order - b.order)) {
    const uniqueProblemIds = new Set(group.items.map((i) => i.problem.id));
    const topicAttempts: ProblemAttempt[] = [];
    for (const pid of uniqueProblemIds) {
      const list = attemptsByProblem.get(pid);
      if (list) topicAttempts.push(...list);
    }

    const attemptedProblems = group.items.filter((i) => i.attemptCount > 0).length;
    const solvedProblems = group.items.filter(
      (i) => i.status === 'Solved' || i.status === 'Mastered' || i.status === 'Learning',
    ).length;
    const independentSolvedProblems = group.items.filter(
      (i) => i.independentSolveCount > 0,
    ).length;
    const assistedSolvedProblems = group.items.filter(
      (i) => i.independentSolveCount === 0 && i.assistedSolveCount > 0,
    ).length;
    const masteredProblems = group.items.filter((i) => i.status === 'Mastered').length;

    const attemptCount = topicAttempts.length;
    const avgConfidence =
      attemptCount > 0
        ? Number(
            (topicAttempts.reduce((s, a) => s + a.confidence, 0) / attemptCount).toFixed(2),
          )
        : null;
    const avgTimeMinutes =
      attemptCount > 0
        ? Math.round(
            topicAttempts.reduce((s, a) => s + a.timeSpentMinutes, 0) / attemptCount,
          )
        : null;

    const indepCount = topicAttempts.filter((a) =>
      isIndependentSolve(a.outcome, a.assistanceLevel),
    ).length;
    const assistedAttemptCount = topicAttempts.filter(
      (a) => a.assistanceLevel !== 'Completely independent',
    ).length;

    const independentSolveRate =
      attemptCount > 0 ? Math.round((indepCount / attemptCount) * 100) : null;
    const assistanceRate =
      attemptCount > 0 ? Math.round((assistedAttemptCount / attemptCount) * 100) : null;

    const hasSufficientData =
      attemptCount >= MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION &&
      attemptedProblems >= MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION;

    let strengthScore: number | null = null;
    let classification: TopicClassification = 'Insufficient Data';
    let insufficientReason: string | null = null;

    if (!hasSufficientData) {
      insufficientReason = `Need at least ${MIN_ATTEMPTS_FOR_TOPIC_CLASSIFICATION} attempts across ${MIN_PROBLEMS_FOR_TOPIC_CLASSIFICATION} problems (currently ${attemptCount} attempts / ${attemptedProblems} problems).`;
    } else if (independentSolveRate !== null && avgConfidence !== null) {
      const confNorm = ((avgConfidence - 1) / 4) * 100;
      strengthScore = Math.round(independentSolveRate * 0.6 + confNorm * 0.4);
      if (strengthScore < 55 || independentSolveRate < 45 || avgConfidence < 3) {
        classification = 'Weak';
      } else if (strengthScore >= 75 && independentSolveRate >= 65 && avgConfidence >= 3.8) {
        classification = 'Strong';
      } else {
        classification = 'Balanced';
      }
    }

    topics.push({
      categoryId: group.categoryId,
      topicName: group.topicName,
      totalProblems: group.items.length,
      attemptedProblems,
      solvedProblems,
      independentSolvedProblems,
      assistedSolvedProblems,
      masteredProblems,
      attemptCount,
      avgConfidence,
      avgTimeMinutes,
      independentSolveRate,
      assistanceRate,
      strengthScore,
      classification,
      insufficientReason,
    });
  }

  const classifiedTopics = topics.filter((t) => t.classification !== 'Insufficient Data');
  const weakestTopics = classifiedTopics
    .filter((t) => t.classification === 'Weak')
    .sort((a, b) => (a.strengthScore ?? 0) - (b.strengthScore ?? 0));

  const strongestTopics = classifiedTopics
    .filter((t) => t.classification === 'Strong')
    .sort((a, b) => (b.strengthScore ?? 0) - (a.strengthScore ?? 0));

  const topicsNeedingPractice = [...topics]
    .filter(
      (t) =>
        t.classification === 'Weak' ||
        (t.totalProblems > 0 && t.solvedProblems / t.totalProblems < 0.35),
    )
    .sort((a, b) => {
      if (a.classification === 'Weak' && b.classification !== 'Weak') return -1;
      if (b.classification === 'Weak' && a.classification !== 'Weak') return 1;
      const covA = a.totalProblems > 0 ? a.solvedProblems / a.totalProblems : 0;
      const covB = b.totalProblems > 0 ? b.solvedProblems / b.totalProblems : 0;
      return covA - covB;
    });

  const topicsRequiringMostAssistance = classifiedTopics
    .filter((t) => (t.assistanceRate ?? 0) > 0)
    .sort((a, b) => (b.assistanceRate ?? 0) - (a.assistanceRate ?? 0));

  // Overall rates
  const totalAttempts = attempts.length;
  const totalIndep = attempts.filter((a) =>
    isIndependentSolve(a.outcome, a.assistanceLevel),
  ).length;
  const overallIndependentSolveRate =
    totalAttempts > 0 ? Math.round((totalIndep / totalAttempts) * 100) : null;

  const completedRevisions = revisionHistory.filter(
    (h) => h.action === 'completed' || h.action === 'mastered' || h.action === 'reset',
  );
  const revisionSuccessCount = completedRevisions.filter(
    (h) => h.action === 'completed' || h.action === 'mastered',
  ).length;
  const revisionSuccessRate =
    completedRevisions.length > 0
      ? Math.round((revisionSuccessCount / completedRevisions.length) * 100)
      : null;

  // Weakness tag frequency
  const tagCounts = new Map<string, number>();
  for (const a of attempts) {
    for (const tid of a.weaknessTagIds) {
      tagCounts.set(tid, (tagCounts.get(tid) ?? 0) + 1);
    }
  }
  const weaknessTagStats: WeaknessTagStat[] = Array.from(tagCounts.entries())
    .map(([tagId, count]) => ({
      tagId,
      tagName: tagMap.get(tagId) ?? tagId,
      count,
      percentageOfAttempts:
        totalAttempts > 0 ? Math.round((count / totalAttempts) * 100) : 0,
    }))
    .sort((a, b) => b.count - a.count);

  // Average solving time by difficulty
  const problemDifficultyMap = new Map(
    roadmapProblems.map((rp) => [rp.problem.id, rp.problem.difficulty]),
  );
  const problemTitleMap = new Map(
    roadmapProblems.map((rp) => [rp.problem.id, rp.problem.title]),
  );

  const difficulties: Difficulty[] = ['Easy', 'Medium', 'Hard'];
  const difficultyTiming: DifficultyTimingStat[] = difficulties.map((diff) => {
    const matching = attempts.filter(
      (a) => problemDifficultyMap.get(a.problemId) === diff,
    );
    const solved = matching.filter((a) => a.outcome === 'Solved');
    const indep = matching.filter((a) =>
      isIndependentSolve(a.outcome, a.assistanceLevel),
    );
    const avgMinutes =
      matching.length > 0
        ? Math.round(
            matching.reduce((s, a) => s + a.timeSpentMinutes, 0) / matching.length,
          )
        : null;
    return {
      difficulty: diff,
      attemptCount: matching.length,
      solvedCount: solved.length,
      independentCount: indep.length,
      avgMinutes,
    };
  });

  // Recent mistakes & edge cases
  const recentMistakes: MistakeEntry[] = [];
  const sortedAttempts = [...attempts].sort((a, b) =>
    b.attemptedAt.localeCompare(a.attemptedAt),
  );
  for (const a of sortedAttempts) {
    const title = problemTitleMap.get(a.problemId) ?? 'Problem';
    if (a.mistakesMade?.trim()) {
      recentMistakes.push({
        problemId: a.problemId,
        problemTitle: title,
        text: a.mistakesMade.trim(),
        kind: 'mistake',
        localDate: a.localDate,
      });
    }
    if (a.edgeCasesMissed?.trim()) {
      recentMistakes.push({
        problemId: a.problemId,
        problemTitle: title,
        text: a.edgeCasesMissed.trim(),
        kind: 'edge_case',
        localDate: a.localDate,
      });
    }
  }

  // Repeatedly forgotten problems
  const repeatedlyForgotten: RepeatedlyForgottenProblem[] = roadmapProblems
    .filter((rp) => (rp.schedule?.resetCount ?? 0) > 0)
    .map((rp) => ({
      problemId: rp.problem.id,
      title: rp.problem.title,
      difficulty: rp.problem.difficulty,
      categoryName: rp.categoryName,
      resetCount: rp.schedule?.resetCount ?? 0,
      attemptCount: rp.attemptCount,
      latestConfidence: rp.latestConfidence,
    }))
    .sort((a, b) => b.resetCount - a.resetCount || b.attemptCount - a.attemptCount);

  return {
    totalAttempts,
    overallIndependentSolveRate,
    revisionSuccessRate,
    revisionSampleSize: completedRevisions.length,
    topics,
    weakestTopics,
    strongestTopics,
    topicsNeedingPractice,
    topicsRequiringMostAssistance,
    weaknessTagStats,
    difficultyTiming,
    recentMistakes: recentMistakes.slice(0, 20),
    repeatedlyForgotten,
  };
}

export interface WeeklyLearningReport {
  weekStart: string;
  weekEnd: string;
  problemsAttemptedCount: number;
  totalAttempts: number;
  independentSolvesCount: number;
  assistedSolvesCount: number;
  totalPracticeMinutes: number;
  revisionsCompletedCount: number;
  topWeaknesses: Array<{ name: string; count: number }>;
  areasOfImprovement: string[];
  topicsRequiringAttention: string[];
  recommendedFocusNextWeek: string[];
}

export function generateWeeklyReport(params: {
  todayLocalDate: string;
  attempts: ProblemAttempt[];
  revisionHistory: RevisionHistory[];
  analytics: AnalyticsSummary;
  weaknessTags: WeaknessTag[];
  overdueCount: number;
}): WeeklyLearningReport {
  const { start: weekStart, end: weekEnd } = getCalendarWeekBoundsLocal(
    params.todayLocalDate,
  );
  const prevWeekStart = addDaysLocal(weekStart, -7);
  const prevWeekEnd = addDaysLocal(weekStart, -1);

  const thisWeekAttempts = params.attempts.filter(
    (a) => a.localDate >= weekStart && a.localDate <= weekEnd,
  );
  const prevWeekAttempts = params.attempts.filter(
    (a) => a.localDate >= prevWeekStart && a.localDate <= prevWeekEnd,
  );

  const uniqueProblemIds = new Set(thisWeekAttempts.map((a) => a.problemId));
  const independentSolvesCount = thisWeekAttempts.filter((a) =>
    isIndependentSolve(a.outcome, a.assistanceLevel),
  ).length;
  const assistedSolvesCount = thisWeekAttempts.filter((a) =>
    isAssistedSolve(a.outcome, a.assistanceLevel),
  ).length;
  const totalPracticeMinutes = thisWeekAttempts.reduce(
    (s, a) => s + a.timeSpentMinutes,
    0,
  );

  const revisionsCompletedCount = params.revisionHistory.filter(
    (h) =>
      h.completedDate &&
      h.completedDate >= weekStart &&
      h.completedDate <= weekEnd &&
      (h.action === 'completed' || h.action === 'mastered'),
  ).length;

  const tagNameMap = new Map(params.weaknessTags.map((t) => [t.id, t.name]));
  const weekTagCounts = new Map<string, number>();
  for (const a of thisWeekAttempts) {
    for (const tid of a.weaknessTagIds) {
      weekTagCounts.set(tid, (weekTagCounts.get(tid) ?? 0) + 1);
    }
  }
  const topWeaknesses = Array.from(weekTagCounts.entries())
    .map(([id, count]) => ({ name: tagNameMap.get(id) ?? id, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 4);

  const areasOfImprovement: string[] = [];
  if (thisWeekAttempts.length > 0 && prevWeekAttempts.length > 0) {
    const curIndepRate = independentSolvesCount / thisWeekAttempts.length;
    const prevIndepCount = prevWeekAttempts.filter((a) =>
      isIndependentSolve(a.outcome, a.assistanceLevel),
    ).length;
    const prevIndepRate = prevIndepCount / prevWeekAttempts.length;
    if (curIndepRate > prevIndepRate + 0.05) {
      areasOfImprovement.push(
        `Independent solve rate improved from ${Math.round(prevIndepRate * 100)}% to ${Math.round(curIndepRate * 100)}% compared to last week.`,
      );
    }

    const curAvgConf =
      thisWeekAttempts.reduce((s, a) => s + a.confidence, 0) / thisWeekAttempts.length;
    const prevAvgConf =
      prevWeekAttempts.reduce((s, a) => s + a.confidence, 0) / prevWeekAttempts.length;
    if (curAvgConf > prevAvgConf + 0.2) {
      areasOfImprovement.push(
        `Average confidence increased from ${prevAvgConf.toFixed(1)} to ${curAvgConf.toFixed(1)} / 5.`,
      );
    }

    const prevMinutes = prevWeekAttempts.reduce((s, a) => s + a.timeSpentMinutes, 0);
    if (totalPracticeMinutes > prevMinutes) {
      areasOfImprovement.push(
        `Practice volume increased by ${totalPracticeMinutes - prevMinutes} minutes over last week.`,
      );
    }
  }

  if (revisionsCompletedCount > 0) {
    areasOfImprovement.push(
      `Completed ${revisionsCompletedCount} scheduled spaced repetition review${revisionsCompletedCount === 1 ? '' : 's'} this week.`,
    );
  }
  if (areasOfImprovement.length === 0 && thisWeekAttempts.length > 0) {
    areasOfImprovement.push(
      `Logged ${thisWeekAttempts.length} attempt${thisWeekAttempts.length === 1 ? '' : 's'} across ${uniqueProblemIds.size} problem${uniqueProblemIds.size === 1 ? '' : 's'} this week.`,
    );
  }

  const topicsRequiringAttention = params.analytics.weakestTopics
    .slice(0, 3)
    .map(
      (t) =>
        `${t.topicName} (${t.independentSolveRate ?? 0}% independent across ${t.attemptCount} attempts)`,
    );

  const recommendedFocusNextWeek: string[] = [];
  if (params.overdueCount > 0) {
    recommendedFocusNextWeek.push(
      `Clear ${params.overdueCount} overdue revision${params.overdueCount === 1 ? '' : 's'} using active recall before adding new problems.`,
    );
  }
  if (params.analytics.weakestTopics.length > 0) {
    const target = params.analytics.weakestTopics[0];
    if (target) {
      recommendedFocusNextWeek.push(
        `Dedicate 2–3 sessions to ${target.topicName} to raise independent solve rate above 65%.`,
      );
    }
  }
  if (topWeaknesses.length > 0 && topWeaknesses[0]) {
    recommendedFocusNextWeek.push(
      `Target "${topWeaknesses[0].name}" — your most frequent weakness tag this week (${topWeaknesses[0].count}x).`,
    );
  }
  const untouched = params.analytics.topics.find((t) => t.attemptedProblems === 0);
  if (untouched && recommendedFocusNextWeek.length < 3) {
    recommendedFocusNextWeek.push(
      `Begin exploring ${untouched.topicName} (${untouched.totalProblems} problems untouched).`,
    );
  }

  return {
    weekStart,
    weekEnd,
    problemsAttemptedCount: uniqueProblemIds.size,
    totalAttempts: thisWeekAttempts.length,
    independentSolvesCount,
    assistedSolvesCount,
    totalPracticeMinutes,
    revisionsCompletedCount,
    topWeaknesses,
    areasOfImprovement,
    topicsRequiringAttention,
    recommendedFocusNextWeek,
  };
}

export function formatWeeklyReportMarkdown(report: WeeklyLearningReport): string {
  const lines = [
    `# Weekly DSA Learning Report (${report.weekStart} to ${report.weekEnd})`,
    '',
    `- **Unique Problems Attempted:** ${report.problemsAttemptedCount} (${report.totalAttempts} total attempts)`,
    `- **Independent Solves:** ${report.independentSolvesCount}`,
    `- **Assisted Solves:** ${report.assistedSolvesCount}`,
    `- **Total Practice Time:** ${report.totalPracticeMinutes} minutes`,
    `- **Revisions Completed:** ${report.revisionsCompletedCount}`,
    '',
    '## Most Frequent Weaknesses',
    ...(report.topWeaknesses.length > 0
      ? report.topWeaknesses.map((w) => `- ${w.name} (${w.count})`)
      : ['- None tagged this week']),
    '',
    '## Areas of Improvement',
    ...(report.areasOfImprovement.length > 0
      ? report.areasOfImprovement.map((a) => `- ${a}`)
      : ['- Keep logging attempts to surface week-over-week trends']),
    '',
    '## Topics Requiring Additional Attention',
    ...(report.topicsRequiringAttention.length > 0
      ? report.topicsRequiringAttention.map((t) => `- ${t}`)
      : ['- No weak topics flagged (either performing well or insufficient sample size yet)']),
    '',
    '## Recommended Focus for Next Week',
    ...(report.recommendedFocusNextWeek.length > 0
      ? report.recommendedFocusNextWeek.map((r) => `- ${r}`)
      : ['- Maintain daily consistency and complete scheduled reviews']),
  ];
  return lines.join('\n');
}
