/**
 * Admin / manager review page — `/admin/timesheets`.
 *
 * Lists timesheets across employees with filters by status / month /
 * year, and per-row Approve / Reject actions for submitted ones.
 *
 * The Excel export and bulk-approve flow are deferred to the Monthly
 * Summary page (Phase 2 Task 02-06).
 */

import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Download,
  Eye,
  Search,
  XCircle,
} from 'lucide-react';
import { format, parseISO } from 'date-fns';
import { toast } from 'sonner';

import { Input } from '@/components/ui/input';
import { exportRowsToCsv } from '@/utils/csv';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { useAreaPath } from '@/hooks/useAreaPath';
import { DataTablePagination } from '@/components/common/DataTablePagination';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';

import {
  useApproveTimesheet,
  useRejectTimesheet,
  useTimesheetsList,
} from '@/hooks/useTimesheets';
import { useProjectsList, useProjectMembers } from '@/hooks/useProjects';
import { useAuth } from '@/contexts/AuthContext';
import type { Timesheet, TimesheetStatus } from '@/types/timesheet';

const ALL = '__all__';

/** Date <-> 'YYYY-MM-DD' helper. */
function toIsoDate(date: Date | undefined): string | undefined {
  return date ? date.toISOString().slice(0, 10) : undefined;
}

const STATUS_VARIANTS: Record<TimesheetStatus, 'default' | 'secondary' | 'outline' | 'destructive'> = {
  draft: 'secondary',
  submitted: 'outline',
  approved: 'default',
  rejected: 'destructive',
};

const STATUS_LABELS: Record<TimesheetStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
};

const MONTHS = [
  { value: 1, label: 'January' },
  { value: 2, label: 'February' },
  { value: 3, label: 'March' },
  { value: 4, label: 'April' },
  { value: 5, label: 'May' },
  { value: 6, label: 'June' },
  { value: 7, label: 'July' },
  { value: 8, label: 'August' },
  { value: 9, label: 'September' },
  { value: 10, label: 'October' },
  { value: 11, label: 'November' },
  { value: 12, label: 'December' },
];

