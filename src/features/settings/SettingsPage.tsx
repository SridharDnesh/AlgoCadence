import { useState } from 'react';
import {
  AlertTriangle,
  Download,
  HardDrive,
  Plus,
  RotateCcw,
  Trash2,
  Upload,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { ConfirmDialog } from '@/components/ui/feedback';
import { Input, SelectNative } from '@/components/ui/input';
import { repository } from '@/db/repository';
import { downloadTextFile } from '@/lib/download';
import { BackupPayloadSchema } from '@/types/schemas';
import type {
  ConfidenceRating,
  ProgrammingLanguage,
  UserSettings,
  WeaknessTag,
} from '@/types/domain';

interface SettingsPageProps {
  settings: UserSettings;
  weaknessTags: WeaknessTag[];
}

export function SettingsPage({
  settings,
  weaknessTags,
}: SettingsPageProps) {
  const [intervalsInput, setIntervalsInput] = useState(
    settings.revisionIntervalsDays.join(', '),
  );
  const [intervalsError, setIntervalsError] = useState<string | null>(null);
  const [newTagName, setNewTagName] = useState('');
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  // Restore & Reset confirmations
  const [pendingRestorePayload, setPendingRestorePayload] = useState<unknown | null>(null);
  const [restorePreviewText, setRestorePreviewText] = useState('');
  const [restoreError, setRestoreError] = useState<string | null>(null);
  const [resetConfirmOpen, setResetConfirmOpen] = useState(false);

  const flashStatus = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 3000);
  };

  const handleSaveIntervals = async () => {
    const parsed = intervalsInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 365);

    if (parsed.length === 0) {
      setIntervalsError('Enter at least one positive integer day interval (e.g. 1, 3, 7, 14, 30).');
      return;
    }

    const sortedUnique = Array.from(new Set(parsed)).sort((a, b) => a - b);
    setIntervalsError(null);
    setIntervalsInput(sortedUnique.join(', '));
    await repository.updateSettings({ revisionIntervalsDays: sortedUnique });
    flashStatus('Revision intervals updated.');
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTagName.trim()) return;
    await repository.createWeaknessTag(newTagName);
    setNewTagName('');
    flashStatus('Custom weakness tag added.');
  };

  const handleExportFullBackup = async () => {
    const backup = await repository.exportFullBackup();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(
      `dsa-dashboard-backup-${dateStamp}.json`,
      JSON.stringify(backup, null, 2),
      'application/json',
    );
    flashStatus('Full JSON backup exported.');
  };

  const handleExportAttemptsCsv = async () => {
    const csv = await repository.exportAttemptsCsv();
    const dateStamp = new Date().toISOString().slice(0, 10);
    downloadTextFile(`dsa-attempt-history-${dateStamp}.csv`, csv, 'text/csv');
    flashStatus('Attempt history CSV exported.');
  };

  const handleBackupFileSelected = async (
    e: React.ChangeEvent<HTMLInputElement>,
  ) => {
    setRestoreError(null);
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      const json: unknown = JSON.parse(text);
      const parsed = BackupPayloadSchema.parse(json);
      setPendingRestorePayload(parsed);
      setRestorePreviewText(
        `Backup from ${parsed.exportedAt.slice(0, 10)}: ${parsed.data.roadmaps.length} roadmaps, ${parsed.data.problems.length} problems, ${parsed.data.problemAttempts.length} attempts, ${parsed.data.dailyJournals.length} journal entries. Restoring will replace all current local data.`,
      );
    } catch (err: unknown) {
      setRestoreError(
        err instanceof Error
          ? `Invalid backup file: ${err.message}`
          : 'Invalid backup JSON file.',
      );
    } finally {
      e.target.value = '';
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Customize targets, spaced repetition intervals, weakness tags, and local backups.
          </p>
        </div>
        {statusMessage && <Badge variant="success">{statusMessage}</Badge>}
      </div>

      {/* Browser Persistence Notice */}
      <div className="flex items-start gap-3 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs text-amber-800 dark:text-amber-200">
        <HardDrive className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
        <div className="space-y-1">
          <p className="font-semibold">Browser-Local IndexedDB Storage</p>
          <p className="leading-relaxed opacity-90">
            All roadmaps, attempts, reflections, and spaced repetition schedules are stored
            locally in this browser&apos;s IndexedDB. Clearing browser site data or switching
            browsers will not carry your data automatically—export regular JSON backups below.
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* General Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>Learning Preferences</CardTitle>
            <CardDescription>Theme, language, and daily targets</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <p className="text-sm font-medium">Dark Mode</p>
                <p className="text-xs text-muted-foreground">
                  Default developer-focused dark palette
                </p>
              </div>
              <Switch
                checked={settings.theme === 'dark'}
                onCheckedChange={(checked) =>
                  void repository.updateSettings({
                    theme: checked ? 'dark' : 'light',
                  })
                }
                aria-label="Toggle dark mode"
              />
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Default Programming Language
              </label>
              <SelectNative
                value={settings.defaultLanguage}
                onChange={(e) =>
                  void repository.updateSettings({
                    defaultLanguage: e.target.value as ProgrammingLanguage,
                  })
                }
              >
                <option value="javascript">JavaScript (Default)</option>
                <option value="typescript">TypeScript</option>
                <option value="python">Python</option>
                <option value="java">Java</option>
                <option value="cpp">C++</option>
                <option value="go">Go</option>
              </SelectNative>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Daily New Problem Target
                </label>
                <Input
                  type="number"
                  min={1}
                  max={20}
                  value={settings.dailyProblemTarget}
                  onChange={(e) => {
                    const val = Math.max(1, Math.min(20, Number(e.target.value) || 1));
                    void repository.updateSettings({ dailyProblemTarget: val });
                  }}
                />
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Daily Time Target (min)
                </label>
                <Input
                  type="number"
                  min={5}
                  max={720}
                  value={settings.dailyTimeTargetMinutes}
                  onChange={(e) => {
                    const val = Math.max(5, Math.min(720, Number(e.target.value) || 60));
                    void repository.updateSettings({ dailyTimeTargetMinutes: val });
                  }}
                />
              </div>
            </div>
          </CardContent>
        </Card>

        {/* Spaced Repetition & Mastery */}
        <Card>
          <CardHeader>
            <CardTitle>Spaced Repetition & Mastery Rules</CardTitle>
            <CardDescription>
              Configure intervals (days) and criteria for advancing to Mastered
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Revision Intervals (comma-separated days)
              </label>
              <div className="flex gap-2">
                <Input
                  value={intervalsInput}
                  onChange={(e) => setIntervalsInput(e.target.value)}
                  placeholder="1, 3, 7, 14, 30"
                />
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void handleSaveIntervals()}
                >
                  Save
                </Button>
              </div>
              {intervalsError && (
                <p className="mt-1 text-xs text-rose-500">{intervalsError}</p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Minimum Confidence to Advance
                </label>
                <SelectNative
                  value={String(settings.masteryCriteria.minConfidence)}
                  onChange={(e) =>
                    void repository.updateSettings({
                      masteryCriteria: {
                        ...settings.masteryCriteria,
                        minConfidence: Number(e.target.value) as ConfidenceRating,
                      },
                    })
                  }
                >
                  <option value="3">3 / 5</option>
                  <option value="4">4 / 5 (Recommended)</option>
                  <option value="5">5 / 5</option>
                </SelectNative>
              </div>
              <div>
                <label className="mb-1 block text-xs text-muted-foreground">
                  Mastered Maintenance Interval (days)
                </label>
                <Input
                  type="number"
                  min={7}
                  max={365}
                  value={settings.masteryCriteria.maintenanceIntervalDays}
                  onChange={(e) =>
                    void repository.updateSettings({
                      masteryCriteria: {
                        ...settings.masteryCriteria,
                        maintenanceIntervalDays: Math.max(
                          7,
                          Math.min(365, Number(e.target.value) || 30),
                        ),
                      },
                    })
                  }
                />
              </div>
            </div>

            <div className="flex items-center justify-between pt-1">
              <div>
                <p className="text-sm font-medium">Require Independent Solve</p>
                <p className="text-xs text-muted-foreground">
                  Assisted solves cannot advance intervals or mark problems Mastered
                </p>
              </div>
              <Switch
                checked={settings.masteryCriteria.requireIndependent}
                onCheckedChange={(checked) =>
                  void repository.updateSettings({
                    masteryCriteria: {
                      ...settings.masteryCriteria,
                      requireIndependent: checked,
                    },
                  })
                }
              />
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Custom Weakness Tags */}
      <Card>
        <CardHeader>
          <CardTitle>Weakness Tags</CardTitle>
          <CardDescription>
            Built-in diagnostic tags plus your custom interview weakness tags
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleAddTag} className="flex max-w-md gap-2">
            <Input
              value={newTagName}
              onChange={(e) => setNewTagName(e.target.value)}
              placeholder="Add custom weakness tag (e.g. Recursion base case)"
            />
            <Button type="submit" size="sm">
              <Plus className="h-3.5 w-3.5" /> Add
            </Button>
          </form>

          <div className="flex flex-wrap gap-2">
            {weaknessTags.map((tag) => (
              <Badge key={tag.id} variant="secondary" className="gap-1.5 py-1">
                <span>{tag.name}</span>
                {!tag.isBuiltIn && (
                  <button
                    type="button"
                    onClick={() => void repository.deleteWeaknessTag(tag.id)}
                    className="text-muted-foreground hover:text-rose-500"
                    aria-label={`Delete ${tag.name}`}
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                )}
              </Badge>
            ))}
          </div>
        </CardContent>
      </Card>

      {/* Data Portability & Danger Zone */}
      <Card>
        <CardHeader>
          <CardTitle>Backup, Export & Reset</CardTitle>
          <CardDescription>
            Export full portable JSON backups, download CSV attempt logs, or reset local storage
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="flex flex-wrap gap-3">
            <Button variant="outline" onClick={() => void handleExportFullBackup()}>
              <Download className="h-4 w-4" />
              Export Full JSON Backup
            </Button>

            <Button variant="outline" onClick={() => void handleExportAttemptsCsv()}>
              <Download className="h-4 w-4" />
              Export Attempt History (CSV)
            </Button>

            <label className="inline-flex cursor-pointer items-center gap-2 rounded-md border border-border bg-card px-3.5 py-2 text-sm font-medium hover:bg-accent">
              <Upload className="h-4 w-4" />
              Restore JSON Backup
              <input
                type="file"
                accept=".json,application/json"
                className="hidden"
                onChange={(e) => void handleBackupFileSelected(e)}
              />
            </label>

            <Button
              variant="destructive"
              className="ml-auto"
              onClick={() => setResetConfirmOpen(true)}
            >
              <RotateCcw className="h-4 w-4" />
              Reset Application Data
            </Button>
          </div>

          {restoreError && (
            <p className="flex items-center gap-1.5 text-xs font-medium text-rose-500">
              <AlertTriangle className="h-4 w-4" />
              {restoreError}
            </p>
          )}
        </CardContent>
      </Card>

      <ConfirmDialog
        open={pendingRestorePayload !== null}
        onOpenChange={(o) => !o && setPendingRestorePayload(null)}
        title="Restore Full JSON Backup"
        description={restorePreviewText}
        confirmLabel="Replace & Restore"
        destructive
        onConfirm={async () => {
          if (pendingRestorePayload) {
            await repository.restoreFullBackup(pendingRestorePayload);
            setPendingRestorePayload(null);
            flashStatus('Backup restored successfully.');
          }
        }}
      />

      <ConfirmDialog
        open={resetConfirmOpen}
        onOpenChange={setResetConfirmOpen}
        title="Reset All Local Data"
        description="This permanently deletes all attempts, revision schedules, daily journal entries, custom tags, and custom roadmaps, then restores a clean NeetCode 150 roadmap. Export a JSON backup first if you want to keep your history."
        confirmLabel="Yes, Reset Everything"
        destructive
        onConfirm={async () => {
          await repository.resetAllData();
          flashStatus('Application reset to clean NeetCode 150 state.');
        }}
      />
    </div>
  );
}
