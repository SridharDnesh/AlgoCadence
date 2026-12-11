import type { WeaknessTag } from '@/types/domain';

export const BUILT_IN_WEAKNESS_TAGS: ReadonlyArray<Omit<WeaknessTag, 'createdAt'>> = [
  { id: 'tag-problem-understanding', name: 'Problem understanding', isBuiltIn: true },
  { id: 'tag-pattern-recognition', name: 'Pattern recognition', isBuiltIn: true },
  { id: 'tag-algorithm-design', name: 'Algorithm design', isBuiltIn: true },
  { id: 'tag-data-structure-selection', name: 'Data structure selection', isBuiltIn: true },
  { id: 'tag-javascript-syntax', name: 'JavaScript syntax', isBuiltIn: true },
  { id: 'tag-implementation', name: 'Implementation', isBuiltIn: true },
  { id: 'tag-time-complexity', name: 'Time complexity analysis', isBuiltIn: true },
  { id: 'tag-space-complexity', name: 'Space complexity analysis', isBuiltIn: true },
  { id: 'tag-edge-cases', name: 'Edge cases', isBuiltIn: true },
  { id: 'tag-debugging', name: 'Debugging', isBuiltIn: true },
  { id: 'tag-optimization', name: 'Optimization', isBuiltIn: true },
  { id: 'tag-concept-recall', name: 'Concept recall', isBuiltIn: true },
];

export const SAMPLE_CSV_TEMPLATE = `title,category,difficulty,leetcodeUrl,neetcodeUrl,patterns,tags
Two Sum,Arrays & Hashing,Easy,https://leetcode.com/problems/two-sum/,https://neetcode.io/problems/two-integer-sum,Hash Map,arrays;hash-table
Valid Palindrome,Two Pointers,Easy,https://leetcode.com/problems/valid-palindrome/,https://neetcode.io/problems/is-palindrome,Two Pointers,strings;two-pointers
3Sum,Two Pointers,Medium,https://leetcode.com/problems/3sum/,https://neetcode.io/problems/three-sum,Sorting;Two Pointers,arrays;two-pointers`;

export const SAMPLE_JSON_TEMPLATE = JSON.stringify(
  {
    name: 'Google High-Frequency Focus',
    description: 'Custom curated list for interview prep',
    problems: [
      {
        title: 'Two Sum',
        category: 'Arrays & Hashing',
        difficulty: 'Easy',
        leetcodeUrl: 'https://leetcode.com/problems/two-sum/',
        neetcodeUrl: 'https://neetcode.io/problems/two-integer-sum',
        patterns: ['Hash Map'],
        tags: ['arrays', 'hash-table'],
      },
      {
        title: 'LRU Cache',
        category: 'Design & Linked List',
        difficulty: 'Medium',
        leetcodeUrl: 'https://leetcode.com/problems/lru-cache/',
        neetcodeUrl: 'https://neetcode.io/problems/lru-cache',
        patterns: ['Doubly Linked List', 'Hash Map'],
        tags: ['design', 'linked-list'],
      },
    ],
  },
  null,
  2,
);
