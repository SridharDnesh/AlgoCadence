import { z } from 'zod';

export const DifficultySchema = z.enum(['Easy', 'Medium', 'Hard']);
export const AttemptOutcomeSchema = z.enum([
  'Could not solve',
  'Partially solved',
  'Solved',
]);
export const AssistanceLevelSchema = z.enum([
  'Completely independent',
  'Minor hint',
  'Major hint',
  'Viewed solution',
]);
export const ConfidenceRatingSchema = z.union([
  z.literal(1),
  z.literal(2),
  z.literal(3),
  z.literal(4),
  z.literal(5),
]);
export const ProgrammingLanguageSchema = z.enum([
  'javascript',
  'typescript',
  'python',
  'java',
  'cpp',
  'go',
]);
export const ThemeModeSchema = z.enum(['dark', 'light']);

export const RoadmapImportRowSchema = z.object({
  title: z.string().trim().min(1, 'Problem title is required'),
  category: z.string().trim().min(1, 'Category is required'),
  difficulty: DifficultySchema,
  leetcodeUrl: z
    .string()
    .trim()
    .url('Valid LeetCode URL is required')
    .refine(
      (val) => val.startsWith('http://') || val.startsWith('https://'),
      'URL must start with http:// or https://',
    ),
  neetcodeUrl: z
    .string()
    .trim()
    .url('Must be a valid URL')
    .optional()
    .or(z.literal('')),
  patterns: z.array(z.string().trim().min(1)).default([]),
  tags: z.array(z.string().trim().min(1)).default([]),
  order: z.number().int().nonnegative().optional(),
});

export type RoadmapImportRow = z.infer<typeof RoadmapImportRowSchema>;

export const JsonRoadmapImportSchema = z.object({
  name: z.string().trim().min(1, 'Roadmap name is required'),
  description: z.string().trim().optional().default(''),
  problems: z.array(RoadmapImportRowSchema).min(1, 'At least one problem is required'),
});

export const RoadmapSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  source: z.string().optional(),
  isBuiltIn: z.boolean(),
  isArchived: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const RoadmapCategorySchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  name: z.string().min(1),
  description: z.string().optional(),
  order: z.number().int().nonnegative(),
});

export const RoadmapProblemSchema = z.object({
  id: z.string().min(1),
  roadmapId: z.string().min(1),
  categoryId: z.string().min(1),
  problemId: z.string().min(1),
  order: z.number().int().nonnegative(),
});

export const ProblemSchema = z.object({
  id: z.string().min(1),
  slug: z.string().min(1),
  title: z.string().min(1),
  difficulty: DifficultySchema,
  leetcodeUrl: z.string().url(),
  neetcodeUrl: z.string().url().optional(),
  patterns: z.array(z.string()),
  tags: z.array(z.string()),
  createdAt: z.string(),
  updatedAt: z.string(),
});

export const ReferenceLinkSchema = z.object({
  url: z.string().url(),
  label: z.string().optional(),
  kind: z.enum(['youtube', 'article']).optional(),
});

export const CodeChatMessageSchema = z.object({
  role: z.enum(['user', 'assistant']),
  content: z.string(),
  createdAt: z.string().optional(),
});

export const ProblemAttemptSchema = z.object({
  id: z.string().min(1),
  problemId: z.string().min(1),
  attemptedAt: z.string(),
  localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  timeSpentMinutes: z.number().min(0).max(1440),
  outcome: AttemptOutcomeSchema,
  assistanceLevel: AssistanceLevelSchema,
  confidence: ConfidenceRatingSchema,
  weaknessTagIds: z.array(z.string()),
  shortNote: z.string(),
  referenceLinks: z.array(ReferenceLinkSchema).optional(),
  isRevisionAttempt: z.boolean(),
  revealedPreviousSolution: z.boolean(),
  initialThoughtProcess: z.string().optional(),
  problemUnderstanding: z.string().optional(),
  bruteForceApproach: z.string().optional(),
  optimizedApproach: z.string().optional(),
  timeComplexity: z.string().optional(),
  spaceComplexity: z.string().optional(),
  mistakesMade: z.string().optional(),
  edgeCasesMissed: z.string().optional(),
  keyLearnings: z.string().optional(),
  patternRecognition: z.string().optional(),
  solutionCode: z.string().optional(),
  language: ProgrammingLanguageSchema.optional(),
  customTags: z.array(z.string()).optional(),
  aiSummary: z.string().optional(),
  codeExplanation: z.string().optional(),
  aiChat: z.array(CodeChatMessageSchema).optional(),
  hiddenInCodebook: z.boolean().optional(),
  additionalNotes: z.string().optional(),
});

export const RevisionScheduleSchema = z.object({
  id: z.string().min(1),
  problemId: z.string().min(1),
  status: z.enum(['active', 'mastered_maintenance', 'paused']),
  intervalIndex: z.number().int().nonnegative(),
  currentIntervalDays: z.number().int().positive(),
  nextRevisionDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
  lastReviewedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  consecutiveSuccessCount: z.number().int().nonnegative(),
  resetCount: z.number().int().nonnegative(),
  updatedAt: z.string(),
});

export const RevisionHistorySchema = z.object({
  id: z.string().min(1),
  problemId: z.string().min(1),
  attemptId: z.string().optional(),
  action: z.enum(['scheduled', 'completed', 'rescheduled', 'reset', 'mastered']),
  previousIntervalDays: z.number().nullable(),
  newIntervalDays: z.number().int().positive(),
  scheduledForDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  completedDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  outcome: AttemptOutcomeSchema.optional(),
  confidence: ConfidenceRatingSchema.optional(),
  assistanceLevel: AssistanceLevelSchema.optional(),
  note: z.string().optional(),
  createdAt: z.string(),
});

export const DailyJournalSchema = z.object({
  id: z.string().min(1),
  dateKey: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  learnedToday: z.string(),
  whatWasDifficult: z.string(),
  mistakesMade: z.string(),
  understoodBetter: z.string(),
  shouldRevisit: z.string(),
  nextAction: z.string(),
  updatedAt: z.string(),
});

export const WeaknessTagSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  isBuiltIn: z.boolean(),
  createdAt: z.string(),
});

export const UserSettingsSchema = z.object({
  id: z.literal('default'),
  theme: ThemeModeSchema,
  defaultLanguage: ProgrammingLanguageSchema,
  activeRoadmapId: z.string().min(1),
  dailyProblemTarget: z.number().int().min(1).max(20),
  dailyTimeTargetMinutes: z.number().int().min(5).max(720),
  revisionIntervalsDays: z.array(z.number().int().min(1).max(365)).min(1).max(12),
  masteryCriteria: z.object({
    minConfidence: ConfidenceRatingSchema,
    requireIndependent: z.boolean(),
    maintenanceIntervalDays: z.number().int().min(1).max(365),
  }),
  updatedAt: z.string(),
});

export const BackupPayloadSchema = z.object({
  schemaVersion: z.number().int().positive(),
  exportedAt: z.string(),
  data: z.object({
    roadmaps: z.array(RoadmapSchema),
    roadmapCategories: z.array(RoadmapCategorySchema),
    roadmapProblems: z.array(RoadmapProblemSchema),
    problems: z.array(ProblemSchema),
    problemAttempts: z.array(ProblemAttemptSchema),
    revisionSchedules: z.array(RevisionScheduleSchema),
    revisionHistory: z.array(RevisionHistorySchema),
    dailyJournals: z.array(DailyJournalSchema),
    weaknessTags: z.array(WeaknessTagSchema),
    settings: z.array(UserSettingsSchema),
  }),
});
