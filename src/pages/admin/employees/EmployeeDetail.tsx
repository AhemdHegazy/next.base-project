/**
 * Phase 1 Task 01-06 — Employee detail / profile page
 *
 * Path: /admin/employees/:id
 *
 * - Header card with avatar (initials), name, position, status badge,
 *   and an actions menu (Edit / Toggle status / Create account / Archive)
 * - Tabs for Information, Projects, Timesheets, Leave, Salary, Documents
 *   — only "Information" is filled in for Phase 1; the rest are
 *   placeholder cards that the corresponding phase will fill in
 * - 404 page if the employee can't be found
 * - Breadcrumb-ish back link
 */

import { useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Briefcase,
  Building2,
  Calendar,
  CreditCard,
  FileText,
  IdCard,
  Key,
  MapPin,
  MoreHorizontal,
  Pencil,
  Phone,
  PowerOff,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { format, parseISO, differenceInMonths } from 'date-fns';
import { toast } from 'sonner';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useCanSeeCompensation, usePermission } from '@/hooks/usePermission';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Avatar, AvatarFallback } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { ProjectStatusBadge } from '@/components/projects/ProjectStatusBadge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from '@/components/ui/tabs';

import {
  useCreateEmployeeAccount,
  useDeleteEmployee,
  useEmployee,
  useEmployeeProjects,
  useEmployeeTimesheets,
  useToggleEmployeeStatus,
} from '@/hooks/useEmployees';
import { useSetBreadcrumb } from '@/contexts/BreadcrumbContext';
import { useAuth } from '@/contexts/AuthContext';
import { formatDuration } from '@/utils/duration';
import { SalaryTab } from './SalaryTab';
import { EmployeeTasksTab } from './EmployeeTasksTab';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { LaravelApiError } from '@/integrations/laravel/client';
import type { Employee, EmployeeStatus } from '@/types/employee';
import { segmentLabel } from '@/utils/timesheetSegment';

const STATUS_LABELS: Record<EmployeeStatus, string> = {
  active: 'Active',
  inactive: 'Inactive',
  terminated: 'Terminated',
};

const STATUS_VARIANTS: Record<EmployeeStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  active: 'default',
  inactive: 'secondary',
  terminated: 'destructive',
};

const EMPLOYMENT_LABELS = {
  full_time: 'Full Time',
  part_time: 'Part Time',
  contract: 'Contract',
} as const;

/** Hire / graduation tenure — not hours. Named apart from `@/utils/duration`. */
function formatTenure(dateStr: string): string {
  const totalMonths = differenceInMonths(new Date(), new Date(dateStr));
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const parts: string[] = [];
  if (years > 0) parts.push(`${years} ${years === 1 ? 'year' : 'years'}`);
  if (months > 0) parts.push(`${months} ${months === 1 ? 'month' : 'months'}`);
  return parts.length > 0 ? parts.join(' ') : 'less than a month';
}

