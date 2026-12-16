import { describe, expect, it } from 'vitest';
import {
  APP_VERSION,
  CHANGELOG_ENTRIES,
  hasSeenVersion,
  markVersionSeen,
  type KeyValueStorage,
} from '../changelog';

function createMemoryStorage(): KeyValueStorage {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('changelog', () => {
  it('keeps APP_VERSION aligned with the latest changelog entry', () => {
    expect(CHANGELOG_ENTRIES.length).toBeGreaterThan(0);
    expect(CHANGELOG_ENTRIES[0]?.version).toBe(APP_VERSION);
  });

  it('tracks one-time version seen status per version in storage', () => {
    const storage = createMemoryStorage();
    expect(hasSeenVersion(APP_VERSION, storage)).toBe(false);
    markVersionSeen(APP_VERSION, storage);
    expect(hasSeenVersion(APP_VERSION, storage)).toBe(true);
    expect(hasSeenVersion('9.9.9', storage)).toBe(false);
  });
});
