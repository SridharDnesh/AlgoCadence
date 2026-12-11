# AlgoCadence — Personal DSA Learning Dashboard

A local-first, developer-focused personal Data Structures & Algorithms learning system designed for technical interview preparation (default language: **JavaScript**, default roadmap: **NeetCode 150**).

Instead of functioning as a simple problem checklist, AlgoCadence combines roadmap management, multi-attempt tracking, active-recall spaced repetition, deep problem reflections with Monaco Editor, sample-size-aware weakness analytics, and daily learning journals.

---

## Key Features

- **NeetCode 150 Preloaded**: All 18 pattern categories and 150 problems with verified LeetCode and NeetCode links, plus topic-wise completion tracking. Canonical `Problem` entities are decoupled from roadmap membership under the hood so additional roadmaps can be added cleanly in the future without duplicating learning history.
- **Unified Overview & Weakness Analytics**: Overview acts as your complete learning analytics hub — Today's Focus queue, key progress KPIs, 24-week activity heatmap, difficulty timing, sample-size-aware topic strength/weakness classifications (`Strong`, `Balanced`, `Weak`, `Insufficient Data`), trend charts, repeatedly forgotten problems, and an exportable rule-based Markdown Weekly Learning Report.
- **Fast Attempt Logging (< 2 min) & Deep Problem Journal**: Log outcome, assistance level (`Completely independent`, `Minor hint`, `Major hint`, `Viewed solution`), confidence (`1–5`), time spent, weakness tags, and optional deep reflection fields including complexity analysis and **Monaco Editor** code storage/comparison.
- **Spaced Repetition Engine**: Automatic local-calendar-date scheduling (`1 → 3 → 7 → 14 → 30` days by default), active-recall revision mode (previous solutions and notes hidden until explicitly revealed), manual rescheduling, and full revision history.
- **Daily Practice & Saved Journals**: Prioritized daily queue (Overdue → Due Today → New Targets), optional session stopwatch, and optional daily reflection prompts with a searchable **Saved Journals** view automatically paired with each day's attempts.
- **Local Persistence & Portability**: Automatic IndexedDB persistence via Dexie.js, full JSON backup export/restore with Zod validation, and CSV attempt history export.

---

## Setup Instructions

```bash
npm install
npm run dev
```

Open the local URL printed by Vite (typically `http://localhost:5173`).

### Available Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Start Vite development server |
| `npm run build` | Run strict TypeScript project build (`tsc -b`) and production Vite bundle |
| `npm run lint` | Run ESLint across all TypeScript/React files |
| `npm test` | Run Vitest unit & integration test suite |
| `npm run preview` | Preview production build locally |

---

## Architecture

The codebase follows a feature-based modular architecture with pure domain logic decoupled from React UI and IndexedDB persistence:

```text
src/
├── types/          # Canonical TypeScript domain types & Zod schemas
├── data/           # Verified NeetCode 150 dataset, built-in weakness tags, import templates
├── domain/         # Pure TypeScript business logic (zero React/Dexie coupling)
│   ├── dates.ts          # Local calendar YYYY-MM-DD utilities (DST-safe)
│   ├── srs.ts            # Spaced repetition interval engine & learning status transitions
│   ├── streaks.ts        # Practice streak, heatmap, and weekly/monthly trend builders
│   ├── analytics.ts      # Sample-size-aware topic scoring & rule-based Weekly Report
│   ├── roadmapImport.ts  # CSV/JSON parsing, Zod validation, and roadmap export
│   └── problemFilter.ts  # Multi-facet global search, filter, and sort engine
├── db/             # IndexedDB schema (Dexie v1) and transactional repository layer
├── hooks/          # Live reactive dashboard query & state aggregation
├── components/     # Reusable UI primitives, layout shell, status badges, Monaco wrapper
└── features/       # Overview (with integrated analytics), Roadmap, Daily Practice, Revision Queue, Problem Journal, Settings
```

---

## Data Model

All entities are stored in IndexedDB (`DsaLearningDashboardDB`, schema version `1`):

