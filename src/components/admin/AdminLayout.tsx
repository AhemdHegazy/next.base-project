import { Fragment, ReactNode, useState, useEffect } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  LogOut,
  Menu,
  X,
  ChevronRight,
  Shield,
  Clock,
  FileBarChart,
  FolderKanban,
  ToggleLeft,
  UserCog,
  Building2,
  Briefcase,
  IdCard,
  BadgeCheck,
  Tag,
  Globe,
  Wrench,
  Timer,
  ListChecks,
  User as UserIcon,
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
import { usePageTitle } from '@/hooks/usePageTitle';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import type { FeatureKey } from '@/types/featureFlags';

interface AdminLayoutProps {
  children: ReactNode;
  title?: string;
}

// Main navigation items.
//
// `flags` is an array with AND semantics: the item is only visible when
// EVERY listed flag is enabled. Leave it out entirely for items that
// should always be visible (Dashboard, Users, Admins, Modules).
//
// Examples:
//   flags: ['employees']                        — hidden if Employees is off
//   flags: ['time_tracking']                    — hidden if Time Tracking is off
//   flags: ['time_tracking', 'reports']         — hidden if EITHER is off
type MainNavItem = {
  icon: typeof LayoutDashboard;
  label: string;
  path: string;
  flags?: FeatureKey[];
};

// Flat sidebar — every admin page is a top-level entry. No dropdowns.
const mainNavItems: MainNavItem[] = [
  { icon: LayoutDashboard, label: 'Dashboard', path: '/admin' },
  { icon: Users, label: 'Users', path: '/admin/users' },

  // Employee Management — flat group
  { icon: UserCog, label: 'Employees', path: '/admin/employees', flags: ['employees'] },
  { icon: Briefcase, label: 'Departments', path: '/admin/departments', flags: ['employees'] },
  { icon: IdCard, label: 'Positions', path: '/admin/positions', flags: ['employees'] },
  { icon: BadgeCheck, label: 'Employment types', path: '/admin/employee-types', flags: ['employees'] },

  // Project Management — flat group
  { icon: FolderKanban, label: 'Projects', path: '/admin/projects', flags: ['projects'] },
  { icon: Building2, label: 'Clients', path: '/admin/clients', flags: ['projects'] },
  { icon: Wrench, label: 'Services', path: '/admin/services', flags: ['projects'] },
  { icon: Tag, label: 'Project sectors', path: '/admin/project-kinds', flags: ['projects'] },
  { icon: Globe, label: 'Countries', path: '/admin/countries', flags: ['projects'] },

  // Time tracking — Monthly Summary and Work rules are both gated by
  // `time_tracking` so turning off the module hides its entire surface.
  // Monthly Summary is additionally gated by `reports` so admins who
  // want to hide the report itself without touching time tracking can.
  { icon: Clock, label: 'Timesheets', path: '/admin/timesheets', flags: ['time_tracking'] },
  { icon: FileBarChart, label: 'Monthly Summary', path: '/admin/timesheets/summary', flags: ['time_tracking', 'reports'] },
  { icon: Timer, label: 'Work rules', path: '/admin/settings/work-rules', flags: ['time_tracking'] },
  { icon: ListChecks, label: 'Non-billable categories', path: '/admin/non-billable-categories', flags: ['time_tracking'] },

  // System-level (always visible, no flag)
  { icon: Shield, label: 'Admins', path: '/admin/admin-users' },
  { icon: ToggleLeft, label: 'Modules', path: '/admin/settings/modules' },
];


function SidebarNav({ collapsed, onNavigate }: { collapsed?: boolean; onNavigate?: () => void }) {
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
    <div className="flex flex-col h-full bg-card border-r border-border">
      {/* Logo */}
      <div className={cn(
        "flex items-center border-b border-border",
        collapsed ? "h-16 justify-center px-2" : "h-16 px-4"
      )}>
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
            alt="RegD ERP Admin"
            className="h-9 object-contain"
          />
        )}
      </div>

      {/* Nav Items */}
      <ScrollArea className="flex-1 py-4">
        <nav className={cn("space-y-1", collapsed ? "px-2" : "px-3")}>
          {/* Main Navigation Items */}
          {mainNavItems.map((item) => {
            // Active when the current path matches this item exactly,
            // OR is a descendant — UNLESS another nav item with a longer
            // path is also a match. This stops `/admin/timesheets/summary`
            // from highlighting both "Timesheets" and "Monthly Summary".
            const isExact = location.pathname === item.path;
            const isDescendant =
              item.path !== '/admin' &&
              location.pathname.startsWith(item.path + '/');
            const moreSpecificSibling = mainNavItems.some(
              other =>
                other !== item &&
                other.path.length > item.path.length &&
                (location.pathname === other.path ||
                  location.pathname.startsWith(other.path + '/')),
            );
            const isActive = (isExact || isDescendant) && !moreSpecificSibling;

            const button = (
              <button
                key={item.path}
                onClick={() => handleNavigate(item.path)}
                title={collapsed ? item.label : undefined}
                className={cn(
                  'w-full flex items-center gap-3 rounded-lg text-sm font-medium transition-all duration-200',
                  collapsed ? 'justify-center p-3' : 'px-3 py-2.5',
                  isActive
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground'
                )}
              >
                <item.icon className="h-5 w-5 flex-shrink-0" />
                {!collapsed && item.label}
              </button>
            );

            // Wrap items with their feature flags — AND semantics, so a
            // multi-flag item (e.g. Monthly Summary under both `time_tracking`
            // and `reports`) is only visible when every listed flag is on.
            // `reduceRight` nests the <Feature> wrappers from the inside out
            // so the innermost child is the button and each flag adds one
            // gate around it. The outer Fragment carries the React key so
            // the .map() below stays stable.
            if (item.flags && item.flags.length > 0) {
              const wrapped = item.flags.reduceRight<ReactNode>(
                (child, flag) => <Feature flag={flag}>{child}</Feature>,
                button,
              );
              return <Fragment key={item.path}>{wrapped}</Fragment>;
            }
            return button;
          })}

        </nav>
      </ScrollArea>

      {/* Sign Out */}
      <div className={cn("border-t border-border", collapsed ? "p-2" : "p-4")}>
        <Button
          variant="ghost"
          className={cn(
            "w-full text-muted-foreground hover:text-destructive hover:bg-destructive/10",
            collapsed ? "justify-center p-3" : "justify-start gap-3"
          )}
          onClick={handleSignOut}
          title={collapsed ? "Sign Out" : undefined}
        >
          <LogOut className="h-5 w-5" />
          {!collapsed && "Sign Out"}
        </Button>
      </div>
    </div>
  );
}

