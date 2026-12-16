import { lazy, Suspense } from 'react';
import type { ProgrammingLanguage, ThemeMode } from '@/types/domain';

const MonacoEditor = lazy(() => import('@monaco-editor/react'));

interface CodeEditorProps {
  value: string;
  onChange?: (value: string) => void;
  language?: ProgrammingLanguage;
  theme?: ThemeMode;
  readOnly?: boolean;
  height?: string;
}

const LANGUAGE_MAP: Record<ProgrammingLanguage, string> = {
  javascript: 'javascript',
  typescript: 'typescript',
  python: 'python',
  java: 'java',
  cpp: 'cpp',
  go: 'go',
};

/** Lazy-loaded Monaco Editor wrapper aligned to AlgoCadence theme and defaults. */
export function CodeEditor({
  value,
  onChange,
  language = 'javascript',
  theme = 'dark',
  readOnly = false,
  height = '260px',
}: CodeEditorProps) {
  return (
    <div className="overflow-hidden rounded-lg border border-border bg-background">
      <Suspense
        fallback={
          <div
            style={{ height }}
            className="flex items-center justify-center text-xs text-muted-foreground"
          >
            Loading Monaco Editor...
          </div>
        }
      >
        <MonacoEditor
          height={height}
          language={LANGUAGE_MAP[language]}
          value={value}
          theme={theme === 'dark' ? 'vs-dark' : 'light'}
          onChange={(next) => {
            if (!readOnly && onChange) {
              onChange(next ?? '');
            }
          }}
          loading={
            <div className="flex h-full min-h-[160px] items-center justify-center text-xs text-muted-foreground">
              Loading Monaco Editor...
            </div>
          }
          options={{
            readOnly,
            minimap: { enabled: false },
            fontSize: 13,
            fontFamily: "'JetBrains Mono', ui-monospace, SFMono-Regular, monospace",
            lineNumbers: 'on',
            scrollBeyondLastLine: false,
            automaticLayout: true,
            tabSize: 2,
            wordWrap: 'on',
            padding: { top: 10, bottom: 10 },
          }}
        />
      </Suspense>
    </div>
  );
}
