/**
 * Engineer-facing shell (`user` role).
 *
 * Mirrors `AdminLayout`'s structure — fixed desktop sidebar, mobile
 * drawer, sticky header with a user menu — but carries a much smaller
 * nav: just the engineer's own self-service pages (profile, timesheets,
 * etc.). Admins and managers see the admin sidebar via `AdminLayout`;
 * engineers land here.
 *
 * Items that belong to not-yet-shipped phases (attendance, leave,
 * payslips) are intentionally omitted rather than stubbed — they'll be
 * added to `userNavItems` below when their phase ships.
 */
import { ReactNode, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  ChevronRight,
  Clock,
  LogOut,
  Menu,
  User as UserIcon,
  X,
} from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Feature } from '@/components/common/Feature';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { useAuth } from '@/contexts/AuthContext';
import { useTheme } from '@/contexts/ThemeContext';
import { usePageTitle } from '@/hooks/usePageTitle';
import { cn } from '@/lib/utils';
import type { FeatureKey } from '@/types/featureFlags';

interface UserLayoutProps {
  children: ReactNode;
  title?: string;
}

type UserNavItem = {
  icon: typeof UserIcon;
  label: string;
  path: string;
  /** When set, the entry is hidden while the module flag is off. */
  flag?: FeatureKey;
};

// Engineer sidebar — strictly self-service pages. Add new entries here
// as each phase ships (attendance → Phase 3, leave → Phase 4, payslips
// → Phase 5).
const userNavItems: UserNavItem[] = [
  { icon: UserIcon, label: 'My profile', path: '/me' },
  { icon: Clock, label: 'My timesheets', path: '/timesheets', flag: 'time_tracking' },
];

