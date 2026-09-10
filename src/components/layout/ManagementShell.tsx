/**
 * Shared management shell — the chrome behind both `AdminLayout` and
 * `ManagerLayout`.
 *
 * Admins and managers use the same rail engine, header (breadcrumbs +
 * notifications + theme + user menu), mobile drawer and footer. The only
 * differences are the nav data, the brand `alt` and the footer caption,
 * so those are props. Engineers keep their own slim `UserLayout`.
 *
 * The inner `SidebarNav` owns role filtering, feature-flag gating,
 * collapsible-group expand state (persisted to localStorage) and the
 * most-specific-leaf active-route algorithm — all pure functions of the
 * `navItems` passed in, so sharing them is behaviour-preserving.
 */
import { ReactNode, useState, useEffect, useMemo } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  LogOut,
  Menu,
  X,
  ChevronRight,
  User as UserIcon,
  type LucideIcon,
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
  SidebarGroup,
  SidebarItem,
  SidebarSectionLabel,
} from '@/components/layout/sidebar/SidebarPrimitives';
import { NotificationBell } from '@/components/common/NotificationBell';
import { OverdueTasksBell } from '@/components/common/OverdueTasksBell';
import { ThemeSwitcher } from '@/components/common/ThemeSwitcher';
import { PayrollPeriodSummaryPanel } from '@/components/work-rules/PayrollPeriodSummary';
import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { usePageTitle } from '@/hooks/usePageTitle';
import { useBreadcrumbs } from '@/contexts/BreadcrumbContext';
import { useFeatureFlags } from '@/hooks/useFeatureFlags';
import { usePendingLeaveReviewCount } from '@/hooks/useLeave';
import { LEAVE_ENABLED } from '@/config/comingSoon';
import { useTheme } from '@/contexts/ThemeContext';
import { cn } from '@/lib/utils';
import type { FeatureKey } from '@/types/featureFlags';
import type { AccessPermissionKey } from '@/types/access';

/* ------------------------------------------------------------------ */
/* Nav data model (shared by AdminLayout + ManagerLayout)              */
/* ------------------------------------------------------------------ */

// `roles` restricts an entry to specific roles. Omit it for entries every
// admin/manager should see. Engineers never reach this shell.
export type NavRole = 'admin' | 'manager';

// Section a nav entry belongs to — purely presentational, adds scannable
// headers without changing order, routes, roles or flags. Empty sections
// are dropped, so a layout that has no items in a section simply doesn't
// render its header (e.g. admin has no `workspace` items, managers have
// no `system` items).
export type NavSection =
  | 'overview'
  | 'people'
  | 'projects'
  | 'finance'
  | 'operations'
  | 'system'
  | 'workspace';

const NAV_SECTIONS: { id: NavSection; label: string }[] = [
  { id: 'overview', label: 'Overview' },
  { id: 'people', label: 'People' },
  { id: 'projects', label: 'Projects' },
  { id: 'finance', label: 'Finance' },
  { id: 'operations', label: 'Operations' },
  { id: 'system', label: 'System' },
  { id: 'workspace', label: 'My Workspace' },
];

/**
 * Names a live count a nav entry can display. One member today; the union
 * exists so adding e.g. pending timesheets is a one-line change here plus a
 * case in `badgeCounts`.
 */
export type NavBadgeSource = 'leave-pending';

export type MainNavLeaf = {
  kind: 'leaf';
  icon: LucideIcon;
  label: string;
  path: string;
  section: NavSection;
  flags?: FeatureKey[];
  roles?: NavRole[];
  permission?: AccessPermissionKey;
  /** Visible only to the primary admin (Settings → Access). */
  primaryOnly?: boolean;
  /** Render greyed-out with a "Soon" badge, bypassing flag gating. */
  soon?: boolean;
  /**
   * Surface a live red count on this item. The nav arrays are module-level
   * consts and so can't hold live values — this names a *source*, which
   * `SidebarNav` resolves from a hook. Keyed off this rather than the path
   * because admin and manager use different paths for the same screen.
   */
  badgeSource?: NavBadgeSource;
};

export type MainNavGroup = {
  kind: 'group';
  icon: LucideIcon;
  label: string;
  section: NavSection;
  /** Stable identifier used as the localStorage key for expand state. */
  key: string;
  flags?: FeatureKey[];
  roles?: NavRole[];
  permission?: AccessPermissionKey;
  primaryOnly?: boolean;
  children: MainNavLeaf[];
  /**
   * Render the group as a single greyed-out header with a "Soon" badge
   * (children are not rendered), bypassing flag gating.
   */
  soon?: boolean;
  /** Show a red dot on the closed header when this source has a count. */
  badgeSource?: NavBadgeSource;
};

export type MainNavEntry = MainNavLeaf | MainNavGroup;

