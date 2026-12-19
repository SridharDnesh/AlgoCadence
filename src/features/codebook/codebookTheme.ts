import type { Difficulty, ProgrammingLanguage } from '@/types/domain';

const LANGUAGE_ACCENTS: Record<ProgrammingLanguage, string> = {
  javascript: 'border-amber-500/35 bg-amber-500/12 text-amber-400',
  typescript: 'border-blue-500/35 bg-blue-500/12 text-blue-400',
  python: 'border-cyan-500/35 bg-cyan-500/12 text-cyan-400',
  java: 'border-orange-500/35 bg-orange-500/12 text-orange-400',
  cpp: 'border-violet-500/35 bg-violet-500/12 text-violet-400',
  go: 'border-teal-500/35 bg-teal-500/12 text-teal-400',
};

const TAG_PALETTE = [
  'border-violet-500/30 bg-violet-500/12 text-violet-300',
  'border-sky-500/30 bg-sky-500/12 text-sky-300',
  'border-amber-500/30 bg-amber-500/12 text-amber-300',
  'border-pink-500/30 bg-pink-500/12 text-pink-300',
  'border-teal-500/30 bg-teal-500/12 text-teal-300',
  'border-indigo-500/30 bg-indigo-500/12 text-indigo-300',
] as const;

export function getLanguagePillClass(language?: ProgrammingLanguage): string {
  return LANGUAGE_ACCENTS[language ?? 'javascript'];
}

export function getTagPillClass(tag: string): string {
  let hash = 0;
  for (let i = 0; i < tag.length; i += 1) {
    hash = (hash * 31 + tag.charCodeAt(i)) >>> 0;
  }
  return TAG_PALETTE[hash % TAG_PALETTE.length] ?? TAG_PALETTE[0];
}

export function getDifficultyTextClass(difficulty?: Difficulty): string {
  if (difficulty === 'Easy') return 'text-emerald-400';
  if (difficulty === 'Medium') return 'text-amber-400';
  if (difficulty === 'Hard') return 'text-rose-400';
  return 'text-muted-foreground';
}
