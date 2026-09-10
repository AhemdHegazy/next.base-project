/**
 * Admin-facing shell (`admin` role).
 *
 * Defines the full management nav and renders it through the shared
 * `ManagementShell` (header, breadcrumbs, mobile drawer, footer).
 * Managers are delegated to their own `ManagerLayout` so they never see
 * the admin-branded rail — and since every `/admin/*` page wraps itself
 * in `<AdminLayout>`, that delegation covers every management page with
 * no per-page changes.
 */
import { ReactNode } from 'react';
import {
  LayoutDashboard,
  Users,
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
  ClipboardList,
  BarChart3,
  Receipt,
  Wallet,
  CalendarClock,
  CalendarCheck,
  CalendarDays,
  CalendarOff,
  CalendarRange,
  Scale,
  SlidersHorizontal,
  Sun,
  UsersRound,
  FolderCog,
  Banknote,
  KeyRound,
} from 'lucide-react';
import { ManagementShell, type MainNavEntry } from '@/components/layout/ManagementShell';
import { ManagerLayout } from '@/components/layout/ManagerLayout';
import { useAuth } from '@/contexts/AuthContext';
import { LEAVE_ENABLED } from '@/config/comingSoon';

interface AdminLayoutProps {
  children: ReactNode;
  title?: string;
  description?: string;
}

