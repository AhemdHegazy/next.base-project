/**
 * Admin dashboard (/admin).
 *
 * - Top strip: 12 stat cards covering every entity the admin manages
 * - Quick actions grid: one card per admin page (navigates to it)
 * - Charts:
 *     - Bar: user signups over the last 6 months
 *     - Bar: projects per project kind
 *     - Donut: user role breakdown
 *     - Donut: project status breakdown
 */

import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  BadgeCheck,
  Briefcase,
  Building2,
  Clock,
  FileBarChart,
  FolderKanban,
  IdCard,
  LayoutDashboard,
  Shield,
  Tag,
  ToggleLeft,
  TrendingUp,
  UserCircle,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { Feature } from '@/components/common/Feature';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { cn } from '@/lib/utils';
import { getDashboardStats, type DashboardStats } from '@/services/adminGateway';
import type { FeatureKey } from '@/types/featureFlags';

// ---------------- config ----------------

type StatCardConfig = {
  title: string;
  key: keyof Pick<
    DashboardStats,
    | 'totalUsers'
    | 'totalAdmins'
    | 'totalManagers'
    | 'totalEngineers'
    | 'usersToday'
    | 'usersThisWeek'
    | 'totalEmployees'
    | 'totalProjects'
    | 'totalClients'
    | 'totalServices'
    | 'totalProjectKinds'
    | 'totalDepartments'
    | 'totalPositions'
    | 'totalEmployeeTypes'
  >;
  icon: typeof Users;
  accent: string;
  bg: string;
};

const STAT_CARDS: StatCardConfig[] = [
  { title: 'Users',        key: 'totalUsers',         icon: Users,         accent: 'text-info',      bg: 'bg-info/10' },
  { title: 'Admins',       key: 'totalAdmins',        icon: UserCircle,    accent: 'text-primary',   bg: 'bg-primary/10' },
  { title: 'Users today',  key: 'usersToday',         icon: TrendingUp,    accent: 'text-success',   bg: 'bg-success/10' },
  { title: 'Users / week', key: 'usersThisWeek',      icon: TrendingUp,    accent: 'text-warning',   bg: 'bg-warning/10' },
  { title: 'Employees',    key: 'totalEmployees',     icon: UserCog,       accent: 'text-primary',   bg: 'bg-primary/10' },
  { title: 'Projects',     key: 'totalProjects',      icon: FolderKanban,  accent: 'text-info',      bg: 'bg-info/10' },
  { title: 'Clients',      key: 'totalClients',       icon: Building2,     accent: 'text-success',   bg: 'bg-success/10' },
  { title: 'Services',     key: 'totalServices',      icon: Wrench,        accent: 'text-warning',   bg: 'bg-warning/10' },
  { title: 'Project sectors',key: 'totalProjectKinds',  icon: Tag,           accent: 'text-primary',   bg: 'bg-primary/10' },
  { title: 'Departments',  key: 'totalDepartments',   icon: Briefcase,     accent: 'text-info',      bg: 'bg-info/10' },
  { title: 'Positions',    key: 'totalPositions',     icon: IdCard,        accent: 'text-success',   bg: 'bg-success/10' },
  { title: 'Employment types', key: 'totalEmployeeTypes', icon: BadgeCheck,accent: 'text-warning',   bg: 'bg-warning/10' },
];

type QuickAction = {
  label: string;
  path: string;
  icon: typeof Users;
  accent: string;
  bg: string;
  /** When set, the action is hidden if this feature flag is off. */
  flag?: FeatureKey;
};

const QUICK_ACTIONS: QuickAction[] = [
  { label: 'Users',            path: '/admin/users',              icon: Users,         accent: 'text-info',    bg: 'bg-info/10' },
  { label: 'Admins',           path: '/admin/admin-users',        icon: Shield,        accent: 'text-primary', bg: 'bg-primary/10' },
  { label: 'Employees',        path: '/admin/employees',          icon: UserCog,       accent: 'text-primary', bg: 'bg-primary/10',  flag: 'employees' },
  { label: 'Departments',      path: '/admin/departments',        icon: Briefcase,     accent: 'text-info',    bg: 'bg-info/10',     flag: 'employees' },
  { label: 'Positions',        path: '/admin/positions',          icon: IdCard,        accent: 'text-success', bg: 'bg-success/10',  flag: 'employees' },
  { label: 'Employment types', path: '/admin/employee-types',     icon: BadgeCheck,    accent: 'text-warning', bg: 'bg-warning/10',  flag: 'employees' },
  { label: 'Projects',         path: '/admin/projects',           icon: FolderKanban,  accent: 'text-info',    bg: 'bg-info/10',     flag: 'projects' },
  { label: 'Clients',          path: '/admin/clients',            icon: Building2,     accent: 'text-success', bg: 'bg-success/10',  flag: 'projects' },
  { label: 'Services',         path: '/admin/services',           icon: Wrench,        accent: 'text-warning', bg: 'bg-warning/10',  flag: 'projects' },
  { label: 'Project sectors',    path: '/admin/project-kinds',      icon: Tag,           accent: 'text-primary', bg: 'bg-primary/10',  flag: 'projects' },
  { label: 'Timesheets',       path: '/admin/timesheets',         icon: Clock,         accent: 'text-info',    bg: 'bg-info/10',     flag: 'time_tracking' },
  { label: 'Monthly summary',  path: '/admin/timesheets/summary', icon: FileBarChart,  accent: 'text-success', bg: 'bg-success/10',  flag: 'time_tracking' },
  { label: 'Modules',          path: '/admin/settings/modules',   icon: ToggleLeft,    accent: 'text-warning', bg: 'bg-warning/10' },
  { label: 'Dashboard',        path: '/admin',                    icon: LayoutDashboard, accent: 'text-primary', bg: 'bg-primary/10' },
];

