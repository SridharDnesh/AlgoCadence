import { describe, expect, it } from 'vitest';
import {
  buildReferenceLink,
  detectReferenceKind,
  formatReferenceLabel,
  normalizeReferenceUrl,
} from '../referenceLinks';

describe('referenceLinks', () => {
  it('normalizes urls with missing https scheme and rejects unsafe schemes', () => {
    expect(normalizeReferenceUrl('youtu.be/dQw4w9WgXcQ')).toBe(
      'https://youtu.be/dQw4w9WgXcQ',
    );
    expect(normalizeReferenceUrl('https://neetcode.io/solutions/two-sum')).toBe(
      'https://neetcode.io/solutions/two-sum',
    );
    expect(normalizeReferenceUrl('javascript:alert(1)')).toBeNull();
    expect(normalizeReferenceUrl('not a url')).toBeNull();
  });

  it('classifies YouTube vs article/blog links accurately', () => {
    expect(detectReferenceKind('https://www.youtube.com/watch?v=abc')).toBe('youtube');
    expect(detectReferenceKind('https://youtu.be/abc')).toBe('youtube');
    expect(detectReferenceKind('https://takeuforward.org/data-structure/two-sum')).toBe(
      'article',
    );
  });

  it('builds labeled reference entries and derives readable fallback labels', () => {
    const yt = buildReferenceLink('https://youtube.com/watch?v=123', 'NeetCode Video');
    expect(yt).toEqual({
      url: 'https://youtube.com/watch?v=123',
      label: 'NeetCode Video',
      kind: 'youtube',
    });
    expect(formatReferenceLabel(yt!)).toBe('NeetCode Video');

    const blog = buildReferenceLink('https://www.cp-algorithms.com/graph/bfs.html');
    expect(blog).toEqual({
      url: 'https://www.cp-algorithms.com/graph/bfs.html',
      kind: 'article',
    });
    expect(formatReferenceLabel(blog!)).toBe('cp-algorithms.com');
  });
});
