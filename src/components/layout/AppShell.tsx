import { useState, type ReactNode } from 'react';
import {
  BookOpen,
  CalendarClock,
  CheckSquare,
  Flame,
  HardDrive,
  LayoutDashboard,
  Map as MapIcon,
  Menu,
  Moon,
  PanelLeftClose,
  PanelLeftOpen,
  Settings as SettingsIcon,
  Sun,
  X,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import type { ThemeMode } from '@/types/domain';

export type NavSection =
  | 'overview'
  | 'roadmaps'
  | 'daily-practice'
  | 'revision-queue'
  | 'problem-journal'
  | 'settings';

interface NavItem {
  id: NavSection;
  label: string;
  icon: typeof LayoutDashboard;
  badgeCount?: number;
  badgeTone?: 'danger' | 'warning' | 'default';
}

interface AppShellProps {
  activeSection: NavSection;
  onNavigate: (section: NavSection) => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  activeRoadmapName: string;
  dueTodayCount: number;
  overdueCount: number;
  currentStreak: number;
  children: ReactNode;
}

export function AppShell({
  activeSection,
  onNavigate,
  theme,
  onToggleTheme,
  activeRoadmapName,
  dueTodayCount,
  overdueCount,
  currentStreak,
  children,
}: AppShellProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);

  const urgentRevisions = overdueCount + dueTodayCount;

  const navItems: NavItem[] = [
    { id: 'overview', label: 'Overview', icon: LayoutDashboard },
    { id: 'roadmaps', label: 'Roadmap', icon: MapIcon },
    { id: 'daily-practice', label: 'Daily Practice', icon: CheckSquare },
    {
      id: 'revision-queue',
      label: 'Revision Queue',
      icon: CalendarClock,
      badgeCount: urgentRevisions > 0 ? urgentRevisions : undefined,
      badgeTone: overdueCount > 0 ? 'danger' : 'warning',
    },
    { id: 'problem-journal', label: 'Problem Journal', icon: BookOpen },
    { id: 'settings', label: 'Settings', icon: SettingsIcon },
  ];

  const renderNavContent = (isMobile = false) => (
    <div className="flex h-full flex-col justify-between">
      <div>
        <div
          className={cn(
            'flex h-14 items-center border-b border-border px-3',
            collapsed && !isMobile ? 'justify-center' : 'justify-between',
          )}
        >
          {(!collapsed || isMobile) && (
            <div className="flex items-center gap-2.5 overflow-hidden">
              <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary/15 text-primary ring-1 ring-primary/30">
                <span className="font-mono text-xs font-bold">{'{}'}</span>
              </div>
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold tracking-tight">
                  AlgoCadence
                </p>
                <p className="truncate text-[11px] text-muted-foreground">
                  {activeRoadmapName}
                </p>
              </div>
            </div>
          )}

          {!isMobile ? (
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
          ) : (
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(false)}
              aria-label="Close navigation"
            >
              <X className="h-4 w-4" />
            </Button>
          )}
        </div>

        <nav className="space-y-1 p-2" aria-label="Main navigation">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => {
                  onNavigate(item.id);
                  setMobileOpen(false);
                }}
                title={collapsed && !isMobile ? item.label : undefined}
                className={cn(
                  'group flex w-full items-center gap-2.5 rounded-md px-2.5 py-2 text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                  active
                    ? 'bg-accent text-accent-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-accent/60 hover:text-foreground',
                  collapsed && !isMobile && 'justify-center px-2',
                )}
              >
                <Icon
                  className={cn(
                    'h-4 w-4 shrink-0',
                    active ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
                  )}
                />
                {(!collapsed || isMobile) && (
                  <>
                    <span className="flex-1 truncate text-left">{item.label}</span>
                    {item.badgeCount !== undefined && (
                      <Badge
                        variant={item.badgeTone === 'danger' ? 'danger' : 'warning'}
                        className="px-1.5 py-0 text-[10px]"
                      >
                        {item.badgeCount}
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
        {(!collapsed || isMobile) && (
          <div className="flex items-center justify-between rounded-md border border-border bg-muted/40 px-2.5 py-2 text-xs">
            <span className="flex items-center gap-1.5 text-muted-foreground">
              <Flame className="h-3.5 w-3.5 text-amber-500" />
              Streak
            </span>
            <span className="font-mono font-semibold tabular-nums text-foreground">
              {currentStreak}d
            </span>
          </div>
        )}

        <div
          className={cn(
            'flex items-center',
            collapsed && !isMobile ? 'justify-center' : 'justify-between gap-2',
          )}
        >
          {(!collapsed || isMobile) && (
            <span
              className="flex items-center gap-1.5 text-[11px] text-muted-foreground"
              title="Data persists locally in this browser's IndexedDB"
            >
              <HardDrive className="h-3 w-3" />
              Local IndexedDB
            </span>
          )}
          <Button
            variant="ghost"
            size="icon"
            className="h-8 w-8 text-muted-foreground"
            onClick={onToggleTheme}
            aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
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
  );

  return (
    <div className="flex min-h-screen bg-background text-foreground">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          'hidden shrink-0 border-r border-border bg-card/50 transition-all duration-200 md:block',
          collapsed ? 'w-16' : 'w-60',
        )}
      >
        <div className="sticky top-0 h-screen">{renderNavContent(false)}</div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex md:hidden">
          <div
            className="fixed inset-0 bg-black/60 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 h-full w-64 border-r border-border bg-card">
            {renderNavContent(true)}
          </aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Mobile Top Bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-border bg-background/90 px-4 backdrop-blur md:hidden">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </Button>
            <span className="text-sm font-semibold tracking-tight">AlgoCadence</span>
          </div>
          <div className="flex items-center gap-2">
            {urgentRevisions > 0 && (
              <Badge
                variant={overdueCount > 0 ? 'danger' : 'warning'}
                className="cursor-pointer"
                onClick={() => onNavigate('revision-queue')}
              >
                {urgentRevisions} due
              </Badge>
            )}
            <Button
              variant="ghost"
              size="icon"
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

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
