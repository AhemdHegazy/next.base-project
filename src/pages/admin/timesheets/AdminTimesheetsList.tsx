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
import { SearchableSelect } from '@/components/ui/searchable-select';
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
import { useAllProjects, useProjectMembers } from '@/hooks/useProjects';
import { useEmployeeFilterOptions } from '@/hooks/useEmployees';
import { useAuth } from '@/contexts/AuthContext';
import type { Timesheet, TimesheetStatus } from '@/types/timesheet';
import { toLocalDateString } from '@/utils/localDate';
import { AnimatedNumber } from '@/components/common/AnimatedNumber';
import { cn } from '@/lib/utils';
import { timesheetListHours, timesheetListStats, timesheetListStatsFromKpis } from '@/utils/timesheetListHours';
import { formatHours } from '@/utils/money';
import { formatDuration, roundHours } from '@/utils/duration';
import { segmentLabel } from '@/utils/timesheetSegment';

const ALL = '__all__';

/** Date <-> 'YYYY-MM-DD' helper. */
function toIsoDate(date: Date | undefined): string | undefined {
  return date ? toLocalDateString(date) : undefined;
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

  // `useAllProjects` is role-scoped server-side: managers only receive
  // projects they lead. Same for the employee roster — `/employees` is
  // narrowed to a manager's reach, so the engineer dropdown never offers
  // someone whose timesheets they can't see.
  const { data: projects } = useAllProjects({ sort: 'code', direction: 'asc' });
  const { data: members } = useProjectMembers(projectId, { per_page: 100 });
  const { data: allEmployees } = useEmployeeFilterOptions();

  const projectOptions = useMemo(
    () => [
      { value: ALL, label: 'All projects' },
      ...(projects?.map((p) => ({
        value: p.id,
        label: `${p.code} — ${p.name}`,
      })) ?? []),
    ],
    [projects],
  );

  // Engineer is a standalone filter: with no project picked it offers the
  // whole roster, and picking a project only narrows it to that project's
  // members. It is never disabled.
  const engineerOptions = useMemo(() => {
    const people = projectId
      ? (members?.data ?? []).map((m) => ({
          value: m.id,
          label: m.display_name,
          keywords: m.employee_code,
        }))
      : (allEmployees ?? []).map((e) => ({
          value: e.id,
          label: e.display_name || e.full_name_en,
          keywords: e.employee_code,
        }));

    return [{ value: ALL, label: 'Any engineer' }, ...people];
  }, [projectId, members, allEmployees]);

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
  const pageStats = useMemo(() => timesheetListStats(timesheets), [timesheets]);
  const stats = useMemo(
    () => (data?.meta.kpis ? timesheetListStatsFromKpis(data.meta.kpis) : pageStats),
    [data?.meta.kpis, pageStats],
  );

  function handleProjectChange(value: string) {
    setProjectId(value === ALL ? undefined : value);
    resetToFirstPage();
  }

  // A project narrows the engineer dropdown to its roster, so an engineer
  // chosen earlier who isn't staffed on it would sit in the filter with no
  // option left to render — and no rows to match. Drop that selection once
  // the new roster lands. Clearing the project keeps the engineer: the full
  // roster can still render it.
  useEffect(() => {
    if (!projectId || !employeeId || !members) return;
    if (!members.data.some((m) => m.id === employeeId)) {
      setEmployeeId(undefined);
      setPage(1);
    }
  }, [projectId, employeeId, members]);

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
      { header: 'Sheet start', value: t => t.week_start_date },
      { header: 'Sheet end', value: t => t.week_end_date },
      { header: 'Total hours', value: t => timesheetListHours(t).hours },
      { header: 'Total overtime', value: t => timesheetListHours(t).overtime },
      { header: 'Status', value: t => t.status },
      { header: 'Submitted', value: t => t.submitted_at ?? '' },
    ]);
    toast.success(`Exported ${timesheets.length} ${timesheets.length === 1 ? 'timesheet' : 'timesheets'}.`);
  };

  const hoursAreScoped = Boolean(projectId) || isManager;
  const filterHint = projectId ? 'this project' : isManager ? 'your projects' : 'this filter';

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
            Showing hours on projects you manage, for engineers staffed on those projects.
          </p>
        )}

        <div className="flex justify-end">
          <Button variant="outline" onClick={handleExport}>
            <Download className="mr-2 h-4 w-4" />
            Export
          </Button>
        </div>

        {/* Hours first, then hours by workflow status, then sheet counts.
            Each tile carries a split bar that reads like a timesheet allocation. */}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <HoursStatCard
            workingHours={stats.workingHours}
            overtimeHours={stats.overtimeHours}
            hint={filterHint}
          />
          <StatusHoursStatCard
            draftHours={stats.draftHours}
            submittedHours={stats.submittedHours}
            approvedHours={stats.approvedHours}
            hint={filterHint}
          />
          <ReviewStatCard
            total={stats.reviewTotal}
            submitted={stats.submitted}
            approved={stats.approved}
            rejected={stats.rejected}
            hint={filterHint}
          />
        </div>

        {/* Filters */}
        <Card>
          <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="timesheet-search">
                Search
              </Label>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="timesheet-search"
                  placeholder="Employee name or code…"
                  value={searchInput}
                  onChange={e => setSearchInput(e.target.value)}
                  className="pl-9"
                  aria-label="Search timesheets"
                />
              </div>
            </div>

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
              <SearchableSelect
                options={projectOptions}
                value={projectId ?? ALL}
                onChange={handleProjectChange}
                placeholder="All projects"
                searchPlaceholder="Search projects…"
                emptyText="No projects found."
                aria-label="Filter by project"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Engineer</Label>
              <SearchableSelect
                options={engineerOptions}
                value={employeeId ?? ALL}
                onChange={value => {
                  setEmployeeId(value === ALL ? undefined : value);
                  resetToFirstPage();
                }}
                placeholder="Any engineer"
                searchPlaceholder="Search engineers…"
                emptyText="No engineers found."
                aria-label="Filter by engineer"
              />
            </div>

            <div className="space-y-1.5">
              <Label className="text-xs">Sheet from</Label>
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
              <Label className="text-xs">Sheet to</Label>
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
                      <TableHead className="text-right">
                        {hoursAreScoped
                          ? projectId
                            ? 'Hours (project)'
                            : 'Hours (your projects)'
                          : 'Hours'}
                      </TableHead>
                      <TableHead className="text-right">
                        {hoursAreScoped
                          ? projectId
                            ? 'OT (project)'
                            : 'OT (your projects)'
                          : 'OT'}
                      </TableHead>
                      <TableHead>Status</TableHead>
                      <TableHead>Submitted</TableHead>
                      <TableHead className="text-right">Actions</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {timesheets.map(timesheet => {
                      const listHours = timesheetListHours(timesheet);
                      return (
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
                          {segmentLabel(timesheet.week_start_date, timesheet.week_end_date)}
                          {/* Only when the week is partly handled — a whole-week
                              submit needs no second line. */}
                          {timesheet.is_partially_approved && timesheet.approved_through && (
                            <div className="text-xs text-muted-foreground">
                              Approved thru {format(parseISO(timesheet.approved_through), 'd MMM')}
                            </div>
                          )}
                          {timesheet.status === 'submitted' &&
                            timesheet.submitted_through &&
                            timesheet.submitted_through < timesheet.week_end_date && (
                              <div className="text-xs text-muted-foreground">
                                Pending {format(parseISO(timesheet.open_from), 'd MMM')} –{' '}
                                {format(parseISO(timesheet.submitted_through), 'd MMM')}
                              </div>
                            )}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatHours(listHours.hours)}
                        </TableCell>
                        <TableCell className="text-right font-mono">
                          {formatHours(listHours.overtime)}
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
                      );
                    })}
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
              {/* The RANGE, never the week total: on a partial submission the
                  week also counts days already approved and days not yet
                  submitted, so total_hours would overstate what you're
                  approving. */}
              Approving {pendingApprove?.employee?.display_name ?? 'this timesheet'} —{' '}
              {pendingApprove && (
                <span className="font-medium">
                  {format(parseISO(pendingApprove.open_from), 'd MMM')} –{' '}
                  {format(
                    parseISO(pendingApprove.submitted_through ?? pendingApprove.week_end_date),
                    'd MMM',
                  )}
                </span>
              )}
              {pendingApprove?.pending_hours != null && (
                <>
                  {' · '}
                  <span className="font-mono">
                    {formatDuration(pendingApprove.pending_hours)}
                  </span>
                </>
              )}
              . Those days lock and feed payroll.{' '}
              {pendingApprove &&
              pendingApprove.submitted_through &&
              pendingApprove.submitted_through < pendingApprove.week_end_date ? (
                <>
                  The rest of the week stays open for the engineer to finish and submit
                  separately.
                </>
              ) : (
                <>The engineer can't edit them unless you send the week back first.</>
              )}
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
              Sending{' '}
              {pendingReject && (
                <span className="font-medium">
                  {format(parseISO(pendingReject.open_from), 'd MMM')} –{' '}
                  {format(
                    parseISO(pendingReject.submitted_through ?? pendingReject.week_end_date),
                    'd MMM',
                  )}
                </span>
              )}{' '}
              back to {pendingReject?.employee?.display_name}. Tell them what to fix — they'll see
              the reason on their timesheet card.
              {pendingReject?.approved_through && (
                <> Anything already approved stays approved.</>
              )}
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

