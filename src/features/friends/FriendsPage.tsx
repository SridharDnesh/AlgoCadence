import { useState } from 'react';
import {
  Check,
  Copy,
  Flame,
  Lock,
  Sparkles,
  Trophy,
  Users,
  Zap,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Progress, Switch } from '@/components/ui/controls';
import { EmptyState } from '@/components/ui/feedback';
import type { CloudProfile, LeaderboardEntry } from '@/db/cloudSync';
import type { Difficulty } from '@/types/domain';

interface FriendsPageProps {
  isCloudMode: boolean;
  userId: string | null;
  profile: CloudProfile | null;
  leaderboard: LeaderboardEntry[];
  totalSolved: number;
  totalMastered: number;
  streaks: { currentStreak: number; longestStreak: number };
  xp: number;
  byDifficulty: Array<{ difficulty: Difficulty; solved: number; total: number }>;
  onToggleLeaderboard: (enabled: boolean) => Promise<void>;
  onGoToProfile: () => void;
}

export function FriendsPage({
  isCloudMode,
  userId,
  profile,
  leaderboard,
  totalSolved,
  totalMastered,
  streaks,
  xp,
  byDifficulty,
  onToggleLeaderboard,
  onGoToProfile,
}: FriendsPageProps) {
  const [copiedLink, setCopiedLink] = useState(false);

  const handleCopyInvite = async () => {
    await navigator.clipboard.writeText(window.location.origin);
    setCopiedLink(true);
    window.setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight">Progress & Friends</h1>
        <p className="mt-1 text-xs text-muted-foreground">
          Track your NeetCode 150 completion and stay consistent with friends & family.
        </p>
      </div>

      {/* Simple Personal Progress Summary */}
      <Card className="rounded-2xl">
        <CardHeader className="pb-2">
          <CardTitle className="text-base">Your Progress</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Solved</p>
              <p className="mt-0.5 font-mono text-xl font-bold">
                {totalSolved}
                <span className="text-xs font-normal text-muted-foreground">/150</span>
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Mastered</p>
              <p className="mt-0.5 flex items-center gap-1 font-mono text-xl font-bold text-amber-400">
                <Sparkles className="h-4 w-4" />
                {totalMastered}
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Best Streak</p>
              <p className="mt-0.5 flex items-center gap-1 font-mono text-xl font-bold text-amber-500">
                <Flame className="h-4 w-4" />
                {streaks.longestStreak}d
              </p>
            </div>
            <div className="rounded-xl border border-border bg-muted/30 p-3">
              <p className="text-[11px] text-muted-foreground">Total XP</p>
              <p className="mt-0.5 flex items-center gap-1 font-mono text-xl font-bold text-sky-500">
                <Zap className="h-4 w-4" />
                {xp}
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {byDifficulty.map((d) => {
              const pct = d.total > 0 ? Math.round((d.solved / d.total) * 100) : 0;
              return (
                <div key={d.difficulty} className="space-y-1 text-xs">
                  <div className="flex justify-between font-medium">
                    <span>{d.difficulty}</span>
                    <span className="font-mono text-muted-foreground">
                      {d.solved}/{d.total} ({pct}%)
                    </span>
                  </div>
                  <Progress
                    value={pct}
                    barClassName={
                      d.difficulty === 'Easy'
                        ? 'bg-emerald-500'
                        : d.difficulty === 'Medium'
                          ? 'bg-amber-500'
                          : 'bg-rose-500'
                    }
                  />
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>

      {/* Friends & Family Circle */}
      <Card className="rounded-2xl">
        <CardHeader className="flex flex-row flex-wrap items-center justify-between gap-3">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <Trophy className="h-4 w-4 text-amber-500" />
              Friends & Family Circle
            </CardTitle>
          </div>
          <Button
            size="sm"
            variant="outline"
            className="rounded-xl"
            onClick={() => void handleCopyInvite()}
          >
            {copiedLink ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-500" /> Copied Link
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" /> Invite Link
              </>
            )}
          </Button>
        </CardHeader>

        <CardContent className="space-y-4">
          {!isCloudMode || !profile ? (
            <EmptyState
              icon={<Lock className="h-5 w-5" />}
              title="Sign in to sync & share with friends"
              description="Create a free account on your Profile tab to sync across mobile & desktop and optionally appear on the Friends & Family leaderboard."
              action={
                <Button size="sm" onClick={onGoToProfile}>
                  Sign In / Create Account
                </Button>
              }
            />
          ) : (
            <>
              <div className="flex items-center justify-between rounded-xl border border-border bg-muted/30 p-3">
                <div>
                  <p className="text-xs font-semibold text-foreground">
                    Show me on Friends & Family Board
                  </p>
                  <p className="text-[11px] text-muted-foreground">
                    Opt-in only. Shares your display name, streak, solved count & XP.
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
                  description="Toggle the switch above to appear first, and share the invite link with friends and family!"
                />
              ) : (
                <div className="divide-y divide-border/60 rounded-xl border border-border">
                  {leaderboard.map((entry, idx) => {
                    const isMe = entry.id === userId;
                    return (
                      <div
                        key={entry.id}
                        className={`flex items-center justify-between gap-3 px-3.5 py-2.5 text-xs ${
                          isMe ? 'bg-emerald-500/10' : ''
                        }`}
                      >
                        <div className="flex items-center gap-3">
                          <span className="w-5 text-center font-mono font-bold text-muted-foreground">
                            {idx === 0 ? '🥇' : idx === 1 ? '🥈' : idx === 2 ? '🥉' : `#${idx + 1}`}
                          </span>
                          <div>
                            <div className="flex items-center gap-1.5">
                              <span className="text-sm font-semibold text-foreground">
                                {entry.displayName}
                              </span>
                              {isMe && <Badge variant="success">You</Badge>}
                            </div>
                            <p className="text-[11px] text-muted-foreground">
                              {entry.solvedCount} solved • {entry.masteredCount} mastered
                            </p>
                          </div>
                        </div>

                        <div className="flex items-center gap-3 font-mono font-bold">
                          <span className="flex items-center gap-1 text-amber-500">
                            <Flame className="h-3.5 w-3.5" />
                            {entry.currentStreak}d
                          </span>
                          <span className="flex items-center gap-1 text-sky-500">
                            <Zap className="h-3.5 w-3.5" />
                            {entry.xp}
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
