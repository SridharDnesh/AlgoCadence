import { useState, type ReactNode } from 'react';
import {
  CalendarClock,
  Cloud,
  CloudOff,
  Code2,
  Flame,
  History,
  LayoutDashboard,
  Map as MapIcon,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  ScrollText,
  Settings as SettingsIcon,
  Sun,
  Trophy,
  Zap,
} from 'lucide-react';
import { LogoMark } from '@/components/Logo';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { APP_VERSION } from '@/data/changelog';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/types/domain';

export type NavSection =
  | 'overview'
  | 'roadmap'
  | 'codebook'
  | 'review'
  | 'activity'
  | 'friends'
  | 'account';

interface SidebarShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  dueCount: number;
  overdueCount: number;
  currentStreak: number;
  activeToday: boolean;
  xp: number;
  isCloudMode: boolean;
  onOpenChangelog: () => void;
  children: ReactNode;
}

export function SidebarShell({
  activeSection,
  onNavigate,
  theme,
  onToggleTheme,
  dueCount,
  overdueCount,
  currentStreak,
  activeToday,
  xp,
  isCloudMode,
  onOpenChangelog,
  children,
}: SidebarShellProps) {
  const [collapsed, setCollapsed] = useState(false);

  const navItems: Array<{
    id: NavSection;
    label: string;
    icon: typeof LayoutDashboard;
    badge?: number;
    badgeTone?: 'danger' | 'warning';
  }> = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'roadmap', label: 'Roadmap', icon: MapIcon },
    { id: 'codebook', label: 'Codebook', icon: Code2 },
    {
      id: 'review',
      label: 'Review',
      icon: CalendarClock,
      badge: dueCount > 0 ? dueCount : undefined,
      badgeTone: overdueCount > 0 ? 'danger' : 'warning',
    },
    { id: 'activity', label: 'Timeline', icon: History },
    { id: 'friends', label: 'Friends', icon: Trophy },
    { id: 'account', label: 'Account', icon: SettingsIcon },
  ];

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Collapsible Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-border bg-card/50 transition-all duration-200 md:block',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className="sticky top-0 flex h-screen flex-col justify-between">
          <div>
            <div
              className={cn(
                'flex h-14 items-center border-b border-border px-3',
                collapsed ? 'justify-center' : 'justify-between',
              )}
            >
              {!collapsed && (
                <div className="flex items-center gap-2.5 overflow-hidden">
                  <LogoMark
                    size={28}
                    className="transition-transform hover:scale-105"
                  />
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold tracking-tight">
                      AlgoCadence
                    </p>
                    <div className="flex items-center gap-1.5">
                      <span className="truncate text-[11px] text-muted-foreground">
                        NeetCode 150
                      </span>
                      <button
                        type="button"
                        onClick={onOpenChangelog}
                        className="shrink-0 rounded border border-border bg-muted/70 px-1 py-px font-mono text-[10px] font-medium text-muted-foreground transition-colors hover:border-primary/40 hover:text-foreground"
                        title="View release changelog"
                      >
                        v{APP_VERSION}
                      </button>
                    </div>
                  </div>
                </div>
              )}

              <Button
                variant="ghost"
                size="icon"
                className="h-8 w-8 text-muted-foreground"
                onClick={() => setCollapsed((c) => !c)}
                aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
              >
                {collapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </Button>
            </div>

            <nav className="space-y-1 p-2" aria-label="Main navigation">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => onNavigate(item.id)}
                    title={collapsed ? item.label : undefined}
                    className={cn(
                      'group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                      active
                        ? 'bg-accent text-accent-foreground shadow-sm'
                        : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                      collapsed && 'justify-center px-2',
                    )}
                  >
                    <Icon
                      className={cn(
                        'h-4 w-4 shrink-0 transition-transform duration-150 group-hover:scale-105',
                        active
                          ? 'text-primary'
                          : 'text-muted-foreground group-hover:text-foreground',
                      )}
                    />
                    {!collapsed && (
                      <>
                        <span className="flex-1 truncate text-left">{item.label}</span>
                        {item.badge !== undefined && (
                          <Badge
                            variant={item.badgeTone === 'danger' ? 'danger' : 'warning'}
                            className="px-1.5 py-0 text-[10px]"
                          >
                            {item.badge}
                          </Badge>
                        )}
                      </>
                    )}
                  </button>
                );
              })}
            </nav>
          </div>

          <div className="space-y-2 border-t border-border p-3">
            {!collapsed && (
              <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs">
                <span className="flex items-center gap-1.5 text-muted-foreground">
                  <Flame
                    className={cn(
                      'h-3.5 w-3.5 text-amber-500',
                      activeToday && 'animate-streak-glow fill-amber-500/40',
                    )}
                  />
                  Streak
                </span>
                <div className="flex items-center gap-2 font-mono font-semibold tabular-nums">
                  <span>{currentStreak}d</span>
                  <span className="text-sky-500">{xp} XP</span>
                </div>
              </div>
            )}

            <div
              className={cn(
                'flex items-center',
                collapsed ? 'justify-center' : 'justify-between gap-2',
              )}
            >
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => onNavigate('account')}
                  className={cn(
                    'flex items-center gap-1.5 text-[11px] transition-colors',
                    isCloudMode
                      ? 'text-emerald-500'
                      : 'text-muted-foreground hover:text-foreground',
                  )}
                >
                  {isCloudMode ? (
                    <>
                      <Cloud className="h-3 w-3" /> Cloud Synced
                    </>
                  ) : (
                    <>
                      <CloudOff className="h-3 w-3" /> Sign in to sync
                    </>
                  )}
                </button>
              )}

              <div
                className={cn(
                  'flex items-center gap-1',
                  collapsed && 'flex-col',
                )}
              >
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground"
                  onClick={onOpenChangelog}
                  aria-label="View changelog"
                  title={`Changelog (v${APP_VERSION})`}
                >
                  <ScrollText className="h-4 w-4" />
                </Button>
                <Button
                  variant="ghost"
                  size="icon"
                  className="h-8 w-8 text-muted-foreground"
                  onClick={onToggleTheme}
                  aria-label="Toggle theme"
                  title="Toggle theme"
                >
                  {theme === 'dark' ? (
                    <Sun className="h-4 w-4" />
                  ) : (
                    <Moon className="h-4 w-4" />
                  )}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:hidden">
          <div className="flex items-center gap-2">
            <LogoMark size={28} />
            <span className="text-sm font-semibold tracking-tight">AlgoCadence</span>
            <button
              type="button"
              onClick={() => onNavigate('account')}
              className={cn(
                'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-medium',
                isCloudMode
                  ? 'border-emerald-500/30 bg-emerald-500/10 text-emerald-500'
                  : 'border-border bg-muted text-muted-foreground',
              )}
            >
              {isCloudMode ? 'Synced' : 'Sign in'}
            </button>
          </div>

          <div className="flex items-center gap-2.5 text-xs font-semibold tabular-nums">
            <span className="flex items-center gap-1 text-amber-500">
              <Flame
                className={cn(
                  'h-3.5 w-3.5',
                  activeToday && 'animate-streak-glow fill-amber-500/40',
                )}
              />
              {currentStreak}d
            </span>
            <span className="flex items-center gap-1 text-sky-500">
              <Zap className="h-3.5 w-3.5" />
              {xp}
            </span>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8 text-muted-foreground"
              onClick={onOpenChangelog}
              aria-label="View changelog"
              title={`Changelog (v${APP_VERSION})`}
            >
              <ScrollText className="h-4 w-4" />
            </Button>
            <Button
              variant="ghost"
              size="icon"
              className="h-8 w-8"
              onClick={onToggleTheme}
              aria-label="Toggle theme"
            >
              {theme === 'dark' ? (
                <Sun className="h-4 w-4" />
              ) : (
                <Moon className="h-4 w-4" />
              )}
            </Button>
          </div>
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 px-4 pb-24 pt-6 sm:px-6 md:pb-10 lg:px-8">
          <div key={activeSection} className="animate-fade-up">
            {children}
          </div>
        </main>
      </div>

      {/* Mobile Bottom Navigation */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 border-t border-border bg-card/95 backdrop-blur md:hidden"
        aria-label="Mobile navigation"
      >
        <div className="mx-auto grid max-w-lg grid-cols-7">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                className={cn(
                  'relative flex flex-col items-center justify-center gap-0.5 py-2 text-[10px] font-medium transition-colors',
                  active ? 'text-primary' : 'text-muted-foreground',
                )}
              >
                <div className="relative">
                  <Icon className="h-4 w-4" />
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
