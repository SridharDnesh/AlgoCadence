import { describe, expect, it } from 'vitest';
import { NEETCODE_150_CATEGORIES } from '@/data/neetcode150';
import {
  previewCsvRoadmapImport,
  previewJsonRoadmapImport,
} from '@/domain/roadmapImport';

describe('NeetCode 150 dataset integrity', () => {
  it('contains all 18 categories and 150 unique problems with valid LeetCode URLs', () => {
    expect(NEETCODE_150_CATEGORIES).toHaveLength(18);
    const allProblems = NEETCODE_150_CATEGORIES.flatMap((c) => c.problems);
    expect(allProblems).toHaveLength(150);

    const uniqueSlugs = new Set(allProblems.map((p) => p.slug));
    expect(uniqueSlugs.size).toBe(150);

    for (const p of allProblems) {
      expect(p.leetcodeUrl).toMatch(/^https:\/\/leetcode\.com\/problems\/[a-z0-9-]+\/$/);
      expect(p.neetcodeUrl).toMatch(/^https:\/\/neetcode\.io\/problems\/[a-z0-9-]+$/);
    }
  });
});

describe('Roadmap import validation', () => {
  it('validates valid CSV rows and flags invalid rows with line numbers', () => {
    const csv = [
      'title,category,difficulty,leetcodeUrl,patterns,tags',
      '"Two Sum",Arrays & Hashing,Easy,https://leetcode.com/problems/two-sum/,Hash Map,arrays;hashing',
      '"Broken Row",Graphs,InvalidDiff,not-a-url,DFS,graphs',
    ].join('\n');

    const preview = previewCsvRoadmapImport(csv, 'My Custom List');
    expect(preview.roadmapName).toBe('My Custom List');
    expect(preview.validRows).toHaveLength(1);
    expect(preview.validRows[0]?.patterns).toEqual(['Hash Map']);
    expect(preview.invalidRows).toHaveLength(1);
    expect(preview.invalidRows[0]?.rowIndex).toBe(3);
  });

  it('validates JSON roadmap payloads cleanly', () => {
    const json = JSON.stringify({
      name: 'Google Focus',
      description: 'Top graph & DP problems',
      problems: [
        {
          title: 'Clone Graph',
          category: 'Graphs',
          difficulty: 'Medium',
          leetcodeUrl: 'https://leetcode.com/problems/clone-graph/',
          patterns: ['BFS/DFS'],
        },
      ],
    });

    const preview = previewJsonRoadmapImport(json);
    expect(preview.invalidRows).toHaveLength(0);
    expect(preview.validRows).toHaveLength(1);
    expect(preview.categoriesDetected).toEqual(['Graphs']);
  });
});
