/**
 * Phase 1 Task 01-04 — Employees list page
 *
 * - Header with "Add employee" CTA
 * - Search (debounced 300 ms) + Department + Status + Employment type filters
 * - Sort by clicking column headers
 * - Pagination footer
 * - Skeleton loading, empty state, error state with retry
 * - Delete confirmation via AlertDialog
 *
 * Manager / engineer scoping is enforced on the backend by
 * `EmployeePolicy`. The frontend only adapts the action menu
 * visibility — currently the route guard only lets admins in, so the
 * Edit / Delete actions are always shown.
 */

import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Download,
  Eye,
  KeyRound,
  MoreHorizontal,
  Pencil,
  Plus,
  PowerOff,
  Search,
  Trash2,
  UserCog,
  Users,
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

import { exportRowsToCsv } from '@/utils/csv';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { AccountantLayout } from '@/components/layout/AccountantLayout';
import { useCanSeeCompensation, usePermission } from '@/hooks/usePermission';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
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
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { cn } from '@/lib/utils';

import {
  useDeleteEmployee,
  useEmployeesList,
  useToggleEmployeeStatus,
} from '@/hooks/useEmployees';
import { useAreaPath } from '@/hooks/useAreaPath';
import { useAuth } from '@/contexts/AuthContext';
import {
  EMPLOYEE_DEPARTMENTS,
  type Employee,
  type EmployeeListParams,
  type EmployeeRole,
  type EmployeeStatus,
  type EmploymentType,
} from '@/types/employee';

type SortKey = NonNullable<EmployeeListParams['sort']>;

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

const EMPLOYMENT_LABELS: Record<EmploymentType, string> = {
  full_time: 'Full Time',
  part_time: 'Part Time',
  contract: 'Contract',
};