function SidebarNav({
  collapsed,
  onNavigate,
}: {
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut } = useAuth();
  const { resolvedMode } = useTheme();

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  return (
    <div className="flex h-full flex-col border-r border-border bg-card">
      {/* Logo */}
      <div
        className={cn(
          'flex items-center border-b border-border',
          collapsed ? 'h-16 justify-center px-2' : 'h-16 px-4',
        )}
      >
        {collapsed ? (
          <img
            src={resolvedMode === 'dark'
              ? '/assets/brand/logos/logo-icon-white-on-teal.png'
              : '/assets/brand/logos/logo-icon-teal-on-white.png'}
            alt="RegD ERP"
            className="h-8 w-8 object-contain"
          />
        ) : (
          <img
            src={resolvedMode === 'dark'
              ? '/assets/brand/logos/logo-full-dark-bg.png'
              : '/assets/brand/logos/logo-full-horizontal.png'}
            alt="RegD ERP"
            className="h-9 object-contain"
          />
        )}
      </div>

      {/* Nav */}
      <ScrollArea className="flex-1 py-4">
        <nav className={cn('space-y-1', collapsed ? 'px-2' : 'px-3')}>
          {userNavItems.map((item) => {
            // Active on exact match or on descendant paths — e.g.
            // `/timesheets/123/edit` should still light up "My timesheets".
            const isExact = location.pathname === item.path;
            const isDescendant = location.pathname.startsWith(item.path + '/');
            const isActive = isExact || isDescendant;

            const button = (
              <button
                key={item.path}
                onClick={() => handleNavigate(item.path)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'flex w-full items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200',
                  collapsed ? 'justify-center p-3' : 'px-3 py-2.5',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <item.icon className="h-5 w-5 flex-shrink-0" />
                {!collapsed && item.label}
              </button>
            );

            if (item.flag) {
              return (
                <Feature key={item.path} flag={item.flag}>
                  {button}
                </Feature>
              );
            }
            return button;
          })}
        </nav>
      </ScrollArea>

      {/* Sign out */}
      <div className={cn('border-t border-border', collapsed ? 'p-2' : 'p-4')}>
        <Button
          variant="ghost"
          className={cn(
            'w-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive',
            collapsed ? 'justify-center p-3' : 'justify-start gap-3',
          )}
          onClick={handleSignOut}
          title={collapsed ? 'Sign out' : undefined}
        >
          <LogOut className="h-5 w-5" />
          {!collapsed && 'Sign out'}
        </Button>
      </div>
    </div>
  );
}

export function UserLayout({ children, title }: UserLayoutProps) {
  usePageTitle(title);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const handleHeaderSignOut = async () => {
    await signOut();
    navigate('/');
  };

  const initials = (user?.name || user?.email || '?')
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="flex min-h-screen bg-muted/30">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'fixed z-40 hidden h-full flex-col transition-all duration-300 lg:flex',
          sidebarCollapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="absolute -right-3 top-20 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card shadow-sm transition-colors hover:bg-muted"
          aria-label={sidebarCollapsed ? 'Expand sidebar' : 'Collapse sidebar'}
        >
          <ChevronRight
            className={cn(
              'h-3 w-3 text-muted-foreground transition-transform',
              sidebarCollapsed ? '' : 'rotate-180',
            )}
          />
        </button>
      </aside>

      {/* Mobile overlay */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-40 bg-background/80 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 transform transition-transform duration-300 lg:hidden',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <SidebarNav onNavigate={() => setMobileMenuOpen(false)} />
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="absolute right-4 top-4 rounded-lg p-2 hover:bg-muted"
          aria-label="Close menu"
        >
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </aside>

      {/* Main */}
      <div
        className={cn(
          'flex min-h-screen w-full flex-1 flex-col overflow-x-hidden transition-all duration-300',
          sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64',
        )}
      >
        {/* Header */}
        <header className="sticky top-0 z-30 w-full border-b border-border bg-background/95 backdrop-blur-sm">
          <div className="flex h-16 w-full max-w-full items-center justify-between px-4 lg:px-6">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
                aria-label="Open menu"
              >
                <Menu className="h-5 w-5" />
              </Button>

              {title && (
                <h1 className="font-display text-lg font-semibold text-foreground sm:text-xl">
                  {title}
                </h1>
              )}
            </div>

            <div className="flex items-center gap-2">
              <ThemeSwitcher />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <button
                    type="button"
                    className="flex items-center gap-2 rounded-full p-1 pr-2 transition-colors hover:bg-muted"
                    aria-label="Open user menu"
                  >
                    <Avatar className="h-8 w-8">
                      <AvatarImage src={user?.avatar_url ?? undefined} alt={user?.name ?? ''} />
                      <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
                        {initials}
                      </AvatarFallback>
                    </Avatar>
                    <div className="hidden text-left leading-tight sm:block">
                      <div className="text-xs font-medium text-foreground">
                        {user?.name ?? 'User'}
                      </div>
                      <div className="text-[10px] capitalize text-muted-foreground">
                        {user?.role ?? ''}
                      </div>
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="flex flex-col space-y-0.5">
                    <span className="text-sm font-medium leading-none">
                      {user?.name ?? 'User'}
                    </span>
                    <span className="text-xs font-normal leading-none text-muted-foreground">
                      {user?.email ?? ''}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate('/me')}>
                    <UserIcon className="mr-2 h-4 w-4" />
                    My profile
                  </DropdownMenuItem>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={handleHeaderSignOut}
                    className="text-destructive focus:text-destructive"
                  >
                    <LogOut className="mr-2 h-4 w-4" />
                    Sign out
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
          </div>
        </header>

        {/* Page content */}
        <main className="w-full flex-1 overflow-x-hidden p-4 lg:p-6">
          <div className="mx-auto w-full max-w-7xl">{children}</div>
        </main>

        <footer className="border-t border-border px-6 py-4">
          <p className="text-center text-xs text-muted-foreground">
            © {new Date().getFullYear()} RegD ERP. All rights reserved.
          </p>
        </footer>
      </div>
    </div>
  );
}
