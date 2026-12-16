import {
  CheckCircle2,
  Circle,
  Clock,
  HelpCircle,
  Sparkles,
  Target,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import type {
  Difficulty,
  LearningStatus,
  SolveClassification,
} from '@/types/domain';

export function DifficultyBadge({ difficulty }: { difficulty: Difficulty }) {
  const variant =
    difficulty === 'Easy'
      ? 'success'
      : difficulty === 'Medium'
        ? 'warning'
        : 'danger';
  return <Badge variant={variant}>{difficulty}</Badge>;
}

export function LearningStatusBadge({ status }: { status: LearningStatus }) {
  switch (status) {
    case 'Mastered':
      return (
        <Badge variant="success">
          <Sparkles className="h-3 w-3" />
          Mastered
        </Badge>
      );
    case 'Solved':
      return (
        <Badge variant="info">
          <CheckCircle2 className="h-3 w-3" />
          Solved
        </Badge>
      );
    case 'Learning':
      return (
        <Badge variant="warning">
          <Target className="h-3 w-3" />
          Learning
        </Badge>
      );
    case 'Attempted':
      return (
        <Badge variant="danger">
          <Clock className="h-3 w-3" />
          Attempted
        </Badge>
      );
    case 'Not Started':
    default:
      return (
        <Badge variant="outline">
          <Circle className="h-3 w-3" />
          Not Started
        </Badge>
      );
  }
}

export function SolveClassificationBadge({
  classification,
}: {
  classification: SolveClassification;
}) {
  if (classification === 'Independent') {
    return (
      <Badge variant="success" className="text-[11px]">
        Independent
      </Badge>
    );
  }
  if (classification === 'Assisted') {
    return (
      <Badge variant="warning" className="text-[11px]">
        <HelpCircle className="h-3 w-3" />
        Assisted
      </Badge>
    );
  }
  return null;
}

export function RevisionBucketBadge({
  bucket,
  daysOverdue,
  nextDate,
}: {
  bucket: 'none' | 'overdue' | 'due_today' | 'upcoming' | 'pinned';
  daysOverdue: number;
  nextDate: string | null;
}) {
  if (bucket === 'overdue') {
    return <Badge variant="warning">Ready ({daysOverdue}d ago)</Badge>;
  }
  if (bucket === 'due_today') {
    return <Badge variant="info">Recall Today</Badge>;
  }
  if (bucket === 'pinned') {
    return <Badge variant="info">In Review Deck</Badge>;
  }
  if (bucket === 'upcoming' && nextDate) {
    return <Badge variant="outline">Review: {nextDate}</Badge>;
  }
  return null;
}