export default function EmployeesListPage() {
  const navigate = useNavigate();
  const { area } = useAreaPath();
  const { user } = useAuth();
  // This page is shared between /admin/employees and /manager/employees.
  // Managers are view-only here (BUG-002): the mutating affordances —
  // "Add employee" and the per-row actions column — are admin only. The
  // backend (EmployeePolicy + EmployeeService scoping) is the real gate;
  // this just stops offering managers actions that would 403.
  const isAdmin = user?.role === 'admin';
  const isAccountant = user?.role === 'accountant';
  const Layout = isAccountant ? AccountantLayout : AdminLayout;
  const canSeeSalary = useCanSeeCompensation();
  const canViewEmployees = usePermission('employees.view');
  const canCreateEmployees = isAdmin && canViewEmployees;

  // Filter + pagination state
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [department, setDepartment] = useState<string>('all');
  const [status, setStatus] = useState<EmployeeStatus | 'all'>('all');
  const [employmentType, setEmploymentType] = useState<EmploymentType | 'all'>('all');
  // Filters by the linked user account's role — employees without a login
  // won't match any specific role (the backend scopes via whereHas('user')).
  const [role, setRole] = useState<EmployeeRole | 'all'>('all');
  const [sort, setSort] = useState<SortKey>('created_at');
  const [direction, setDirection] = useState<'asc' | 'desc'>('desc');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // Debounce search → 300 ms
  useEffect(() => {
    const handle = setTimeout(() => {
      setDebouncedSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(handle);
  }, [searchInput]);

  const params = useMemo<EmployeeListParams>(
    () => ({
      search: debouncedSearch || undefined,
      department: department === 'all' ? undefined : department,
      status: status === 'all' ? undefined : status,
      employment_type: employmentType === 'all' ? undefined : employmentType,
      role: role === 'all' ? undefined : role,
      sort,
      direction,
      page,
      per_page: perPage,
    }),
    [debouncedSearch, department, status, employmentType, role, sort, direction, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useEmployeesList(params);
  const deleteMutation = useDeleteEmployee();
  const toggleStatusMutation = useToggleEmployeeStatus();

  // Confirm-delete modal
  const [pendingDelete, setPendingDelete] = useState<Employee | null>(null);

  const handleSort = (key: SortKey) => {
    if (sort === key) {
      setDirection(direction === 'asc' ? 'desc' : 'asc');
    } else {
      setSort(key);
      setDirection('asc');
    }
    setPage(1);
  };

  const handleDelete = () => {
    if (!pendingDelete) return;
    const target = pendingDelete;
    deleteMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.display_name} archived.`);
        setPendingDelete(null);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to delete employee.');
      },
    });
  };

  const handleToggleStatus = (employee: Employee) => {
    toggleStatusMutation.mutate(employee.id, {
      onSuccess: updated => {
        toast.success(`${updated.display_name} marked as ${STATUS_LABELS[updated.status]}.`);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Failed to update status.');
      },
    });
  };

  const employees = data?.data ?? [];
  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  // CSV export — dumps the currently-loaded page respecting active
  // filters. Bump `per_page` to 100 for a full export.
  const handleExport = () => {
    if (employees.length === 0) {
      toast.info('Nothing to export on this page.');
      return;
    }
    exportRowsToCsv('employees', employees, [
      { header: 'Code', value: e => e.employee_code },
      { header: 'Name (English)', value: e => e.full_name_en },
      { header: 'Name (Arabic)', value: e => e.full_name_ar },
      { header: 'Department', value: e => e.department },
      { header: 'Position', value: e => e.position?.name ?? '' },
      { header: 'Employment type', value: e => e.employment_type },
      { header: 'Hire date', value: e => e.hire_date ?? '' },
      ...(canSeeSalary
        ? [{ header: 'Basic salary (EGP)', value: (e: typeof employees[number]) => e.basic_salary_egp }]
        : []),
      { header: 'Phone', value: e => e.phone ?? '' },
      { header: 'National ID', value: e => e.national_id ?? '' },
      { header: 'Status', value: e => e.status },
    ]);
    toast.success(`Exported ${employees.length} ${employees.length === 1 ? 'employee' : 'employees'}.`);
  };

  return (
    <Layout title="Employees">
      <div className="space-y-6">
        {/* Header */}
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-muted-foreground">
              {isLoading
                ? 'Loading…'
                : `${total} ${total === 1 ? 'employee' : 'employees'} total`}
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button variant="outline" onClick={handleExport}>
              <Download className="mr-2 h-4 w-4" />
              Export
            </Button>
            {canCreateEmployees && (
              <Button asChild>
                <Link to="/admin/employees/new">
                  <Plus className="mr-2 h-4 w-4" />
                  Add employee
                </Link>
              </Button>
            )}
          </div>
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                placeholder="Search by name or code…"
                value={searchInput}
                onChange={event => setSearchInput(event.target.value)}
                className="pl-9"
                aria-label="Search employees"
              />
            </div>

            <Select value={department} onValueChange={value => { setDepartment(value); setPage(1); }}>
              <SelectTrigger aria-label="Filter by department">
                <SelectValue placeholder="All departments" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All departments</SelectItem>
                {EMPLOYEE_DEPARTMENTS.map(dept => (
                  <SelectItem key={dept} value={dept}>
                    {dept}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select
              value={status}
              onValueChange={value => {
                setStatus(value as EmployeeStatus | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                <SelectItem value="active">Active</SelectItem>
                <SelectItem value="inactive">Inactive</SelectItem>
                <SelectItem value="terminated">Terminated</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={employmentType}
              onValueChange={value => {
                setEmploymentType(value as EmploymentType | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by employment type">
                <SelectValue placeholder="All employment types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All employment types</SelectItem>
                <SelectItem value="full_time">Full Time</SelectItem>
                <SelectItem value="part_time">Part Time</SelectItem>
                <SelectItem value="contract">Contract</SelectItem>
              </SelectContent>
            </Select>

            <Select
              value={role}
              onValueChange={value => {
                setRole(value as EmployeeRole | 'all');
                setPage(1);
              }}
            >
              <SelectTrigger aria-label="Filter by role">
                <SelectValue placeholder="All roles" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All roles</SelectItem>
                <SelectItem value="user">Engineer</SelectItem>
                <SelectItem value="manager">Manager</SelectItem>
                <SelectItem value="admin">Admin</SelectItem>
              </SelectContent>
            </Select>
          </CardContent>
        </Card>

        {/* Table / states */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <ErrorState onRetry={() => refetch()} />
            ) : employees.length === 0 ? (
              <EmptyState
                filtered={Boolean(debouncedSearch || department !== 'all' || status !== 'all' || employmentType !== 'all' || role !== 'all')}
                canCreate={canCreateEmployees}
              />
            ) : (
              <div className={cn('overflow-x-auto', isFetching && 'opacity-70 transition-opacity')}>
                {/* Desktop table */}
                <Table className="hidden md:table">
                  <TableHeader>
                    <TableRow>
                      <SortableHead label="Code" sortKey="employee_code" current={sort} direction={direction} onSort={handleSort} />
                      <SortableHead label="Name" sortKey="full_name_en" current={sort} direction={direction} onSort={handleSort} />
                      <SortableHead label="Department" sortKey="department" current={sort} direction={direction} onSort={handleSort} />
                      <TableHead>Position</TableHead>
                      <SortableHead label="Hire date" sortKey="hire_date" current={sort} direction={direction} onSort={handleSort} />
                      <SortableHead label="Status" sortKey="status" current={sort} direction={direction} onSort={handleSort} />
                      {isAdmin && <TableHead className="w-[60px]" />}
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {employees.map(employee => (
                      <TableRow
                        key={employee.id}
                        className="cursor-pointer"
                        onClick={() => navigate(area(`/employees/${employee.id}`))}
                      >
                        <TableCell className="font-mono text-xs text-muted-foreground">
                          {employee.employee_code}
                        </TableCell>
                        <TableCell>
                          <div className="flex items-center gap-3">
                            <Avatar className="h-8 w-8 flex-shrink-0">
                              <AvatarImage
                                src={(employee as Record<string, unknown>).avatar_url as string | undefined}
                                alt={employee.full_name_en}
                              />
                              <AvatarFallback className="bg-primary/10 text-[10px] font-medium text-primary">
                                {employee.full_name_en
                                  .split(/\s+/)
                                  .map(w => w.charAt(0))
                                  .join('')
                                  .slice(0, 2)
                                  .toUpperCase()}
                              </AvatarFallback>
                            </Avatar>
                            <div className="min-w-0">
                              <div className="font-medium truncate">{employee.full_name_en}</div>
                              <div className="text-xs text-muted-foreground truncate">{employee.full_name_ar}</div>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell>{employee.department}</TableCell>
                        <TableCell className="text-muted-foreground">{employee.position?.name ?? '—'}</TableCell>
                        <TableCell className="text-muted-foreground">
                          {employee.hire_date ? format(new Date(employee.hire_date), 'd MMM yyyy') : '—'}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANTS[employee.status]}>
                            {STATUS_LABELS[employee.status]}
                          </Badge>
                          <span className="ml-1 text-[10px] text-muted-foreground">
                            · {EMPLOYMENT_LABELS[employee.employment_type]}
                          </span>
                        </TableCell>
                        {isAdmin && (
                          <TableCell onClick={event => event.stopPropagation()}>
                            <RowActions
                              employee={employee}
                              onToggleStatus={() => handleToggleStatus(employee)}
                              onDelete={() => setPendingDelete(employee)}
                            />
                          </TableCell>
                        )}
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {/* Mobile cards */}
                <div className="space-y-3 p-3 md:hidden">
                  {employees.map(employee => (
                    <button
                      key={employee.id}
                      type="button"
                      onClick={() => navigate(`/admin/employees/${employee.id}`)}
                      className="w-full rounded-lg border border-border bg-card p-4 text-left transition-colors hover:border-primary/40"
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium">{employee.full_name_en}</div>
                          <div className="text-xs text-muted-foreground">{employee.full_name_ar}</div>
                          <div className="mt-1 font-mono text-xs text-muted-foreground">
                            {employee.employee_code}
                          </div>
                        </div>
                        <Badge variant={STATUS_VARIANTS[employee.status]}>
                          {STATUS_LABELS[employee.status]}
                        </Badge>
                      </div>
                      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground">
                        <span>{employee.department}</span>
                        <span>·</span>
                        <span>{employee.position?.name ?? '—'}</span>
                        <span>·</span>
                        <span>{EMPLOYMENT_LABELS[employee.employment_type]}</span>
                      </div>
                    </button>
                  ))}
                </div>

                {/* Pagination footer */}
                <DataTablePagination
                  page={page}
                  perPage={perPage}
                  total={total}
                  totalPages={totalPages}
                  onPageChange={setPage}
                  onPerPageChange={setPerPage}
                  itemLabel={{ singular: 'employee', plural: 'employees' }}
                  disabled={isFetching}
                />
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <AlertDialog
        open={pendingDelete !== null}
        dismissible={!deleteMutation.isPending}
        onOpenChange={open => !open && setPendingDelete(null)}
      >
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Archive employee?</AlertDialogTitle>
            <AlertDialogDescription>
              This will soft-delete <strong>{pendingDelete?.display_name}</strong>. Their
              historical timesheets, attendance, and payroll records remain intact —
              only the employee row is hidden from lists.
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
    </Layout>
  );
}

function SortableHead({
  label,
  sortKey,
  current,
  direction,
  onSort,
}: {
  label: string;
  sortKey: SortKey;
  current: SortKey;
  direction: 'asc' | 'desc';
  onSort: (key: SortKey) => void;
}) {
  const isActive = current === sortKey;
  const Icon = isActive ? (direction === 'asc' ? ArrowUp : ArrowDown) : ChevronsUpDown;
  return (
    <TableHead>
      <button
        type="button"
        onClick={() => onSort(sortKey)}
        className={cn(
          'inline-flex items-center gap-1 text-xs font-medium uppercase tracking-wide transition-colors',
          isActive ? 'text-foreground' : 'text-muted-foreground hover:text-foreground',
        )}
      >
        {label}
        <Icon className="h-3 w-3" />
      </button>
    </TableHead>
  );
}

function RowActions({
  employee,
  onToggleStatus,
  onDelete,
}: {
  employee: Employee;
  onToggleStatus: () => void;
  onDelete: () => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon" aria-label="Open employee actions">
          <MoreHorizontal className="h-4 w-4" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem asChild>
          <Link to={`/admin/employees/${employee.id}`}>
            <Eye className="mr-2 h-4 w-4" />
            View profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link to={`/admin/employees/${employee.id}/edit`}>
            <Pencil className="mr-2 h-4 w-4" />
            Edit
          </Link>
        </DropdownMenuItem>
        {/* Create Login — only when no user account is linked */}
        {!employee.user && (
          <DropdownMenuItem asChild>
            <Link to={`/admin/employees/${employee.id}`}>
              <KeyRound className="mr-2 h-4 w-4" />
              Create Login
            </Link>
          </DropdownMenuItem>
        )}
        <DropdownMenuItem onClick={onToggleStatus}>
          <PowerOff className="mr-2 h-4 w-4" />
          {employee.status === 'active' ? 'Mark inactive' : 'Mark active'}
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          onClick={onDelete}
          className="text-destructive focus:text-destructive"
        >
          <Trash2 className="mr-2 h-4 w-4" />
          Archive
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-3 p-4">
      {Array.from({ length: 8 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-8 w-20" />
          <Skeleton className="h-8 flex-1" />
          <Skeleton className="h-8 w-32" />
          <Skeleton className="h-6 w-16 rounded-full" />
          <Skeleton className="h-8 w-8 rounded" />
        </div>
      ))}
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load employees. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function EmptyState({ filtered, canCreate }: { filtered: boolean; canCreate: boolean }) {
  return (
    <div className="flex flex-col items-center gap-4 py-12 text-center">
      <div className="rounded-full bg-muted p-4">
        <Users className="h-8 w-8 text-muted-foreground" aria-hidden="true" />
      </div>
      <div>
        <h3 className="font-medium text-foreground">
          {filtered ? 'No employees match your filters' : 'No employees yet'}
        </h3>
        <p className="mt-1 text-sm text-muted-foreground">
          {filtered
            ? 'Try clearing one of the filters above.'
            : canCreate
              ? 'Add your first employee to get started.'
              : 'No employees are in your reach yet.'}
        </p>
      </div>
      {/* Add employee is admin-only (EmployeePolicy::create) — mirrors the
          header CTA's isAdmin gate above so managers with an empty reach
          don't get a dead-end button. */}
      {!filtered && canCreate && (
        <Button asChild>
          <Link to="/admin/employees/new">
            <UserCog className="mr-2 h-4 w-4" />
            Add first employee
          </Link>
        </Button>
      )}
    </div>
  );
}
