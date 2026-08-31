import { ReactNode, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  FolderKanban,
  LogOut,
  Menu,
  X,
  ChevronRight,
  User as UserIcon,
  Building2,
  CalendarOff,
  FileBarChart,
  Timer,
  Wallet,
  Users,
  Receipt,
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
import { Skeleton } from '@/components/ui/skeleton';
import {
  SidebarBrand,
  SidebarCollapseToggle,
  SidebarFooter,
  SidebarItem,
} from '@/components/layout/sidebar/SidebarPrimitives';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { NotificationBell } from '@/components/common/NotificationBell';
import { PayrollPeriodSummaryPanel } from '@/components/work-rules/PayrollPeriodSummary';
import { useAuth } from '@/contexts/AuthContext';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useBreadcrumbs } from '@/contexts/BreadcrumbContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { useTheme } from '@/contexts/ThemeContext';
import { LEAVE_ENABLED } from '@/config/comingSoon';
import { cn } from '@/lib/utils';
import type { FeatureKey } from '@/types/featureFlags';
import type { AccessPermissionKey } from '@/types/access';

interface AccountantLayoutProps {
  children: ReactNode;
  title?: string;
}

type NavLeaf = {
  icon: typeof LayoutDashboard;
  label: string;
  path: string;
  /** Feature flag this entry depends on. Omit for always-visible. */
  flag?: FeatureKey;
  permission?: AccessPermissionKey;
  /** Visible only to admins — hidden for accountant and manager roles. */
  adminOnly?: boolean;
  /** Render greyed-out with a "Soon" badge (env kill switch). */
  soon?: boolean;
};

const navItems: NavLeaf[] = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/accountant' },
  { icon: FolderKanban, label: 'My projects', path: '/accountant/projects' },
  { icon: Users, label: 'Employees', path: '/accountant/employees', flag: 'employees', permission: 'employees.view' },
  { icon: Wallet, label: 'Payroll', path: '/accountant/payroll', flag: 'payroll', permission: 'payroll.view' },
  { icon: Timer, label: 'Work rules', path: '/accountant/settings/work-rules', flag: 'time_tracking' },
  // Same report as /admin/reports/invoicing, under the accountant shell so
  // the sidebar stays populated. Backend-scoped to assigned projects
  // (FEAT-011). Gated by `reports`, not the `invoicing` module flag.
  { icon: Receipt, label: 'Invoicing Reporting', path: '/accountant/reports/invoicing', flag: 'reports', permission: 'invoicing_reporting.view' },
  // Leave isn't an accountant surface, but while the module is in "coming
  // soon" mode (VITE_LEAVE_ENABLED=false) we show a disabled placeholder
  // for cross-role consistency. It disappears once Leave ships.
  ...(LEAVE_ENABLED ? [] : [{ icon: CalendarOff, label: 'Leave', path: '/leave', soon: true } as NavLeaf]),
  { icon: Building2, label: 'Bank accounts', path: '/admin/settings/bank-accounts', flag: 'invoicing', adminOnly: true },
  { icon: FileBarChart, label: 'Invoice branding', path: '/admin/settings/invoice-branding', flag: 'invoicing', adminOnly: true },
  // In-app docs — hidden from the sidebar for now (routes stay live).
  // { icon: BookOpen, label: 'Docs', path: '/docs' },
];

function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
  const location = useLocation();
  const navigate = useNavigate();
  const featureFlagsQuery = useFeatureFlags();
  const flagMap = new Map((featureFlagsQuery.data ?? []).map((f) => [f.key, f.is_enabled]));
  const { signOut, user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const hasPermission = (key?: AccessPermissionKey) =>
    !key || !!user?.is_primary || (user?.permissions?.includes(key) ?? false);
  const visibleItems = navItems.filter(
    (item) =>
      (!item.flag || flagMap.get(item.flag)) &&
      !(item.adminOnly && !isAdmin) &&
      hasPermission(item.permission),
  );
  const { resolvedMode } = useTheme();

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  const isActive = (leaf: NavLeaf): boolean => {
    if (location.pathname === leaf.path) return true;
    if (leaf.path !== '/accountant' && location.pathname.startsWith(leaf.path + '/')) {
      return true;
    }
    return false;
  };

  return (
    <div className="flex h-full flex-col border-r border-border bg-card">
      <SidebarBrand collapsed={collapsed} resolvedMode={resolvedMode} alt="Rigid ERP Accountant" />

      {/* Nav — brand pinned above, footer below; this region scrolls. */}
      <nav className={cn('flex-1 overflow-y-auto py-3 scrollbar-thin', collapsed ? 'px-2' : 'px-3')}>
        <div className="space-y-1">
          {visibleItems.map(leaf =>
            leaf.soon ? (
              <SidebarItem
                key={leaf.path}
                icon={leaf.icon}
                label={leaf.label}
                collapsed={collapsed}
                disabled
                badge="Soon"
              />
            ) : (
              <SidebarItem
                key={leaf.path}
                icon={leaf.icon}
                label={leaf.label}
                active={isActive(leaf)}
                collapsed={collapsed}
                onClick={() => handleNavigate(leaf.path)}
              />
            ),
          )}
        </div>
      </nav>

      <SidebarFooter
        user={user}
        collapsed={collapsed}
        onSignOut={handleSignOut}
        signOutLabel="Sign Out"
        fallbackName="Accountant"
      />
    </div>
  );
}

