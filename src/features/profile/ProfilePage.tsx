import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  LogIn,
  LogOut,
  UserPlus,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Switch } from '@/components/ui/controls';
import { Input } from '@/components/ui/input';
import type { CloudProfile } from '@/db/cloudSync';
import { repository } from '@/db/repository';
import { downloadTextFile } from '@/lib/download';
import { supabase } from '@/lib/supabase';
import type { ThemeMode } from '@/types/domain';

interface ProfilePageProps {
  user: User | null;
  profile: CloudProfile | null;
  isSupabaseConfigured: boolean;
  localGuestAttemptCount: number;
  dailyGoal: number;
  revisionIntervals: number[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateProfile: (
    patch: Partial<{
      displayName: string;
      dailyGoal: number;
      showOnLeaderboard: boolean;
      revisionIntervals: number[];
    }>,
  ) => Promise<void>;
  onSyncLocalToCloud: () => Promise<number>;
}

const GOAL_OPTIONS = [1, 2, 3, 5];

export function ProfilePage({
  user,
  profile,
  isSupabaseConfigured,
  localGuestAttemptCount,
  dailyGoal,
  revisionIntervals,
  theme,
  onToggleTheme,
  onUpdateProfile,
  onSyncLocalToCloud,
}: ProfilePageProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [editName, setEditName] = useState(profile?.displayName ?? '');
  const [intervalsInput, setIntervalsInput] = useState(revisionIntervals.join(', '));
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [syncNotice, setSyncNotice] = useState<string | null>(null);

  useEffect(() => {
    setEditName(profile?.displayName ?? '');
  }, [profile?.displayName]);

  useEffect(() => {
    setIntervalsInput(revisionIntervals.join(', '));
  }, [revisionIntervals]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthNotice(null);

    try {
      if (authMode === 'signup') {
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: {
            emailRedirectTo: window.location.origin,
            data: {
              display_name: displayName.trim() || email.split('@')[0],
            },
          },
        });
        if (error) throw error;
        if (!data.session) {
          setAuthNotice(
            'Account created! Check your email inbox to confirm your address, then sign in.',
          );
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim(),
          password,
        });
        if (error) throw error;
      }
    } catch (err: unknown) {
      setAuthError(err instanceof Error ? err.message : 'Authentication failed');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
  };

  const handleSaveName = async () => {
    if (!editName.trim()) return;
    await onUpdateProfile({ displayName: editName.trim() });
    setSyncNotice('Display name updated.');
    window.setTimeout(() => setSyncNotice(null), 2000);
  };

  const handleSaveIntervals = async () => {
    const parsed = intervalsInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 365);
    if (parsed.length === 0) return;
    const uniqueSorted = Array.from(new Set(parsed)).sort((a, b) => a - b);
    await onUpdateProfile({ revisionIntervals: uniqueSorted });
    setSyncNotice('Intervals updated.');
    window.setTimeout(() => setSyncNotice(null), 2000);
  };

  const handleSyncGuest = async () => {
    const count = await onSyncLocalToCloud();
    setSyncNotice(`Synced ${count} local attempt${count === 1 ? '' : 's'} to cloud.`);
  };

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(window.location.origin);
    setCopiedInvite(true);
    window.setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleExportLocalBackup = async () => {
    const backup = await repository.exportFullBackup();
    downloadTextFile(
      `algocadence-backup-${new Date().toISOString().slice(0, 10)}.json`,
      JSON.stringify(backup, null, 2),
      'application/json',
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-xl font-bold tracking-tight">Profile & Settings</h1>
          <p className="mt-1 text-xs text-muted-foreground">
            Sync across mobile & desktop and share with friends & family.
          </p>
        </div>
        {syncNotice && <Badge variant="success">{syncNotice}</Badge>}
      </div>

      {/* Account Card */}
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">
            {user ? 'Cloud Account' : 'Sign In or Create Account'}
          </CardTitle>
          <CardDescription>
            {user
              ? `Signed in as ${user.email}`
              : 'Use the same account on phone and laptop to keep your streak synced.'}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isSupabaseConfigured ? (
            <p className="text-xs text-muted-foreground">
              Cloud backend not configured in environment. Running in local browser storage mode.
            </p>
          ) : user ? (
            <div className="space-y-4">
              <div className="flex flex-wrap items-end gap-2">
                <div className="min-w-[200px] flex-1">
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Display Name (shown to friends if enabled)
                  </label>
                  <Input
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    placeholder="Your name"
                  />
                </div>
                <Button variant="outline" onClick={() => void handleSaveName()}>
                  Save Name
                </Button>
              </div>

              {localGuestAttemptCount > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-primary/30 bg-primary/10 p-3 text-xs">
                  <span>
                    You have <strong>{localGuestAttemptCount}</strong> local guest attempt
                    {localGuestAttemptCount === 1 ? '' : 's'} on this browser.
                  </span>
                  <Button size="sm" onClick={() => void handleSyncGuest()}>
                    <CloudUpload className="h-3.5 w-3.5" />
                    Sync to Cloud
                  </Button>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                <Button variant="outline" onClick={() => void handleCopyInvite()}>
                  {copiedInvite ? (
                    <>
                      <Check className="h-4 w-4 text-emerald-500" /> Invite Link Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-4 w-4" /> Share Invite Link
                    </>
                  )}
                </Button>

                <Button variant="destructive" onClick={() => void handleSignOut()}>
                  <LogOut className="h-4 w-4" />
                  Sign Out
                </Button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleAuthSubmit} className="space-y-3">
              <div className="flex gap-2">
                <Button
                  type="button"
                  size="sm"
                  variant={authMode === 'signin' ? 'default' : 'outline'}
                  onClick={() => {
                    setAuthMode('signin');
                    setAuthError(null);
                  }}
                >
                  <LogIn className="h-3.5 w-3.5" />
                  Sign In
                </Button>
                <Button
                  type="button"
                  size="sm"
                  variant={authMode === 'signup' ? 'default' : 'outline'}
                  onClick={() => {
                    setAuthMode('signup');
                    setAuthError(null);
                  }}
                >
                  <UserPlus className="h-3.5 w-3.5" />
                  Create Account
                </Button>
              </div>

              {authMode === 'signup' && (
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Display Name
                  </label>
                  <Input
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="e.g. Sridhar"
                    required
                  />
                </div>
              )}

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Email
                  </label>
                  <Input
                    type="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@example.com"
                    required
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-muted-foreground">
                    Password
                  </label>
                  <Input
                    type="password"
                    minLength={6}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Min 6 characters"
                    required
                  />
                </div>
              </div>

              {authError && <p className="text-xs text-rose-500">{authError}</p>}
              {authNotice && <p className="text-xs text-emerald-500">{authNotice}</p>}

              <Button
                type="submit"
                disabled={authBusy}
                className="w-full rounded-xl bg-emerald-500 font-bold text-white shadow-[0_3px_0_0_#047857] hover:bg-emerald-400"
              >
                {authBusy
                  ? 'Please wait...'
                  : authMode === 'signin'
                    ? 'Sign In'
                    : 'Create Account'}
              </Button>
            </form>
          )}
        </CardContent>
      </Card>

      {/* Daily Goal & Preferences */}
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Daily Goal & Preferences</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div>
            <label className="mb-2 block text-xs font-semibold text-muted-foreground">
              Problems per day
            </label>
            <div className="grid grid-cols-4 gap-2">
              {GOAL_OPTIONS.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => void onUpdateProfile({ dailyGoal: g })}
                  className={`rounded-xl border-2 py-2 font-mono text-sm font-bold transition-colors ${
                    dailyGoal === g
                      ? 'border-primary bg-primary/15 text-primary'
                      : 'border-border text-muted-foreground hover:bg-accent'
                  }`}
                >
                  {g}/day
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs text-muted-foreground">
              Spaced Repetition Intervals (days)
            </label>
            <div className="flex gap-2">
              <Input
                value={intervalsInput}
                onChange={(e) => setIntervalsInput(e.target.value)}
                placeholder="1, 3, 7, 14, 30"
              />
              <Button variant="outline" onClick={() => void handleSaveIntervals()}>
                Save
              </Button>
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <div>
              <p className="text-sm font-medium">Dark Mode</p>
              <p className="text-xs text-muted-foreground">
                Comfortable night-time coding palette
              </p>
            </div>
            <Switch
              checked={theme === 'dark'}
              onCheckedChange={onToggleTheme}
              aria-label="Toggle dark mode"
            />
          </div>

          <div className="border-t border-border pt-3">
            <Button
              size="sm"
              variant="outline"
              onClick={() => void handleExportLocalBackup()}
            >
              <Download className="h-3.5 w-3.5" />
              Export Local JSON Backup
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}
