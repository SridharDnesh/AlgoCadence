import { formatLocalDate } from '@/domain/dates';
import {
  extractLeetCodeSlug,
  type RoadmapImportPreview,
} from '@/domain/roadmapImport';
import { computeNextRevision } from '@/domain/srs';
import type {
  AssistanceLevel,
  AttemptOutcome,
  BackupPayload,
  ConfidenceRating,
  DailyJournal,
  Difficulty,
  Problem,
  ProblemAttempt,
  ProgrammingLanguage,
  ReferenceLink,
  Roadmap,
  RoadmapCategory,
  RoadmapProblem,
  UserSettings,
  WeaknessTag,
} from '@/types/domain';
import { BackupPayloadSchema } from '@/types/schemas';
import {
  CURRENT_SCHEMA_VERSION,
  DsaDatabase,
  db as defaultDb,
  seedDatabaseIfNeeded,
} from './database';

export function createId(prefix: string): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}

export type ManualRevisionPlan =
  | { mode: 'off' }
  | { mode: 'pinned' }
  | { mode: 'date'; date: string }
  | { mode: 'keep' };

export interface RecordAttemptInput {
  problemId: string;
  attemptedAt?: string;
  localDate?: string;
  timeSpentMinutes: number;
  outcome: AttemptOutcome;
  assistanceLevel: AssistanceLevel;
  confidence: ConfidenceRating;
  weaknessTagIds: string[];
  shortNote: string;
  referenceLinks?: ReferenceLink[];
  isRevisionAttempt: boolean;
  revealedPreviousSolution: boolean;
  manualRevision?: ManualRevisionPlan;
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
  additionalNotes?: string;
}

export class DsaRepository {
  constructor(private readonly database: DsaDatabase = defaultDb) {}

