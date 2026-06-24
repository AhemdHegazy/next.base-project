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
  ListChecks,
  Shield,
  Tag,
  Timer,
  ToggleLeft,
  TrendingUp,
  UserCircle,
  UserCog,
  Users,
  Wrench,
} from 'lucide-react';
import { startOfMonth, endOfMonth, format as formatDate } from 'date-fns';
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
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useProjectsList } from '@/hooks/useProjects';
import { useTimesheetsList } from '@/hooks/useTimesheets';
import { useProjectsOverEstimate } from '@/hooks/useDashboard';
import { useTasksList } from '@/hooks/useTasks';
import { useTaskStatuses } from '@/hooks/useTaskStatuses';
import { useTimeTrackingReport } from '@/hooks/useReporting';
import { useFeature } from '@/hooks/useFeatureFlags';
import { isAssignedToMe } from '@/components/tasks/raci';
import { cn } from '@/lib/utils';
import { getDashboardStats, type DashboardStats } from '@/services/adminGateway';
import type { FeatureKey } from '@/types/featureFlags';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';
import { ProjectsOverEstimateCard } from '@/components/dashboard/ProjectsOverEstimateCard';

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
  const { user } = useAuth();
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  // The admin analytics endpoint is gated by `role:admin`. Skip the
  // call entirely for managers — they get a different dashboard below.
  const isManager = user?.role === 'manager';

  useEffect(() => {
    if (isManager) {
      setLoading(false);
      return;
    }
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
  }, [isManager]);

  if (isManager) {
    return <ManagerDashboard />;
  }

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

        {/* Projects exceeding estimated hours — needs both modules. The
            data is computed live (uncached) on the analytics overview. */}
        <Feature flag="projects">
          <Feature flag="time_tracking">
            <ProjectsOverEstimateCard
              items={stats?.projectsOverEstimate ?? []}
              isLoading={loading}
            />
          </Feature>
        </Feature>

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

/**
 * Dashboard surface for users with role=manager.
 *
 * Both data sources are server-scoped: `useProjectsList()` returns only
 * projects this manager leads (controller injects the filter), and
 * `useTimesheetsList()` returns only their team's timesheets (direct
 * reports + project members).
 */