export default function EmployeeDetailPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { area } = useAreaPath();
  const { user } = useAuth();
  // Shared with /manager/employees/:id. Managers are view-only here
  // (BUG-002): mutating header actions and the admin-only Salary tab must
  // not render for them. The backend EmployeePolicy is the real gate.
  const isAdmin = user?.role === 'admin';
  const isAccountant = user?.role === 'accountant';
  const Layout = isAccountant ? AccountantLayout : AdminLayout;
  const canSeeSalary = useCanSeeCompensation();
  const canViewEmployeePayroll = usePermission('payroll.view_employee');
  const canViewEmployees = usePermission('employees.view');
  const canMutate = isAdmin && canViewEmployees;

  const { data: employee, isLoading, isError } = useEmployee(id);
  const toggleStatusMutation = useToggleEmployeeStatus();
  const deleteMutation = useDeleteEmployee();

  const [confirmDelete, setConfirmDelete] = useState(false);
  const [accountDialogOpen, setAccountDialogOpen] = useState(false);

  useSetBreadcrumb([
    { match: id, label: employee?.full_name_en ?? employee?.display_name },
  ]);

  if (isLoading) {
    return (
      <Layout title="Employee profile">
        <DetailSkeleton />
      </Layout>
    );
  }

  if (isError || !employee) {
    return (
      <Layout title="Employee profile">
        <div className="mx-auto max-w-md space-y-4 py-12 text-center">
          <h2 className="text-lg font-medium">Employee not found</h2>
          <p className="text-sm text-muted-foreground">
            The employee you're looking for doesn't exist or has been archived.
          </p>
          <Button asChild variant="outline">
            <Link to={area('/employees')}>
              <ArrowLeft className="mr-2 h-4 w-4" />
              Back to employees
            </Link>
          </Button>
        </div>
      </Layout>
    );
  }

  const initials = employee.full_name_en
    .split(' ')
    .map(part => part.charAt(0))
    .slice(0, 2)
    .join('')
    .toUpperCase();

  const handleToggleStatus = () => {
    toggleStatusMutation.mutate(employee.id, {
      onSuccess: updated => {
        toast.success(`${updated.display_name} marked as ${STATUS_LABELS[updated.status]}.`);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to update status.');
      },
    });
  };

  const handleDelete = () => {
    deleteMutation.mutate(employee.id, {
      onSuccess: () => {
        toast.success(`${employee.display_name} archived.`);
        navigate(area('/employees'));
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to archive employee.');
      },
    });
  };

  return (
    <Layout title={employee.full_name_en}>
      <div className="space-y-6">
        {/* Back link */}
        <Button variant="ghost" size="sm" asChild>
          <Link to="/admin/employees">
            <ArrowLeft className="mr-2 h-4 w-4" />
            All employees
          </Link>
        </Button>

        {/* Header card */}
        <Card>
          <CardContent className="flex flex-col gap-6 p-6 sm:flex-row sm:items-center">
            <Avatar className="h-20 w-20">
              <AvatarFallback className="text-xl font-semibold">{initials}</AvatarFallback>
            </Avatar>

            <div className="min-w-0 flex-1 space-y-2">
              <div>
                <h1 className="text-xl font-display font-bold text-foreground">
                  {employee.full_name_en}
                </h1>
                <p className="text-sm text-muted-foreground" dir="rtl">
                  {employee.full_name_ar}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <Badge variant={STATUS_VARIANTS[employee.status]}>
                  {STATUS_LABELS[employee.status]}
                </Badge>
                <Badge variant="outline" className="font-mono text-[10px]">
                  {employee.employee_code}
                </Badge>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="text-xs text-muted-foreground">{employee.position?.name ?? '—'}</span>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="text-xs text-muted-foreground">{employee.department}</span>
              </div>
            </div>

            {canMutate && (
            <div className="flex flex-shrink-0 items-center gap-2">
              <Button asChild variant="outline" size="sm">
                <Link to={`/admin/employees/${employee.id}/edit`}>
                  <Pencil className="mr-2 h-4 w-4" />
                  Edit
                </Link>
              </Button>
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <Button variant="outline" size="icon" aria-label="More actions">
                    <MoreHorizontal className="h-4 w-4" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem onClick={handleToggleStatus}>
                    <PowerOff className="mr-2 h-4 w-4" />
                    {employee.status === 'active' ? 'Mark inactive' : 'Mark active'}
                  </DropdownMenuItem>
                  {!employee.user && (
                    <DropdownMenuItem onClick={() => setAccountDialogOpen(true)}>
                      <UserPlus className="mr-2 h-4 w-4" />
                      Create login
                    </DropdownMenuItem>
                  )}
                  <DropdownMenuSeparator />
                  <DropdownMenuItem
                    onClick={() => setConfirmDelete(true)}
                    className="text-destructive focus:text-destructive"
                  >
                    <Trash2 className="mr-2 h-4 w-4" />
                    Archive
                  </DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
            </div>
            )}
          </CardContent>
        </Card>

        {/* Tabs */}
        <Tabs defaultValue="info" className="space-y-4">
          <TabsList>
            <TabsTrigger value="info">Information</TabsTrigger>
            <TabsTrigger value="projects">Projects</TabsTrigger>
            <TabsTrigger value="tasks">Tasks</TabsTrigger>
            <TabsTrigger value="timesheets">Timesheets</TabsTrigger>
            <TabsTrigger value="leave" disabled>Leave</TabsTrigger>
            {/* Salary is admin-only (BUG-002) — never shown to managers or
                engineers. Enabled as a read-only mini-payroll preview (FEAT-003). */}
            {canViewEmployeePayroll && <TabsTrigger value="salary">Salary</TabsTrigger>}
            <TabsTrigger value="documents" disabled>Documents</TabsTrigger>
          </TabsList>

          <TabsContent value="info" className="space-y-4">
            <InformationTab employee={employee} />
          </TabsContent>

          <TabsContent value="projects">
            <ProjectsTab employeeId={employee.id} />
          </TabsContent>

          <TabsContent value="tasks">
            <EmployeeTasksTab employeeId={employee.id} />
          </TabsContent>

          <TabsContent value="timesheets">
            <TimesheetsTab employeeId={employee.id} />
          </TabsContent>

          {canViewEmployeePayroll && (
            <TabsContent value="salary">
              <SalaryTab employeeId={employee.id} />
            </TabsContent>
          )}

          {(['leave', 'documents'] as const).map(key => (
            <TabsContent key={key} value={key}>
              <PlaceholderTab tabKey={key} />
            </TabsContent>
          ))}
        </Tabs>
      </div>

      {/* Archive confirmation */}
      <AlertDialog
        open={confirmDelete}
        dismissible={!deleteMutation.isPending}
        onOpenChange={setConfirmDelete}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive {employee.display_name}?</AlertDialogTitle>
            <AlertDialogDescription>
              Soft-deletes the employee row. Their timesheets, attendance, and payroll
              records remain intact for audit. You can restore them later from the
              database if needed.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={deleteMutation.isPending}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDelete}
              disabled={deleteMutation.isPending}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {deleteMutation.isPending ? 'Archiving…' : 'Archive employee'}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <CreateAccountDialog
        employee={employee}
        open={accountDialogOpen}
        onOpenChange={setAccountDialogOpen}
      />
    </Layout>
  );
}

