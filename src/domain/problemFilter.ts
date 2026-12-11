import type {
  AssistanceLevel,
  ConfidenceRating,
  Difficulty,
  LearningStatus,
  ProblemProgressSummary,
  RoadmapProblemWithContext,
} from '@/types/domain';
import { addDaysLocal } from './dates';

export type RevisionFilter = 'all' | 'overdue' | 'due_today' | 'upcoming' | 'none';
export type LastAttemptedFilter = 'all' | 'today' | 'last_7_days' | 'last_30_days' | 'never';
export type ProblemSortField =
  | 'roadmapOrder'
  | 'difficulty'
  | 'nextRevisionDate'
  | 'confidence'
  | 'lastAttemptDate'
  | 'title';

export interface ProblemFilterCriteria {
  search: string;
  categoryId: string; // 'all' or categoryId
  difficulty: Difficulty | 'all';
  status: LearningStatus | 'all';
  confidence: ConfidenceRating | 'all';
  assistance: AssistanceLevel | 'all';
  weaknessTagId: string; // 'all' or tagId
  revisionStatus: RevisionFilter;
  lastAttempted: LastAttemptedFilter;
  sortBy: ProblemSortField;
  sortDir: 'asc' | 'desc';
}

export const DEFAULT_PROBLEM_FILTER: ProblemFilterCriteria = {
  search: '',
  categoryId: 'all',
  difficulty: 'all',
  status: 'all',
  confidence: 'all',
  assistance: 'all',
  weaknessTagId: 'all',
  revisionStatus: 'all',
  lastAttempted: 'all',
  sortBy: 'roadmapOrder',
  sortDir: 'asc',
};

const DIFFICULTY_RANK: Record<Difficulty, number> = {
  Easy: 1,
  Medium: 2,
  Hard: 3,
};

export function filterAndSortProblems<T extends ProblemProgressSummary>(
  items: T[],
  criteria: ProblemFilterCriteria,
  todayLocalDate: string,
): T[] {
  const query = criteria.search.trim().toLowerCase();
  const cutoff7 = addDaysLocal(todayLocalDate, -6);
  const cutoff30 = addDaysLocal(todayLocalDate, -29);

  const filtered = items.filter((item) => {
    if (query) {
      const categoryName =
        'categoryName' in item ? String((item as unknown as RoadmapProblemWithContext).categoryName) : '';
      const haystack = [
        item.problem.title,
        categoryName,
        ...item.problem.patterns,
        ...item.problem.tags,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (criteria.categoryId !== 'all' && 'categoryId' in item) {
      if ((item as unknown as RoadmapProblemWithContext).categoryId !== criteria.categoryId) {
        return false;
      }
    }

    if (criteria.difficulty !== 'all' && item.problem.difficulty !== criteria.difficulty) {
      return false;
    }

    if (criteria.status !== 'all' && item.status !== criteria.status) {
      return false;
    }

    if (criteria.confidence !== 'all' && item.latestConfidence !== criteria.confidence) {
      return false;
    }

    if (criteria.assistance !== 'all' && item.latestAssistance !== criteria.assistance) {
      return false;
    }

    if (
      criteria.weaknessTagId !== 'all' &&
      !item.weaknessTagIds.includes(criteria.weaknessTagId)
    ) {
      return false;
    }

    if (criteria.revisionStatus !== 'all' && item.revisionBucket !== criteria.revisionStatus) {
      return false;
    }

    if (criteria.lastAttempted !== 'all') {
      if (criteria.lastAttempted === 'never' && item.lastAttemptDate !== null) {
        return false;
      }
      if (criteria.lastAttempted === 'today' && item.lastAttemptDate !== todayLocalDate) {
        return false;
      }
      if (
        criteria.lastAttempted === 'last_7_days' &&
        (!item.lastAttemptDate || item.lastAttemptDate < cutoff7)
      ) {
        return false;
      }
      if (
        criteria.lastAttempted === 'last_30_days' &&
        (!item.lastAttemptDate || item.lastAttemptDate < cutoff30)
      ) {
        return false;
      }
    }

    return true;
  });

  const dir = criteria.sortDir === 'asc' ? 1 : -1;

  return filtered.sort((a, b) => {
    switch (criteria.sortBy) {
      case 'roadmapOrder': {
        if ('categoryOrder' in a && 'categoryOrder' in b) {
          const ra = a as unknown as RoadmapProblemWithContext;
          const rb = b as unknown as RoadmapProblemWithContext;
          if (ra.categoryOrder !== rb.categoryOrder) {
            return (ra.categoryOrder - rb.categoryOrder) * dir;
          }
          return (ra.order - rb.order) * dir;
        }
        return a.problem.title.localeCompare(b.problem.title) * dir;
      }
      case 'difficulty': {
        const diff =
          DIFFICULTY_RANK[a.problem.difficulty] - DIFFICULTY_RANK[b.problem.difficulty];
        return (diff !== 0 ? diff : a.problem.title.localeCompare(b.problem.title)) * dir;
      }
      case 'nextRevisionDate': {
        const da = a.nextRevisionDate ?? '9999-12-31';
        const db = b.nextRevisionDate ?? '9999-12-31';
        return da.localeCompare(db) * dir;
      }
      case 'confidence': {
        const ca = a.latestConfidence ?? -1;
        const cb = b.latestConfidence ?? -1;
        return (ca - cb) * dir;
      }
      case 'lastAttemptDate': {
        const la = a.lastAttemptDate ?? '0000-01-01';
        const lb = b.lastAttemptDate ?? '0000-01-01';
        return la.localeCompare(lb) * dir;
      }
      case 'title':
      default:
        return a.problem.title.localeCompare(b.problem.title) * dir;
    }
  });
}
