import Dexie, { type Table } from 'dexie';
import {
  NEETCODE_150_CATEGORIES,
  NEETCODE_150_ROADMAP_ID,
  type SeedCategory,
} from '@/data/neetcode150';
import { BUILT_IN_WEAKNESS_TAGS } from '@/data/weaknessTags';
import { getDefaultRevisionSettings } from '@/domain/srs';
import type {
  DailyJournal,
  Problem,
  ProblemAttempt,
  RevisionHistory,
  RevisionSchedule,
  Roadmap,
  RoadmapCategory,
  RoadmapProblem,
  UserSettings,
  WeaknessTag,
} from '@/types/domain';

export const CURRENT_SCHEMA_VERSION = 1;

export class DsaDatabase extends Dexie {
  roadmaps!: Table<Roadmap, string>;
  roadmapCategories!: Table<RoadmapCategory, string>;
  roadmapProblems!: Table<RoadmapProblem, string>;
  problems!: Table<Problem, string>;
  problemAttempts!: Table<ProblemAttempt, string>;
  revisionSchedules!: Table<RevisionSchedule, string>;
  revisionHistory!: Table<RevisionHistory, string>;
  dailyJournals!: Table<DailyJournal, string>;
  weaknessTags!: Table<WeaknessTag, string>;
  settings!: Table<UserSettings, string>;

  constructor(name = 'DsaLearningDashboardDB') {
    super(name);
    this.version(CURRENT_SCHEMA_VERSION).stores({
      roadmaps: 'id, isArchived, isBuiltIn, createdAt',
      roadmapCategories: 'id, roadmapId, [roadmapId+order]',
      roadmapProblems: 'id, roadmapId, categoryId, problemId, [roadmapId+order]',
      problems: 'id, &slug, difficulty, title',
      problemAttempts: 'id, problemId, localDate, attemptedAt, outcome, assistanceLevel',
      revisionSchedules: 'id, &problemId, nextRevisionDate, status',
      revisionHistory: 'id, problemId, completedDate, scheduledForDate, action',
      dailyJournals: 'id, &dateKey',
      weaknessTags: 'id, &name, isBuiltIn',
      settings: 'id',
    });
  }
}

export const db = new DsaDatabase();

let seedPromise: Promise<void> | null = null;

async function seedBuiltInRoadmap(
  database: DsaDatabase,
  params: {
    id: string;
    name: string;
    description: string;
    source: string;
    membershipPrefix: string;
    categories: SeedCategory[];
    now: string;
  },
): Promise<void> {
  const existing = await database.roadmaps.get(params.id);
  if (existing) return;

  await database.roadmaps.put({
    id: params.id,
    name: params.name,
    description: params.description,
    source: params.source,
    isBuiltIn: true,
    isArchived: false,
    createdAt: params.now,
    updatedAt: params.now,
  });

  const existingProblems = await database.problems.toArray();
  const bySlug = new Map(existingProblems.map((p) => [p.slug.toLowerCase(), p]));

  const categoriesToPut: RoadmapCategory[] = [];
  const problemsToPut: Problem[] = [];
  const membershipsToPut: RoadmapProblem[] = [];

  let globalOrder = 0;
  params.categories.forEach((cat, catIndex) => {
    categoriesToPut.push({
      id: cat.id,
      roadmapId: params.id,
      name: cat.name,
      description: cat.description,
      order: catIndex,
    });

    cat.problems.forEach((p, probIndex) => {
      const slugKey = p.slug.toLowerCase();
      let problem = bySlug.get(slugKey);
      if (!problem) {
        problem = {
          id: `prob-${p.slug}`,
          slug: p.slug,
          title: p.title,
          difficulty: p.difficulty,
          leetcodeUrl: p.leetcodeUrl,
          neetcodeUrl: p.neetcodeUrl,
          patterns: p.patterns,
          tags: p.tags,
          createdAt: params.now,
          updatedAt: params.now,
        };
        bySlug.set(slugKey, problem);
        problemsToPut.push(problem);
      }

      membershipsToPut.push({
        id: `${params.membershipPrefix}-${globalOrder}`,
        roadmapId: params.id,
        categoryId: cat.id,
        problemId: problem.id,
        order: probIndex,
      });
      globalOrder += 1;
    });
  });

  await database.roadmapCategories.bulkPut(categoriesToPut);
  if (problemsToPut.length > 0) {
    await database.problems.bulkPut(problemsToPut);
  }
  await database.roadmapProblems.bulkPut(membershipsToPut);
}

export async function seedDatabaseIfNeeded(database: DsaDatabase = db): Promise<void> {
  const existingSettings = await database.settings.get('default');
  const existingNeetcode150 = await database.roadmaps.get(NEETCODE_150_ROADMAP_ID);
  if (existingSettings && existingNeetcode150) {
    return;
  }

  const now = new Date().toISOString();

  await database.transaction(
    'rw',
    [
      database.roadmaps,
      database.roadmapCategories,
      database.roadmapProblems,
      database.problems,
      database.weaknessTags,
      database.settings,
    ],
    async () => {
      await seedBuiltInRoadmap(database, {
        id: NEETCODE_150_ROADMAP_ID,
        name: 'NeetCode 150',
        description:
          'Complete curated 150-problem interview roadmap ordered by core DSA patterns.',
        source: 'https://neetcode.io/roadmap',
        membershipPrefix: 'rmp-nc150',
        categories: NEETCODE_150_CATEGORIES,
        now,
      });

      const tagCount = await database.weaknessTags.count();
      if (tagCount === 0) {
        await database.weaknessTags.bulkPut(
          BUILT_IN_WEAKNESS_TAGS.map((t) => ({
            ...t,
            createdAt: now,
          })),
        );
      }

      const settingsRecord = await database.settings.get('default');
      if (!settingsRecord) {
        const defaults = getDefaultRevisionSettings();
        await database.settings.put({
          id: 'default',
          theme: 'dark',
          defaultLanguage: 'javascript',
          activeRoadmapId: NEETCODE_150_ROADMAP_ID,
          dailyProblemTarget: 1,
          dailyTimeTargetMinutes: 60,
          revisionIntervalsDays: defaults.revisionIntervalsDays,
          masteryCriteria: defaults.masteryCriteria,
          updatedAt: now,
        });
      }
    },
  );
}

export function ensureSeeded(): Promise<void> {
  if (!seedPromise) {
    seedPromise = seedDatabaseIfNeeded(db).catch((err) => {
      seedPromise = null;
      throw err;
    });
  }
  return seedPromise;
}

export function resetSeedPromiseForTesting(): void {
  seedPromise = null;
}
