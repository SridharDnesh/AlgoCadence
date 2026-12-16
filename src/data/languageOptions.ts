import type { ProgrammingLanguage } from '@/types/domain';

export interface LanguageOption {
  id: ProgrammingLanguage;
  label: string;
  shortLabel: string;
  ext: string;
  starter: (problemTitle: string) => string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    id: 'javascript',
    label: 'JavaScript',
    shortLabel: 'JS',
    ext: 'js',
    starter: (title) => `// ${title} — JavaScript\nfunction solve(input) {\n  \n}\n`,
  },
  {
    id: 'python',
    label: 'Python',
    shortLabel: 'Python',
    ext: 'py',
    starter: (title) => `# ${title} — Python\nclass Solution:\n    def solve(self):\n        pass\n`,
  },
  {
    id: 'typescript',
    label: 'TypeScript',
    shortLabel: 'TS',
    ext: 'ts',
    starter: (title) => `// ${title} — TypeScript\nfunction solve(): void {\n  \n}\n`,
  },
  {
    id: 'java',
    label: 'Java',
    shortLabel: 'Java',
    ext: 'java',
    starter: (title) => `// ${title} — Java\nclass Solution {\n    public void solve() {\n        \n    }\n}\n`,
  },
  {
    id: 'cpp',
    label: 'C++',
    shortLabel: 'C++',
    ext: 'cpp',
    starter: (title) => `// ${title} — C++\nclass Solution {\npublic:\n    void solve() {\n        \n    }\n};\n`,
  },
  {
    id: 'go',
    label: 'Go',
    shortLabel: 'Go',
    ext: 'go',
    starter: (title) => `// ${title} — Go\nfunc solve() {\n\t\n}\n`,
  },
];

export function getLanguageOption(lang?: ProgrammingLanguage): LanguageOption {
  return LANGUAGE_OPTIONS.find((opt) => opt.id === lang) ?? LANGUAGE_OPTIONS[0]!;
}