export function AccountantLayout({ children, title }: AccountantLayoutProps) {
  usePageTitle(title);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  // Shared, UUID-free breadcrumb trail (see BreadcrumbContext). Detail
  // pages contribute the human labels for their id segments.
  const breadcrumbs = useBreadcrumbs();

  const handleHeaderSignOut = async () => {
    await signOut();
    navigate('/auth');
  };

  const initials = (user?.name || user?.email || '?')
    .split(/\s+/)
    .map(part => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-muted/30 flex">
      <aside
        className={cn(
          'hidden lg:flex flex-col fixed h-full z-40 transition-all duration-300 motion-reduce:transition-none',
          sidebarCollapsed ? 'w-16' : 'w-64',
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
        <SidebarCollapseToggle
          collapsed={sidebarCollapsed}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
      </aside>

      {mobileMenuOpen && (
        <div
          className="lg:hidden fixed inset-0 bg-background/80 backdrop-blur-sm z-40"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      <aside
        className={cn(
          'lg:hidden fixed inset-y-0 left-0 w-64 z-50 transform transition-transform duration-300 motion-reduce:transition-none',
          mobileMenuOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <SidebarNav onNavigate={() => setMobileMenuOpen(false)} />
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="absolute top-4 right-4 p-2 hover:bg-muted rounded-lg"
        >
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </aside>

      <div
        className={cn(
          'flex-1 flex flex-col min-h-screen transition-all duration-300 motion-reduce:transition-none w-full overflow-x-hidden',
          sidebarCollapsed ? 'lg:ml-16' : 'lg:ml-64',
        )}
      >
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border w-full">
          <div className="flex items-center justify-between h-16 px-4 lg:px-6 w-full max-w-full">
            <div className="flex items-center gap-4">
              <Button
                variant="ghost"
                size="icon"
                className="lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </Button>

              <nav className="hidden sm:flex items-center gap-1 text-sm">
                {breadcrumbs.map((crumb, index) => (
                  <div key={crumb.key} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    {crumb.loading ? (
                      <Skeleton className="h-4 w-24" />
                    ) : crumb.isLast ? (
                      <span className="font-medium text-foreground">{crumb.label}</span>
                    ) : (
                      <button
                        onClick={() => navigate(crumb.path)}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                      >
                        {crumb.label}
                      </button>
                    )}
                  </div>
                ))}
              </nav>

              {title && (
                <h1 className="sm:hidden text-lg font-display font-semibold text-foreground">
                  {title}
                </h1>
              )}
            </div>

            <div className="flex items-center gap-2">
              <PayrollPeriodSummaryPanel />
              <ThemeSwitcher />
              <NotificationBell />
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
                        {user?.name ?? 'Accountant'}
                      </div>
                      <div className="text-[10px] text-muted-foreground">
                        {user?.email ?? ''}
                      </div>
                    </div>
                  </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                  <DropdownMenuLabel className="flex flex-col space-y-0.5">
                    <span className="text-sm font-medium leading-none">
                      {user?.name ?? 'Accountant'}
                    </span>
                    <span className="text-xs font-normal leading-none text-muted-foreground">
                      {user?.email ?? ''}
                    </span>
                  </DropdownMenuLabel>
                  <DropdownMenuSeparator />
                  <DropdownMenuItem onClick={() => navigate('/accountant/me')}>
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

        <main className="flex-1 p-4 lg:p-6 w-full overflow-x-hidden">
          <div className="max-w-7xl mx-auto w-full">
            {title && (
              <div className="mb-6 hidden sm:block">
                <h1 className="text-2xl font-display font-bold text-foreground">{title}</h1>
              </div>
            )}
            {children}
          </div>
        </main>

        <footer className="border-t border-border py-4 px-6">
          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} Rigid ERP. All rights reserved.
          </p>
        </footer>
      </div>
    </div>
  );
}
