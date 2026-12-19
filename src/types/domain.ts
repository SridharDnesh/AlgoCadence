export type Difficulty = 'Easy' | 'Medium' | 'Hard';

export type LearningStatus =
  | 'Not Started'
  | 'Attempted'
  | 'Learning'
  | 'Solved'
  | 'Mastered';

export type AttemptOutcome = 'Could not solve' | 'Partially solved' | 'Solved';

export type AssistanceLevel =
  | 'Completely independent'
  | 'Minor hint'
  | 'Major hint'
  | 'Viewed solution';

export type ConfidenceRating = 1 | 2 | 3 | 4 | 5;

export const CONFIDENCE_DESCRIPTIONS: Record<ConfidenceRating, string> = {
  1: 'I do not understand the solution.',
  2: 'I understand parts of the solution.',
  3: 'I understand the solution but cannot reproduce it confidently.',
  4: 'I can solve the problem independently.',
  5: 'I can confidently explain, implement, and optimize the solution.',
};

export type ProgrammingLanguage =
  | 'javascript'
  | 'typescript'
  | 'python'
  | 'java'
  | 'cpp'
  | 'go';

export type ThemeMode = 'dark' | 'light';

export interface Roadmap {
  id: string;
  name: string;
  description: string;
  source?: string;
  isBuiltIn: boolean;
  isArchived: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface RoadmapCategory {
  id: string;
  roadmapId: string;
  name: string;
  description?: string;
  order: number;
}

export interface RoadmapProblem {
  id: string;
  roadmapId: string;
  categoryId: string;
  problemId: string;
  order: number;
}

export interface Problem {
  id: string;
  slug: string;
  title: string;
  difficulty: Difficulty;
  leetcodeUrl: string;
  neetcodeUrl?: string;
  patterns: string[];
  tags: string[];
  createdAt: string;
  updatedAt: string;
}

export interface ReferenceLink {
  url: string;
  label?: string;
  kind?: 'youtube' | 'article';
}

export interface CodeChatMessage {
  role: 'user' | 'assistant';
  content: string;
  createdAt?: string;
}

export interface ProblemAttempt {
  id: string;
  problemId: string;
  attemptedAt: string; // ISO timestamp
  localDate: string; // YYYY-MM-DD in local calendar
  timeSpentMinutes: number;
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  confidence: ConfidenceRating;
  weaknessTagIds: string[];
  shortNote: string;
  referenceLinks?: ReferenceLink[];
  isRevisionAttempt: boolean;
  revealedPreviousSolution: boolean;

  // Optional Deep Reflection fields
  initialThoughtProcess?: string;
  problemUnderstanding?: string;
  bruteForceApproach?: string;
  optimizedApproach?: string;
  timeComplexity?: string;
  spaceComplexity?: string;
  mistakesMade?: string;
  edgeCasesMissed?: string;
  keyLearnings?: string;
  patternRecognition?: string;
  solutionCode?: string;
  language?: ProgrammingLanguage;
  customTags?: string[];
  aiSummary?: string;
  codeExplanation?: string;
  aiChat?: CodeChatMessage[];
  hiddenInCodebook?: boolean;
  additionalNotes?: string;
}

export type RevisionScheduleStatus = 'active' | 'mastered_maintenance' | 'paused';

export interface RevisionSchedule {
  id: string;
  problemId: string;
  status: RevisionScheduleStatus;
  intervalIndex: number;
  currentIntervalDays: number;
  nextRevisionDate: string | null; // YYYY-MM-DD local calendar date, or null when pinned without date
  lastReviewedDate: string; // YYYY-MM-DD local calendar date
  consecutiveSuccessCount: number;
  resetCount: number;
  updatedAt: string;
}

export type RevisionHistoryAction =
  | 'scheduled'
  | 'completed'
  | 'rescheduled'
  | 'reset'
  | 'mastered';

export interface RevisionHistory {
  id: string;
  problemId: string;
  attemptId?: string;
  action: RevisionHistoryAction;
  previousIntervalDays: number | null;
  newIntervalDays: number;
  scheduledForDate: string; // YYYY-MM-DD
  completedDate?: string; // YYYY-MM-DD
  outcome?: AttemptOutcome;
  confidence?: ConfidenceRating;
  assistanceLevel?: AssistanceLevel;
  note?: string;
  createdAt: string;
}

export interface DailyJournal {
  id: string;
  dateKey: string; // YYYY-MM-DD local calendar date
  learnedToday: string;
  whatWasDifficult: string;
  mistakesMade: string;
  understoodBetter: string;
  shouldRevisit: string;
  nextAction: string;
  updatedAt: string;
}

export interface WeaknessTag {
  id: string;
  name: string;
  isBuiltIn: boolean;
  createdAt: string;
}

export interface MasteryCriteria {
  minConfidence: ConfidenceRating;
  requireIndependent: boolean;
  maintenanceIntervalDays: number;
}

export interface UserSettings {
  id: 'default';
  theme: ThemeMode;
  defaultLanguage: ProgrammingLanguage;
  activeRoadmapId: string;
  dailyProblemTarget: number;
  dailyTimeTargetMinutes: number;
  revisionIntervalsDays: number[];
  masteryCriteria: MasteryCriteria;
  updatedAt: string;
}

// Derived / View Types
export type SolveClassification = 'None' | 'AttemptedOnly' | 'Assisted' | 'Independent';

export interface ProblemProgressSummary {
  problem: Problem;
  status: LearningStatus;
  solveClassification: SolveClassification;
  attemptCount: number;
  independentSolveCount: number;
  assistedSolveCount: number;
  latestAttempt: ProblemAttempt | null;
  latestConfidence: ConfidenceRating | null;
  latestAssistance: AssistanceLevel | null;
  lastAttemptDate: string | null;
  schedule: RevisionSchedule | null;
  nextRevisionDate: string | null;
  revisionBucket: 'none' | 'overdue' | 'due_today' | 'upcoming' | 'pinned';
  daysOverdue: number;
  weaknessTagIds: string[];
}

export interface RoadmapProblemWithContext extends ProblemProgressSummary {
  membershipId: string;
  roadmapId: string;
  categoryId: string;
  categoryName: string;
  categoryOrder: number;
  order: number;
}

export interface BackupPayload {
  schemaVersion: number;
  exportedAt: string;
  data: {
    roadmaps: Roadmap[];
    roadmapCategories: RoadmapCategory[];
    roadmapProblems: RoadmapProblem[];
    problems: Problem[];
    problemAttempts: ProblemAttempt[];
    revisionSchedules: RevisionSchedule[];
    revisionHistory: RevisionHistory[];
    dailyJournals: DailyJournal[];
    weaknessTags: WeaknessTag[];
    settings: UserSettings[];
  };
}
