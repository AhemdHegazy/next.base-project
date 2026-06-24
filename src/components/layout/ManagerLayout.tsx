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
  Clock,
  FileBarChart,
  BarChart3,
  Receipt,
  ClipboardList,
  User as UserIcon,
} from 'lucide-react';

import { ManagementShell, type MainNavEntry } from '@/components/layout/ManagementShell';

interface ManagerLayoutProps {
  children: ReactNode;
  title?: string;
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
      { kind: 'leaf', icon: Clock, label: 'Timesheets', path: '/manager/timesheets', section: 'projects', flags: ['time_tracking'] },
      { kind: 'leaf', icon: FileBarChart, label: 'Monthly Summary', path: '/manager/timesheets/summary', section: 'projects', flags: ['time_tracking', 'reports'] },
    ],
  },

  {
    kind: 'group',
    icon: BarChart3,
    label: 'Reporting',
    key: 'reporting',
    section: 'finance',
    flags: ['reports'],
    children: [
      { kind: 'leaf', icon: Clock, label: 'Time Tracking Reporting', path: '/manager/reports/time-tracking', section: 'finance', flags: ['reports'] },
      { kind: 'leaf', icon: Receipt, label: 'Invoicing Reporting', path: '/manager/reports/invoicing', section: 'finance', flags: ['reports'] },
    ],
  },

  { kind: 'leaf', icon: ClipboardList, label: 'Tasks', path: '/manager/tasks', section: 'operations', flags: ['tasks'] },

  // Personal workspace. My profile is the manager landing (`/manager`,
  // profile content); My timesheets is the manager's own grid
  // (`/manager/my-timesheets`) — distinct from the team-review list above.
  { kind: 'leaf', icon: UserIcon, label: 'My profile', path: '/manager', section: 'workspace', flags: ['employees'] },
  { kind: 'leaf', icon: Clock, label: 'My timesheets', path: '/manager/my-timesheets', section: 'workspace', flags: ['time_tracking'] },
];

export function ManagerLayout({ children, title }: ManagerLayoutProps) {
  return (
    <ManagementShell
      navItems={managerNavItems}
      brandAlt="RegD ERP Manager"
      footerText="Rigid ERP Manager"
      title={title}
    >
      {children}
    </ManagementShell>
  );
}
