import type {
  AssistanceLevel,
  AttemptOutcome,
  ConfidenceRating,
  LearningStatus,
  MasteryCriteria,
  Problem,
  ProblemAttempt,
  ProblemProgressSummary,
  RevisionHistory,
  RevisionSchedule,
  SolveClassification,
  UserSettings,
} from '@/types/domain';
import { addDaysLocal, diffDaysLocal } from './dates';

export function isIndependentSolve(
  outcome: AttemptOutcome,
  assistanceLevel: AssistanceLevel,
): boolean {
  return outcome === 'Solved' && assistanceLevel === 'Completely independent';
}

export function isAssistedSolve(
  outcome: AttemptOutcome,
  assistanceLevel: AssistanceLevel,
): boolean {
  return outcome === 'Solved' && assistanceLevel !== 'Completely independent';
}

export function sortAttemptsChronologically(attempts: ProblemAttempt[]): ProblemAttempt[] {
  return [...attempts].sort((a, b) => a.attemptedAt.localeCompare(b.attemptedAt));
}

export function deriveProblemStatus(
  attempts: ProblemAttempt[],
  schedule: RevisionSchedule | null,
): {
  status: LearningStatus;
  solveClassification: SolveClassification;
  independentSolveCount: number;
  assistedSolveCount: number;
  latestAttempt: ProblemAttempt | null;
} {
  if (attempts.length === 0) {
    return {
      status: 'Not Started',
      solveClassification: 'None',
      independentSolveCount: 0,
      assistedSolveCount: 0,
      latestAttempt: null,
    };
  }

  const ordered = sortAttemptsChronologically(attempts);
  const latestAttempt = ordered[ordered.length - 1] ?? null;

  let independentSolveCount = 0;
  let assistedSolveCount = 0;

  for (const attempt of ordered) {
    if (isIndependentSolve(attempt.outcome, attempt.assistanceLevel)) {
      independentSolveCount += 1;
    } else if (isAssistedSolve(attempt.outcome, attempt.assistanceLevel)) {
      assistedSolveCount += 1;
    }
  }

  const hasAnySolve = independentSolveCount > 0 || assistedSolveCount > 0;

  let solveClassification: SolveClassification = 'AttemptedOnly';
  if (latestAttempt) {
    if (isIndependentSolve(latestAttempt.outcome, latestAttempt.assistanceLevel)) {
      solveClassification = 'Independent';
    } else if (isAssistedSolve(latestAttempt.outcome, latestAttempt.assistanceLevel)) {
      solveClassification = 'Assisted';
    } else if (independentSolveCount > 0) {
      solveClassification = 'Independent';
    } else if (assistedSolveCount > 0) {
      solveClassification = 'Assisted';
    }
  }

  if (!hasAnySolve) {
    return {
      status: 'Attempted',
      solveClassification: 'AttemptedOnly',
      independentSolveCount,
      assistedSolveCount,
      latestAttempt,
    };
  }

  if (schedule?.status === 'mastered_maintenance') {
    return {
      status: 'Mastered',
      solveClassification,
      independentSolveCount,
      assistedSolveCount,
      latestAttempt,
    };
  }

  if (
    latestAttempt &&
    isIndependentSolve(latestAttempt.outcome, latestAttempt.assistanceLevel)
  ) {
    return {
      status: 'Solved',
      solveClassification: 'Independent',
      independentSolveCount,
      assistedSolveCount,
      latestAttempt,
    };
  }

  return {
    status: 'Learning',
    solveClassification,
    independentSolveCount,
    assistedSolveCount,
    latestAttempt,
  };
}

export interface ComputeNextRevisionInput {
  problemId: string;
  localDate: string;
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  confidence: ConfidenceRating;
  currentSchedule: RevisionSchedule | null;
  intervalsDays: number[];
  masteryCriteria: MasteryCriteria;
  nowIso: string;
  shortNote?: string;
}

export interface ComputeNextRevisionResult {
  nextSchedule: Omit<RevisionSchedule, 'id'>;
  historyEntry: Omit<RevisionHistory, 'id' | 'attemptId'>;
}

