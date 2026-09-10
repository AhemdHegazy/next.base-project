/**
 * Manager-facing shell (`manager` role).
 *
 * Managers get their own dedicated rail instead of the admin one: a
 * curated, manager-scoped nav (the management surfaces they can actually
 * reach — all server-scoped to their team/projects) plus their personal
 * workspace links. The chrome (header, breadcrumbs, mobile drawer,
 * footer) is shared with `AdminLayout` via `ManagementShell`.
 *
 * `AdminLayout` delegates here whenever `user.role === 'manager'`, so
 * every `/admin/*` page a manager visits renders this shell automatically
 * — they never see the admin-branded sidebar.
 */
import { ReactNode } from 'react';
import {
  LayoutDashboard,
  UserCog,
  FolderKanban,
  CalendarClock,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Clock,
  FileBarChart,
  ClipboardList,
  User as UserIcon,
} from 'lucide-react';

import { ManagementShell, type MainNavEntry } from '@/components/layout/ManagementShell';
import { LEAVE_ENABLED } from '@/config/comingSoon';

interface ManagerLayoutProps {
  children: ReactNode;
  title?: string;
  description?: string;
}

// Manager nav — the subset of management surfaces a manager can reach
// (matches the role boundary the admin rail enforces via `roles:['admin']`)
// plus their own workspace. No `roles` field is needed: every entry here
// is manager-visible by definition. Data is scoped to the manager's team
// and projects server-side.
const managerNavItems: MainNavEntry[] = [
  { kind: 'leaf', icon: LayoutDashboard, label: 'Dashboard', path: '/manager/dashboard', section: 'overview' },

  { kind: 'leaf', icon: UserCog, label: 'Employees', path: '/manager/employees', section: 'people', flags: ['employees'] },

  { kind: 'leaf', icon: FolderKanban, label: 'Projects', path: '/manager/projects', section: 'projects', flags: ['projects'] },
  {
    kind: 'group',
    icon: CalendarClock,
    label: 'Time Tracking',
    key: 'time-tracking',
    section: 'projects',
    flags: ['time_tracking'],
    children: [
      { kind: 'leaf', icon: Clock, label: 'Timesheets', path: '/manager/timesheets', section: 'projects', flags: ['time_tracking'], permission: 'timesheets.view' },
      { kind: 'leaf', icon: FileBarChart, label: 'Monthly Summary', path: '/manager/timesheets/summary', section: 'projects', flags: ['time_tracking', 'reports'], permission: 'monthly_summary.view' },
    ],
  },

  // Phase 4 — Leave: team requests + approvals + calendar, all
  // server-scoped to the manager's ManagerScopeService reach.
  {
    kind: 'group',
    icon: CalendarOff,
    label: 'Leave',
    key: 'leave',
    badgeSource: 'leave-pending',
    section: 'people',
    flags: ['leave'],
    // Env kill switch: greys the whole group out to a "Soon" placeholder.
    soon: !LEAVE_ENABLED,
    children: [
      { kind: 'leaf', icon: CalendarDays, label: 'Leave requests', path: '/manager/leave', section: 'people', flags: ['leave'] },
      { kind: 'leaf', icon: CalendarCheck, label: 'Approvals', path: '/manager/leave/approvals', section: 'people', flags: ['leave'], badgeSource: 'leave-pending' },
      { kind: 'leaf', icon: CalendarRange, label: 'Leave calendar', path: '/manager/leave/calendar', section: 'people', flags: ['leave'] },
    ],
  },

  // Managers don't see invoicing data (FEAT-007), so the Reporting group
  // collapses to a single top-level Time Tracking Reporting leaf.
  { kind: 'leaf', icon: Clock, label: 'Time Tracking Reporting', path: '/manager/reports/time-tracking', section: 'finance', flags: ['reports'], permission: 'time_tracking_reporting.view' },

  { kind: 'leaf', icon: ClipboardList, label: 'Tasks', path: '/manager/tasks', section: 'operations', flags: ['tasks'] },

  // Personal workspace. My profile is the manager landing (`/manager`,
  // profile content); My timesheets is the manager's own grid
  // (`/manager/my-timesheets`) — distinct from the team-review list above.
  { kind: 'leaf', icon: UserIcon, label: 'My profile', path: '/manager', section: 'workspace', flags: ['employees'] },
  { kind: 'leaf', icon: Clock, label: 'My timesheets', path: '/manager/my-timesheets', section: 'workspace', flags: ['time_tracking'] },
  // Personal leave self-service — shared employee surface at `/leave`
  // (not canonicalized: managers have an employee record of their own).
  { kind: 'leaf', icon: CalendarOff, label: 'My leave', path: '/leave', section: 'workspace', flags: ['leave'], soon: !LEAVE_ENABLED },
  // In-app docs — hidden from the sidebar for now (routes stay live).
  // { kind: 'leaf', icon: BookOpen, label: 'Docs', path: '/docs', section: 'workspace' },
];

export function ManagerLayout({ children, title, description }: ManagerLayoutProps) {
  return (
    <ManagementShell
      navItems={managerNavItems}
      brandAlt="Rigid ERP Manager"
      footerText="Rigid ERP Manager"
      title={title}
      description={description}
    >
      {children}
    </ManagementShell>
  );
}
