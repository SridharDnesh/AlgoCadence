export const APP_VERSION = '1.8.0';

export const CHANGELOG_STORAGE_KEY = 'algocadence-last-seen-version';

export interface ChangelogChange {
  type: 'added' | 'improved' | 'fixed';
  text: string;
}

export interface ChangelogEntry {
  version: string;
  date: string;
  title: string;
  summary: string;
  changes: ChangelogChange[];
}

export const CHANGELOG_ENTRIES: ChangelogEntry[] = [
  {
    version: '1.8.0',
    date: '2026-12-19',
    title: 'Codebook, Gemini AI Explainer & Rich Notes',
    summary:
      'Review every solution you coded in chronological order, self-tag patterns, write formatted study notes, and generate Gemini 3.5 Flash Lite summaries & breakdowns.',
    changes: [
      {
        type: 'added',
        text: 'Added the Codebook section (defaulting to JavaScript) with solve-order cards (#1 → #N), search, language & tag filters, and expandable code inspection.',
      },
      {
        type: 'added',
        text: 'Added VS Code-style full-screen Zen Mode for distraction-free revision with keyboard navigation, active recall veil, split/code/notes layouts, and inline note editing.',
      },
      {
        type: 'added',
        text: 'Added Gemini 3.5 Flash Lite AI explanations via the explain-code Edge Function — generate short descriptions and step-by-step code breakdowns in one click.',
      },
      {
        type: 'added',
        text: 'Added Hide/Unhide controls on Codebook submissions plus color-coded language badges, tag pills, AI cards, and Revision Notes panels.',
      },
      {
        type: 'added',
        text: 'Added custom self-tagging (#tags) on submissions to organize tricks, patterns, and edge cases.',
      },
      {
        type: 'improved',
        text: 'Upgraded solution notes to a Rich Text editor supporting highlights (==text==), italics, bold, headings, bullet/numbered lists, callouts, and inline code.',
      },
    ],
  },
  {
    version: '1.7.0',
    date: '2026-12-16',
    title: 'Mutual Friends, Outcome Clarity & Sunday Recall',
    summary:
      'Private mutual-only friend connections, clearer separation between solved and wrong attempts, LeetCode-only problem links, and weekend recall suggestions.',
    changes: [
      {
        type: 'added',
        text: 'Switched Friends leaderboard to mutual-following only using personal Friend Codes and Follow Back requests.',
      },
      {
        type: 'improved',
        text: 'Separated Wrong / Partial attempts from Solved metrics across Daily Goals, Overview analytics, 8-Week Trends, Heatmap tooltips, and Timeline filters.',
      },
      {
        type: 'added',
        text: 'Added smart This Sunday catch-up recall suggestions in the Problem Workspace and Review Deck.',
      },
      {
        type: 'improved',
        text: 'Removed NeetCode external redirect buttons so problems focus directly on LeetCode.',
      },
    ],
  },
  {
    version: '1.6.0',
    date: '2026-12-16',
    title: 'LeetCode Chrome Extension Sync',
    summary:
      'Safely import your real LeetCode solution code, language, runtime, and submission history right from Chrome without sharing passwords.',
    changes: [
      {
        type: 'added',
        text: 'Built the AlgoCadence Chrome/Edge extension (downloadable from Account & Settings) supporting recent sync, full NeetCode 150 deep scan, and automatic live capture on LeetCode.',
      },
      {
        type: 'added',
        text: 'Added personal Sync Tokens and the leetcode-sync Supabase Edge Function with duplicate-submission protection.',
      },
    ],
  },
  {
    version: '1.5.0',
    date: '2026-12-16',
    title: 'LeetCode-Style Workspace, Multi-Language & Manual Review Deck',
    summary:
      'Focused single-problem workspace with Python/JS/TS/Java/C++/Go support, formatted notes, Timeline prefill, and an interactive manual Recall Deck.',
    changes: [
      {
        type: 'added',
        text: 'Replaced the side drawer with a dedicated full-focus split-pane Problem Workspace (live stopwatch timer, formatted notes preview, and full-height Monaco Editor).',
      },
      {
        type: 'added',
        text: 'Added multi-language code support (Python, JavaScript, TypeScript, Java, C++, Go) plus a Default Solution Language setting in Account & Settings.',
      },
      {
        type: 'added',
        text: 'Switched revision to a 100% manual Review Deck with an interactive Active Recall Flashcard Sprint, pin-anytime support, and smart opt-in suggestions after hints/struggles.',
      },
      {
        type: 'fixed',
        text: 'Fixed Timeline "Open Workspace" to prefill the clicked attempt’s code, language, formatted notes, and reference links, and added line breaks + Markdown formatting to notes.',
      },
    ],
  },
  {
    version: '1.4.0',
    date: '2026-12-16',
    title: 'Solve Timeline, GitHub Streak Heatmap & Overview Analytics',
    summary:
      'Review every problem you solved chronologically, visualize your daily coding streak GitHub-style, and inspect real practice trends on Overview.',
    changes: [
      {
        type: 'added',
        text: 'Added a dedicated Timeline page grouping all solved and attempted problems by date with search, code/reference filters, and click-to-open drawers.',
      },
      {
        type: 'added',
        text: 'Added a GitHub-style Practice Streak & Contribution Heatmap across Overview and Timeline.',
      },
      {
        type: 'added',
        text: 'Added an 8-week Solo vs Assisted Practice chart and Performance Insights card (Solo Rate, Avg Confidence, Focus Time, Difficulty Timing, and Topic Signals) to Overview.',
      },
    ],
  },
  {
    version: '1.3.0',
    date: '2026-12-16',
    title: 'Monaco JS Editor, Hint References & Changelog',
    summary:
      'Capture your JavaScript solution code and learning resources on every attempt, plus track product updates in-app.',
    changes: [
      {
        type: 'added',
        text: 'Restored lazy-loaded Monaco Editor in the Attempt Drawer for JavaScript solution code with Copy, Load Previous, and Reuse shortcuts.',
      },
      {
        type: 'added',
        text: 'Added Hint / Learning References on each attempt to attach YouTube videos and blog links (synced to Supabase).',
      },
      {
        type: 'added',
        text: 'Added app version tag, one-time release notes popup on update, and a dedicated Changelog viewer.',
      },
      {
        type: 'improved',
        text: 'Active-recall mode now keeps previous reference links and solution code hidden until you explicitly reveal them.',
      },
    ],
  },
  {
    version: '1.2.0',
    date: '2026-12-11',
    title: 'AlgoCadence Brand Mark & Slide-Over Logger',
    summary:
      'Refined the visual identity and gave attempt logging room to breathe on both desktop and mobile.',
    changes: [
      {
        type: 'added',
        text: 'Designed custom AlgoCadence geometric SVG logo and browser favicon.',
      },
      {
        type: 'improved',
        text: 'Redesigned Attempt Logger into a full-height slide-over drawer with separate Log Attempt and Past Attempts tabs.',
      },
    ],
  },
  {
    version: '1.1.0',
    date: '2026-12-11',
    title: 'Cloud Sync, Google OAuth & Friends Leaderboard',
    summary:
      'Cross-device sync powered by Supabase so you can study on mobile and desktop and stay consistent with friends.',
    changes: [
      {
        type: 'added',
        text: 'Added one-click Google OAuth and email/password authentication with automatic guest-attempt migration.',
      },
      {
        type: 'added',
        text: 'Added opt-in Friends & Family leaderboard ranked by streak and XP.',
      },
      {
        type: 'added',
        text: 'Added email-verified / safety-code confirmation flow for resetting progress.',
      },
      {
        type: 'improved',
        text: 'Added subtle Linear/Vercel dark-zinc UI animations for progress bars, streaks, and XP toasts.',
      },
    ],
  },
  {
    version: '1.0.0',
    date: '2026-12-10',
    title: 'Initial AlgoCadence Release',
    summary:
      'Focused NeetCode 150 DSA preparation system with active-recall spaced repetition and local IndexedDB storage.',
    changes: [
      {
        type: 'added',
        text: 'Preloaded the full NeetCode 150 roadmap organized by 18 pattern categories with LeetCode links.',
      },
      {
        type: 'added',
        text: 'Built streak tracking, XP scoring, Overview dashboard, and spaced repetition review queue.',
      },
    ],
  },
];

export interface KeyValueStorage {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function resolveStorage(storage?: KeyValueStorage): KeyValueStorage | null {
  if (storage) return storage;
  if (typeof window !== 'undefined' && typeof window.localStorage?.getItem === 'function') {
    return window.localStorage;
  }
  return null;
}

export function hasSeenVersion(
  version: string = APP_VERSION,
  storage?: KeyValueStorage,
): boolean {
  try {
    const target = resolveStorage(storage);
    if (!target) return true;
    return target.getItem(CHANGELOG_STORAGE_KEY) === version;
  } catch {
    return true;
  }
}

export function markVersionSeen(
  version: string = APP_VERSION,
  storage?: KeyValueStorage,
): void {
  try {
    const target = resolveStorage(storage);
    target?.setItem(CHANGELOG_STORAGE_KEY, version);
  } catch {
    // Ignore storage quota / restricted privacy mode errors
  }
}