function ManagerDashboard() {
  const { user } = useAuth();
  const { area } = useAreaPath();
  const tasksEnabled = useFeature('tasks');
  const reportsEnabled = useFeature('reports');

  const projectsQuery = useProjectsList({ per_page: 25 });
  const pendingQuery = useTimesheetsList({ status: 'submitted', per_page: 5 });
  const overEstimateQuery = useProjectsOverEstimate();

  // Tasks across the manager's projects (scoped server-side). We page up
  // to 200 — the same bound the Kanban board uses — and aggregate by
  // status client-side for the donut; the accurate count comes from
  // `meta.total`.
  const tasksQuery = useTasksList({ per_page: 200, sort: 'engineer_due_date', direction: 'asc' });
  const { data: statuses } = useTaskStatuses();

  // Approved hours this month for the team, reusing the now manager-scoped
  // /reports/time-tracking endpoint (no parallel aggregation). Disabled
  // when the reports module is off so we never hit a 503.
  const now = new Date();
  const monthFrom = formatDate(startOfMonth(now), 'yyyy-MM-dd');
  const monthTo = formatDate(endOfMonth(now), 'yyyy-MM-dd');
  const reportQuery = useTimeTrackingReport(
    reportsEnabled ? { from: monthFrom, to: monthTo } : { from: '', to: '' },
  );

  const projects = projectsQuery.data?.data ?? [];
  const pending = pendingQuery.data?.data ?? [];
  const totalPending = pendingQuery.data?.meta.total ?? 0;

  const tasks = tasksQuery.data?.data ?? [];
  const totalTasks = tasksQuery.data?.meta.total ?? 0;
  const myTasks = tasks.filter((t) => isAssignedToMe(t, user?.employee_id));

  // Tasks-by-status donut data, in the configured status order.
  const tasksByStatus = (statuses ?? [])
    .map((s) => ({
      name: s.name,
      color: s.color,
      count: tasks.filter((t) => t.task_status_id === s.id).length,
    }))
    .filter((row) => row.count > 0);

  const approvedHours = reportQuery.data?.kpis.total_hours ?? 0;
  const hoursByProject = (reportQuery.data?.by_project ?? [])
    .slice(0, 8)
    .map((p) => ({ name: p.project_code || p.project_name, hours: p.hours }));

  return (
    <AdminLayout title="Dashboard">
      <div className="space-y-6 w-full max-w-full overflow-x-hidden">
        {/* KPI strip */}
        <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Projects I manage
              </CardTitle>
              <div className="rounded-md bg-info/10 p-1.5">
                <FolderKanban className="h-4 w-4 text-info" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {projectsQuery.isLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <p className="text-2xl font-bold leading-none">
                  {projectsQuery.data?.meta.total ?? 0}
                </p>
              )}
            </CardContent>
          </Card>

          {tasksEnabled && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Tasks
                </CardTitle>
                <div className="rounded-md bg-primary/10 p-1.5">
                  <ListChecks className="h-4 w-4 text-primary" />
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                {tasksQuery.isLoading ? (
                  <Skeleton className="h-7 w-14" />
                ) : (
                  <p className="text-2xl font-bold leading-none">{totalTasks}</p>
                )}
                <p className="mt-1 text-[11px] text-muted-foreground">
                  {myTasks.length} assigned to you
                </p>
              </CardContent>
            </Card>
          )}

          <Card>
            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
              <CardTitle className="text-xs font-medium text-muted-foreground">
                Pending approvals
              </CardTitle>
              <div className="rounded-md bg-warning/10 p-1.5">
                <Clock className="h-4 w-4 text-warning" />
              </div>
            </CardHeader>
            <CardContent className="pt-0">
              {pendingQuery.isLoading ? (
                <Skeleton className="h-7 w-14" />
              ) : (
                <p className="text-2xl font-bold leading-none">{totalPending}</p>
              )}
              <p className="mt-1 text-[11px] text-muted-foreground">
                Submitted timesheets from your team
              </p>
            </CardContent>
          </Card>

          {reportsEnabled && (
            <Card>
              <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                <CardTitle className="text-xs font-medium text-muted-foreground">
                  Approved hours
                </CardTitle>
                <div className="rounded-md bg-success/10 p-1.5">
                  <Timer className="h-4 w-4 text-success" />
                </div>
              </CardHeader>
              <CardContent className="pt-0">
                {reportQuery.isLoading ? (
                  <Skeleton className="h-7 w-16" />
                ) : (
                  <p className="text-2xl font-bold leading-none tabular-nums">
                    {approvedHours.toLocaleString(undefined, { maximumFractionDigits: 1 })}
                  </p>
                )}
                <p className="mt-1 text-[11px] text-muted-foreground">
                  Team total, this month (approved)
                </p>
              </CardContent>
            </Card>
          )}
        </section>

        {/* Charts — tasks by status + hours by project */}
        {(tasksEnabled || reportsEnabled) && (
          <section className="grid gap-4 lg:grid-cols-2">
            {tasksEnabled && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Tasks by status</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[260px]">
                    {tasksQuery.isLoading ? (
                      <Skeleton className="h-full w-full" />
                    ) : tasksByStatus.length === 0 ? (
                      <EmptyChart message="No tasks in your projects yet." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                          <Pie
                            data={tasksByStatus}
                            dataKey="count"
                            nameKey="name"
                            innerRadius={55}
                            outerRadius={90}
                            paddingAngle={2}
                          >
                            {tasksByStatus.map((row, idx) => (
                              <Cell key={idx} fill={row.color || CHART_COLORS[idx % CHART_COLORS.length]} />
                            ))}
                          </Pie>
                          <Tooltip />
                          <Legend />
                        </PieChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}

            {reportsEnabled && (
              <Card>
                <CardHeader className="pb-2">
                  <CardTitle className="text-base">Hours by project · this month</CardTitle>
                </CardHeader>
                <CardContent>
                  <div className="h-[260px]">
                    {reportQuery.isLoading ? (
                      <Skeleton className="h-full w-full" />
                    ) : hoursByProject.length === 0 ? (
                      <EmptyChart message="No approved hours this month." />
                    ) : (
                      <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={hoursByProject} margin={{ left: -10 }}>
                          <CartesianGrid strokeDasharray="3 3" vertical={false} />
                          <XAxis dataKey="name" tick={{ fontSize: 11 }} interval={0} angle={-20} textAnchor="end" height={50} />
                          <YAxis tick={{ fontSize: 11 }} />
                          <Tooltip />
                          <Bar dataKey="hours" fill={CHART_COLORS[1]} radius={[4, 4, 0, 0]} />
                        </BarChart>
                      </ResponsiveContainer>
                    )}
                  </div>
                </CardContent>
              </Card>
            )}
          </section>
        )}

        {/* Projects exceeding estimated hours — scoped to projects this
            manager leads. The hook self-disables when either module is off. */}
        <ProjectsOverEstimateCard
          items={overEstimateQuery.data ?? []}
          isLoading={overEstimateQuery.isLoading}
          isError={overEstimateQuery.isError}
          onRetry={() => overEstimateQuery.refetch()}
        />

        {/* My projects */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">My projects</CardTitle>
            <Link
              to={area('/projects')}
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              View all
            </Link>
          </CardHeader>
          <CardContent>
            {projectsQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : projects.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                You aren't managing any active projects yet. An admin can assign
                you to a project from the project edit page.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {projects.map(project => (
                  <li key={project.id}>
                    <Link
                      to={area(`/projects/${project.id}`)}
                      className="flex items-center justify-between gap-3 py-3 hover:bg-muted/50 -mx-3 px-3 rounded transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{project.name}</p>
                        <p className="font-mono text-xs text-muted-foreground">
                          {project.code}
                        </p>
                      </div>
                      <ProjectStatusBadge status={project.project_status} />
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Pending approvals */}
        <Card>
          <CardHeader className="flex flex-row items-center justify-between">
            <CardTitle className="text-base">Pending approvals from your team</CardTitle>
            <Link
              to={area('/timesheets')}
              className="text-xs font-medium text-primary underline-offset-4 hover:underline"
            >
              Open queue
            </Link>
          </CardHeader>
          <CardContent>
            {pendingQuery.isLoading ? (
              <div className="space-y-2">
                <Skeleton className="h-10 w-full" />
                <Skeleton className="h-10 w-full" />
              </div>
            ) : pending.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                Nothing waiting on you. New submissions will land here.
              </p>
            ) : (
              <ul className="divide-y divide-border">
                {pending.map(ts => (
                  <li key={ts.id}>
                    <Link
                      to={area(`/timesheets/${ts.id}/edit`)}
                      className="flex items-center justify-between gap-3 py-3 hover:bg-muted/50 -mx-3 px-3 rounded transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">
                          {ts.employee?.display_name ?? '—'}
                        </p>
                        <p className="text-xs text-muted-foreground">
                          Week of {ts.week_start_date}
                        </p>
                      </div>
                      <Badge variant="secondary">Submitted</Badge>
                    </Link>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* Tasks where the manager holds a RACI role — needs their action */}
        {tasksEnabled && (
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Tasks needing your action</CardTitle>
              <Link
                to={area('/tasks')}
                className="text-xs font-medium text-primary underline-offset-4 hover:underline"
              >
                View all
              </Link>
            </CardHeader>
            <CardContent>
              {tasksQuery.isLoading ? (
                <div className="space-y-2">
                  <Skeleton className="h-10 w-full" />
                  <Skeleton className="h-10 w-full" />
                </div>
              ) : myTasks.length === 0 ? (
                <p className="py-8 text-center text-sm text-muted-foreground">
                  No tasks are assigned to you right now.
                </p>
              ) : (
                <ul className="divide-y divide-border">
                  {myTasks.slice(0, 6).map((task) => (
                    <li
                      key={task.id}
                      className="flex items-center justify-between gap-3 py-3"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-medium">{task.title}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          {task.project?.name ?? '—'}
                          {task.engineer_due_date
                            ? ` · due ${formatDate(new Date(task.engineer_due_date), 'MMM d')}`
                            : ''}
                        </p>
                      </div>
                      {task.status && (
                        <Badge
                          variant="outline"
                          style={{ borderColor: task.status.color, color: task.status.color }}
                          className="shrink-0"
                        >
                          {task.status.name}
                        </Badge>
                      )}
                    </li>
                  ))}
                </ul>
              )}
            </CardContent>
          </Card>
        )}
      </div>
    </AdminLayout>
  );
}