// Main navigation items.
//
// `flags` is an array with AND semantics: an entry is only visible when
// EVERY listed flag is enabled. Omit `flags` for entries that should
// always be visible (Dashboard, Users, Admins, Modules).
//
// `roles` restricts an entry to specific roles. Since managers are
// delegated to `ManagerLayout`, this rail only ever renders for admins —
// the `roles` annotations are kept as documentation of the boundary.
//
// Two entry shapes:
//   - leaf  → a single clickable nav item
//   - group → a collapsible parent that nests one or more leaves
const mainNavItems: MainNavEntry[] = [
  { kind: 'leaf', icon: LayoutDashboard, label: 'Dashboard', path: '/admin', section: 'overview' },
  // User CRUD — admin only. Managers don't provision logins.
  { kind: 'leaf', icon: Users, label: 'Users', path: '/admin/users', section: 'people', roles: ['admin'] },

  // Employees: managers can browse the directory (read-only by policy);
  // the reference catalogs (departments, positions, employment types)
  // stay admin-only since managers don't manage HR vocabulary. Grouped
  // together so the sidebar stays scannable.
  {
    kind: 'group',
    icon: UsersRound,
    label: 'Employee Management',
    key: 'employees',
    section: 'people',
    flags: ['employees'],
    children: [
      { kind: 'leaf', icon: UserCog, label: 'Employees', path: '/admin/employees', section: 'people', flags: ['employees'], permission: 'employees.view' },
      { kind: 'leaf', icon: Briefcase, label: 'Departments', path: '/admin/departments', section: 'people', flags: ['employees'], roles: ['admin'] },
      { kind: 'leaf', icon: IdCard, label: 'Positions', path: '/admin/positions', section: 'people', flags: ['employees'], roles: ['admin'] },
      { kind: 'leaf', icon: BadgeCheck, label: 'Employment types', path: '/admin/employee-types', section: 'people', flags: ['employees'], roles: ['admin'] },
    ],
  },

  // Projects: managers see the projects they manage (server-scoped). The
  // "Projects" and "Clients" lists stay top-level since they're the
  // most-used; reference catalogs (Services / Project sectors /
  // Countries) collapse under the Project Management group.
  { kind: 'leaf', icon: FolderKanban, label: 'Projects', path: '/admin/projects', section: 'projects', flags: ['projects'] },
  { kind: 'leaf', icon: Building2, label: 'Clients', path: '/admin/clients', section: 'projects', flags: ['projects'], roles: ['admin'] },
  {
    kind: 'group',
    icon: FolderCog,
    label: 'Project Management',
    key: 'project-management',
    section: 'projects',
    flags: ['projects'],
    roles: ['admin'],
    children: [
      { kind: 'leaf', icon: Wrench, label: 'Services', path: '/admin/services', section: 'projects', flags: ['projects'], roles: ['admin'] },
      { kind: 'leaf', icon: Tag, label: 'Project sectors', path: '/admin/project-kinds', section: 'projects', flags: ['projects'], roles: ['admin'] },
      { kind: 'leaf', icon: Tag, label: 'Project statuses', path: '/admin/project-statuses', section: 'projects', flags: ['projects'], roles: ['admin'] },
      { kind: 'leaf', icon: Globe, label: 'Countries', path: '/admin/countries', section: 'projects', flags: ['projects'], roles: ['admin'] },
    ],
  },

  // Time tracking: managers see their team's timesheets + monthly summary
  // (server-scoped). Work rules + non-billable category catalogs are
  // admin-only — the latter two surface inside the same collapsible group
  // so the sidebar stays compact.
  {
    kind: 'group',
    icon: CalendarClock,
    label: 'Time Tracking',
    key: 'time-tracking',
    section: 'projects',
    flags: ['time_tracking'],
    children: [
      { kind: 'leaf', icon: Clock, label: 'Timesheets', path: '/admin/timesheets', section: 'projects', flags: ['time_tracking'], permission: 'timesheets.view' },
      { kind: 'leaf', icon: FileBarChart, label: 'Monthly Summary', path: '/admin/timesheets/summary', section: 'projects', flags: ['time_tracking', 'reports'], permission: 'monthly_summary.view' },
      { kind: 'leaf', icon: Timer, label: 'Work rules', path: '/admin/settings/work-rules', section: 'projects', flags: ['time_tracking'], roles: ['admin'] },
      { kind: 'leaf', icon: ListChecks, label: 'Non-billable categories', path: '/admin/non-billable-categories', section: 'projects', flags: ['time_tracking'], roles: ['admin'] },
    ],
  },

  // Phase 4 — Leave Management: managers review their team's requests
  // (server-scoped via ManagerScopeService); the configuration screens
  // (types / balances / holidays) stay admin-only.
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
      { kind: 'leaf', icon: CalendarDays, label: 'Leave requests', path: '/admin/leave', section: 'people', flags: ['leave'] },
      { kind: 'leaf', icon: CalendarCheck, label: 'Approvals', path: '/admin/leave/approvals', section: 'people', flags: ['leave'], badgeSource: 'leave-pending' },
      { kind: 'leaf', icon: CalendarRange, label: 'Leave calendar', path: '/admin/leave/calendar', section: 'people', flags: ['leave'] },
      { kind: 'leaf', icon: SlidersHorizontal, label: 'Leave types', path: '/admin/leave/types', section: 'people', flags: ['leave'], roles: ['admin'] },
      { kind: 'leaf', icon: Scale, label: 'Leave balances', path: '/admin/leave/balances', section: 'people', flags: ['leave'], roles: ['admin'] },
      { kind: 'leaf', icon: Sun, label: 'Public holidays', path: '/admin/leave/holidays', section: 'people', flags: ['leave'], roles: ['admin'] },
    ],
  },

  // Payroll — admin-only
  {
    kind: 'leaf',
    icon: Banknote,
    label: 'Payroll',
    path: '/admin/payroll',
    section: 'finance',
    flags: ['payroll'],
    roles: ['admin'],
    permission: 'payroll.view',
  },

  // Reporting — server already gates these to `role:admin,manager` and
  // scopes manager queries to their team.
  {
    kind: 'group',
    icon: BarChart3,
    label: 'Reporting',
    key: 'reporting',
    section: 'finance',
    flags: ['reports'],
    children: [
      { kind: 'leaf', icon: Clock, label: 'Time Tracking Reporting', path: '/admin/reports/time-tracking', section: 'finance', flags: ['reports'], permission: 'time_tracking_reporting.view' },
      { kind: 'leaf', icon: Receipt, label: 'Invoicing Reporting', path: '/admin/reports/invoicing', section: 'finance', flags: ['reports'], permission: 'invoicing_reporting.view' },
    ],
  },

  // Invoicing — admin manages currencies; admin + accountant manage bank
  // accounts and invoice branding. Project-scoped invoice CRUD lives
  // inside the project tab.
  {
    kind: 'group',
    icon: Wallet,
    label: 'Invoice Management',
    key: 'invoicing',
    section: 'finance',
    flags: ['invoicing'],
    roles: ['admin'],
    children: [
      { kind: 'leaf', icon: Receipt, label: 'Currencies', path: '/admin/settings/currencies', section: 'finance', flags: ['invoicing'], roles: ['admin'] },
      { kind: 'leaf', icon: Building2, label: 'Bank accounts', path: '/admin/settings/bank-accounts', section: 'finance', flags: ['invoicing'], roles: ['admin'] },
      { kind: 'leaf', icon: FileBarChart, label: 'Invoice branding', path: '/admin/settings/invoice-branding', section: 'finance', flags: ['invoicing'], roles: ['admin'] },
    ],
  },

  // Tasks — admin, manager, and engineers (server-scoped per role).
  {
    kind: 'group',
    icon: ClipboardList,
    label: 'Tasks',
    key: 'tasks',
    section: 'operations',
    flags: ['tasks'],
    children: [
      { kind: 'leaf', icon: ListChecks, label: 'All Tasks', path: '/admin/tasks', section: 'operations', flags: ['tasks'] },
      { kind: 'leaf', icon: Tag, label: 'Task Statuses', path: '/admin/task-statuses', section: 'operations', flags: ['tasks'], roles: ['admin'] },
    ],
  },

  // System-level — admin only.
  { kind: 'leaf', icon: Shield, label: 'Admins', path: '/admin/admin-users', section: 'system', roles: ['admin'] },
  { kind: 'leaf', icon: ToggleLeft, label: 'Modules', path: '/admin/settings/modules', section: 'system', roles: ['admin'] },
  { kind: 'leaf', icon: KeyRound, label: 'Access', path: '/admin/settings/access', section: 'system', roles: ['admin'], primaryOnly: true },
  // In-app docs — hidden from the sidebar for now (routes stay live).
  // { kind: 'leaf', icon: BookOpen, label: 'Docs', path: '/docs', section: 'system' },
];

export function AdminLayout({ children, title, description }: AdminLayoutProps) {
  const { user } = useAuth();

  // Managers get their own dedicated rail. Every `/admin/*` page wraps
  // itself in <AdminLayout>, so this single delegation covers them all.
  if (user?.role === 'manager') {
    return (
      <ManagerLayout title={title} description={description}>
        {children}
      </ManagerLayout>
    );
  }

  return (
    <ManagementShell
      navItems={mainNavItems}
      brandAlt="Rigid ERP Admin"
      footerText="Rigid ERP Admin"
      title={title}
      description={description}
    >
      {children}
    </ManagementShell>
  );
}