export default function AdminTimesheetsListPage() {
  const { user } = useAuth();
  const { area } = useAreaPath();
  const isManager = user?.role === 'manager';
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  // Default to showing everything (FEAT-007) — all months, all statuses —
  // rather than the previous current-month / submitted-only narrow view.
  const [month, setMonth] = useState<number | 'all'>('all');
  const [status, setStatus] = useState<TimesheetStatus | 'all'>('all');
  const [projectId, setProjectId] = useState<string | undefined>(undefined);
  const [employeeId, setEmployeeId] = useState<string | undefined>(undefined);
  const [dateFrom, setDateFrom] = useState<Date | null>(null);
  const [dateTo, setDateTo] = useState<Date | null>(null);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [perPage, setPerPage] = useState(25);

  // Any filter change should return the user to page 1 — otherwise
  // flipping from "January, page 3" to "February" could land them on
  // an empty page.
  const resetToFirstPage = () => setPage(1);

  // Debounce the free-text search into the query params (server-side).
  useEffect(() => {
    const t = setTimeout(() => {
      setSearch(searchInput.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [searchInput]);

  // Project members power the engineer dropdown — only fetched once a
  // project is selected (the hook self-disables while the id is undefined).
  const { data: projects } = useProjectsList({ per_page: 100 });
  const { data: members } = useProjectMembers(projectId, { per_page: 100 });

  const params = useMemo(
    () => ({
      year,
      ...(month === 'all' ? {} : { month }),
      ...(status === 'all' ? {} : { status }),
      ...(projectId ? { project_id: projectId } : {}),
      ...(employeeId ? { employee_id: employeeId } : {}),
      ...(dateFrom ? { date_from: toIsoDate(dateFrom) } : {}),
      ...(dateTo ? { date_to: toIsoDate(dateTo) } : {}),
      ...(search ? { search } : {}),
      page,
      per_page: perPage,
    }),
    [year, month, status, projectId, employeeId, dateFrom, dateTo, search, page, perPage],
  );

  const { data, isLoading, isError, refetch, isFetching } = useTimesheetsList(params);
  const approveMutation = useApproveTimesheet();
  const rejectMutation = useRejectTimesheet();

  const [pendingApprove, setPendingApprove] = useState<Timesheet | null>(null);
  const [pendingReject, setPendingReject] = useState<Timesheet | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  // Search, project, employee and date-range are now all applied
  // server-side, so the page already holds exactly the rows we want.
  const timesheets = useMemo(() => data?.data ?? [], [data]);

  // Changing the project invalidates an engineer selection (those engineers
  // may not belong to the new project).
  function handleProjectChange(value: string) {
    setProjectId(value === ALL ? undefined : value);
    setEmployeeId(undefined);
    resetToFirstPage();
  }

  const totalPages = data?.meta?.last_page ?? 1;
  const total = data?.meta?.total ?? 0;

  const handleExport = () => {
    if (timesheets.length === 0) {
      toast.info('Nothing to export on this page.');
      return;
    }
    exportRowsToCsv(`timesheets-${year}-${month === 'all' ? 'all' : month}`, timesheets, [
      { header: 'Employee', value: t => t.employee?.display_name ?? '' },
      { header: 'Employee code', value: t => t.employee?.employee_code ?? '' },
      { header: 'Department', value: t => t.employee?.department ?? '' },
      { header: 'Week start', value: t => t.week_start_date },
      { header: 'Week end', value: t => t.week_end_date },
      { header: 'Total hours', value: t => t.total_hours },
      { header: 'Total overtime', value: t => t.total_overtime },
      { header: 'Status', value: t => t.status },
      { header: 'Submitted', value: t => t.submitted_at ?? '' },
    ]);
    toast.success(`Exported ${timesheets.length} ${timesheets.length === 1 ? 'timesheet' : 'timesheets'}.`);
  };

  const stats = useMemo(() => {
    const submitted = timesheets.filter(t => t.status === 'submitted').length;
    const approved = timesheets.filter(t => t.status === 'approved').length;
    const rejected = timesheets.filter(t => t.status === 'rejected').length;
    const totalHours = timesheets.reduce((sum, t) => sum + t.total_hours, 0);
    return { submitted, approved, rejected, totalHours };
  }, [timesheets]);

  const handleApprove = () => {
    if (!pendingApprove) return;
    const target = pendingApprove;
    approveMutation.mutate(target.id, {
      onSuccess: () => {
        toast.success(`${target.employee?.display_name ?? 'Timesheet'} approved.`);
        setPendingApprove(null);
      },
      onError: error => {
        toast.error(error instanceof Error ? error.message : 'Approval failed.');
      },
    });
  };

  const handleReject = () => {
    if (!pendingReject) return;
    if (rejectReason.trim().length < 5) {
      toast.error('Please write a reason (at least 5 characters).');
      return;
    }
    const target = pendingReject;
    rejectMutation.mutate(
      { id: target.id, reason: rejectReason.trim() },
      {
        onSuccess: () => {
          toast.success(`${target.employee?.display_name ?? 'Timesheet'} sent back.`);
          setPendingReject(null);
          setRejectReason('');
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Rejection failed.');
        },
      },
    );
  };

  return (
    <AdminLayout title="Timesheets">
      <div className="space-y-6">
        {isManager && (
          <p className="text-xs text-muted-foreground">
            Showing timesheets for your direct reports plus engineers on the projects you manage.
          </p>
        )}

        {/* Search + export bar */}
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative flex-1 sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              placeholder="Search by employee name or code…"
              value={searchInput}
              onChange={e => setSearchInput(e.target.value)}
              className="pl-9"
              aria-label="Search timesheets"
            />
          </div>
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>

        {/* Stats strip */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Submitted" value={stats.submitted} hint="awaiting review" />
          <StatCard label="Approved" value={stats.approved} hint="locked" />
          <StatCard label="Rejected" value={stats.rejected} hint="sent back" />
          <StatCard label="Total hours" value={stats.totalHours.toFixed(1)} hint="this filter" />
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs">Year</Label>
              <Select
                value={String(year)}
                onValueChange={value => {
                  setYear(Number(value));
                  resetToFirstPage();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[year - 1, year, year + 1].map(y => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Month</Label>
              <Select
                value={String(month)}
                onValueChange={value => {
                  setMonth(value === 'all' ? 'all' : Number(value));
                  resetToFirstPage();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All months</SelectItem>
                  {MONTHS.map(m => (
                    <SelectItem key={m.value} value={String(m.value)}>
                      {m.label}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Status</Label>
              <Select
                value={status}
                onValueChange={value => {
                  setStatus(value as TimesheetStatus | 'all');
                  resetToFirstPage();
                }}
              >
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="all">All</SelectItem>
                  <SelectItem value="draft">Draft</SelectItem>
                  <SelectItem value="submitted">Submitted (pending)</SelectItem>
                  <SelectItem value="approved">Approved</SelectItem>
                  <SelectItem value="rejected">Rejected</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Project</Label>
              <Select value={projectId ?? ALL} onValueChange={handleProjectChange}>
                <SelectTrigger>
                  <SelectValue placeholder="All projects" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>All projects</SelectItem>
                  {projects?.data.map(p => (
                    <SelectItem key={p.id} value={p.id}>
                      {p.code} — {p.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Engineer</Label>
              <Select
                value={employeeId ?? ALL}
                onValueChange={value => {
                  setEmployeeId(value === ALL ? undefined : value);
                  resetToFirstPage();
                }}
                disabled={!projectId}
              >
                <SelectTrigger>
                  <SelectValue placeholder={projectId ? 'Any engineer' : 'Select a project first'} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={ALL}>Any engineer</SelectItem>
                  {members?.data.map(m => (
                    <SelectItem key={m.id} value={m.id}>
                      {m.display_name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Week from</Label>
              <DatePickerInput
                value={dateFrom}
                onChange={date => {
                  setDateFrom(date ?? null);
                  resetToFirstPage();
                }}
                placeholder="Any start"
                maxDate={dateTo ?? undefined}
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Week to</Label>
              <DatePickerInput
                value={dateTo}
                onChange={date => {
                  setDateTo(date ?? null);
                  resetToFirstPage();
                }}
                placeholder="Any end"
                minDate={dateFrom ?? undefined}
              />
            </div>
          </CardContent>
        </Card>

        {/* Table */}
        <Card>
          <CardContent className="p-0">
            {isLoading ? (
              <ListSkeleton />
            ) : isError ? (
              <div className="p-8 text-center">
                <Alert variant="destructive">
                  <AlertTitle>Couldn't load timesheets</AlertTitle>
                  <AlertDescription>
                    The server isn't responding.{' '}
                    <button
                      type="button"
                      onClick={() => refetch()}
                      className="underline underline-offset-2"
                    >
                      Try again
                    </button>
                    .
                  </AlertDescription>
                </Alert>
              </div>
            ) : timesheets.length === 0 ? (
              <div className="p-12 text-center text-sm text-muted-foreground">
                No timesheets match these filters.
              </div>
            ) : (
              <div className={isFetching ? 'opacity-70 transition-opacity' : ''}>
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead>Employee</TableHead>
                      <TableHead>Week</TableHead>
                      <TableHead className="text-right">Hours</TableHead>
                      <TableHead className="text-right">OT</TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {timesheets.map(timesheet => (
                      <TableRow key={timesheet.id}>
                        <TableCell>
                          <div className="font-medium">
                            {timesheet.employee?.display_name ?? '—'}
                          </div>
                          <div className="text-xs text-muted-foreground">
                            {timesheet.employee?.employee_code} · {timesheet.employee?.department}
                          </div>
                        </TableCell>
                        <TableCell className="text-sm">
                          {format(parseISO(timesheet.week_start_date), 'd MMM')} –{' '}
                          {format(parseISO(timesheet.week_end_date), 'd MMM yyyy')}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {timesheet.total_hours.toFixed(1)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {timesheet.total_overtime.toFixed(1)}
                        </TableCell>
                        <TableCell>
                          <Badge variant={STATUS_VARIANTS[timesheet.status]}>
                            {STATUS_LABELS[timesheet.status]}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-xs text-muted-foreground">
                          {timesheet.submitted_at
                            ? format(parseISO(timesheet.submitted_at), 'd MMM, HH:mm')
                            : '—'}
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="flex justify-end gap-1">
                            <Button asChild variant="ghost" size="icon" aria-label="View">
                              <Link to={area(`/timesheets/${timesheet.id}/edit`)}>
                                <Eye className="h-4 w-4" />
                              </Link>
                            </Button>
                            {timesheet.status === 'submitted' && (
                              <>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Approve"
                                  onClick={() => setPendingApprove(timesheet)}
                                  disabled={approveMutation.isPending}
                                >
                                  <CheckCircle2 className="h-4 w-4 text-green-600" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  aria-label="Reject"
                                  onClick={() => setPendingReject(timesheet)}
                                  disabled={rejectMutation.isPending}
                                >
                                  <XCircle className="h-4 w-4 text-destructive" />
                                </Button>
                              </>
                            )}
                          </div>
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
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      <Dialog
        open={pendingApprove !== null}
        onOpenChange={open => {
          if (!open) setPendingApprove(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Approve timesheet</DialogTitle>
            <DialogDescription>
              Approving {pendingApprove?.employee?.display_name ?? 'this timesheet'} —{' '}
              <span className="font-mono">
                {pendingApprove ? `${pendingApprove.total_hours} hours` : ''}
                {pendingApprove && Number(pendingApprove.total_overtime) > 0
                  ? ` + ${pendingApprove.total_overtime} OT`
                  : ''}
              </span>
              . Once approved the week is locked and feeds payroll — the engineer
              can't edit it unless you send it back first.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => setPendingApprove(null)}
              disabled={approveMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={handleApprove}
              disabled={approveMutation.isPending}
            >
              {approveMutation.isPending ? 'Approving…' : 'Approve'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog
        open={pendingReject !== null}
        onOpenChange={open => {
          if (!open) {
            setPendingReject(null);
            setRejectReason('');
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Reject timesheet</DialogTitle>
            <DialogDescription>
              Sending {pendingReject?.employee?.display_name}'s timesheet back to draft. Tell them
              what to fix — they'll see the reason on their timesheet card.
            </DialogDescription>
          </DialogHeader>
          <Textarea
            rows={4}
            placeholder="e.g. Hours on Tuesday don't match the BLD03 site report — please confirm and resubmit."
            value={rejectReason}
            onChange={event => setRejectReason(event.target.value)}
          />
          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setPendingReject(null);
                setRejectReason('');
              }}
              disabled={rejectMutation.isPending}
            >
              Cancel
            </Button>
            <Button
              onClick={handleReject}
              disabled={rejectMutation.isPending || rejectReason.trim().length < 5}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {rejectMutation.isPending ? 'Sending back…' : 'Reject'}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </AdminLayout>
  );
}

function StatCard({ label, value, hint }: { label: string; value: number | string; hint: string }) {
  return (
    <Card>
      <CardContent className="p-4">
        <div className="text-xs uppercase tracking-wide text-muted-foreground">{label}</div>
        <div className="mt-1 text-2xl font-semibold text-foreground">{value}</div>
        <div className="mt-1 text-xs text-muted-foreground">{hint}</div>
      </CardContent>
    </Card>
  );
}

function ListSkeleton() {
  return (
    <div className="space-y-2 p-4">
      {Array.from({ length: 6 }).map((_, i) => (
        <div key={i} className="flex items-center gap-4">
          <Skeleton className="h-10 flex-1" />
          <Skeleton className="h-6 w-20" />
          <Skeleton className="h-8 w-20" />
        </div>
      ))}
    </div>
  );
}