  async recordAttempt(input: RecordAttemptInput): Promise<ProblemAttempt> {
    const now = new Date();
    const nowIso = input.attemptedAt ?? now.toISOString();
    const localDate = input.localDate ?? formatLocalDate(now);
    const attemptId = createId('att');

    const attempt: ProblemAttempt = {
      id: attemptId,
      problemId: input.problemId,
      attemptedAt: nowIso,
      localDate,
      timeSpentMinutes: Math.max(0, Math.round(input.timeSpentMinutes)),
      outcome: input.outcome,
      assistanceLevel: input.assistanceLevel,
      confidence: input.confidence,
      weaknessTagIds: Array.from(new Set(input.weaknessTagIds)),
      shortNote: input.shortNote.trim(),
      referenceLinks:
        input.referenceLinks && input.referenceLinks.length > 0
          ? input.referenceLinks
          : undefined,
      isRevisionAttempt: input.isRevisionAttempt,
      revealedPreviousSolution: input.revealedPreviousSolution,
      initialThoughtProcess: input.initialThoughtProcess?.trim() || undefined,
      problemUnderstanding: input.problemUnderstanding?.trim() || undefined,
      bruteForceApproach: input.bruteForceApproach?.trim() || undefined,
      optimizedApproach: input.optimizedApproach?.trim() || undefined,
      timeComplexity: input.timeComplexity?.trim() || undefined,
      spaceComplexity: input.spaceComplexity?.trim() || undefined,
      mistakesMade: input.mistakesMade?.trim() || undefined,
      edgeCasesMissed: input.edgeCasesMissed?.trim() || undefined,
      keyLearnings: input.keyLearnings?.trim() || undefined,
      patternRecognition: input.patternRecognition?.trim() || undefined,
      solutionCode: input.solutionCode?.trim() ? input.solutionCode : undefined,
      language: input.language,
      customTags:
        input.customTags && input.customTags.length > 0
          ? Array.from(new Set(input.customTags.map((t) => t.trim()).filter(Boolean)))
          : undefined,
      aiSummary: input.aiSummary?.trim() || undefined,
      codeExplanation: input.codeExplanation?.trim() || undefined,
      additionalNotes: input.additionalNotes?.trim() || undefined,
    };

    await this.database.transaction(
      'rw',
      [
        this.database.problemAttempts,
        this.database.revisionSchedules,
        this.database.revisionHistory,
        this.database.settings,
      ],
      async () => {
        const settings = await this.database.settings.get('default');
        const intervalsDays = settings?.revisionIntervalsDays ?? [1, 3, 7, 14, 30];
        const masteryCriteria = settings?.masteryCriteria ?? {
          minConfidence: 4 as ConfidenceRating,
          requireIndependent: true,
          maintenanceIntervalDays: 30,
        };

        const existingSchedule =
          (await this.database.revisionSchedules
            .where('problemId')
            .equals(input.problemId)
            .first()) ?? null;

        await this.database.problemAttempts.put(attempt);

        if (input.manualRevision) {
          if (input.manualRevision.mode === 'off') {
            await this.database.revisionSchedules
              .where('problemId')
              .equals(input.problemId)
              .delete();
          } else if (input.manualRevision.mode === 'pinned') {
            await this.database.revisionSchedules.put({
              id: existingSchedule?.id ?? createId('sched'),
              problemId: input.problemId,
              status: 'active',
              intervalIndex: existingSchedule?.intervalIndex ?? 0,
              currentIntervalDays: 1,
              nextRevisionDate: null,
              lastReviewedDate: localDate,
              consecutiveSuccessCount: existingSchedule?.consecutiveSuccessCount ?? 0,
              resetCount: existingSchedule?.resetCount ?? 0,
              updatedAt: nowIso,
            });
          } else if (input.manualRevision.mode === 'date') {
            await this.database.revisionSchedules.put({
              id: existingSchedule?.id ?? createId('sched'),
              problemId: input.problemId,
              status: 'active',
              intervalIndex: existingSchedule?.intervalIndex ?? 0,
              currentIntervalDays: existingSchedule?.currentIntervalDays ?? 1,
              nextRevisionDate: input.manualRevision.date,
              lastReviewedDate: localDate,
              consecutiveSuccessCount: existingSchedule?.consecutiveSuccessCount ?? 0,
              resetCount: existingSchedule?.resetCount ?? 0,
              updatedAt: nowIso,
            });
          }
          // mode === 'keep' leaves existingSchedule untouched
        } else {
          const { nextSchedule, historyEntry } = computeNextRevision({
            problemId: input.problemId,
            localDate,
            outcome: input.outcome,
            assistanceLevel: input.assistanceLevel,
            confidence: input.confidence,
            currentSchedule: existingSchedule,
            intervalsDays,
            masteryCriteria,
            nowIso,
            shortNote: attempt.shortNote || undefined,
          });

          await this.database.revisionSchedules.put({
            id: existingSchedule?.id ?? createId('sched'),
            ...nextSchedule,
          });
          await this.database.revisionHistory.put({
            id: createId('revh'),
            attemptId,
            ...historyEntry,
          });
        }
      },
    );

    return attempt;
  }

  async updateAttemptAnnotations(
    attemptId: string,
    patch: {
      shortNote?: string;
      customTags?: string[];
      aiSummary?: string;
      codeExplanation?: string;
      aiChat?: import('@/types/domain').CodeChatMessage[];
      hiddenInCodebook?: boolean;
    },
  ): Promise<void> {
    const updatePayload: Partial<ProblemAttempt> = {};
    if (patch.shortNote !== undefined) {
      updatePayload.shortNote = patch.shortNote.trim();
    }
    if (patch.customTags !== undefined) {
      const cleaned = Array.from(
        new Set(patch.customTags.map((t) => t.trim()).filter(Boolean)),
      );
      updatePayload.customTags = cleaned.length > 0 ? cleaned : undefined;
    }
    if (patch.aiSummary !== undefined) {
      updatePayload.aiSummary = patch.aiSummary.trim() || undefined;
    }
    if (patch.codeExplanation !== undefined) {
      updatePayload.codeExplanation = patch.codeExplanation.trim() || undefined;
    }
    if (patch.aiChat !== undefined) {
      updatePayload.aiChat = patch.aiChat.length > 0 ? patch.aiChat : undefined;
    }
    if (patch.hiddenInCodebook !== undefined) {
      updatePayload.hiddenInCodebook = patch.hiddenInCodebook;
    }
    await this.database.problemAttempts.update(attemptId, updatePayload);
  }