// Recharts palette — chosen to stay legible on both donut and bar.
const CHART_COLORS = ['#1e3a5f', '#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6'];
const ROLE_LABELS: Record<string, string> = { admin: 'Admin', manager: 'Manager', user: 'Engineer' };

// ---------------- component ----------------

export default function AdminDashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const data = await getDashboardStats();
        setStats(data);
      } catch (error) {
        console.error('Error fetching stats:', error);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  return (
    <AdminLayout title="Dashboard">
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">
        {/* Statistics strip */}
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold uppercase tracking-wide text-muted-foreground">
              Statistics
            </h2>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
            {STAT_CARDS.map(card => {
              const Icon = card.icon;
              const value = stats?.[card.key];
              return (
                <Card key={card.key} className="relative overflow-hidden">
                  <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                    <CardTitle className="text-xs font-medium text-muted-foreground">
                      {card.title}
                    </CardTitle>
                    <div className={cn('rounded-md p-1.5', card.bg)}>
                      <Icon className={cn('h-4 w-4', card.accent)} />
                    </div>
                  </CardHeader>
                  <CardContent className="pt-0">
                    {loading ? (
                      <Skeleton className="h-7 w-14" />
                    ) : (
                      <p className="text-2xl font-bold leading-none">
                        {value ?? 0}
                      </p>
                    )}
                  </CardContent>
                </Card>
              );
            })}
          </div>
        </section>

        {/* Charts row — 2 on top (full width each), 2 donuts on bottom */}
        <section className="grid gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader>
              <CardTitle className="text-base">User signups · last 6 months</CardTitle>
            </CardHeader>
            <CardContent className="h-[260px]">
              {loading ? (
                <Skeleton className="h-full w-full" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.userGrowth6Months ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="label"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" fill={CHART_COLORS[0]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Projects by kind</CardTitle>
            </CardHeader>
            <CardContent className="h-[260px]">
              {loading ? (
                <Skeleton className="h-full w-full" />
              ) : (stats?.projectsPerKind?.length ?? 0) === 0 ? (
                <EmptyChart message="No projects yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={stats?.projectsPerKind ?? []}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="name"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      allowDecimals={false}
                    />
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Bar dataKey="count" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">User role breakdown</CardTitle>
            </CardHeader>
            <CardContent className="h-[260px]">
              {loading ? (
                <Skeleton className="h-full w-full" />
              ) : (stats?.userRoleBreakdown?.length ?? 0) === 0 ? (
                <EmptyChart message="No users yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={(stats?.userRoleBreakdown ?? []).map(row => ({
                        name: ROLE_LABELS[row.role] ?? row.role,
                        value: row.count,
                      }))}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                    >
                      {(stats?.userRoleBreakdown ?? []).map((_, idx) => (
                        <Cell key={idx} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Legend verticalAlign="bottom" height={24} iconSize={10} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle className="text-base">Projects by status</CardTitle>
            </CardHeader>
            <CardContent className="h-[260px]">
              {loading ? (
                <Skeleton className="h-full w-full" />
              ) : (stats?.projectStatusBreakdown?.length ?? 0) === 0 ? (
                <EmptyChart message="No projects yet" />
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={(stats?.projectStatusBreakdown ?? []).map(row => ({
                        name: row.status.charAt(0).toUpperCase() + row.status.slice(1),
                        value: row.count,
                      }))}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={55}
                      outerRadius={90}
                      paddingAngle={2}
                    >
                      {(stats?.projectStatusBreakdown ?? []).map((_, idx) => (
                        <Cell
                          key={idx}
                          fill={CHART_COLORS[(idx + 2) % CHART_COLORS.length]}
                        />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        background: 'hsl(var(--background))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 8,
                        fontSize: 12,
                      }}
                    />
                    <Legend verticalAlign="bottom" height={24} iconSize={10} />
                  </PieChart>
                </ResponsiveContainer>
              )}
            </CardContent>
          </Card>
        </section>

        {/* Quick actions — every admin destination */}
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Quick Actions</CardTitle>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5">
              {QUICK_ACTIONS.map(action => {
                const Icon = action.icon;
                const link = (
                  <Link
                    key={action.path}
                    to={action.path}
                    className={cn(
                      'group flex flex-col items-center justify-center gap-2 rounded-lg border border-border bg-card p-4 text-center transition-colors hover:border-primary/40 hover:bg-muted/40',
                    )}
                  >
                    <div className={cn('rounded-md p-2', action.bg)}>
                      <Icon className={cn('h-5 w-5', action.accent)} />
                    </div>
                    <p className="text-xs font-medium text-foreground sm:text-sm">
                      {action.label}
                    </p>
                  </Link>
                );
                if (action.flag) {
                  return <Feature key={action.path} flag={action.flag}>{link}</Feature>;
                }
                return link;
              })}
            </div>
          </CardContent>
        </Card>
      </div>
    </AdminLayout>
  );
}

function EmptyChart({ message }: { message: string }) {
  return (
    <div className="flex h-full items-center justify-center text-sm text-muted-foreground">
      {message}
    </div>
  );
}
