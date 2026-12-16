import { useEffect, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Flame,
  Lock,
  Trophy,
  UserCheck,
  UserMinus,
  UserPlus,
  Users,
  Zap,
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
import { EmptyState } from '@/components/ui/feedback';
import { Input } from '@/components/ui/input';
import type {
  CloudProfile,
  FriendConnection,
  LeaderboardEntry,
} from '@/db/cloudSync';

interface FriendsPageProps {
  isCloudMode: boolean;
  userId: string | null;
  profile: CloudProfile | null;
  leaderboard: LeaderboardEntry[];
  friendConnections: FriendConnection[];
  initialAddCode?: string;
  onClearAddCode?: () => void;
  onFollowByCode: (code: string) => Promise<{
    targetId: string;
    displayName: string;
    isMutual: boolean;
  }>;
  onUnfollow: (targetUserId: string) => Promise<void>;
  onToggleLeaderboard: (enabled: boolean) => Promise<void>;
  onGoToAccount: () => void;
}

export function FriendsPage({
  isCloudMode,
  userId,
  profile,
  leaderboard,
  friendConnections,
  initialAddCode = '',
  onClearAddCode,
  onFollowByCode,
  onUnfollow,
  onToggleLeaderboard,
  onGoToAccount,
}: FriendsPageProps) {
  const [copiedCode, setCopiedCode] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [codeInput, setCodeInput] = useState(initialAddCode);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialAddCode) {
      setCodeInput(initialAddCode);
    }
  }, [initialAddCode]);

  const incomingRequests = friendConnections.filter(
    (c) => c.followsMe && !c.iFollow,
  );
  const outgoingPending = friendConnections.filter(
    (c) => c.iFollow && !c.followsMe,
  );
  const mutualConnections = friendConnections.filter((c) => c.isMutual);

  const handleCopyCode = async () => {
    if (!profile?.friendCode) return;
    await navigator.clipboard.writeText(profile.friendCode);
    setCopiedCode(true);
    window.setTimeout(() => setCopiedCode(false), 2000);
  };

  const handleCopyInvite = async () => {
    const url = profile?.friendCode
      ? `${window.location.origin}/?addFriend=${encodeURIComponent(profile.friendCode)}`
      : window.location.origin;
    await navigator.clipboard.writeText(url);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  const handleFollowSubmit = async (rawCode: string) => {
    const cleaned = rawCode.trim();
    if (!cleaned) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const res = await onFollowByCode(cleaned);
      setCodeInput('');
      onClearAddCode?.();
      setNotice(
        res.isMutual
          ? `Connected! You and ${res.displayName} now follow each other.`
          : `Followed ${res.displayName}. Once they follow you back, you'll see each other on the leaderboard.`,
      );
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not follow friend code');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Mutual Friends</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Stats &amp; streaks are shared only with friends who mutually follow each other.
          </p>
        </div>

        {isCloudMode && profile && (
          <div className="flex flex-wrap items-center gap-2">
            {profile.friendCode && (
              <Button size="sm" variant="outline" onClick={() => void handleCopyCode()}>
                {copiedCode ? (
                  <>
                    <Check className="h-3.5 w-3.5 text-emerald-500" />
                    Code Copied
                  </>
                ) : (
                  <>
                    <Copy className="h-3.5 w-3.5" />
                    <span className="font-mono">{profile.friendCode}</span>
                  </>
                )}
              </Button>
            )}
            <Button size="sm" variant="outline" onClick={() => void handleCopyInvite()}>
              {copiedLink ? (
                <>
                  <Check className="h-3.5 w-3.5 text-emerald-500" /> Invite Link Copied
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" /> Share Invite Link
                </>
              )}
            </Button>
          </div>
        )}
      </div>

      {!isCloudMode || !profile ? (
        <Card>
          <CardContent className="p-6">
            <EmptyState
              icon={<Lock className="h-5 w-5" />}
              title="Sign in to connect with mutual friends"
              description="Sign in with Google or Email in Account to get your personal Friend Code and follow friends privately."
              action={
                <Button size="sm" onClick={onGoToAccount}>
                  Sign In / Create Account
                </Button>
              }
            />
          </CardContent>
        </Card>
      ) : (
        <>
          {/* Add Friend + Visibility Toggle */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <UserPlus className="h-4 w-4 text-primary" />
                Connect with a Friend
              </CardTitle>
              <CardDescription>
                Enter your friend&apos;s code (e.g. <code className="text-foreground">AC-7F3K9B</code>). Both of you must follow each other to appear on the board.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleFollowSubmit(codeInput);
                }}
                className="flex flex-col gap-2 sm:flex-row"
              >
                <Input
                  value={codeInput}
                  onChange={(e) => setCodeInput(e.target.value.toUpperCase())}
                  placeholder="Enter Friend Code (e.g. AC-1A2B3C)"
                  className="font-mono uppercase sm:max-w-xs"
                />
                <Button type="submit" disabled={busy || !codeInput.trim()}>
                  <UserPlus className="h-4 w-4" />
                  {busy ? 'Connecting...' : 'Follow Friend'}
                </Button>
              </form>

              {error && <p className="text-xs font-medium text-rose-500">{error}</p>}
              {notice && <p className="text-xs font-medium text-emerald-500">{notice}</p>}

              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3.5">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Share my stats with mutual friends
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Pause anytime without unfollowing your friends. Strangers never see your profile.
                  </p>
                </div>
                <Switch
                  checked={profile.showOnLeaderboard}
                  onCheckedChange={(checked) => void onToggleLeaderboard(checked)}
                  aria-label="Share stats with mutual friends"
                />
              </div>
            </CardContent>
          </Card>

          {/* Pending Follow Requests & Outgoing */}
          {(incomingRequests.length > 0 || outgoingPending.length > 0) && (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {incomingRequests.length > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">
                      Follow Requests ({incomingRequests.length})
                    </CardTitle>
                    <CardDescription>
                      Follow back to mutually share progress
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {incomingRequests.map((req) => (
                      <div
                        key={req.userId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-medium text-foreground">{req.displayName}</p>
                          <p className="font-mono text-[11px] text-muted-foreground">
                            {req.friendCode}
                          </p>
                        </div>
                        <Button
                          size="sm"
                          disabled={busy}
                          onClick={() => void handleFollowSubmit(req.friendCode)}
                        >
                          <UserCheck className="h-3.5 w-3.5" />
                          Follow Back
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}

              {outgoingPending.length > 0 && (
                <Card>
                  <CardHeader className="pb-3">
                    <CardTitle className="text-sm">
                      Waiting to Follow Back ({outgoingPending.length})
                    </CardTitle>
                    <CardDescription>
                      Stats stay hidden until they follow your code back
                    </CardDescription>
                  </CardHeader>
                  <CardContent className="space-y-2">
                    {outgoingPending.map((pend) => (
                      <div
                        key={pend.userId}
                        className="flex items-center justify-between gap-2 rounded-lg border border-border bg-background/60 px-3 py-2 text-xs"
                      >
                        <div className="flex items-center gap-2">
                          <Clock className="h-3.5 w-3.5 text-amber-500" />
                          <div>
                            <p className="font-medium text-foreground">{pend.displayName}</p>
                            <p className="font-mono text-[11px] text-muted-foreground">
                              {pend.friendCode}
                            </p>
                          </div>
                        </div>
                        <Button
                          size="sm"
                          variant="ghost"
                          disabled={busy}
                          onClick={() => void onUnfollow(pend.userId)}
                        >
                          Cancel
                        </Button>
                      </div>
                    ))}
                  </CardContent>
                </Card>
              )}
            </div>
          )}

          {/* Mutual Friends Leaderboard */}
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Trophy className="h-4 w-4 text-amber-500" />
                Mutual Friends Leaderboard
              </CardTitle>
              <CardDescription>
                {mutualConnections.length === 0
                  ? 'No mutual connections yet — follow a friend above and have them follow you back.'
                  : `${mutualConnections.length} mutual friend${mutualConnections.length === 1 ? '' : 's'} connected`}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {leaderboard.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="No mutual friends to show yet"
                  description="Share your Friend Code or invite link. Once both of you follow each other, you’ll appear here."
                />
              ) : (
                <div className="divide-y divide-border/60 rounded-lg border border-border">
                  {leaderboard.map((entry, idx) => {
                    const isMe = entry.id === userId;
                    return (
                      <div
                        key={entry.id}
                        className={`flex items-center justify-between gap-3 px-4 py-3 text-xs transition-colors ${
                          isMe ? 'bg-primary/5' : 'hover:bg-accent/20'
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-6 text-center font-mono font-semibold text-muted-foreground">
                            {idx === 0
                              ? '🥇'
                              : idx === 1
                                ? '🥈'
                                : idx === 2
                                  ? '🥉'
                                  : `#${idx + 1}`}
                          </span>
                          <div>
                            <div className="flex items-center gap-2">
                              <span className="text-sm font-medium text-foreground">
                                {entry.displayName}
                              </span>
                              {isMe && <Badge variant="success">You</Badge>}
                            </div>
                            <p className="text-xs text-muted-foreground">
                              {entry.solvedCount} solved • {entry.masteredCount} mastered
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 font-mono font-semibold tabular-nums">
                          <span className="flex items-center gap-1 text-amber-500">
                            <Flame className="h-3.5 w-3.5" />
                            {entry.currentStreak}d
                          </span>
                          <span className="flex items-center gap-1 text-sky-500">
                            <Zap className="h-3.5 w-3.5" />
                            {entry.xp} XP
                          </span>
                          {!isMe && (
                            <Button
                              size="sm"
                              variant="ghost"
                              className="h-7 w-7 p-0 text-muted-foreground hover:text-rose-500"
                              onClick={() => void onUnfollow(entry.id)}
                              title="Unfollow friend"
                              aria-label={`Unfollow ${entry.displayName}`}
                            >
                              <UserMinus className="h-3.5 w-3.5" />
                            </Button>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
}
