import { useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  Lock,
  Trophy,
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
import type { CloudProfile, LeaderboardEntry } from '@/db/cloudSync';

interface FriendsPageProps {
  isCloudMode: boolean;
  userId: string | null;
  profile: CloudProfile | null;
  leaderboard: LeaderboardEntry[];
  onToggleLeaderboard: (enabled: boolean) => Promise<void>;
  onGoToAccount: () => void;
}

export function FriendsPage({
  isCloudMode,
  userId,
  profile,
  leaderboard,
  onToggleLeaderboard,
  onGoToAccount,
}: FriendsPageProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(window.location.origin);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Friends & Family</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Opt in to share your streak, solved count, and XP with friends & family.
          </p>
        </div>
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

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Trophy className="h-4 w-4 text-amber-500" />
            Consistency Leaderboard
          </CardTitle>
          <CardDescription>
            Private by default — only people who opt in appear here
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          {!isCloudMode || !profile ? (
            <EmptyState
              icon={<Lock className="h-5 w-5" />}
              title="Sign in with Google or Email to join"
              description="Create an account on the Account tab to sync across mobile and desktop and share progress with friends & family."
              action={
                <Button size="sm" onClick={onGoToAccount}>
                  Sign In / Create Account
                </Button>
              }
            />
          ) : (
            <>
              <div className="flex items-center justify-between rounded-lg border border-border bg-muted/30 p-3.5">
                <div>
                  <p className="text-sm font-medium text-foreground">
                    Show me on Friends & Family Board
                  </p>
                  <p className="text-xs text-muted-foreground">
                    Shares your display name, streak, solved count, mastered count, and XP.
                  </p>
                </div>
                <Switch
                  checked={profile.showOnLeaderboard}
                  onCheckedChange={(checked) => void onToggleLeaderboard(checked)}
                  aria-label="Appear on leaderboard"
                />
              </div>

              {leaderboard.length === 0 ? (
                <EmptyState
                  icon={<Users className="h-5 w-5" />}
                  title="No one on the board yet"
                  description="Toggle the switch above to appear first, then share the invite link with friends and family."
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

                        <div className="flex items-center gap-4 font-mono font-semibold tabular-nums">
                          <span className="flex items-center gap-1 text-amber-500">
                            <Flame className="h-3.5 w-3.5" />
                            {entry.currentStreak}d
                          </span>
                          <span className="flex items-center gap-1 text-sky-500">
                            <Zap className="h-3.5 w-3.5" />
                            {entry.xp} XP
                          </span>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