/**
 * Flatten the nav tree into a leaf list. Used for the "more specific
 * sibling" check when computing active state — a leaf nested inside a
 * group still needs to win against a shorter-path top-level leaf.
 */
function collectLeaves(entries: MainNavEntry[]): MainNavLeaf[] {
  return entries.flatMap(entry =>
    entry.kind === 'leaf' ? [entry] : entry.children,
  );
}

/** Persisted expand state for collapsible groups. Survives reloads. */
const GROUP_EXPANDED_STORAGE_KEY = 'regd:nav:groupsExpanded';

function readPersistedGroupState(): Record<string, boolean> {
  if (typeof window === 'undefined') return {};
  try {
    const raw = window.localStorage.getItem(GROUP_EXPANDED_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as Record<string, boolean>) : {};
  } catch {
    return {};
  }
}

/* ------------------------------------------------------------------ */
/* Sidebar rail                                                        */
/* ------------------------------------------------------------------ */

function SidebarNav({
  navItems,
  brandAlt,
  collapsed,
  onNavigate,
}: {
  navItems: MainNavEntry[];
  brandAlt: string;
  collapsed?: boolean;
  onNavigate?: () => void;
}) {
  const location = useLocation();
  const navigate = useNavigate();
  const { signOut, user } = useAuth();
  const { resolvedMode } = useTheme();

  const currentRole: NavRole | null =
    user?.role === 'admin' || user?.role === 'manager' ? user.role : null;

  // Filter nav by the current user's role. Entries with no `roles` field
  // are visible to everyone in this shell. Group children are filtered
  // too — a group disappears when no children remain.
  const visibleNav = useMemo<MainNavEntry[]>(() => {
    if (!currentRole) return [];
    const allows = (entry: { roles?: NavRole[] }) =>
      !entry.roles || entry.roles.includes(currentRole);

    return navItems.flatMap<MainNavEntry>(entry => {
      if (!allows(entry)) return [];
      if (entry.kind === 'leaf') return [entry];
      const children = entry.children.filter(allows);
      if (children.length === 0) return [];
      return [{ ...entry, children }];
    });
  }, [navItems, currentRole]);

  // Group expand state. Lazy-initialised from localStorage so the sidebar
  // opens with whatever the user last left it as. Auto-expand is layered
  // on top in the effect below — if the current route is inside a
  // collapsed group, we open it for them.
  const [groupOpen, setGroupOpen] = useState<Record<string, boolean>>(readPersistedGroupState);

  const allLeaves = useMemo(() => collectLeaves(visibleNav), [visibleNav]);

  // Resolve feature-flag visibility synchronously off the cached flag map
  // (fail-closed: an unknown / still-loading flag reads as disabled).
  const flagsQuery = useFeatureFlags();
  const enabledFlags = useMemo(
    () =>
      new Set(
        (flagsQuery.data ?? []).filter(flag => flag.is_enabled).map(flag => flag.key),
      ),
    [flagsQuery.data],
  );

  // Live counts behind `badgeSource`. Gated three ways so a disabled module
  // never polls: the module flag must be on, the build-time kill switch must
  // not have greyed Leave out, and only reviewers (admin / manager) have a
  // pending-review queue at all. The server still scopes the number itself.
  const leaveBadgeEnabled =
    !!currentRole && LEAVE_ENABLED && enabledFlags.has('leave');
  const { data: pendingLeave } = usePendingLeaveReviewCount(leaveBadgeEnabled);
  const badgeCounts: Record<NavBadgeSource, number> = {
    'leave-pending': leaveBadgeEnabled ? (pendingLeave?.meta.total ?? 0) : 0,
  };
  const countFor = (source?: NavBadgeSource) => (source ? badgeCounts[source] : 0);

  const resolvedNav = useMemo<MainNavEntry[]>(() => {
    const flagsOk = (flags?: FeatureKey[]) =>
      !flags || flags.length === 0 || flags.every(flag => enabledFlags.has(flag));
    const permissionOk = (key?: AccessPermissionKey) =>
      !key || !!user?.is_primary || (user?.permissions?.includes(key) ?? false);
    const primaryOk = (primaryOnly?: boolean) => !primaryOnly || !!user?.is_primary;

    return visibleNav.flatMap<MainNavEntry>(entry => {
      // "Coming soon" entries render disabled regardless of the backend
      // module flag — keep them as-is (children are ignored at render).
      if (entry.soon) return [entry];
      if (entry.kind === 'leaf') {
        return flagsOk(entry.flags) && permissionOk(entry.permission) && primaryOk(entry.primaryOnly)
          ? [entry]
          : [];
      }
      // A group's own flags AND each child's flags must all be on.
      if (!flagsOk(entry.flags) || !permissionOk(entry.permission) || !primaryOk(entry.primaryOnly)) {
        return [];
      }
      const children = entry.children.filter(child =>
        flagsOk([...(entry.flags ?? []), ...(child.flags ?? [])]) &&
        permissionOk(child.permission) &&
        primaryOk(child.primaryOnly),
      );
      return children.length ? [{ ...entry, children }] : [];
    });
  }, [visibleNav, enabledFlags, user?.is_primary, user?.permissions]);

  // Bucket the resolved entries into their sections, preserving order, and
  // drop any section that ends up empty (so we never render a lone header).
  const sectionsToRender = useMemo(
    () =>
      NAV_SECTIONS.map(section => ({
        ...section,
        entries: resolvedNav.filter(entry => entry.section === section.id),
      })).filter(section => section.entries.length > 0),
    [resolvedNav],
  );

  // If the current path lives inside a group, force that group open. We
  // don't override an explicit collapse the user did *after* landing on
  // the page — we only flip false→true when navigation lands inside.
  useEffect(() => {
    const activeGroup = visibleNav.find(
      entry =>
        entry.kind === 'group' &&
        entry.children.some(
          child =>
            location.pathname === child.path ||
            location.pathname.startsWith(child.path + '/'),
        ),
    );

    if (activeGroup && activeGroup.kind === 'group' && !groupOpen[activeGroup.key]) {
      setGroupOpen(prev => ({ ...prev, [activeGroup.key]: true }));
    }
  }, [location.pathname, groupOpen, visibleNav]);

  // Persist whenever expansion state changes.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    try {
      window.localStorage.setItem(GROUP_EXPANDED_STORAGE_KEY, JSON.stringify(groupOpen));
    } catch {
      // localStorage unavailable / quota — silently ignore; the in-memory
      // state still works for the current session.
    }
  }, [groupOpen]);

  const handleNavigate = (path: string) => {
    navigate(path);
    onNavigate?.();
  };

  const toggleGroup = (key: string) => {
    setGroupOpen(prev => ({ ...prev, [key]: !prev[key] }));
  };

  const handleSignOut = async () => {
    await signOut();
    navigate('/');
  };

  /**
   * Active-state check shared by leaves and group children. A leaf is
   * active when its path matches the current location AND no other leaf in
   * the whole tree has a longer matching path. Stops eg.
   * `/admin/timesheets/summary` from highlighting both `Timesheets` and
   * `Monthly Summary`.
   */
  const isLeafActive = (leaf: MainNavLeaf): boolean => {
    const isExact = location.pathname === leaf.path;
    // `/admin` (admin dashboard) and `/manager` (manager profile) are broad
    // roots — match them exact-only so they don't light up for every child.
    const exactOnly = leaf.path === '/admin' || leaf.path === '/manager';
    const isDescendant = !exactOnly && location.pathname.startsWith(leaf.path + '/');
    if (!isExact && !isDescendant) return false;

    const moreSpecificSibling = allLeaves.some(
      other =>
        other.path !== leaf.path &&
        other.path.length > leaf.path.length &&
        (location.pathname === other.path ||
          location.pathname.startsWith(other.path + '/')),
    );

    return !moreSpecificSibling;
  };

  const renderLeaf = (leaf: MainNavLeaf, groupLabel?: string) =>
    leaf.soon ? (
      <SidebarItem
        key={leaf.path}
        icon={leaf.icon}
        label={leaf.label}
        collapsed={collapsed}
        indent={!!groupLabel}
        groupLabel={groupLabel}
        disabled
        badge="Soon"
      />
    ) : (
      <SidebarItem
        key={leaf.path}
        icon={leaf.icon}
        label={leaf.label}
        active={isLeafActive(leaf)}
        collapsed={collapsed}
        indent={!!groupLabel}
        groupLabel={groupLabel}
        count={countFor(leaf.badgeSource)}
        countLabel="awaiting review"
        onClick={() => handleNavigate(leaf.path)}
      />
    );

  const renderGroup = (group: MainNavGroup) => {
    // A "coming soon" group collapses to a single disabled header with a
    // Soon badge — there's nothing to expand into yet.
    if (group.soon) {
      return (
        <SidebarItem
          key={`group:${group.key}`}
          icon={group.icon}
          label={group.label}
          collapsed={collapsed}
          disabled
          badge="Soon"
        />
      );
    }

    return (
      <SidebarGroup
        key={`group:${group.key}`}
        icon={group.icon}
        label={group.label}
        collapsed={collapsed}
        open={!!groupOpen[group.key]}
        hasActiveChild={group.children.some(child => isLeafActive(child))}
        hasAlert={countFor(group.badgeSource) > 0}
        alertLabel={`${countFor(group.badgeSource)} awaiting review`}
        onToggle={() => toggleGroup(group.key)}
      >
        {group.children.map(child => renderLeaf(child, group.label))}
      </SidebarGroup>
    );
  };

  return (
    <div className="flex h-full flex-col border-r border-border bg-card">
      <SidebarBrand collapsed={collapsed} resolvedMode={resolvedMode} alt={brandAlt} />

      {/* Nav — brand pinned above, footer below; this region scrolls. */}
      <nav className={cn('flex-1 overflow-y-auto py-3 scrollbar-thin', collapsed ? 'px-2' : 'px-3')}>
        {sectionsToRender.map((section, index) => (
          <div key={section.id}>
            <SidebarSectionLabel label={section.label} collapsed={collapsed} first={index === 0} />
            <div className="space-y-1">
              {section.entries.map(entry =>
                entry.kind === 'leaf' ? renderLeaf(entry) : renderGroup(entry),
              )}
            </div>
          </div>
        ))}
      </nav>

      <SidebarFooter
        user={user}
        collapsed={collapsed}
        onSignOut={handleSignOut}
        fallbackName="User"
      />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Shell (header + sidebar + content)                                  */
/* ------------------------------------------------------------------ */

interface ManagementShellProps {
  navItems: MainNavEntry[];
  /** Brand image alt text — e.g. "Rigid ERP Admin" / "Rigid ERP Manager". */
  brandAlt: string;
  /** Footer caption — "{year} {footerText}. All rights reserved." */
  footerText: string;
  title?: string;
  description?: string;
  children: ReactNode;
}

export function ManagementShell({
  navItems,
  brandAlt,
  footerText,
  title,
  description,
  children,
}: ManagementShellProps) {
  usePageTitle(title);

  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const navigate = useNavigate();
  const { user, signOut } = useAuth();
  const { profilePath } = useAreaPath();

  // Shared, UUID-free breadcrumb trail (see BreadcrumbContext). Detail
  // pages contribute the human labels for their id segments.
  const breadcrumbs = useBreadcrumbs();

  const handleHeaderSignOut = async () => {
    await signOut();
    navigate('/');
  };

  // Short initials for the avatar fallback — "Rigid Admin" → "RA".
  const initials = (user?.name || user?.email || '?')
    .split(/\s+/)
    .map(part => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();

  return (
    <div className="min-h-screen bg-muted/30 flex">
      {/* Desktop Sidebar */}
      <aside
        className={cn(
          "hidden lg:flex flex-col fixed h-full z-40 transition-all duration-300 motion-reduce:transition-none",
          sidebarCollapsed ? "w-16" : "w-64"
        )}
      >
        <SidebarNav navItems={navItems} brandAlt={brandAlt} collapsed={sidebarCollapsed} />
        <SidebarCollapseToggle
          collapsed={sidebarCollapsed}
          onClick={() => setSidebarCollapsed(!sidebarCollapsed)}
        />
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
          "lg:hidden fixed inset-y-0 left-0 w-64 z-50 transform transition-transform duration-300 motion-reduce:transition-none",
          mobileMenuOpen ? "translate-x-0" : "-translate-x-full"
        )}
      >
        <SidebarNav navItems={navItems} brandAlt={brandAlt} onNavigate={() => setMobileMenuOpen(false)} />
        <button
          onClick={() => setMobileMenuOpen(false)}
          className="absolute top-4 right-4 p-2 hover:bg-muted rounded-lg"
        >
          <X className="h-5 w-5 text-muted-foreground" />
        </button>
      </aside>

      {/* Main Content */}
      <div className={cn(
        "flex-1 flex flex-col min-h-screen transition-all duration-300 motion-reduce:transition-none w-full overflow-x-hidden",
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
                  <div key={crumb.key} className="flex items-center gap-1">
                    {index > 0 && <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                    {crumb.loading ? (
                      <Skeleton className="h-4 w-24" />
                    ) : crumb.isLast ? (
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
                <div className="sm:hidden">
                  <h1 className="text-lg font-display font-semibold text-foreground">
                    {title}
                  </h1>
                  {description && (
                    <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>
                  )}
                </div>
              )}
            </div>

            {/* Header Actions — theme toggle + notifications + user menu */}
            <div className="flex items-center gap-2">
              <PayrollPeriodSummaryPanel />
              <ThemeSwitcher />
              <OverdueTasksBell />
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
                  <DropdownMenuItem onClick={() => navigate(profilePath)}>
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
                {description && (
                  <p className="mt-1 text-sm text-muted-foreground">{description}</p>
                )}
              </div>
            )}
            {children}
          </div>
        </main>

        {/* Footer */}
        <footer className="border-t border-border py-4 px-6">
          <p className="text-xs text-muted-foreground text-center">
            © {new Date().getFullYear()} {footerText}. All rights reserved.
          </p>
        </footer>
      </div>
    </div>
  );
}
