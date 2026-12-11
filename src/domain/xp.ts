import type { AssistanceLevel, AttemptOutcome, ConfidenceRating } from '@/types/domain';

export function computeAttemptXp(params: {
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  confidence: ConfidenceRating;
  isRevisionAttempt: boolean;
}): number {
  let base = 5;
  if (params.outcome === 'Solved') {
    if (params.assistanceLevel === 'Completely independent') {
      base = 25;
    } else if (params.assistanceLevel === 'Minor hint') {
      base = 15;
    } else {
      base = 10;
    }
  } else if (params.outcome === 'Partially solved') {
    base = 8;
  }

  const confidenceBonus = params.outcome === 'Solved' && params.confidence >= 4 ? 5 : 0;
  const revisionBonus = params.isRevisionAttempt && params.outcome === 'Solved' ? 10 : 0;
  return base + confidenceBonus + revisionBonus;
}

export function computeTotalXp(
  attempts: ReadonlyArray<{
    outcome: AttemptOutcome;
    assistanceLevel: AssistanceLevel;
    confidence: ConfidenceRating;
    isRevisionAttempt: boolean;
  }>,
): number {
  return attempts.reduce((sum, a) => sum + computeAttemptXp(a), 0);
}
