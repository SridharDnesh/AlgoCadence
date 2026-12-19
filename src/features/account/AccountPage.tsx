import { useEffect, useState } from 'react';
import type { User } from '@supabase/supabase-js';
import {
  Check,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  KeyRound,
  LogIn,
  LogOut,
  Puzzle,
  RotateCcw,
  Sparkles,
  Trash2,
  UserPlus,
} from 'lucide-react';
import { LogoMark } from '@/components/Logo';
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
import { Input, SelectNative } from '@/components/ui/input';
import { LANGUAGE_OPTIONS } from '@/data/languageOptions';
import {
  fetchSyncTokenStatus,
  generateSyncToken,
  revokeSyncToken,
  type CloudProfile,
  type SyncTokenStatus,
} from '@/db/cloudSync';
import { repository } from '@/db/repository';
import {
  checkAiExplainerStatus,
  getSavedGeminiKey,
  setSavedGeminiKey,
} from '@/lib/aiExplain';
import { downloadTextFile } from '@/lib/download';
import { supabase } from '@/lib/supabase';
import type { ProgrammingLanguage, ThemeMode } from '@/types/domain';
import { ResetProgressDialog } from './ResetProgressDialog';

interface AccountPageProps {
  user: User | null;
  profile: CloudProfile | null;
  isSupabaseConfigured: boolean;
  localGuestAttemptCount: number;
  dailyGoal: number;
  preferredLanguage: ProgrammingLanguage;
  revisionIntervals: number[];
  theme: ThemeMode;
  onToggleTheme: () => void;
  onUpdateProfile: (
    patch: Partial<{
      displayName: string;
      dailyGoal: number;
      showOnLeaderboard: boolean;
      preferredLanguage: ProgrammingLanguage;
      revisionIntervals: number[];
    }>,
  ) => Promise<void>;
  onSyncLocalToCloud: () => Promise<number>;
  onResetProgress: () => Promise<void>;
  initialResetDialogOpen?: boolean;
  emailLinkVerifiedForReset?: boolean;
  onClearResetConfirmUrl?: () => void;
}

const GOAL_OPTIONS = [1, 2, 3, 5];

function GoogleIcon() {
  return (
    <svg className="h-4 w-4" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
      />
      <path
        fill="#34A853"
        d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
      />
      <path
        fill="#FBBC05"
        d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.07H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.93l2.85-2.22.81-.62z"
      />
      <path
        fill="#EA4335"
        d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.07l3.66 2.84c.87-2.6 3.3-4.53 6.16-4.53z"
      />
    </svg>
  );
}