export function AdminLayout({ children, title }: AdminLayoutProps) {
  usePageTitle(title);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const location = useLocation();
  const navigate = useNavigate();
  const { user, signOut } = useAuth();

  const handleHeaderSignOut = async () => {
    await signOut();
    navigate('/');
  };

  // Short initials for the avatar fallback — "RegD Admin" → "RA".
  const initials = (user?.name || user?.email || '?')
    .split(/\s+/)
    .map(part => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

  // Generate breadcrumbs from path
  const pathSegments = location.pathname.split('/').filter(Boolean);
  const breadcrumbs = pathSegments.map((segment, index) => ({
    label: segment.charAt(0).toUpperCase() + segment.slice(1),
    path: '/' + pathSegments.slice(0, index + 1).join('/'),
    isLast: index === pathSegments.length - 1
  }));

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* Desktop Sidebar */}
      <aside 
        className={cn(
          "hidden lg:flex flex-col fixed h-full z-40 transition-all duration-300",
          sidebarCollapsed ? "w-16" : "w-64"
        )}
      >
        <SidebarNav collapsed={sidebarCollapsed} />
        {/* Collapse Toggle */}
        <button
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
          className="absolute -right-3 top-20 w-6 h-6 bg-card border border-border rounded-full flex items-center justify-center shadow-sm hover:bg-muted transition-colors"
        >
          <ChevronRight className={cn(
            "h-3 w-3 text-muted-foreground transition-transform",
            sidebarCollapsed ? "" : "rotate-180"
          )} />
        </button>
      </aside>

      {/* Mobile Sidebar Overlay */}
      {mobileMenuOpen && (
        <div 
          className="lg:hidden fixed inset-0 bg-background/80 backdrop-blur-sm z-40"
          onClick={() => setMobileMenuOpen(false)}
        />
      )}

      {/* Mobile Sidebar */}
      <aside 
        className={cn(
          "lg:hidden fixed inset-y-0 left-0 w-64 z-50 transform transition-transform duration-300",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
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

      {/* Main Content */}
      <div className={cn(
        "flex-1 flex flex-col min-h-screen transition-all duration-300 w-full overflow-x-hidden",
        sidebarCollapsed ? "lg:ml-16" : "lg:ml-64"
      )}>
        {/* Header */}
        <header className="sticky top-0 z-30 bg-background/95 backdrop-blur-sm border-b border-border w-full">
          <div className="flex items-center justify-between h-16 px-4 lg:px-6 w-full max-w-full">
            <div className="flex items-center gap-4">
              {/* Mobile Menu Toggle */}
              <Button 
                variant="ghost" 
                size="icon" 
                className="lg:hidden"
                onClick={() => setMobileMenuOpen(true)}
              >
                <Menu className="h-5 w-5" />
              </Button>
              
              {/* Breadcrumbs */}
              <nav className="hidden sm:flex items-center gap-1 text-sm">
                {breadcrumbs.map((crumb, index) => (
                  <div key={crumb.path} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    {crumb.isLast ? (
                      <span className="font-medium text-foreground">
                        {crumb.label}
                      </span>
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

              {/* Mobile Title */}
              {title && (
                <h1 className="sm:hidden text-lg font-display font-semibold text-foreground">
                  {title}
                </h1>
              )}
            </div>

            {/* Header Actions — theme toggle + user menu */}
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
                      <div className="text-[10px] text-muted-foreground">
                        {user?.email ?? ''}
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
                  <DropdownMenuItem onClick={() => navigate('/admin/me')}>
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

        {/* Page Content */}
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

        {/* Footer */}
        <footer className="border-t border-border py-4 px-6">
          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} RigD ERP Admin. All rights reserved.
          </p>
        </footer>
      </div>
    </div>
  );
}