- **`roadmaps`**: Roadmap metadata (`id`, `name`, `description`, `isBuiltIn`, `isArchived`).
- **`roadmapCategories`**: Ordered topic categories per roadmap (`[roadmapId+order]`).
- **`roadmapProblems`**: Join records linking `Problem` entities to roadmap categories without duplicating attempt history.
- **`problems`**: Canonical problem records keyed by unique `&slug` (`title`, `difficulty`, `leetcodeUrl`, `neetcodeUrl`, `patterns`, `tags`).
- **`problemAttempts`**: Append-only attempt records with local calendar `localDate`, `outcome`, `assistanceLevel`, `confidence`, `weaknessTagIds`, `timeSpentMinutes`, and optional reflection/Monaco `solutionCode`.
- **`revisionSchedules`**: Enforces a unique `&problemId` index so duplicate active revision schedules for the same problem cannot exist.
- **`revisionHistory`**: Audit log of every `scheduled`, `completed`, `rescheduled`, `reset`, and `mastered` transition.
- **`dailyJournals`**: Optional daily reflection entries keyed by unique local `&dateKey` (`YYYY-MM-DD`).
- **`weaknessTags`**: 12 built-in diagnostic tags plus user-created custom tags.
- **`settings`**: User preferences (`theme`, `defaultLanguage`, `activeRoadmapId`, daily targets, configurable intervals, mastery criteria).

---

## Revision Scheduling Algorithm

1. **Initial Attempt**: Any problem's first attempt schedules its first revision for `+1 day` (`intervals[0]`, configurable in Settings) using local calendar dates.
2. **Reset Condition**: If `outcome !== 'Solved'`, `assistanceLevel === 'Major hint'`, or `assistanceLevel === 'Viewed solution'`, the interval resets to index `0` (`1 day`), `resetCount` increments, and any `Mastered` status returns to active reinforcement.
3. **Repeat Condition**: If `assistanceLevel === 'Minor hint'` or `confidence < masteryCriteria.minConfidence` (default `4`), the current interval is repeated.
4. **Advance Condition**: If solved independently with `confidence >= minConfidence`:
   - Advances to the next interval (`1 → 3 → 7 → 14 → 30` days).
   - Upon completing the final interval, the problem transitions to **`Mastered`** and continues periodic maintenance reviews at `masteryCriteria.maintenanceIntervalDays` (default `30` days).

### Learning Statuses

- **Not Started**: `0` attempts recorded.
- **Attempted**: `>= 1` attempt, never solved.
- **Learning**: Solved with assistance, low confidence, or undergoing active reinforcement after a failed/assisted review.
- **Solved**: Independently solved on the latest cycle while progressing through spaced repetition intervals.
- **Mastered**: Completed the final spaced repetition interval independently at or above the confidence threshold.

---

## Local Storage Behavior & Backups

- **Browser-Specific Storage**: All data persists automatically in your browser's local IndexedDB (`DsaLearningDashboardDB`). Clearing browser site data or switching browsers/devices will not automatically transfer your history.
- **JSON Full Backup**: Go to **Settings → Export Full JSON Backup** to download a complete, schema-versioned snapshot of all tables.
- **Restore**: Go to **Settings → Restore JSON Backup** to validate a backup file with Zod, preview its record counts, and replace local storage atomically after confirmation.
- **CSV Export**: Export your complete attempt history as CSV from **Settings**, or export individual roadmaps as CSV/JSON from **Roadmaps**.

---

## Testing Instructions

Unit and integration tests use **Vitest** and **`fake-indexeddb`**:

```bash
npm test
```

Test suites verify:
- Spaced repetition scheduling rules (`1 → 3 → 7 → 14 → 30`, repeat, reset, mastery maintenance)
- Learning status state transitions (`Not Started` through `Mastered`)
- Local calendar date math & streak calculation
- Analytics sample-size guardrails & rule-based Weekly Learning Report
- NeetCode 150 dataset integrity (18 categories, 150 unique problems) & CSV/JSON import validation
- Dexie repository persistence, deduplicated roadmap imports, full backup export/restore, and CSV export

---

## Future Extension Opportunities

The `DsaRepository` boundary (`src/db/repository.ts`) and pure domain layer (`src/domain/*`) are structured so a future Node.js + PostgreSQL backend can be introduced without rewriting UI or domain logic:
- User authentication & multi-device cloud synchronization (syncing `problemAttempts`, `revisionSchedules`, and `dailyJournals` via `updatedAt` timestamps)
- Optional automatic submission sync or browser extension bridge
- Cloud-hosted code execution or AI-assisted post-solve review
