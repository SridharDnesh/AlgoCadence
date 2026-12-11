import type { ReactNode } from 'react';
import {
  CalendarClock,
  Cloud,
  CloudOff,
  Compass,
  Flame,
  Moon,
  Sparkles,
  Sun,
  Target,
  Trophy,
  User as UserIcon,
  Zap,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/types/domain';

export type AppTab = 'learn' | 'review' | 'friends' | 'profile';

interface DuolingoShellProps {
  activeTab: AppTab;
  onSelectTab: (tab: AppTab) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  streak: number;
  activeToday: boolean;
  xp: number;
  masteredCount: number;
  todayCount: number;
  dailyGoal: number;
  dueReviewCount: number;
  isCloudMode: boolean;
  children: ReactNode;
}

export function DuolingoShell({
  activeTab,
  onSelectTab,
  theme,
  onToggleTheme,
  streak,
  activeToday,
  xp,
  masteredCount,
  todayCount,
  dailyGoal,
  dueReviewCount,
  isCloudMode,
  children,
}: DuolingoShellProps) {
  const navItems: Array<{
    id: AppTab;
    label: string;
    icon: typeof Compass;
    badge?: number;
  }> = [
    { id: 'learn', label: 'Learn', icon: Compass },
    {
      id: 'review',
      label: 'Review',
      icon: CalendarClock,
      badge: dueReviewCount > 0 ? dueReviewCount : undefined,
    },
    { id: 'friends', label: 'Friends', icon: Trophy },
    { id: 'profile', label: 'Profile', icon: UserIcon },
  ];

  const goalMet = todayCount >= dailyGoal;

  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Gamified Status Header */}
      <header className="sticky top-0 z-30 border-b border-border bg-background/90 backdrop-blur">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <div className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500 font-mono text-sm font-bold text-white shadow-[0_3px_0_0_#047857]">
              {'{}'}
            </div>
            <div className="hidden sm:block">
              <span className="text-sm font-bold tracking-tight">AlgoCadence</span>
            </div>
            <button
              type="button"
              onClick={() => onSelectTab('profile')}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium transition-colors',
                isCloudMode
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                  : 'border-border bg-muted/60 text-muted-foreground hover:text-foreground',
              )}
              title={isCloudMode ? 'Synced to cloud' : 'Local mode — sign in to sync'}
            >
              {isCloudMode ? (
                <>
                  <Cloud className="h-3 w-3" />
                  <span className="hidden xs:inline">Synced</span>
                </>
              ) : (
                <>
                  <CloudOff className="h-3 w-3" />
                  <span>Sign in</span>
                </>
              )}
            </button>
          </div>

          {/* Streak, Daily Goal, XP, Mastered */}
          <div className="flex items-center gap-3 text-xs font-bold tabular-nums sm:gap-4">
            <div
              className={cn(
                'flex items-center gap-1 rounded-full px-2 py-1',
                activeToday
                  ? 'bg-amber-500/15 text-amber-500'
                  : 'text-muted-foreground',
              )}
              title="Practice streak"
            >
              <Flame
                className={cn(
                  'h-4 w-4',
                  activeToday ? 'fill-amber-500 text-amber-500' : '',
                )}
              />
              <span>{streak}</span>
            </div>

            <div
              className={cn(
                'flex items-center gap-1 rounded-full px-2 py-1',
                goalMet
                  ? 'bg-emerald-500/15 text-emerald-500'
                  : 'text-muted-foreground',
              )}
              title="Today's daily goal"
            >
              <Target className="h-4 w-4" />
              <span>
                {todayCount}/{dailyGoal}
              </span>
            </div>

            <div
              className="flex items-center gap-1 text-sky-500"
              title="Total XP"
            >
              <Zap className="h-4 w-4 fill-sky-500/30" />
              <span>{xp}</span>
            </div>

            <div
              className="hidden items-center gap-1 text-amber-400 sm:flex"
              title="Mastered problems"
            >
              <Sparkles className="h-4 w-4" />
              <span>{masteredCount}</span>
            </div>

            <button
              type="button"
              onClick={onToggleTheme}
              className="hidden rounded-lg p-1.5 text-muted-foreground hover:bg-accent hover:text-foreground sm:inline-flex"
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>
      </header>

      {/* Desktop + Mobile Container */}
      <div className="mx-auto flex max-w-4xl gap-6 px-4 pb-24 pt-5 md:pb-10">
        {/* Desktop Side Rail */}
        <aside className="hidden w-44 shrink-0 md:block">
          <nav className="sticky top-20 space-y-1.5" aria-label="Primary navigation">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTab(item.id)}
                  className={cn(
                    'flex w-full items-center justify-between rounded-xl border px-3.5 py-2.5 text-sm font-semibold transition-all',
                    active
                      ? 'border-emerald-500/40 bg-emerald-500/15 text-emerald-500 shadow-sm'
                      : 'border-transparent text-muted-foreground hover:bg-accent hover:text-foreground',
                  )}
                >
                  <span className="flex items-center gap-2.5">
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </span>
                  {item.badge !== undefined && (
                    <span className="rounded-full bg-rose-500 px-1.5 py-0.5 text-[10px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main View */}
        <main className="min-w-0 flex-1">{children}</main>
      </div>

      {/* Mobile Fixed Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="mx-auto grid max-w-md grid-cols-4">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onSelectTab(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 py-2.5 text-[11px] font-semibold transition-colors',
                  active ? 'text-emerald-500' : 'text-muted-foreground',
                )}
              >
                <div className="relative">
                  <Icon className="h-5 w-5" />
                  {item.badge !== undefined && (
                    <span className="absolute -right-2 -top-1 rounded-full bg-rose-500 px-1 text-[9px] font-bold text-white">
                      {item.badge}
                    </span>
                  )}
                </div>
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </nav>
    </div>
  );
}