export function computeNextRevision(input: ComputeNextRevisionInput): ComputeNextRevisionResult {
  const intervals =
    input.intervalsDays.length > 0 ? [...input.intervalsDays].sort((a, b) => a - b) : [1, 3, 7, 14, 30];
  const firstInterval = intervals[0] ?? 1;
  const { currentSchedule, localDate, outcome, assistanceLevel, confidence, masteryCriteria } = input;

  // Initial attempt: always schedule a revision for the first interval (default +1 day)
  if (!currentSchedule) {
    const nextRevisionDate = addDaysLocal(localDate, firstInterval);
    return {
      nextSchedule: {
        problemId: input.problemId,
        status: 'active',
        intervalIndex: 0,
        currentIntervalDays: firstInterval,
        nextRevisionDate,
        lastReviewedDate: localDate,
        consecutiveSuccessCount: isIndependentSolve(outcome, assistanceLevel) && confidence >= masteryCriteria.minConfidence ? 1 : 0,
        resetCount: 0,
        updatedAt: input.nowIso,
      },
      historyEntry: {
        problemId: input.problemId,
        action: 'scheduled',
        previousIntervalDays: null,
        newIntervalDays: firstInterval,
        scheduledForDate: nextRevisionDate,
        completedDate: localDate,
        outcome,
        confidence,
        assistanceLevel,
        note: input.shortNote,
        createdAt: input.nowIso,
      },
    };
  }

  const prevInterval = currentSchedule.currentIntervalDays;
  const scheduledForDate = currentSchedule.nextRevisionDate ?? localDate;

  const requiresReset =
    outcome !== 'Solved' ||
    assistanceLevel === 'Major hint' ||
    assistanceLevel === 'Viewed solution';

  if (requiresReset) {
    const nextRevisionDate = addDaysLocal(localDate, firstInterval);
    return {
      nextSchedule: {
        problemId: input.problemId,
        status: 'active',
        intervalIndex: 0,
        currentIntervalDays: firstInterval,
        nextRevisionDate,
        lastReviewedDate: localDate,
        consecutiveSuccessCount: 0,
        resetCount: currentSchedule.resetCount + 1,
        updatedAt: input.nowIso,
      },
      historyEntry: {
        problemId: input.problemId,
        action: 'reset',
        previousIntervalDays: prevInterval,
        newIntervalDays: firstInterval,
        scheduledForDate,
        completedDate: localDate,
        outcome,
        confidence,
        assistanceLevel,
        note: input.shortNote,
        createdAt: input.nowIso,
      },
    };
  }

  const requiresRepeat =
    (masteryCriteria.requireIndependent && assistanceLevel !== 'Completely independent') ||
    assistanceLevel === 'Minor hint' ||
    confidence < masteryCriteria.minConfidence;

  if (requiresRepeat) {
    const clampedIndex = Math.min(currentSchedule.intervalIndex, intervals.length - 1);
    const repeatDays = intervals[clampedIndex] ?? prevInterval;
    const nextRevisionDate = addDaysLocal(localDate, repeatDays);
    return {
      nextSchedule: {
        problemId: input.problemId,
        status: 'active',
        intervalIndex: clampedIndex,
        currentIntervalDays: repeatDays,
        nextRevisionDate,
        lastReviewedDate: localDate,
        consecutiveSuccessCount: currentSchedule.consecutiveSuccessCount,
        resetCount: currentSchedule.resetCount,
        updatedAt: input.nowIso,
      },
      historyEntry: {
        problemId: input.problemId,
        action: 'completed',
        previousIntervalDays: prevInterval,
        newIntervalDays: repeatDays,
        scheduledForDate,
        completedDate: localDate,
        outcome,
        confidence,
        assistanceLevel,
        note: input.shortNote,
        createdAt: input.nowIso,
      },
    };
  }

  // Independent solve with confidence >= minConfidence
  const isAtFinalInterval =
    currentSchedule.status === 'mastered_maintenance' ||
    currentSchedule.intervalIndex >= intervals.length - 1;

  if (isAtFinalInterval) {
    const maintenanceDays = masteryCriteria.maintenanceIntervalDays;
    const nextRevisionDate = addDaysLocal(localDate, maintenanceDays);
    return {
      nextSchedule: {
        problemId: input.problemId,
        status: 'mastered_maintenance',
        intervalIndex: intervals.length - 1,
        currentIntervalDays: maintenanceDays,
        nextRevisionDate,
        lastReviewedDate: localDate,
        consecutiveSuccessCount: currentSchedule.consecutiveSuccessCount + 1,
        resetCount: currentSchedule.resetCount,
        updatedAt: input.nowIso,
      },
      historyEntry: {
        problemId: input.problemId,
        action: 'mastered',
        previousIntervalDays: prevInterval,
        newIntervalDays: maintenanceDays,
        scheduledForDate,
        completedDate: localDate,
        outcome,
        confidence,
        assistanceLevel,
        note: input.shortNote,
        createdAt: input.nowIso,
      },
    };
  }

  const nextIndex = currentSchedule.intervalIndex + 1;
  const nextDays = intervals[nextIndex] ?? intervals[intervals.length - 1] ?? 30;
  const nextRevisionDate = addDaysLocal(localDate, nextDays);

  return {
    nextSchedule: {
      problemId: input.problemId,
      status: 'active',
      intervalIndex: nextIndex,
      currentIntervalDays: nextDays,
      nextRevisionDate,
      lastReviewedDate: localDate,
      consecutiveSuccessCount: currentSchedule.consecutiveSuccessCount + 1,
      resetCount: currentSchedule.resetCount,
      updatedAt: input.nowIso,
    },
    historyEntry: {
      problemId: input.problemId,
      action: 'completed',
      previousIntervalDays: prevInterval,
      newIntervalDays: nextDays,
      scheduledForDate,
      completedDate: localDate,
      outcome,
      confidence,
      assistanceLevel,
      note: input.shortNote,
      createdAt: input.nowIso,
    },
  };
}

