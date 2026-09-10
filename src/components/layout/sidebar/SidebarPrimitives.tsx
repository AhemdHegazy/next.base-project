/**
 * Shared, presentational sidebar building blocks.
 *
 * These primitives own the *look* of the navigation rail — item height,
 * active / hover treatment, the collapsed icon-only rail with tooltips,
 * the collapsible group animation, section headers, the brand header and
 * the user footer. They are intentionally dumb: every layout
 * (`AdminLayout`, `AccountantLayout`, `UserLayout`) keeps its own data
 * shape, role filtering, feature-flag gating and active-route logic, then
 * maps that onto these components so all three rails look identical.
 *
 * Design notes:
 *  - Colours come exclusively from theme tokens (`primary`, `muted`,
 *    `border`, …) so light / dark and every accent preset stay correct.
 *  - Active items get a tinted fill + a left accent bar (logical `start`
 *    so it flips under RTL).
 *  - All transitions are suppressed under `motion-reduce`.
 */
import { type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { ChevronDown, ChevronRight, LogOut } from 'lucide-react';

import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

/* ------------------------------------------------------------------ */
/* Brand header                                                        */
/* ------------------------------------------------------------------ */

export function SidebarBrand({
  collapsed,
  resolvedMode,
  alt = 'Rigid ERP',
}: {
  collapsed?: boolean;
  resolvedMode: 'light' | 'dark';
  alt?: string;
}) {
  return (
    <div
      className={cn(
        'flex h-16 shrink-0 items-center border-b border-border',
        collapsed ? 'justify-center px-2' : 'px-4',
      )}
    >
      {collapsed ? (
        <img
          src={
            resolvedMode === 'dark'
              ? '/assets/brand/logos/logo-icon-white-on-teal.png'
              : '/assets/brand/logos/logo-icon-teal-on-white.png'
          }
          alt={alt}
          className="h-8 w-8 object-contain"
        />
      ) : (
        <img
          src={
            resolvedMode === 'dark'
              ? '/assets/brand/logos/logo-full-dark-bg.png'
              : '/assets/brand/logos/logo-full-horizontal.png'
          }
          alt={alt}
          className="h-9 object-contain"
        />
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Section label                                                       */
/* ------------------------------------------------------------------ */

export function SidebarSectionLabel({
  label,
  collapsed,
  first,
}: {
  label: string;
  collapsed?: boolean;
  /** First section in the rail — suppresses the leading separator. */
  first?: boolean;
}) {
  if (collapsed) {
    // Icon-only rail: a section label can't be read, so we fall back to a
    // short centred separator. The first section gets none (it sits
    // directly under the brand header).
    if (first) return null;
    return <div role="presentation" className="mx-auto my-2 h-px w-6 bg-border" />;
  }

  return (
    <div className={cn('px-3 pb-1', first ? 'pt-1' : 'pt-4')}>
      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground/70">
        {label}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Leaf item                                                           */
/* ------------------------------------------------------------------ */

export interface SidebarItemProps {
  icon: LucideIcon;
  label: string;
  active?: boolean;
  collapsed?: boolean;
  /** Nested child of a group — renders with extra start padding. */
  indent?: boolean;
  /** Shown as a muted caption above the label in the collapsed tooltip. */
  groupLabel?: string;
  /** Non-interactive, greyed-out state (e.g. a "coming soon" module). */
  disabled?: boolean;
  /** Small trailing pill next to the label, e.g. "Soon". */
  badge?: string;
  /**
   * Live count of items needing attention (e.g. leave requests awaiting
   * review). Deliberately separate from `badge`, which is a muted static
   * label — this renders in destructive red and, when the rail is
   * collapsed and there is no room for a pill, degrades to a dot on the
   * icon. Zero and undefined both render nothing.
   */
  count?: number;
  /** Describes what `count` counts, for the accessible label. */
  countLabel?: string;
  onClick?: () => void;
}

export function SidebarItem({
  icon: Icon,
  label,
  active,
  collapsed,
  indent,
  groupLabel,
  disabled,
  badge,
  count,
  countLabel = 'needing attention',
  onClick,
}: SidebarItemProps) {
  const showCount = !disabled && typeof count === 'number' && count > 0;
  const button = (
    <button
      type="button"
      onClick={disabled ? undefined : onClick}
      aria-disabled={disabled || undefined}
      aria-current={active && !disabled ? 'page' : undefined}
      // The count is otherwise visual-only — and invisible entirely when the
      // rail is collapsed down to a dot.
      aria-label={showCount ? `${label}, ${count} ${countLabel}` : undefined}
      className={cn(
        'group relative flex items-center rounded-lg text-sm font-medium outline-none transition-colors duration-200 motion-reduce:transition-none',
        'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-card',
        collapsed ? 'mx-auto h-10 w-10 justify-center' : 'h-10 w-full gap-3 px-3',
        indent && !collapsed && 'ps-9',
        disabled
          ? 'cursor-not-allowed text-muted-foreground/50'
          : active
            ? 'bg-primary/10 font-semibold text-primary'
            : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
      )}
    >
      {active && !disabled && (
        <span
          aria-hidden
          className="absolute start-0 top-1/2 h-5 w-1 -translate-y-1/2 rounded-e-full bg-primary"
        />
      )}
      <Icon
        className={cn(
          'shrink-0 transition-colors motion-reduce:transition-none',
          indent && !collapsed ? 'h-[18px] w-[18px]' : 'h-5 w-5',
          disabled
            ? 'text-muted-foreground/50'
            : active
              ? 'text-primary'
              : 'text-muted-foreground group-hover:text-foreground',
        )}
      />
      {/* Collapsed rail has no room for a pill, so the count degrades to a
          dot on the icon. The button is already `relative`. */}
      {showCount && collapsed && (
        <span
          aria-hidden
          className="absolute end-1.5 top-1.5 h-2 w-2 rounded-full bg-destructive ring-2 ring-card"
        />
      )}
      {!collapsed && <span className="truncate">{label}</span>}
      {!collapsed && badge && (
        <span className="ms-auto shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
          {badge}
        </span>
      )}
      {!collapsed && showCount && (
        <span
          aria-hidden
          className={cn(
            'shrink-0 rounded-full bg-destructive px-1 text-center text-[10px] font-semibold leading-4 text-destructive-foreground',
            'min-w-4',
            // `badge` already claimed ms-auto; don't fight it for the slot.
            badge ? 'ms-1' : 'ms-auto',
          )}
        >
          {count > 99 ? '99+' : count}
        </span>
      )}
    </button>
  );

  if (!collapsed) return button;

  return (
    <Tooltip>
      <TooltipTrigger asChild>{button}</TooltipTrigger>
      <TooltipContent side="right" className="flex flex-col gap-0.5">
        {groupLabel && (
          <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
            {groupLabel}
          </span>
        )}
        <span>
          {label}
          {badge ? ` · ${badge}` : ''}
          {showCount ? ` · ${count} ${countLabel}` : ''}
        </span>
      </TooltipContent>
    </Tooltip>
  );
}

/* ------------------------------------------------------------------ */
/* Collapsible group                                                   */
/* ------------------------------------------------------------------ */

export interface SidebarGroupProps {
  icon: LucideIcon;
  label: string;
  collapsed?: boolean;
  open: boolean;
  hasActiveChild?: boolean;
  /**
   * A child carries a live count needing attention. Surfaces a red dot on
   * the closed header so the group advertises work without being expanded.
   * Only meaningful while closed — once open, the child's own red pill is
   * visible and a second indicator is redundant.
   */
  hasAlert?: boolean;
  /** Announced on the header when `hasAlert` is set. */
  alertLabel?: string;
  onToggle: () => void;
  /** Pre-rendered `SidebarItem` children (already flag/role filtered). */
  children: ReactNode;
}

export function SidebarGroup({
  icon: Icon,
  label,
  collapsed,
  open,
  hasActiveChild,
  hasAlert,
  alertLabel,
  onToggle,
  children,
}: SidebarGroupProps) {
  // Collapsed rail flattens the group into a plain icon list — the header
  // can't expand in a 4rem rail, so the children surface directly (each
  // carries the group name in its tooltip).
  if (collapsed) {
    return <div className="space-y-1">{children}</div>;
  }

  return (
    <div>
      <button
        type="button"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={hasAlert && !open && alertLabel ? `${label}, ${alertLabel}` : undefined}
        className={cn(
          'group relative flex h-10 w-full items-center gap-3 rounded-lg px-3 text-sm font-medium outline-none transition-colors duration-200 motion-reduce:transition-none',
          'focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-card',
          hasActiveChild
            ? 'text-foreground'
            : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
        )}
      >
        <Icon
          className={cn(
            'h-5 w-5 shrink-0 transition-colors motion-reduce:transition-none',
            hasActiveChild ? 'text-primary' : 'text-muted-foreground group-hover:text-foreground',
          )}
        />
        <span className="flex-1 truncate text-start">{label}</span>
        {/* When a child route is active but the group is closed, surface a
            dot so the user knows the active page lives inside. */}
        {hasActiveChild && !open && !hasAlert && (
          <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-primary" />
        )}
        {/* Work waiting inside. Takes the same slot as the active-child dot —
            two dots side by side would read as noise — and yields to the
            child's own red pill once the group is open. */}
        {hasAlert && !open && (
          <span aria-hidden className="h-2 w-2 shrink-0 rounded-full bg-destructive" />
        )}
        <ChevronDown
          className={cn(
            'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200 motion-reduce:transition-none',
            open ? 'rotate-0' : '-rotate-90 rtl:rotate-90',
          )}
        />
      </button>

      {/* Smooth height animation without measuring: grid-rows 0fr → 1fr. */}
      <div
        className={cn(
          'grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none',
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]',
        )}
      >
        <div className="overflow-hidden">
          <div className="space-y-1 pt-1">{children}</div>
        </div>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Footer: user identity + sign out                                    */
/* ------------------------------------------------------------------ */

export interface SidebarUser {
  name?: string | null;
  email?: string | null;
  role?: string | null;
  avatar_url?: string | null;
}

function initialsOf(user?: SidebarUser): string {
  return (user?.name || user?.email || '?')
    .split(/\s+/)
    .map((part) => part.charAt(0))
    .join('')
    .slice(0, 2)
    .toUpperCase();
}

export function SidebarFooter({
  user,
  collapsed,
  onSignOut,
  signOutLabel = 'Sign out',
  fallbackName = 'User',
}: {
  user?: SidebarUser;
  collapsed?: boolean;
  onSignOut: () => void;
  signOutLabel?: string;
  fallbackName?: string;
}) {
  const initials = initialsOf(user);
  const name = user?.name || fallbackName;
  const role = user?.role ?? '';

  if (collapsed) {
    return (
      <div className="shrink-0 space-y-1 border-t border-border p-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <div className="mx-auto flex h-10 w-10 items-center justify-center">
              <Avatar className="h-8 w-8">
                <AvatarImage src={user?.avatar_url ?? undefined} alt={name} />
                <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
                  {initials}
                </AvatarFallback>
              </Avatar>
            </div>
          </TooltipTrigger>
          <TooltipContent side="right" className="flex flex-col gap-0.5">
            <span>{name}</span>
            {role && (
              <span className="text-[10px] uppercase tracking-wide text-muted-foreground">
                {role}
              </span>
            )}
          </TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger asChild>
            <button
              type="button"
              onClick={onSignOut}
              aria-label={signOutLabel}
              className="mx-auto flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </TooltipTrigger>
          <TooltipContent side="right">{signOutLabel}</TooltipContent>
        </Tooltip>
      </div>
    );
  }

  return (
    <div className="shrink-0 space-y-1 border-t border-border p-3">
      <div className="flex items-center gap-3 rounded-lg px-2 py-2">
        <Avatar className="h-9 w-9">
          <AvatarImage src={user?.avatar_url ?? undefined} alt={name} />
          <AvatarFallback className="bg-primary/10 text-xs font-medium text-primary">
            {initials}
          </AvatarFallback>
        </Avatar>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-foreground">{name}</p>
          {role && (
            <span className="mt-0.5 inline-flex items-center rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wide text-primary">
              {role}
            </span>
          )}
        </div>
      </div>
      <button
        type="button"
        onClick={onSignOut}
        className="flex w-full items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground outline-none transition-colors hover:bg-destructive/10 hover:text-destructive motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <LogOut className="h-5 w-5 shrink-0" />
        <span>{signOutLabel}</span>
      </button>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Desktop collapse / expand rail toggle                               */
/* ------------------------------------------------------------------ */

export function SidebarCollapseToggle({
  collapsed,
  onClick,
}: {
  collapsed?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
      className="absolute -right-3 top-20 z-10 flex h-6 w-6 items-center justify-center rounded-full border border-border bg-card text-muted-foreground shadow-sm outline-none transition-colors hover:bg-muted hover:text-foreground motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <ChevronRight
        className={cn(
          'h-3 w-3 transition-transform motion-reduce:transition-none',
          collapsed ? '' : 'rotate-180',
        )}
      />
    </button>
  );
}