function SplitBar({
  segments,
}: {
  segments: { key: string; value: number; className: string }[];
}) {
  const total = segments.reduce((sum, segment) => sum + segment.value, 0);

  return (
    <div className="flex h-1.5 overflow-hidden rounded-full bg-muted" aria-hidden="true">
      {total > 0 &&
        segments.map((segment) =>
          segment.value <= 0 ? null : (
            <span
              key={segment.key}
              className={cn('h-full min-w-0', segment.className)}
              style={{ width: `${(segment.value / total) * 100}%` }}
            />
          ),
        )}
    </div>
  );
}

function HoursStatCard({
  workingHours,
  overtimeHours,
  hint,
}: {
  workingHours: number;
  overtimeHours: number;
  hint: string;
}) {
  const working = roundHours(workingHours);
  const overtime = roundHours(overtimeHours);
  const total = roundHours(working + overtime);

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Total hours
          </div>
          <div className="text-[11px] text-muted-foreground">{hint}</div>
        </div>
        <AnimatedNumber
          value={total}
          format={formatHours}
          className="mt-1 block font-semibold tabular-nums tracking-tight text-foreground text-[2rem] leading-none"
        />
        <div className="mt-3">
          <SplitBar
            segments={[
              { key: 'working', value: working, className: 'bg-primary' },
              { key: 'overtime', value: overtime, className: 'bg-primary/40' },
            ]}
          />
        </div>
        <dl className="mt-3 grid grid-cols-2 gap-3 text-xs">
          <div>
            <dt className="text-muted-foreground">Working hours</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">
              {formatHours(working)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Overtime hours</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">
              {formatHours(overtime)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function StatusHoursStatCard({
  draftHours,
  submittedHours,
  approvedHours,
  hint,
}: {
  draftHours: number;
  submittedHours: number;
  approvedHours: number;
  hint: string;
}) {
  const draft = roundHours(draftHours);
  const submitted = roundHours(submittedHours);
  const approved = roundHours(approvedHours);
  const total = roundHours(draft + submitted + approved);

  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Hours by status
          </div>
          <div className="text-[11px] text-muted-foreground">{hint}</div>
        </div>
        <AnimatedNumber
          value={total}
          format={formatHours}
          className="mt-1 block font-semibold tabular-nums tracking-tight text-foreground text-[2rem] leading-none"
        />
        <div className="mt-3">
          <SplitBar
            segments={[
              { key: 'draft', value: draft, className: 'bg-foreground/20' },
              { key: 'submitted', value: submitted, className: 'bg-foreground/50' },
              { key: 'approved', value: approved, className: 'bg-primary' },
            ]}
          />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-muted-foreground">Draft</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">
              {formatHours(draft)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Submitted</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">
              {formatHours(submitted)}
            </dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Approved</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">
              {formatHours(approved)}
            </dd>
          </div>
        </dl>
      </CardContent>
    </Card>
  );
}

function ReviewStatCard({
  total,
  submitted,
  approved,
  rejected,
  hint,
}: {
  total: number;
  submitted: number;
  approved: number;
  rejected: number;
  hint: string;
}) {
  return (
    <Card className="overflow-hidden">
      <CardContent className="p-4">
        <div className="flex items-baseline justify-between gap-3">
          <div className="text-[11px] font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Review
          </div>
          <div className="text-[11px] text-muted-foreground">{hint}</div>
        </div>
        <AnimatedNumber
          value={total}
          format={(value) => String(Math.round(value))}
          className="mt-1 block font-semibold tabular-nums tracking-tight text-foreground text-[2rem] leading-none"
        />
        <div className="mt-3">
          <SplitBar
            segments={[
              { key: 'submitted', value: submitted, className: 'bg-foreground/35' },
              { key: 'approved', value: approved, className: 'bg-primary' },
              { key: 'rejected', value: rejected, className: 'bg-destructive' },
            ]}
          />
        </div>
        <dl className="mt-3 grid grid-cols-3 gap-2 text-xs">
          <div>
            <dt className="text-muted-foreground">Submitted</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">{submitted}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Approved</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">{approved}</dd>
          </div>
          <div>
            <dt className="text-muted-foreground">Rejected</dt>
            <dd className="mt-0.5 font-medium tabular-nums text-foreground">{rejected}</dd>
          </div>
        </dl>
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
