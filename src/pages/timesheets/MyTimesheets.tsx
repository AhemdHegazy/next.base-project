/**
 * Engineer view of their own timesheets — `/timesheets`.
 *
 * Lists the engineer's recent weeks (current month + previous 5)
 * and lets them open the grid for any of them, or create one for
 * the current week if it doesn't exist yet.
 *
 * Wrapped in `UserLayout` — same engineer shell as `/me`, so nav
 * between "My profile" and "My timesheets" lives in the sidebar
 * rather than being duplicated as buttons in each page header.
 */

import { useCallback, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  CalendarDays,
  CalendarPlus,
  Check,
  Clock,
  Filter,
  LayoutList,
  Pencil,
  Plus,
  Timer,
  X,
  XCircle,
} from 'lucide-react';
import {
  endOfMonth,
  format,
  isAfter,
  isBefore,
  parseISO,
  startOfMonth,
} from 'date-fns';
import { toast } from 'sonner';

import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { DatePickerInput } from '@/components/ui/date-picker-input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import { Skeleton } from '@/components/ui/skeleton';

import { UserLayout } from '@/components/layout/UserLayout';
import { AdminLayout } from '@/components/admin/AdminLayout';
import { useAuth } from '@/contexts/AuthContext';
import { useAreaPath } from '@/hooks/useAreaPath';
import { QuickAddHoursDialog } from './QuickAddHoursDialog';
import { TimesheetCalendarView } from './TimesheetCalendarView';
import {
  useCreateOrGetTimesheet,
  useMyAssignedProjects,
  useTimesheetsList,
} from '@/hooks/useTimesheets';
import type { Timesheet, TimesheetEntry, TimesheetListParams, TimesheetStatus } from '@/types/timesheet';
import { cn } from '@/lib/utils';
import { formatDuration } from '@/utils/duration';
import { segmentDayCount, segmentLabel, segmentStartFor } from '@/utils/timesheetSegment';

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

const STATUS_BORDER_COLORS: Record<TimesheetStatus, string> = {
  draft: 'border-l-blue-400',
  submitted: 'border-l-amber-400',
  approved: 'border-l-green-500',
  rejected: 'border-l-destructive',
};

const STATUS_ICONS: Record<TimesheetStatus, typeof Check> = {
  draft: Pencil,
  submitted: Clock,
  approved: Check,
  rejected: XCircle,
};

/**
 * 8h per covered day = full-time baseline for the progress bar.
 *
 * A sheet is a week clipped to a calendar month, so it can be as short as one
 * day. Measuring a 2-day segment against a flat 40h bar would render a
 * perfectly complete sheet as 10% done.
 */
const DAILY_BASELINE = 8;

const STATUS_TABS: { value: TimesheetStatus | 'all'; label: string }[] = [
  { value: 'draft', label: 'Draft' },
  { value: 'submitted', label: 'Submitted' },
  { value: 'approved', label: 'Approved' },
  { value: 'all', label: 'All' },
];

export default function MyTimesheetsPage() {
  const { user } = useAuth();
  // Engineers get the slim self-service shell; admins/managers keep their
  // management shell (managers reach this at `/manager/my-timesheets`).
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;
  return (
    <Layout title="My timesheets">
      <MyTimesheetsContent />
    </Layout>
  );
}

/**
 * Timesheets list + "Open this week" action.
 *
 * Extracted so `/me`'s Timesheets tab can reuse it without nesting a
 * second `UserLayout`. When `showHeading` is false the caller owns the
 * surrounding heading (e.g. a tab label already says "Timesheets"), but
 * we still render the action button on its own row so engineers can
 * start the current week from either entry point.
 */
