import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DsaDatabase, seedDatabaseIfNeeded } from '@/db/database';
import { DsaRepository } from '@/db/repository';
import { previewCsvRoadmapImport } from '@/domain/roadmapImport';

describe('DsaRepository & IndexedDB persistence', () => {
  let testDb: DsaDatabase;
  let repo: DsaRepository;

  beforeEach(async () => {
    testDb = new DsaDatabase(`TestDB-${Math.random().toString(36).slice(2)}`);
    await seedDatabaseIfNeeded(testDb);
    repo = new DsaRepository(testDb);
  });

  afterEach(async () => {
    await testDb.delete();
  });

  it('seeds NeetCode 150 with 150 problems and default settings', async () => {
    expect(await testDb.roadmaps.count()).toBe(1);
    expect(await testDb.problems.count()).toBe(150);
    expect(await testDb.roadmapCategories.count()).toBe(18);
    const settings = await testDb.settings.get('default');
    expect(settings?.defaultLanguage).toBe('javascript');
    expect(settings?.dailyProblemTarget).toBe(1);
    expect(settings?.activeRoadmapId).toBe('roadmap-neetcode-150');
  });

  it('records multiple attempts without overwriting history or duplicating revision schedules', async () => {
    await repo.recordAttempt({
      problemId: 'prob-two-sum',
      localDate: '2026-12-01',
      timeSpentMinutes: 20,
      outcome: 'Solved',
      assistanceLevel: 'Viewed solution',
      confidence: 3,
      weaknessTagIds: ['tag-implementation'],
      shortNote: 'First try',
      isRevisionAttempt: false,
      revealedPreviousSolution: false,
    });

    await repo.recordAttempt({
      problemId: 'prob-two-sum',
      localDate: '2026-12-02',
      timeSpentMinutes: 10,
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 5,
      weaknessTagIds: [],
      shortNote: 'Second try independent',
      isRevisionAttempt: true,
      revealedPreviousSolution: false,
    });

    const attempts = await testDb.problemAttempts
      .where('problemId')
      .equals('prob-two-sum')
      .toArray();
    expect(attempts).toHaveLength(2);

    const schedules = await testDb.revisionSchedules
      .where('problemId')
      .equals('prob-two-sum')
      .toArray();
    expect(schedules).toHaveLength(1);
    expect(schedules[0]?.currentIntervalDays).toBe(3);

    const history = await testDb.revisionHistory
      .where('problemId')
      .equals('prob-two-sum')
      .toArray();
    expect(history).toHaveLength(2);
  });

  it('imports a custom roadmap while reusing existing problem entities and preserving learning history', async () => {
    await repo.recordAttempt({
      problemId: 'prob-two-sum',
      localDate: '2026-12-01',
      timeSpentMinutes: 15,
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 5,
      weaknessTagIds: [],
      shortNote: 'Already mastered Two Sum',
      isRevisionAttempt: false,
      revealedPreviousSolution: false,
    });

    const csv = [
      'title,category,difficulty,leetcodeUrl',
      'Two Sum,Warmup,Easy,https://leetcode.com/problems/two-sum/',
      'Brand New Custom Problem,Warmup,Medium,https://leetcode.com/problems/brand-new-custom-problem/',
    ].join('\n');

    const preview = previewCsvRoadmapImport(csv, 'Sprint List');
    const result = await repo.importRoadmapFromPreview(preview, false);

    expect(result.linkedExistingCount).toBe(1);
    expect(result.createdProblemsCount).toBe(1);
    expect(await testDb.problems.count()).toBe(151);

    const attempts = await testDb.problemAttempts
      .where('problemId')
      .equals('prob-two-sum')
      .toArray();
    expect(attempts).toHaveLength(1);
  });

  it('exports a full JSON backup and restores cleanly after reset', async () => {
    await repo.recordAttempt({
      problemId: 'prob-3sum',
      localDate: '2026-12-10',
      timeSpentMinutes: 35,
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 4,
      weaknessTagIds: [],
      shortNote: 'Sort + skip duplicates',
      isRevisionAttempt: false,
      revealedPreviousSolution: false,
    });

    await repo.saveDailyJournal('2026-12-10', {
      learnedToday: 'Two pointers deduplication',
      whatWasDifficult: '',
      mistakesMade: '',
      understoodBetter: '',
      shouldRevisit: '',
      nextAction: '',
    });

    const backup = await repo.exportFullBackup();
    const csvExport = await repo.exportAttemptsCsv();
    expect(csvExport).toContain('3Sum');

    await repo.resetAllData();
    expect(await testDb.problemAttempts.count()).toBe(0);
    expect(await testDb.dailyJournals.count()).toBe(0);

    const restored = await repo.restoreFullBackup(backup);
    expect(restored.attemptsCount).toBe(1);
    expect(restored.problemsCount).toBe(150);
    expect(await testDb.problemAttempts.count()).toBe(1);
    expect(await testDb.dailyJournals.count()).toBe(1);
  });

  it('supports manual revision modes (off, pinned, date) and Python attempts', async () => {
    await repo.recordAttempt({
      problemId: 'prob-valid-anagram',
      localDate: '2026-12-16',
      timeSpentMinutes: 12,
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 5,
      weaknessTagIds: [],
      shortNote: 'Line 1\n- Bullet two',
      solutionCode: 'class Solution:\n    pass',
      language: 'python',
      isRevisionAttempt: false,
      revealedPreviousSolution: false,
      manualRevision: { mode: 'off' },
    });

    expect(
      await testDb.revisionSchedules.where('problemId').equals('prob-valid-anagram').count(),
    ).toBe(0);

    await repo.setManualRevision('prob-valid-anagram', { mode: 'pinned' });
    const pinned = await testDb.revisionSchedules
      .where('problemId')
      .equals('prob-valid-anagram')
      .first();
    expect(pinned?.nextRevisionDate).toBeNull();

    await repo.setManualRevision('prob-valid-anagram', {
      mode: 'date',
      date: '2026-12-20',
    });
    const dated = await testDb.revisionSchedules
      .where('problemId')
      .equals('prob-valid-anagram')
      .first();
    expect(dated?.nextRevisionDate).toBe('2026-12-20');

    await repo.setManualRevision('prob-valid-anagram', { mode: 'off' });
    expect(
      await testDb.revisionSchedules.where('problemId').equals('prob-valid-anagram').count(),
    ).toBe(0);
  });

  it('persists and updates custom tags, rich-text notes, and AI explanations on attempts', async () => {
    const attempt = await repo.recordAttempt({
      problemId: 'prob-two-sum',
      localDate: '2026-12-19',
      timeSpentMinutes: 14,
      outcome: 'Solved',
      assistanceLevel: 'Completely independent',
      confidence: 4,
      weaknessTagIds: [],
      shortNote: '## Idea\n- ==Hash complement lookup==',
      customTags: ['hash-map', 'o-n'],
      aiSummary: 'Single-pass complement map in O(n).',
      codeExplanation: '- Track each seen number\n- Return pair when complement matches',
      solutionCode: 'function twoSum(nums, target) { return []; }',
      language: 'javascript',
      isRevisionAttempt: false,
      revealedPreviousSolution: false,
    });

    expect(attempt.customTags).toEqual(['hash-map', 'o-n']);
    expect(attempt.aiSummary).toBe('Single-pass complement map in O(n).');

    await repo.updateAttemptAnnotations(attempt.id, {
      customTags: ['hash-map', 'interview-classic'],
      shortNote: 'Updated **rich** note\n> Edge case: duplicate values',
      aiSummary: 'Updated Gemini summary',
      aiChat: [
        { role: 'user', content: 'Why is this O(n)?' },
        { role: 'assistant', content: 'Single pass over nums with O(1) map lookup.' },
      ],
      hiddenInCodebook: true,
    });

    const reloaded = await testDb.problemAttempts.get(attempt.id);
    expect(reloaded?.customTags).toEqual(['hash-map', 'interview-classic']);
    expect(reloaded?.shortNote).toBe('Updated **rich** note\n> Edge case: duplicate values');
    expect(reloaded?.aiSummary).toBe('Updated Gemini summary');
    expect(reloaded?.aiChat).toHaveLength(2);
    expect(reloaded?.hiddenInCodebook).toBe(true);
    expect(reloaded?.codeExplanation).toBe(
      '- Track each seen number\n- Return pair when complement matches',
    );
  });
});