  async setManualRevision(
    problemId: string,
    plan: { mode: 'off' | 'pinned' | 'date'; date?: string },
    note?: string,
  ): Promise<void> {
    if (plan.mode === 'off') {
      await this.database.revisionSchedules
        .where('problemId')
        .equals(problemId)
        .delete();
      return;
    }

    if (plan.mode === 'date' && plan.date) {
      await this.rescheduleRevision(problemId, plan.date, note);
      return;
    }

    const nowIso = new Date().toISOString();
    const today = formatLocalDate(new Date());
    const existing = await this.database.revisionSchedules
      .where('problemId')
      .equals(problemId)
      .first();

    await this.database.revisionSchedules.put({
      id: existing?.id ?? createId('sched'),
      problemId,
      status: 'active',
      intervalIndex: existing?.intervalIndex ?? 0,
      currentIntervalDays: 1,
      nextRevisionDate: null,
      lastReviewedDate: existing?.lastReviewedDate ?? today,
      consecutiveSuccessCount: existing?.consecutiveSuccessCount ?? 0,
      resetCount: existing?.resetCount ?? 0,
      updatedAt: nowIso,
    });
  }

  async rescheduleRevision(
    problemId: string,
    newDate: string,
    note?: string,
  ): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.database.transaction(
      'rw',
      [this.database.revisionSchedules, this.database.revisionHistory],
      async () => {
        const existing = await this.database.revisionSchedules
          .where('problemId')
          .equals(problemId)
          .first();

        if (!existing) {
          await this.database.revisionSchedules.put({
            id: createId('sched'),
            problemId,
            status: 'active',
            intervalIndex: 0,
            currentIntervalDays: 1,
            nextRevisionDate: newDate,
            lastReviewedDate: formatLocalDate(new Date()),
            consecutiveSuccessCount: 0,
            resetCount: 0,
            updatedAt: nowIso,
          });
          await this.database.revisionHistory.put({
            id: createId('revh'),
            problemId,
            action: 'rescheduled',
            previousIntervalDays: null,
            newIntervalDays: 1,
            scheduledForDate: newDate,
            note: note?.trim() || 'Manually scheduled',
            createdAt: nowIso,
          });
          return;
        }

        await this.database.revisionSchedules.update(existing.id, {
          nextRevisionDate: newDate,
          updatedAt: nowIso,
        });

        await this.database.revisionHistory.put({
          id: createId('revh'),
          problemId,
          action: 'rescheduled',
          previousIntervalDays: existing.currentIntervalDays,
          newIntervalDays: existing.currentIntervalDays,
          scheduledForDate: newDate,
          note: note?.trim() || `Rescheduled from ${existing.nextRevisionDate} to ${newDate}`,
          createdAt: nowIso,
        });
      },
    );
  }

  async saveDailyJournal(
    dateKey: string,
    fields: Omit<DailyJournal, 'id' | 'dateKey' | 'updatedAt'>,
  ): Promise<DailyJournal> {
    const nowIso = new Date().toISOString();
    const existing = await this.database.dailyJournals
      .where('dateKey')
      .equals(dateKey)
      .first();

    const record: DailyJournal = {
      id: existing?.id ?? createId('dj'),
      dateKey,
      learnedToday: fields.learnedToday,
      whatWasDifficult: fields.whatWasDifficult,
      mistakesMade: fields.mistakesMade,
      understoodBetter: fields.understoodBetter,
      shouldRevisit: fields.shouldRevisit,
      nextAction: fields.nextAction,
      updatedAt: nowIso,
    };

    await this.database.dailyJournals.put(record);
    return record;
  }

  async createCustomRoadmap(params: {
    name: string;
    description: string;
    categories?: string[];
  }): Promise<Roadmap> {
    const nowIso = new Date().toISOString();
    const roadmapId = createId('roadmap');
    const roadmap: Roadmap = {
      id: roadmapId,
      name: params.name.trim(),
      description: params.description.trim(),
      isBuiltIn: false,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    await this.database.transaction(
      'rw',
      [this.database.roadmaps, this.database.roadmapCategories],
      async () => {
        await this.database.roadmaps.put(roadmap);
        const catNames =
          params.categories && params.categories.length > 0
            ? params.categories
            : ['Core Problems'];
        await this.database.roadmapCategories.bulkPut(
          catNames.map((name, idx) => ({
            id: createId('cat'),
            roadmapId,
            name: name.trim(),
            order: idx,
          })),
        );
      },
    );

    return roadmap;
  }

  async importRoadmapFromPreview(
    preview: RoadmapImportPreview,
    setAsActive = true,
  ): Promise<{ roadmap: Roadmap; linkedExistingCount: number; createdProblemsCount: number }> {
    const nowIso = new Date().toISOString();
    const roadmapId = createId('roadmap');
    const roadmap: Roadmap = {
      id: roadmapId,
      name: preview.roadmapName || 'Imported Roadmap',
      description: preview.roadmapDescription || 'Imported custom roadmap',
      source: 'Custom import',
      isBuiltIn: false,
      isArchived: false,
      createdAt: nowIso,
      updatedAt: nowIso,
    };

    let linkedExistingCount = 0;
    let createdProblemsCount = 0;

    await this.database.transaction(
      'rw',
      [
        this.database.roadmaps,
        this.database.roadmapCategories,
        this.database.roadmapProblems,
        this.database.problems,
        this.database.settings,
      ],
      async () => {
        await this.database.roadmaps.put(roadmap);

        const existingProblems = await this.database.problems.toArray();
        const bySlug = new Map(existingProblems.map((p) => [p.slug.toLowerCase(), p]));
        const byTitle = new Map(
          existingProblems.map((p) => [p.title.trim().toLowerCase(), p]),
        );

        const categoryMap = new Map<string, RoadmapCategory>();
        const categoryOrderCounter = new Map<string, number>();

        preview.categoriesDetected.forEach((catName, idx) => {
          const cat: RoadmapCategory = {
            id: createId('cat'),
            roadmapId,
            name: catName,
            order: idx,
          };
          categoryMap.set(catName, cat);
          categoryOrderCounter.set(cat.id, 0);
        });

        await this.database.roadmapCategories.bulkPut(Array.from(categoryMap.values()));

        const newProblems: Problem[] = [];
        const memberships: RoadmapProblem[] = [];
        const seenInThisRoadmap = new Set<string>();

        for (const row of preview.validRows) {
          const category = categoryMap.get(row.category);
          if (!category) continue;

          const slug = extractLeetCodeSlug(row.leetcodeUrl, row.title);
          let problem =
            bySlug.get(slug.toLowerCase()) ??
            byTitle.get(row.title.trim().toLowerCase());

          if (problem) {
            linkedExistingCount += 1;
          } else {
            problem = {
              id: createId('prob'),
              slug,
              title: row.title,
              difficulty: row.difficulty,
              leetcodeUrl: row.leetcodeUrl,
              neetcodeUrl: row.neetcodeUrl || undefined,
              patterns: row.patterns,
              tags: row.tags,
              createdAt: nowIso,
              updatedAt: nowIso,
            };
            bySlug.set(slug.toLowerCase(), problem);
            byTitle.set(row.title.trim().toLowerCase(), problem);
            newProblems.push(problem);
            createdProblemsCount += 1;
          }

          if (seenInThisRoadmap.has(problem.id)) {
            continue;
          }
          seenInThisRoadmap.add(problem.id);

          const order = categoryOrderCounter.get(category.id) ?? 0;
          categoryOrderCounter.set(category.id, order + 1);

          memberships.push({
            id: createId('rmp'),
            roadmapId,
            categoryId: category.id,
            problemId: problem.id,
            order,
          });
        }

        if (newProblems.length > 0) {
          await this.database.problems.bulkPut(newProblems);
        }
        if (memberships.length > 0) {
          await this.database.roadmapProblems.bulkPut(memberships);
        }
        if (setAsActive) {
          await this.database.settings.update('default', {
            activeRoadmapId: roadmapId,
            updatedAt: nowIso,
          });
        }
      },
    );

    return { roadmap, linkedExistingCount, createdProblemsCount };
  }

  async archiveRoadmap(roadmapId: string, isArchived: boolean): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.database.transaction(
      'rw',
      [this.database.roadmaps, this.database.settings],
      async () => {
        await this.database.roadmaps.update(roadmapId, {
          isArchived,
          updatedAt: nowIso,
        });
        if (isArchived) {
          const settings = await this.database.settings.get('default');
          if (settings?.activeRoadmapId === roadmapId) {
            const fallback = await this.database.roadmaps
              .filter((r) => !r.isArchived && r.id !== roadmapId)
              .first();
            if (fallback) {
              await this.database.settings.update('default', {
                activeRoadmapId: fallback.id,
                updatedAt: nowIso,
              });
            }
          }
        }
      },
    );
  }

  async addCategoryToRoadmap(roadmapId: string, name: string): Promise<RoadmapCategory> {
    const existing = await this.database.roadmapCategories
      .where('roadmapId')
      .equals(roadmapId)
      .toArray();
    const maxOrder = existing.reduce((m, c) => Math.max(m, c.order), -1);
    const cat: RoadmapCategory = {
      id: createId('cat'),
      roadmapId,
      name: name.trim(),
      order: maxOrder + 1,
    };
    await this.database.roadmapCategories.put(cat);
    return cat;
  }

  async renameCategory(categoryId: string, name: string): Promise<void> {
    await this.database.roadmapCategories.update(categoryId, { name: name.trim() });
  }

  async reorderCategory(roadmapId: string, categoryId: string, direction: 'up' | 'down'): Promise<void> {
    const categories = await this.database.roadmapCategories
      .where('roadmapId')
      .equals(roadmapId)
      .sortBy('order');
    const idx = categories.findIndex((c) => c.id === categoryId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    const target = categories[idx];
    const neighbor = categories[swapIdx];
    if (!target || !neighbor) return;

    await this.database.transaction('rw', this.database.roadmapCategories, async () => {
      await this.database.roadmapCategories.update(target.id, { order: neighbor.order });
      await this.database.roadmapCategories.update(neighbor.id, { order: target.order });
    });
  }

  async reorderRoadmapProblem(
    roadmapId: string,
    categoryId: string,
    membershipId: string,
    direction: 'up' | 'down',
  ): Promise<void> {
    const items = (
      await this.database.roadmapProblems
        .where('roadmapId')
        .equals(roadmapId)
        .filter((rp) => rp.categoryId === categoryId)
        .toArray()
    ).sort((a, b) => a.order - b.order);

    const idx = items.findIndex((i) => i.id === membershipId);
    if (idx === -1) return;
    const swapIdx = direction === 'up' ? idx - 1 : idx + 1;
    const target = items[idx];
    const neighbor = items[swapIdx];
    if (!target || !neighbor) return;

    await this.database.transaction('rw', this.database.roadmapProblems, async () => {
      await this.database.roadmapProblems.update(target.id, { order: neighbor.order });
      await this.database.roadmapProblems.update(neighbor.id, { order: target.order });
    });
  }

  async addProblemToRoadmap(params: {
    roadmapId: string;
    categoryId: string;
    title: string;
    difficulty: Difficulty;
    leetcodeUrl: string;
    neetcodeUrl?: string;
    patterns: string[];
    tags: string[];
  }): Promise<Problem> {
    const nowIso = new Date().toISOString();
    const slug = extractLeetCodeSlug(params.leetcodeUrl, params.title);

    return this.database.transaction(
      'rw',
      [this.database.problems, this.database.roadmapProblems],
      async () => {
        let problem = await this.database.problems.where('slug').equals(slug).first();
        if (!problem) {
          problem = {
            id: createId('prob'),
            slug,
            title: params.title.trim(),
            difficulty: params.difficulty,
            leetcodeUrl: params.leetcodeUrl.trim(),
            neetcodeUrl: params.neetcodeUrl?.trim() || undefined,
            patterns: params.patterns,
            tags: params.tags,
            createdAt: nowIso,
            updatedAt: nowIso,
          };
          await this.database.problems.put(problem);
        }

        const existingMembership = await this.database.roadmapProblems
          .where('roadmapId')
          .equals(params.roadmapId)
          .filter((rp) => rp.problemId === problem?.id)
          .first();

        if (!existingMembership) {
          const catItems = await this.database.roadmapProblems
            .where('roadmapId')
            .equals(params.roadmapId)
            .filter((rp) => rp.categoryId === params.categoryId)
            .toArray();
          const maxOrder = catItems.reduce((m, i) => Math.max(m, i.order), -1);

          await this.database.roadmapProblems.put({
            id: createId('rmp'),
            roadmapId: params.roadmapId,
            categoryId: params.categoryId,
            problemId: problem.id,
            order: maxOrder + 1,
          });
        }

        return problem;
      },
    );
  }

  async updateProblemAndMembership(params: {
    problemId: string;
    membershipId?: string;
    title: string;
    difficulty: Difficulty;
    leetcodeUrl: string;
    neetcodeUrl?: string;
    patterns: string[];
    tags: string[];
    categoryId?: string;
  }): Promise<void> {
    const nowIso = new Date().toISOString();
    await this.database.transaction(
      'rw',
      [this.database.problems, this.database.roadmapProblems],
      async () => {
        await this.database.problems.update(params.problemId, {
          title: params.title.trim(),
          difficulty: params.difficulty,
          leetcodeUrl: params.leetcodeUrl.trim(),
          neetcodeUrl: params.neetcodeUrl?.trim() || undefined,
          patterns: params.patterns,
          tags: params.tags,
          updatedAt: nowIso,
        });

        if (params.membershipId && params.categoryId) {
          const membership = await this.database.roadmapProblems.get(params.membershipId);
          if (membership && membership.categoryId !== params.categoryId) {
            const targetCatItems = await this.database.roadmapProblems
              .where('roadmapId')
              .equals(membership.roadmapId)
              .filter((rp) => rp.categoryId === params.categoryId)
              .toArray();
            const maxOrder = targetCatItems.reduce((m, i) => Math.max(m, i.order), -1);
            await this.database.roadmapProblems.update(params.membershipId, {
              categoryId: params.categoryId,
              order: maxOrder + 1,
            });
          }
        }
      },
    );
  }

  async removeProblemFromRoadmap(membershipId: string): Promise<void> {
    await this.database.roadmapProblems.delete(membershipId);
  }

  async createWeaknessTag(name: string): Promise<WeaknessTag> {
    const trimmed = name.trim();
    const existing = await this.database.weaknessTags
      .filter((t) => t.name.toLowerCase() === trimmed.toLowerCase())
      .first();
    if (existing) return existing;

    const tag: WeaknessTag = {
      id: createId('wtag'),
      name: trimmed,
      isBuiltIn: false,
      createdAt: new Date().toISOString(),
    };
    await this.database.weaknessTags.put(tag);
    return tag;
  }

  async deleteWeaknessTag(tagId: string): Promise<void> {
    const tag = await this.database.weaknessTags.get(tagId);
    if (!tag || tag.isBuiltIn) return;
    await this.database.weaknessTags.delete(tagId);
  }

  async updateSettings(patch: Partial<Omit<UserSettings, 'id'>>): Promise<void> {
    await this.database.settings.update('default', {
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  }

  async exportFullBackup(): Promise<BackupPayload> {
    const [
      roadmaps,
      roadmapCategories,
      roadmapProblems,
      problems,
      problemAttempts,
      revisionSchedules,
      revisionHistory,
      dailyJournals,
      weaknessTags,
      settings,
    ] = await Promise.all([
      this.database.roadmaps.toArray(),
      this.database.roadmapCategories.toArray(),
      this.database.roadmapProblems.toArray(),
      this.database.problems.toArray(),
      this.database.problemAttempts.toArray(),
      this.database.revisionSchedules.toArray(),
      this.database.revisionHistory.toArray(),
      this.database.dailyJournals.toArray(),
      this.database.weaknessTags.toArray(),
      this.database.settings.toArray(),
    ]);

    return {
      schemaVersion: CURRENT_SCHEMA_VERSION,
      exportedAt: new Date().toISOString(),
      data: {
        roadmaps,
        roadmapCategories,
        roadmapProblems,
        problems,
        problemAttempts,
        revisionSchedules,
        revisionHistory,
        dailyJournals,
        weaknessTags,
        settings,
      },
    };
  }

  async restoreFullBackup(rawPayload: unknown): Promise<{
    problemsCount: number;
    attemptsCount: number;
    roadmapsCount: number;
  }> {
    const parsed = BackupPayloadSchema.parse(rawPayload);
    const d = parsed.data;

    await this.database.transaction(
      'rw',
      [
        this.database.roadmaps,
        this.database.roadmapCategories,
        this.database.roadmapProblems,
        this.database.problems,
        this.database.problemAttempts,
        this.database.revisionSchedules,
        this.database.revisionHistory,
        this.database.dailyJournals,
        this.database.weaknessTags,
        this.database.settings,
      ],
      async () => {
        await Promise.all([
          this.database.roadmaps.clear(),
          this.database.roadmapCategories.clear(),
          this.database.roadmapProblems.clear(),
          this.database.problems.clear(),
          this.database.problemAttempts.clear(),
          this.database.revisionSchedules.clear(),
          this.database.revisionHistory.clear(),
          this.database.dailyJournals.clear(),
          this.database.weaknessTags.clear(),
          this.database.settings.clear(),
        ]);

        if (d.roadmaps.length) await this.database.roadmaps.bulkPut(d.roadmaps);
        if (d.roadmapCategories.length)
          await this.database.roadmapCategories.bulkPut(d.roadmapCategories);
        if (d.roadmapProblems.length)
          await this.database.roadmapProblems.bulkPut(d.roadmapProblems);
        if (d.problems.length) await this.database.problems.bulkPut(d.problems);
        if (d.problemAttempts.length)
          await this.database.problemAttempts.bulkPut(d.problemAttempts);
        if (d.revisionSchedules.length)
          await this.database.revisionSchedules.bulkPut(d.revisionSchedules);
        if (d.revisionHistory.length)
          await this.database.revisionHistory.bulkPut(d.revisionHistory);
        if (d.dailyJournals.length)
          await this.database.dailyJournals.bulkPut(d.dailyJournals);
        if (d.weaknessTags.length)
          await this.database.weaknessTags.bulkPut(d.weaknessTags);
        if (d.settings.length) await this.database.settings.bulkPut(d.settings);
      },
    );

    await seedDatabaseIfNeeded(this.database);

    return {
      problemsCount: d.problems.length,
      attemptsCount: d.problemAttempts.length,
      roadmapsCount: d.roadmaps.length,
    };
  }

  async exportAttemptsCsv(): Promise<string> {
    const [attempts, problems, tags] = await Promise.all([
      this.database.problemAttempts.toArray(),
      this.database.problems.toArray(),
      this.database.weaknessTags.toArray(),
    ]);

    const problemMap = new Map(problems.map((p) => [p.id, p]));
    const tagMap = new Map(tags.map((t) => [t.id, t.name]));

    const esc = (v: string | number | boolean | undefined): string => {
      const s = String(v ?? '');
      if (s.includes(',') || s.includes('"') || s.includes('\n')) {
        return `"${s.replace(/"/g, '""')}"`;
      }
      return s;
    };

    const header = [
      'attemptId',
      'localDate',
      'attemptedAt',
      'problemTitle',
      'difficulty',
      'outcome',
      'assistanceLevel',
      'confidence',
      'timeSpentMinutes',
      'isRevisionAttempt',
      'weaknessTags',
      'shortNote',
      'timeComplexity',
      'spaceComplexity',
      'keyLearnings',
    ].join(',');

    const sorted = [...attempts].sort((a, b) =>
      b.attemptedAt.localeCompare(a.attemptedAt),
    );

    const rows = sorted.map((a) => {
      const p = problemMap.get(a.problemId);
      const tagNames = a.weaknessTagIds.map((id) => tagMap.get(id) ?? id).join('; ');
      return [
        esc(a.id),
        esc(a.localDate),
        esc(a.attemptedAt),
        esc(p?.title ?? a.problemId),
        esc(p?.difficulty ?? ''),
        esc(a.outcome),
        esc(a.assistanceLevel),
        esc(a.confidence),
        esc(a.timeSpentMinutes),
        esc(a.isRevisionAttempt),
        esc(tagNames),
        esc(a.shortNote),
        esc(a.timeComplexity),
        esc(a.spaceComplexity),
        esc(a.keyLearnings),
      ].join(',');
    });

    return [header, ...rows].join('\n');
  }

  async resetAllData(): Promise<void> {
    await this.database.transaction(
      'rw',
      [
        this.database.roadmaps,
        this.database.roadmapCategories,
        this.database.roadmapProblems,
        this.database.problems,
        this.database.problemAttempts,
        this.database.revisionSchedules,
        this.database.revisionHistory,
        this.database.dailyJournals,
        this.database.weaknessTags,
        this.database.settings,
      ],
      async () => {
        await Promise.all([
          this.database.roadmaps.clear(),
          this.database.roadmapCategories.clear(),
          this.database.roadmapProblems.clear(),
          this.database.problems.clear(),
          this.database.problemAttempts.clear(),
          this.database.revisionSchedules.clear(),
          this.database.revisionHistory.clear(),
          this.database.dailyJournals.clear(),
          this.database.weaknessTags.clear(),
          this.database.settings.clear(),
        ]);
      },
    );
    await seedDatabaseIfNeeded(this.database);
  }
}

export const repository = new DsaRepository(defaultDb);