function GeminiExplainerCard({ onFlash }: { onFlash: (msg: string) => void }) {
  const [status, setStatus] = useState<{
    serverConfigured: boolean;
    hasLocalKey: boolean;
    model: string;
  }>({
    serverConfigured: false,
    hasLocalKey: Boolean(getSavedGeminiKey().trim()),
    model: 'gemini-3.5-flash-lite',
  });
  const [keyInput, setKeyInput] = useState(() => getSavedGeminiKey());
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    checkAiExplainerStatus()
      .then((res) => setStatus(res))
      .catch(() => {});
  }, []);

  const handleSaveKey = () => {
    setSavedGeminiKey(keyInput);
    const hasLocal = Boolean(keyInput.trim());
    setStatus((prev) => ({ ...prev, hasLocalKey: hasLocal }));
    onFlash(hasLocal ? 'Gemini API key saved locally.' : 'Cleared local Gemini API key.');
  };

  const handleClearKey = () => {
    setKeyInput('');
    setSavedGeminiKey('');
    setStatus((prev) => ({ ...prev, hasLocalKey: false }));
    onFlash('Cleared local Gemini API key.');
  };

  const activeMode = status.hasLocalKey
    ? 'Personal Key Ready'
    : status.serverConfigured
      ? 'Shared Server Key Active'
      : 'Setup Needed';

  return (
    <Card className="border-sky-500/25">
      <CardHeader>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="space-y-1">
            <CardTitle className="flex items-center gap-2 text-base">
              <Sparkles className="h-4 w-4 text-sky-400" />
              Gemini 3.5 Flash Lite AI Explainer
            </CardTitle>
            <CardDescription>
              Generates a concise 1-line summary and step-by-step code breakdown for your Codebook submissions.
            </CardDescription>
          </div>
          <Badge
            variant={
              status.hasLocalKey || status.serverConfigured ? 'success' : 'warning'
            }
          >
            {activeMode}
          </Badge>
        </div>
      </CardHeader>
      <CardContent className="space-y-3 text-xs">
        <div className="space-y-2 rounded-lg border border-border bg-background/60 p-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="font-semibold uppercase tracking-wider text-muted-foreground">
              Personal Gemini API Key (Optional BYOK)
            </p>
            <a
              href="https://aistudio.google.com/apikey"
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center gap-1 text-[11px] font-medium text-sky-400 hover:underline"
            >
              Get a free Google AI Studio key
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="relative flex-1">
              <Input
                type={showKey ? 'text' : 'password'}
                value={keyInput}
                onChange={(e) => setKeyInput(e.target.value)}
                placeholder="AIzaSy... (stored only in this browser)"
                className="h-8 pr-8 font-mono text-xs"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                aria-label={showKey ? 'Hide Gemini key' : 'Show Gemini key'}
                className="absolute right-2 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              >
                {showKey ? (
                  <EyeOff className="h-3.5 w-3.5" />
                ) : (
                  <Eye className="h-3.5 w-3.5" />
                )}
              </button>
            </div>
            <div className="flex items-center gap-1.5">
              <Button size="sm" className="h-8" onClick={handleSaveKey}>
                Save Key
              </Button>
              {status.hasLocalKey && (
                <Button
                  size="sm"
                  variant="ghost"
                  className="h-8 text-muted-foreground hover:text-rose-500"
                  onClick={handleClearKey}
                >
                  Clear
                </Button>
              )}
            </div>
          </div>
          <p className="text-[11px] text-muted-foreground">
            Model: <code className="text-foreground">{status.model}</code> • Stored only in browser{' '}
            <code className="text-foreground">localStorage</code> and sent only when you click{' '}
            <strong className="text-foreground">Explain with Gemini AI</strong>. Friends signed into this app also share any server-wide{' '}
            <code className="text-foreground">GEMINI_API_KEY</code> configured in Supabase Secrets.
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function AccountPage({
  user,
  profile,
  isSupabaseConfigured,
  localGuestAttemptCount,
  dailyGoal,
  preferredLanguage,
  revisionIntervals,
  theme,
  onToggleTheme,
  onUpdateProfile,
  onSyncLocalToCloud,
  onResetProgress,
  initialResetDialogOpen = false,
  emailLinkVerifiedForReset = false,
  onClearResetConfirmUrl,
}: AccountPageProps) {
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [authBusy, setAuthBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);

  const [editName, setEditName] = useState(profile?.displayName ?? '');
  const [intervalsInput, setIntervalsInput] = useState(revisionIntervals.join(', '));
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [resetOpen, setResetOpen] = useState(initialResetDialogOpen);
  const [syncTokenStatus, setSyncTokenStatus] = useState<SyncTokenStatus | null>(null);
  const [newSyncToken, setNewSyncToken] = useState<string | null>(null);
  const [copiedSyncToken, setCopiedSyncToken] = useState(false);
  const [tokenBusy, setTokenBusy] = useState(false);

  useEffect(() => {
    if (!user) {
      setSyncTokenStatus(null);
      setNewSyncToken(null);
      return;
    }
    fetchSyncTokenStatus(user.id)
      .then((res) => setSyncTokenStatus(res))
      .catch(() => {});
  }, [user]);

  useEffect(() => {
    if (initialResetDialogOpen) {
      setResetOpen(true);
    }
  }, [initialResetDialogOpen]);

  useEffect(() => {
    setEditName(profile?.displayName ?? '');
  }, [profile?.displayName]);

  useEffect(() => {
    setIntervalsInput(revisionIntervals.join(', '));
  }, [revisionIntervals]);

  const flash = (msg: string) => {
    setStatusMessage(msg);
    window.setTimeout(() => setStatusMessage(null), 2500);
  };

  const handleGoogleSignIn = async () => {
    if (!supabase) return;
    setGoogleBusy(true);
    setAuthError(null);
    try {
      const { error } = await supabase.auth.signInWithOAuth({
        provider: 'google',
        options: {
          redirectTo: window.location.origin,
        },
      });
      if (error) throw error;
    } catch (err: unknown) {
      setAuthError(
        err instanceof Error ? err.message : 'Google sign-in failed to start',
      );
      setGoogleBusy(false);
    }
  };

  const handleEmailAuth = async (e: React.FormEvent) => {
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
            'Account created! Check your email to confirm your address, then sign in.',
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
    flash('Display name updated.');
  };

  const handleSaveIntervals = async () => {
    const parsed = intervalsInput
      .split(',')
      .map((s) => Number(s.trim()))
      .filter((n) => Number.isInteger(n) && n >= 1 && n <= 365);
    if (parsed.length === 0) return;
    const uniqueSorted = Array.from(new Set(parsed)).sort((a, b) => a - b);
    await onUpdateProfile({ revisionIntervals: uniqueSorted });
    flash('Revision intervals saved.');
  };

  const handleSyncGuest = async () => {
    const count = await onSyncLocalToCloud();
    flash(`Synced ${count} local attempt${count === 1 ? '' : 's'} to cloud.`);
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

  const handleGenerateToken = async () => {
    if (!user) return;
    setTokenBusy(true);
    try {
      const { token, status } = await generateSyncToken(user.id);
      setNewSyncToken(token);
      setSyncTokenStatus(status);
      flash('Sync token generated.');
    } finally {
      setTokenBusy(false);
    }
  };

  const handleRevokeToken = async () => {
    if (!user) return;
    setTokenBusy(true);
    try {
      await revokeSyncToken(user.id);
      setNewSyncToken(null);
      setSyncTokenStatus(null);
      flash('Sync token revoked.');
    } finally {
      setTokenBusy(false);
    }
  };

  const handleCopyToken = async () => {
    if (!newSyncToken) return;
    await navigator.clipboard.writeText(newSyncToken);
    setCopiedSyncToken(true);
    window.setTimeout(() => setCopiedSyncToken(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Account & Settings</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Sign in with Google or email to sync across mobile & desktop and share with friends.
          </p>
        </div>
        {statusMessage && <Badge variant="success">{statusMessage}</Badge>}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Auth Card */}
        <Card>
          <CardHeader>
            <div className="flex items-center gap-3">
              <LogoMark size={32} />
              <div>
                <CardTitle>{user ? 'Cloud Account' : 'Sign In or Create Account'}</CardTitle>
                <CardDescription>
                  {user
                    ? `Signed in as ${user.email}`
                    : 'One-click Google sign-in or email & password.'}
                </CardDescription>
              </div>
            </div>
          </CardHeader>
          <CardContent className="space-y-4">
            {!isSupabaseConfigured ? (
              <p className="text-xs text-muted-foreground">
                Cloud backend is not configured. Running in local IndexedDB mode.
              </p>
            ) : user ? (
              <div className="space-y-4">
                <div className="flex flex-wrap items-end gap-2">
                  <div className="min-w-[180px] flex-1">
                    <label className="mb-1 block text-xs text-muted-foreground">
                      Display Name
                    </label>
                    <Input
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      placeholder="Your name"
                    />
                  </div>
                  <Button variant="outline" onClick={() => void handleSaveName()}>
                    Save
                  </Button>
                </div>

                {localGuestAttemptCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-primary/30 bg-primary/5 p-3 text-xs">
                    <span>
                      <strong>{localGuestAttemptCount}</strong> local guest attempt
                      {localGuestAttemptCount === 1 ? '' : 's'} ready to sync.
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
              <div className="space-y-4">
                {/* Google OAuth Button */}
                <Button
                  type="button"
                  variant="outline"
                  disabled={googleBusy}
                  onClick={() => void handleGoogleSignIn()}
                  className="h-10 w-full justify-center gap-2.5 font-medium transition-transform active:scale-[0.99]"
                >
                  <GoogleIcon />
                  {googleBusy ? 'Redirecting to Google...' : 'Continue with Google'}
                </Button>

                <div className="relative">
                  <div className="absolute inset-0 flex items-center">
                    <span className="w-full border-t border-border" />
                  </div>
                  <div className="relative flex justify-center text-[11px] uppercase">
                    <span className="bg-card px-2 text-muted-foreground">
                      or continue with email
                    </span>
                  </div>
                </div>

                <form onSubmit={handleEmailAuth} className="space-y-3">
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

                  <Button type="submit" disabled={authBusy} className="w-full">
                    {authBusy
                      ? 'Please wait...'
                      : authMode === 'signin'
                        ? 'Sign In with Email'
                        : 'Create Account'}
                  </Button>
                </form>
              </div>
            )}
          </CardContent>
        </Card>

        {/* Minimal Preferences */}
        <Card>
          <CardHeader>
            <CardTitle>Preferences</CardTitle>
            <CardDescription>Daily goal, review intervals, theme, and backup</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div>
              <label className="mb-2 block text-xs text-muted-foreground">
                Daily New Problem Target
              </label>
              <div className="grid grid-cols-4 gap-2">
                {GOAL_OPTIONS.map((g) => (
                  <button
                    key={g}
                    type="button"
                    onClick={() => void onUpdateProfile({ dailyGoal: g })}
                    className={`rounded-md border py-2 font-mono text-xs font-semibold transition-colors ${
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
                Default Solution Language
              </label>
              <SelectNative
                value={preferredLanguage}
                onChange={(e) =>
                  void onUpdateProfile({
                    preferredLanguage: e.target.value as ProgrammingLanguage,
                  })
                }
              >
                {LANGUAGE_OPTIONS.map((lang) => (
                  <option key={lang.id} value={lang.id}>
                    {lang.label}
                  </option>
                ))}
              </SelectNative>
            </div>

            <div>
              <label className="mb-1 block text-xs text-muted-foreground">
                Quick-Pick Revision Presets (days)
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
                  Developer-focused dark palette
                </p>
              </div>
              <Switch
                checked={theme === 'dark'}
                onCheckedChange={onToggleTheme}
                aria-label="Toggle dark mode"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-3">
              <Button
                size="sm"
                variant="outline"
                onClick={() => void handleExportLocalBackup()}
              >
                <Download className="h-3.5 w-3.5" />
                Export Local JSON Backup
              </Button>

              <Button
                size="sm"
                variant="destructive"
                onClick={() => setResetOpen(true)}
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Reset Progress
              </Button>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* LeetCode Browser Extension Sync */}
      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <div className="flex h-8 w-8 items-center justify-center rounded-md border border-primary/30 bg-primary/10 text-primary">
                <Puzzle className="h-4 w-4" />
              </div>
              <div>
                <CardTitle>LeetCode Chrome Extension Sync</CardTitle>
                <CardDescription>
                  Import your LeetCode submission code, language, and history safely from Chrome without sharing passwords.
                </CardDescription>
              </div>
            </div>

            <Button size="sm" variant="outline" asChild>
              <a href="/algocadence-extension.zip" download="algocadence-extension.zip">
                <Download className="h-3.5 w-3.5" />
                Download Extension (.zip)
              </a>
            </Button>
          </div>
        </CardHeader>

        <CardContent className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="space-y-3">
            <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              1. Personal Sync Token
            </p>
            {!user ? (
              <p className="rounded-lg border border-border bg-muted/30 p-3 text-xs text-muted-foreground">
                Sign in with Google or email above to generate a Sync Token for the Chrome extension.
              </p>
            ) : (
              <div className="space-y-3 rounded-lg border border-border bg-background/60 p-3.5 text-xs">
                {syncTokenStatus ? (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <p className="font-medium text-foreground">
                        Active token:{' '}
                        <span className="font-mono text-emerald-500">
                          {syncTokenStatus.tokenPrefix}
                        </span>
                      </p>
                      <p className="mt-0.5 text-[11px] text-muted-foreground">
                        {syncTokenStatus.lastUsedAt
                          ? `Last synced: ${new Date(syncTokenStatus.lastUsedAt).toLocaleString()}`
                          : 'Not used yet'}
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <Button
                        size="sm"
                        variant="outline"
                        disabled={tokenBusy}
                        onClick={() => void handleGenerateToken()}
                      >
                        Regenerate
                      </Button>
                      <Button
                        size="sm"
                        variant="ghost"
                        disabled={tokenBusy}
                        onClick={() => void handleRevokeToken()}
                        aria-label="Revoke sync token"
                      >
                        <Trash2 className="h-3.5 w-3.5 text-rose-500" />
                      </Button>
                    </div>
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-muted-foreground">
                      No extension token active yet.
                    </span>
                    <Button
                      size="sm"
                      disabled={tokenBusy}
                      onClick={() => void handleGenerateToken()}
                    >
                      <KeyRound className="h-3.5 w-3.5" />
                      Generate Sync Token
                    </Button>
                  </div>
                )}

                {newSyncToken && (
                  <div className="space-y-1.5 rounded-md border border-emerald-500/35 bg-emerald-500/10 p-2.5">
                    <p className="text-[11px] font-medium text-emerald-400">
                      Copy now — shown once for security:
                    </p>
                    <div className="flex items-center gap-2">
                      <Input
                        readOnly
                        value={newSyncToken}
                        className="h-8 font-mono text-[11px]"
                      />
                      <Button
                        size="sm"
                        variant="outline"
                        className="h-8 shrink-0"
                        onClick={() => void handleCopyToken()}
                      >
                        {copiedSyncToken ? (
                          <>
                            <Check className="h-3.5 w-3.5 text-emerald-500" />
                            Copied
                          </>
                        ) : (
                          <>
                            <Copy className="h-3.5 w-3.5" />
                            Copy
                          </>
                        )}
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-2 text-xs text-muted-foreground">
            <p className="font-semibold uppercase tracking-wider text-muted-foreground">
              2. Install &amp; Sync Steps
            </p>
            <ol className="list-decimal space-y-1.5 pl-4">
              <li>
                Download and unzip <code className="text-foreground">algocadence-extension.zip</code>.
              </li>
              <li>
                Open <code className="text-foreground">chrome://extensions</code> (Chrome, Edge, Arc, or Brave), enable <strong className="text-foreground">Developer mode</strong>, click <strong className="text-foreground">Load unpacked</strong>, and select the unzipped folder.
              </li>
              <li>
                Stay signed into <strong className="text-foreground">leetcode.com</strong>, paste your Sync Token into the extension popup, and click <strong className="text-foreground">Sync Recent</strong> or <strong className="text-foreground">Deep Scan All 150</strong>.
              </li>
              <li>
                Future Accepted LeetCode submissions sync automatically with code, language, and runtime.
              </li>
            </ol>
          </div>
        </CardContent>
      </Card>

      <GeminiExplainerCard onFlash={flash} />

      <ResetProgressDialog
        open={resetOpen}
        onOpenChange={(o) => {
          setResetOpen(o);
          if (!o) onClearResetConfirmUrl?.();
        }}
        user={user}
        emailLinkVerified={emailLinkVerifiedForReset}
        onConfirmReset={async () => {
          await onResetProgress();
          flash('Progress reset to zero.');
        }}
      />
    </div>
  );
}