export function buildProblemProgressSummary(
  problem: Problem,
  attempts: ProblemAttempt[],
  schedule: RevisionSchedule | null,
  todayLocalDate: string,
): ProblemProgressSummary {
  const {
    status,
    solveClassification,
    independentSolveCount,
    assistedSolveCount,
    latestAttempt,
  } = deriveProblemStatus(attempts, schedule);

  const nextRevisionDate =
    schedule && schedule.status !== 'paused' ? schedule.nextRevisionDate : null;

  let revisionBucket: ProblemProgressSummary['revisionBucket'] = 'none';
  let daysOverdue = 0;

  if (schedule && schedule.status === 'active' && nextRevisionDate === null) {
    revisionBucket = 'pinned';
  } else if (nextRevisionDate) {
    const diff = diffDaysLocal(nextRevisionDate, todayLocalDate);
    if (diff > 0) {
      revisionBucket = 'overdue';
      daysOverdue = diff;
    } else if (diff === 0) {
      revisionBucket = 'due_today';
    } else {
      revisionBucket = 'upcoming';
    }
  }

  const weaknessSet = new Set<string>();
  for (const a of attempts) {
    for (const tagId of a.weaknessTagIds) {
      weaknessSet.add(tagId);
    }
  }

  return {
    problem,
    status,
    solveClassification,
    attemptCount: attempts.length,
    independentSolveCount,
    assistedSolveCount,
    latestAttempt,
    latestConfidence: latestAttempt?.confidence ?? null,
    latestAssistance: latestAttempt?.assistanceLevel ?? null,
    lastAttemptDate: latestAttempt?.localDate ?? null,
    schedule,
    nextRevisionDate,
    revisionBucket,
    daysOverdue,
    weaknessTagIds: Array.from(weaknessSet),
  };
}

export function prioritizeRevisionQueue(
  items: ProblemProgressSummary[],
): ProblemProgressSummary[] {
  return [...items].sort((a, b) => {
    // 1. Overdue first (more overdue first)
    if (a.daysOverdue !== b.daysOverdue) {
      return b.daysOverdue - a.daysOverdue;
    }
    // 2. Earliest next revision date
    if (a.nextRevisionDate && b.nextRevisionDate && a.nextRevisionDate !== b.nextRevisionDate) {
      return a.nextRevisionDate.localeCompare(b.nextRevisionDate);
    }
    // 3. Lower confidence first
    const confA = a.latestConfidence ?? 0;
    const confB = b.latestConfidence ?? 0;
    if (confA !== confB) {
      return confA - confB;
    }
    return a.problem.title.localeCompare(b.problem.title);
  });
}

export function getDefaultRevisionSettings(): Pick<
  UserSettings,
  'revisionIntervalsDays' | 'masteryCriteria'
> {
  return {
    revisionIntervalsDays: [1, 3, 7, 14, 30],
    masteryCriteria: {
      minConfidence: 4,
      requireIndependent: true,
      maintenanceIntervalDays: 30,
    },
  };
}