function InformationTab({ employee }: { employee: Employee }) {
  const canSeeSalary = useCanSeeCompensation();
  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Employment</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <DetailRow icon={Building2} label="Department" value={employee.department} />
          <DetailRow icon={Briefcase} label="Position" value={employee.position?.name ?? '—'} />
          <DetailRow
            icon={Calendar}
            label="Hire date"
            value={
              employee.hire_date
                ? `${format(new Date(employee.hire_date), 'd MMM yyyy')} · ${formatTenure(employee.hire_date)}`
                : '—'
            }
          />
          <DetailRow
            icon={Calendar}
            label="Graduation date"
            value={
              employee.graduation_date
                ? `${format(new Date(employee.graduation_date), 'd MMM yyyy')} · ${formatTenure(employee.graduation_date)} experience`
                : '—'
            }
          />
          <DetailRow
            icon={IdCard}
            label="Employment type"
            value={EMPLOYMENT_LABELS[employee.employment_type]}
          />
          {canSeeSalary && typeof employee.basic_salary_egp === 'number' && (
          <DetailRow
            icon={CreditCard}
            label="Basic salary"
            value={`${employee.basic_salary_egp.toLocaleString('en-EG', {
              style: 'currency',
              currency: 'EGP',
              minimumFractionDigits: 0,
              maximumFractionDigits: 2,
            })} / month`}
          />
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-sm">Contact</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm">
          <DetailRow icon={Phone} label="Phone" value={employee.phone || '—'} />
          <DetailRow icon={MapPin} label="Address" value={employee.address || '—'} />
          <DetailRow icon={IdCard} label="National ID" value={employee.national_id || '—'} />
          <DetailRow
            icon={Users}
            label="Reports to"
            value={employee.manager?.display_name || '—'}
          />
          {employee.user ? (
            <DetailRow
              icon={Key}
              label="Login"
              value={`${employee.user.email} (${employee.user.role})`}
            />
          ) : (
            <DetailRow icon={Key} label="Login" value="No account provisioned" />
          )}
        </CardContent>
      </Card>

      {(employee.id_front_url || employee.id_back_url) && (
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">National ID images</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-4">
            {(['front', 'back'] as const).map(side => {
              const url = side === 'front' ? employee.id_front_url : employee.id_back_url;
              if (!url) return null;
              return (
                <a
                  key={side}
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="group"
                  title={`Open ID ${side} full size`}
                >
                  <div className="overflow-hidden rounded-md border">
                    <img
                      src={url}
                      alt={`National ID ${side}`}
                      className="h-28 w-44 object-cover transition-transform group-hover:scale-105"
                    />
                  </div>
                  <span className="mt-1 block text-center text-xs capitalize text-muted-foreground">
                    {side}
                  </span>
                </a>
              );
            })}
          </CardContent>
        </Card>
      )}

      {employee.notes && (
        <Card className="md:col-span-2">
          <CardHeader>
            <CardTitle className="text-sm">Notes</CardTitle>
          </CardHeader>
          <CardContent>
            <p className="whitespace-pre-wrap text-sm text-muted-foreground">
              {employee.notes}
            </p>
          </CardContent>
        </Card>
      )}
    </div>
  );
}

function DetailRow({
  icon: Icon,
  label,
  value,
}: {
  icon: typeof Building2;
  label: string;
  value: string;
}) {
  return (
    <div className="flex items-start gap-3">
      <Icon className="mt-0.5 h-4 w-4 flex-shrink-0 text-muted-foreground" aria-hidden="true" />
      <div className="min-w-0 flex-1">
        <div className="text-xs text-muted-foreground">{label}</div>
        <div className="break-words text-foreground">{value}</div>
      </div>
    </div>
  );
}

const PLACEHOLDER_COPY: Record<string, { title: string; phase: string; description: string }> = {
  projects: {
    title: 'Projects',
    phase: 'Phase 6',
    description: 'Project assignments will appear here once Project Management ships.',
  },
  timesheets: {
    title: 'Timesheets',
    phase: 'Phase 2',
    description: 'Weekly timesheets and hours summary will appear here once Time Tracking ships.',
  },
  leave: {
    title: 'Leave history',
    phase: 'a later update',
    description:
      'Leave Management has shipped — for now use Leave → Leave requests and Leave → Leave balances. A per-employee summary will land here.',
  },
  documents: {
    title: 'Documents',
    phase: 'Later phase',
    description: 'Contracts, IDs, and other employee documents will appear here.',
  },
};

function PlaceholderTab({ tabKey }: { tabKey: keyof typeof PLACEHOLDER_COPY }) {
  const copy = PLACEHOLDER_COPY[tabKey];
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">{copy.title}</CardTitle>
        <CardDescription>{copy.description}</CardDescription>
      </CardHeader>
      <CardContent>
        <div className="flex items-center gap-3 rounded-lg border border-dashed border-border bg-muted/30 p-4 text-sm text-muted-foreground">
          <FileText className="h-4 w-4" aria-hidden="true" />
          Coming in <span className="font-medium text-foreground">{copy.phase}</span>.
        </div>
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------
// Projects tab — projects the employee is currently assigned to via
// the `project_employee` pivot. Read-only from this page; editing
// project membership is a Phase 6 task.
// ----------------------------------------------------------------
function ProjectsTab({ employeeId }: { employeeId: string }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const { data, isLoading, isError, refetch, isFetching } = useEmployeeProjects(employeeId, {
    page,
    per_page: perPage,
  });

  const projects = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Assigned projects</CardTitle>
        <CardDescription>
          Projects this employee is on the active member list for. Manage assignments
          from the project detail page.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">Couldn't load projects.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : projects.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <Briefcase className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">Not assigned to any projects yet</p>
            <p className="text-xs text-muted-foreground">
              Add this employee to a project from the project detail page.
            </p>
          </div>
        ) : (
          <>
            <Table className="text-sm [&_th]:h-9 [&_th]:px-3 [&_th]:py-0 [&_td]:px-3 [&_td]:py-1.5">
              <TableHeader>
                <TableRow>
                  <TableHead className="w-[100px]">Code</TableHead>
                  <TableHead>Name</TableHead>
                  <TableHead>Client</TableHead>
                  <TableHead>Service</TableHead>
                  <TableHead>Kind</TableHead>
                  <TableHead className="w-[100px]">Status</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {projects.map(project => (
                  <TableRow key={project.id} className="h-10">
                    <TableCell className="font-mono text-xs text-muted-foreground">
                      {project.code}
                    </TableCell>
                    <TableCell className="font-medium">
                      <Link
                        to={`/admin/projects/${project.id}`}
                        className="hover:text-primary hover:underline"
                      >
                        {project.name}
                      </Link>
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {project.client?.name_en ?? '—'}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {projectServicesText(project)}
                    </TableCell>
                    <TableCell>
                      <Badge variant="outline">{project.project_kind?.name ?? '—'}</Badge>
                    </TableCell>
                    <TableCell>
                      <ProjectStatusBadge status={project.project_status} />
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <DataTablePagination
              page={page}
              perPage={perPage}
              total={total}
              totalPages={totalPages}
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              itemLabel={{ singular: 'project', plural: 'projects' }}
              disabled={isFetching}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

// ----------------------------------------------------------------
// Timesheets tab — weekly timesheets owned by this employee, newest
// first. Each row links to the timesheet grid for review.
// ----------------------------------------------------------------
function TimesheetsTab({ employeeId }: { employeeId: string }) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(10);

  const { data, isLoading, isError, refetch, isFetching } = useEmployeeTimesheets(employeeId, {
    page,
    per_page: perPage,
  });

  const timesheets = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">Weekly timesheets</CardTitle>
        <CardDescription>
          Newest first. Click a row to open the full grid for that week.
        </CardDescription>
      </CardHeader>
      <CardContent className="p-0">
        {isLoading ? (
          <div className="space-y-2 p-4">
            {Array.from({ length: 4 }).map((_, i) => (
              <Skeleton key={i} className="h-8 w-full" />
            ))}
          </div>
        ) : isError ? (
          <div className="flex flex-col items-center gap-3 py-8 text-center">
            <p className="text-sm text-muted-foreground">Couldn't load timesheets.</p>
            <Button variant="outline" size="sm" onClick={() => refetch()}>
              Try again
            </Button>
          </div>
        ) : timesheets.length === 0 ? (
          <div className="flex flex-col items-center gap-2 py-10 text-center">
            <Calendar className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
            <p className="text-sm font-medium text-foreground">No timesheets yet</p>
            <p className="text-xs text-muted-foreground">
              Weekly timesheets will appear here once this employee starts logging hours.
            </p>
          </div>
        ) : (
          <>
            <Table className="text-sm [&_th]:h-9 [&_th]:px-3 [&_th]:py-0 [&_td]:px-3 [&_td]:py-1.5">
              <TableHeader>
                <TableRow>
                  <TableHead>Week</TableHead>
                  <TableHead className="text-right">Hours</TableHead>
                  <TableHead className="text-right">Overtime</TableHead>
                  <TableHead className="w-[120px]">Status</TableHead>
                  <TableHead className="w-[140px]">Submitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {timesheets.map(timesheet => (
                  <TableRow key={timesheet.id} className="h-10">
                    <TableCell>
                      <Link
                        to={`/timesheets/${timesheet.id}/edit`}
                        className="font-medium hover:text-primary hover:underline"
                      >
                        {segmentLabel(timesheet.week_start_date, timesheet.week_end_date)}
                      </Link>
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatDuration(Number(timesheet.total_hours ?? 0))}
                    </TableCell>
                    <TableCell className="text-right font-mono">
                      {formatDuration(Number(timesheet.total_overtime ?? 0))}
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={
                          timesheet.status === 'approved'
                            ? 'default'
                            : timesheet.status === 'rejected'
                              ? 'destructive'
                              : timesheet.status === 'submitted'
                                ? 'outline'
                                : 'secondary'
                        }
                      >
                        {timesheet.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-xs text-muted-foreground">
                      {timesheet.submitted_at
                        ? format(parseISO(timesheet.submitted_at), 'd MMM, HH:mm')
                        : '—'}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>

            <DataTablePagination
              page={page}
              perPage={perPage}
              total={total}
              totalPages={totalPages}
              onPageChange={setPage}
              onPerPageChange={setPerPage}
              itemLabel={{ singular: 'timesheet', plural: 'timesheets' }}
              disabled={isFetching}
            />
          </>
        )}
      </CardContent>
    </Card>
  );
}

function CreateAccountDialog({
  employee,
  open,
  onOpenChange,
}: {
  employee: Employee;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const mutation = useCreateEmployeeAccount();
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<'user' | 'manager' | 'admin'>('user');
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    setError(null);

    if (!email) {
      setError('Email is required.');
      return;
    }

    mutation.mutate(
      { id: employee.id, payload: { email, role } },
      {
        onSuccess: () => {
          toast.success(`Login created for ${employee.display_name}.`);
          onOpenChange(false);
          setEmail('');
          setRole('user');
        },
        onError: err => {
          if (err instanceof LaravelApiError) {
            setError(err.message);
          } else {
            setError(err instanceof Error ? err.message : 'Something went wrong.');
          }
        },
      },
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Create login</DialogTitle>
            <DialogDescription>
              Provision a user account for {employee.display_name}. They'll receive a
              temporary password they can change after logging in.
            </DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-4">
            <div className="space-y-1.5">
              <Label htmlFor="account-email">Email</Label>
              <Input
                id="account-email"
                type="email"
                value={email}
                onChange={event => setEmail(event.target.value)}
                required
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="account-role">Role</Label>
              <Select value={role} onValueChange={value => setRole(value as 'user' | 'manager' | 'admin')}>
                <SelectTrigger id="account-role">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="user">Engineer</SelectItem>
                  <SelectItem value="manager">Manager</SelectItem>
                  <SelectItem value="admin">Admin</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {error && <p className="text-xs text-destructive">{error}</p>}
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
              disabled={mutation.isPending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={mutation.isPending}>
              {mutation.isPending ? 'Creating…' : 'Create login'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DetailSkeleton() {
  return (
    <div className="space-y-6">
      <Card>
        <CardContent className="flex gap-6 p-6">
          <Skeleton className="h-20 w-20 rounded-full" />
          <div className="flex-1 space-y-2">
            <Skeleton className="h-6 w-48" />
            <Skeleton className="h-4 w-32" />
            <Skeleton className="h-5 w-64" />
          </div>
        </CardContent>
      </Card>
      <Skeleton className="h-10 w-96" />
      <div className="grid gap-4 md:grid-cols-2">
        <Skeleton className="h-64" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}

function projectServicesText(project: {
  service?: { name_en: string } | null;
  services?: Array<{ name_en: string }>;
}): string {
  const services = project.services?.length ? project.services : (project.service ? [project.service] : []);
  if (services.length === 0) return '—';
  if (services.length <= 2) return services.map(service => service.name_en).join(', ');

  return `${services.slice(0, 2).map(service => service.name_en).join(', ')} +${services.length - 2} more`;
}