export function MyTimesheetsContent({
  showHeading = true,
}: {
  showHeading?: boolean;
}) {
  const navigate = useNavigate();
  const { user } = useAuth();
  const employeeId = user?.employee_id ?? undefined;
  const { myTimesheetsBase } = useAreaPath();
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [view, setView] = useState<'list' | 'calendar'>('list');

  // -- Filters --
  const [statusFilter, setStatusFilter] = useState<TimesheetStatus | 'all'>('draft');
  const [dateFrom, setDateFrom] = useState<Date | null>(null);
  const [dateTo, setDateTo] = useState<Date | null>(null);
  const [selectedProjectIds, setSelectedProjectIds] = useState<Set<string>>(new Set());

  const { data: assignedProjects = [] } = useMyAssignedProjects();

  // Server-side params — always scope to the signed-in employee so managers
  // don't see their team's drafts on this personal page.
  const listParams = useMemo((): TimesheetListParams => {
    const params: TimesheetListParams = {
      per_page: 50,
      mine: true,
    };
    if (employeeId) params.employee_id = employeeId;
    if (statusFilter !== 'all') params.status = statusFilter;
    return params;
  }, [statusFilter, employeeId]);

  const { data, isLoading, isError, refetch } = useTimesheetsList(
    listParams,
    { enabled: !!employeeId },
  );

  const createMutation = useCreateOrGetTimesheet();

  const todayStr = format(new Date(), 'yyyy-MM-dd');

  // The sheet covering today. A sheet is a week clipped to a calendar month, so
  // on a straddling week this is the 1st of the month rather than the Sunday —
  // looking up by the Sunday would miss it and offer to create a duplicate.
  const currentWeekStartStr = useMemo(() => segmentStartFor(new Date()), []);

  const { data: currentWeekLookup } = useTimesheetsList(
    {
      employee_id: employeeId,
      mine: true,
      date_from: currentWeekStartStr,
      date_to: currentWeekStartStr,
      per_page: 1,
    },
    { enabled: !!employeeId },
  );

  const currentWeekTimesheet = currentWeekLookup?.data[0];

  // Client-side filtering (date range + project)
  const filteredTimesheets = useMemo(() => {
    if (!data?.data) return [];
    let list = [...data.data];

    // Date range filter
    if (dateFrom) {
      list = list.filter(ts => !isBefore(parseISO(ts.week_end_date), dateFrom));
    }
    if (dateTo) {
      list = list.filter(ts => !isAfter(parseISO(ts.week_start_date), dateTo));
    }

    // Project filter — keep timesheets that have entries for ANY of the selected projects
    if (selectedProjectIds.size > 0) {
      list = list.filter(ts =>
        ts.entries?.some(e => e.project_id && selectedProjectIds.has(e.project_id)),
      );
    }

    return list.sort((a, b) => b.week_start_date.localeCompare(a.week_start_date));
  }, [data, dateFrom, dateTo, selectedProjectIds]);

  const handleStartCurrentWeek = () => {
    if (currentWeekTimesheet) {
      navigate(`${myTimesheetsBase}/${currentWeekTimesheet.id}/edit`);
      return;
    }

    createMutation.mutate(
      { week_start_date: currentWeekStartStr },
      {
        onSuccess: timesheet => {
          navigate(`${myTimesheetsBase}/${timesheet.id}/edit`);
        },
        onError: error => {
          toast.error(error instanceof Error ? error.message : 'Failed to create timesheet.');
        },
      },
    );
  };

  const handleSetThisMonth = () => {
    setDateFrom(startOfMonth(new Date()));
    setDateTo(endOfMonth(new Date()));
  };

  const handleClearDates = () => {
    setDateFrom(null);
    setDateTo(null);
  };

  const toggleProject = useCallback((projectId: string) => {
    setSelectedProjectIds(prev => {
      const next = new Set(prev);
      if (next.has(projectId)) next.delete(projectId);
      else next.add(projectId);
      return next;
    });
  }, []);

  const activeFilterCount =
    (dateFrom || dateTo ? 1 : 0) + (selectedProjectIds.size > 0 ? 1 : 0);

  return (
    <>
      {/* Header row */}
      <div className="mb-4 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        {showHeading ? (
          <div>
            <h2 className="text-xl font-display font-bold text-foreground">My timesheets</h2>
            <p className="text-sm text-muted-foreground">
              Weekly hours, Sunday to Saturday — split at each month end so a sheet never
              spans two months. Submit by Sunday 9:15 AM. You can submit part of a
              sheet — pick a cut-off and keep logging the rest.
            </p>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">
            Weekly hours, Sunday to Saturday — split at each month end so a sheet never spans
            two months. Submit by Sunday 9:15 AM. You can submit part of a sheet — pick a
            cut-off and keep logging the rest.
          </p>
        )}
        <div className="flex items-center gap-2">
          <div className="flex items-center rounded-md border border-border">
            <Button
              variant={view === 'list' ? 'default' : 'ghost'}
              size="sm"
              className="rounded-r-none"
              onClick={() => setView('list')}
            >
              <LayoutList className="h-4 w-4" />
            </Button>
            <Button
              variant={view === 'calendar' ? 'default' : 'ghost'}
              size="sm"
              className="rounded-l-none"
              onClick={() => setView('calendar')}
            >
              <CalendarDays className="h-4 w-4" />
            </Button>
          </div>
          <Button variant="outline" onClick={() => setQuickAddOpen(true)}>
            <Timer className="mr-2 h-4 w-4" />
            Add hours
          </Button>
          <Button onClick={handleStartCurrentWeek} disabled={createMutation.isPending || !employeeId}>
            <CalendarPlus className="mr-2 h-4 w-4" />
            {createMutation.isPending
              ? 'Opening…'
              : currentWeekTimesheet
                ? 'Continue this week'
                : 'Open this week'}
          </Button>
        </div>
      </div>

      {/* Status tabs + filters (list view only) */}
      {view === 'list' && (
        <div className="mb-4 space-y-3">
          {/* Status tabs */}
          <div className="flex items-center gap-1 border-b border-border">
            {STATUS_TABS.map(tab => (
              <button
                key={tab.value}
                type="button"
                onClick={() => setStatusFilter(tab.value)}
                className={cn(
                  'px-3 py-2 text-sm font-medium transition-colors border-b-2 -mb-px',
                  statusFilter === tab.value
                    ? 'border-primary text-primary'
                    : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border',
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {/* Date + project filters */}
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" size="sm" onClick={handleSetThisMonth}>
              This month
            </Button>

            <DatePickerInput
              value={dateFrom}
              onChange={d => setDateFrom(d ?? null)}
              placeholder="From"
              maxDate={dateTo ?? undefined}
              className="h-8 w-[140px] text-xs"
            />
            <span className="text-xs text-muted-foreground">–</span>
            <DatePickerInput
              value={dateTo}
              onChange={d => setDateTo(d ?? null)}
              placeholder="To"
              minDate={dateFrom ?? undefined}
              className="h-8 w-[140px] text-xs"
            />

            {(dateFrom || dateTo) && (
              <Button variant="ghost" size="sm" onClick={handleClearDates} className="h-8 px-2">
                <X className="h-3 w-3" />
              </Button>
            )}

            {/* Project filter */}
            {assignedProjects.length > 0 && (
              <Popover>
                <PopoverTrigger asChild>
                  <Button variant="outline" size="sm" className="h-8">
                    <Filter className="mr-1.5 h-3 w-3" />
                    Projects
                    {selectedProjectIds.size > 0 && (
                      <Badge variant="secondary" className="ml-1.5 h-4 px-1 text-[10px]">
                        {selectedProjectIds.size}
                      </Badge>
                    )}
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" className="w-64 p-2">
                  <div className="space-y-1 max-h-60 overflow-auto">
                    {assignedProjects.map(p => {
                      const selected = selectedProjectIds.has(p.id);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => toggleProject(p.id)}
                          className={cn(
                            'flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-sm transition-colors',
                            selected ? 'bg-primary/10 text-primary' : 'hover:bg-muted',
                          )}
                        >
                          <div className={cn(
                            'flex h-4 w-4 items-center justify-center rounded border',
                            selected ? 'border-primary bg-primary text-primary-foreground' : 'border-border',
                          )}>
                            {selected && <Check className="h-3 w-3" />}
                          </div>
                          <div className="text-left">
                            <div className="font-medium">{p.name}</div>
                            <div className="text-xs text-muted-foreground">{p.code}</div>
                          </div>
                        </button>
                      );
                    })}
                  </div>
                  {selectedProjectIds.size > 0 && (
                    <Button
                      variant="ghost"
                      size="sm"
                      className="mt-2 w-full text-xs"
                      onClick={() => setSelectedProjectIds(new Set())}
                    >
                      Clear all
                    </Button>
                  )}
                </PopoverContent>
              </Popover>
            )}

            {activeFilterCount > 0 && (
              <span className="text-xs text-muted-foreground">
                {filteredTimesheets.length} result{filteredTimesheets.length !== 1 ? 's' : ''}
              </span>
            )}
          </div>
        </div>
      )}

      <QuickAddHoursDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        onSuccess={() => refetch()}
      />

      {view === 'calendar' ? (
        employeeId ? (
          <TimesheetCalendarView employeeId={employeeId} onRefetch={() => refetch()} />
        ) : (
          <Alert>
            <AlertTitle>No employee profile linked</AlertTitle>
            <AlertDescription>
              Your account is not linked to an employee record, so personal timesheets cannot be loaded.
            </AlertDescription>
          </Alert>
        )
      ) : !employeeId ? (
        <Alert>
          <AlertTitle>No employee profile linked</AlertTitle>
          <AlertDescription>
            Your account is not linked to an employee record, so personal timesheets cannot be loaded.
          </AlertDescription>
        </Alert>
      ) : isLoading ? (
        <ListSkeleton />
      ) : isError ? (
        <Alert variant="destructive">
          <AlertTitle>Couldn't load your timesheets</AlertTitle>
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
      ) : filteredTimesheets.length === 0 ? (
        !data || data.data.length === 0 ? (
          <EmptyState onStart={handleStartCurrentWeek} pending={createMutation.isPending} />
        ) : (
          <div className="py-12 text-center text-sm text-muted-foreground">
            No timesheets match your filters.
          </div>
        )
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {filteredTimesheets.map(timesheet => (
            <TimesheetCard
              key={timesheet.id}
              timesheet={timesheet}
              isCurrentWeek={
                timesheet.week_start_date <= todayStr && todayStr <= timesheet.week_end_date
              }
              onOpen={() => navigate(`${myTimesheetsBase}/${timesheet.id}/edit`)}
            />
          ))}
        </div>
      )}
    </>
  );
}

/** Turn a snake_case key like "general_marketing" into "General Marketing". */
function formatCategoryKey(key: string): string {
  return key
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

/** Aggregate entries by project/category, returning name + total hours. */
function aggregateEntries(entries: TimesheetEntry[] = []) {
  const map = new Map<string, { label: string; hours: number; isBillable: boolean }>();
  for (const e of entries) {
    const key = e.project_id ?? e.non_billable_category ?? 'unknown';
    const existing = map.get(key);
    const label = e.project?.name
      ?? (e.non_billable_category ? formatCategoryKey(e.non_billable_category) : 'Unknown');
    if (existing) {
      existing.hours += e.hours;
    } else {
      map.set(key, { label, hours: e.hours, isBillable: e.is_billable });
    }
  }
  return Array.from(map.values()).sort((a, b) => b.hours - a.hours);
}

function TimesheetCard({
  timesheet,
  isCurrentWeek,
  onOpen,
}: {
  timesheet: Timesheet;
  isCurrentWeek: boolean;
  onOpen: () => void;
}) {
  const start = parseISO(timesheet.week_start_date);
  const end = parseISO(timesheet.week_end_date);
  const StatusIcon = STATUS_ICONS[timesheet.status];
  const segmentBaseline =
    segmentDayCount(timesheet.week_start_date, timesheet.week_end_date) * DAILY_BASELINE;
  const loggedHours =
    (Number(timesheet.total_hours) || 0) + (Number(timesheet.total_overtime) || 0);
  const progressPct = Math.min(100, (loggedHours / segmentBaseline) * 100);
  const breakdown = useMemo(() => aggregateEntries(timesheet.entries), [timesheet.entries]);

  return (
    <button
      type="button"
      onClick={onOpen}
      className={cn(
        'w-full rounded-lg border border-l-[3px] p-4 text-left',
        'transition-all hover:shadow-md',
        isCurrentWeek
          ? 'border-primary/30 bg-primary/5 ring-1 ring-primary/20 hover:border-primary/50'
          : 'border-border bg-card hover:border-primary/40',
        STATUS_BORDER_COLORS[timesheet.status],
      )}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <div>
            <p className="font-medium text-foreground">
              {segmentLabel(timesheet.week_start_date, timesheet.week_end_date)}
            </p>
            <p className="text-xs text-muted-foreground">
              {format(start, 'MMMM yyyy')} ·{' '}
              {segmentDayCount(timesheet.week_start_date, timesheet.week_end_date)} days
            </p>
          </div>
          {isCurrentWeek && (
            <span className="rounded-full bg-primary/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider text-primary">
              This sheet
            </span>
          )}
        </div>
        {/* `status` describes the current submission, so on a partly handled
            week the bare label misleads — "Approved" on a week the engineer is
            still filling in reads as finished. */}
        <Badge variant={STATUS_VARIANTS[timesheet.status]}>
          <StatusIcon className="mr-1 h-3 w-3" />
          {STATUS_LABELS[timesheet.status]}
          {timesheet.is_partially_approved && timesheet.approved_through
            ? ` · thru ${format(parseISO(timesheet.approved_through), 'd MMM')}`
            : timesheet.status === 'submitted' &&
                timesheet.submitted_through &&
                timesheet.submitted_through < timesheet.week_end_date
              ? ` · thru ${format(parseISO(timesheet.submitted_through), 'd MMM')}`
              : ''}
        </Badge>
      </div>

      {/* Project / category breakdown with hour circles */}
      {breakdown.length > 0 && (
        <div className="mt-3 flex flex-wrap gap-1.5">
          {breakdown.map(item => (
            <span
              key={item.label}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-medium',
                item.isBillable
                  ? 'bg-primary/10 text-primary'
                  : 'bg-muted text-muted-foreground',
              )}
            >
              {item.label}
              <span
                className={cn(
                  'inline-flex h-5 min-w-[20px] items-center justify-center rounded-full px-1 text-[10px] font-bold',
                  item.isBillable
                    ? 'bg-primary text-primary-foreground'
                    : 'bg-muted-foreground/20 text-muted-foreground',
                )}
              >
                {formatDuration(item.hours)}
              </span>
            </span>
          ))}
        </div>
      )}

      <div className="mt-3 flex items-baseline gap-1">
        <span className="text-lg font-bold text-foreground">{formatDuration(loggedHours)}</span>
      </div>

      {/* Progress bar — hours vs 40h baseline */}
      <div className="mt-2 h-1.5 w-full rounded-full bg-muted">
        <div
          className={cn(
            'h-1.5 rounded-full transition-all',
            progressPct >= 100 ? 'bg-green-500' : 'bg-primary',
          )}
          style={{ width: `${progressPct}%` }}
        />
      </div>

      {timesheet.status === 'rejected' && timesheet.rejection_reason && (
        <p className="mt-3 line-clamp-2 rounded bg-destructive/10 p-2 text-xs text-destructive">
          {timesheet.rejection_reason}
        </p>
      )}
    </button>
  );
}

function ListSkeleton() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {Array.from({ length: 4 }).map((_, i) => (
        <Skeleton key={i} className="h-32 rounded-lg" />
      ))}
    </div>
  );
}

function EmptyState({
  onStart,
  pending,
}: {
  onStart: () => void;
  pending: boolean;
}) {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-base">No timesheets yet</CardTitle>
        <CardDescription>
          Start logging the hours you worked this week. The grid auto-saves every few seconds —
          submit when you're done.
        </CardDescription>
      </CardHeader>
      <CardContent>
        <Button onClick={onStart} disabled={pending}>
          <Plus className="mr-2 h-4 w-4" />
          Start this week
        </Button>
      </CardContent>
    </Card>
  );
}
