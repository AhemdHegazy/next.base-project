/**
 * Team leave calendar — hand-built month grid (same approach as
 * TimesheetCalendarView, no calendar library). Shows who is on leave
 * each day as compact chips colored by leave type, public holidays as
 * tinted cells, and weekend columns shaded from the company work rules.
 *
 * Served at /leave/calendar (employee), /admin/leave/calendar and
 * /manager/leave/calendar — one component, role-aware filters:
 * status filter for admin/manager, department filter for admin only.
 *
 * Privacy note: the calendar API never sends reasons or attachments,
 * so nothing here can leak them.
 */

import { useEffect, useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  endOfWeek,
  format,
  isSameDay,
  isSameMonth,
  parseISO,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subMonths,
} from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Flag } from 'lucide-react';

import { AdminLayout } from '@/components/admin/AdminLayout';
import { UserLayout } from '@/components/layout/UserLayout';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from '@/components/ui/popover';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { useAuth } from '@/contexts/AuthContext';
import { useLeaveCalendar, useLeaveTypes } from '@/hooks/useLeave';
import { useWorkRules } from '@/hooks/useWorkRules';
import { cn } from '@/lib/utils';
import {
  LEAVE_STATUS_LABELS,
  LEAVE_STATUS_VARIANTS,
  type LeaveCalendarEntry,
  type LeaveCalendarParams,
  type LeaveRequestStatus,
} from '@/types/leave';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Fri + Sat — matches the WorkRules backend default. */
const DEFAULT_WEEKEND_DAYS = [5, 6];

/** Max chips rendered inside a day cell before collapsing to "+N more". */
const MAX_CHIPS_PER_DAY = 3;

/** 'yyyy-MM-dd' key from an API date ('yyyy-MM-dd' or full ISO). */
function toDateKey(isoDate: string): string {
  return isoDate.slice(0, 10);
}

function formatDays(days: number): string {
  return days === 1 ? '1 day' : `${days} days`;
}

function formatEntryRange(entry: LeaveCalendarEntry): string {
  const start = format(parseISO(entry.start_date), 'MMM d, yyyy');
  const end = format(parseISO(entry.end_date), 'MMM d, yyyy');
  return start === end ? start : `${start} – ${end}`;
}

function halfDayNote(entry: LeaveCalendarEntry): string | null {
  if (entry.start_half_day && entry.end_half_day) return 'Half day at start & end';
  if (entry.start_half_day) return 'Starts with a half day';
  if (entry.end_half_day) return 'Ends with a half day';
  return null;
}

/** Tooltip body shared by chips and the overflow popover rows. */
function EntryTooltipBody({ entry }: { entry: LeaveCalendarEntry }) {
  const half = halfDayNote(entry);
  return (
    <div className="space-y-0.5 text-xs">
      <p className="font-medium">{entry.employee.name}</p>
      <p className="text-muted-foreground">{entry.leave_type.name}</p>
      <p>{formatEntryRange(entry)}</p>
      <p className="text-muted-foreground">
        {formatDays(entry.total_days)}
        {half ? ` · ${half}` : ''}
      </p>
      <p>{LEAVE_STATUS_LABELS[entry.status]}</p>
    </div>
  );
}

function ErrorState({ onRetry }: { onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-3 py-12 text-center">
      <p className="text-sm text-muted-foreground">
        Couldn't load the leave calendar. The server may be unreachable.
      </p>
      <Button variant="outline" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}

function CalendarSkeleton() {
  return (
    <div className="p-2 sm:p-4">
      <div className="mb-1 grid grid-cols-7 gap-1">
        {DAY_NAMES.map(name => (
          <Skeleton key={name} className="h-6 w-full" />
        ))}
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 35 }).map((_, i) => (
          <Skeleton key={i} className="h-[92px] w-full rounded-lg" />
        ))}
      </div>
    </div>
  );
}

export default function LeaveCalendarPage() {
  const { user } = useAuth();
  const isAdmin = user?.role === 'admin';
  const canFilterStatus = user?.role === 'admin' || user?.role === 'manager';
  const Layout = user?.role === 'user' ? UserLayout : AdminLayout;

  const [currentMonth, setCurrentMonth] = useState(() => new Date());
  const [typeFilter, setTypeFilter] = useState<string>('all');
  const [statusFilter, setStatusFilter] = useState<LeaveRequestStatus | 'all'>('all');
  // Departments are free-text strings on employees — debounce the input
  // so we don't refetch the calendar on every keystroke.
  const [departmentInput, setDepartmentInput] = useState('');
  const [department, setDepartment] = useState('');

  useEffect(() => {
    const handle = setTimeout(() => setDepartment(departmentInput.trim()), 350);
    return () => clearTimeout(handle);
  }, [departmentInput]);

  // Visible grid range — full weeks around the month (weeks start Sunday).
  const { calendarDays, gridStart, gridEnd } = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return {
      calendarDays: eachDayOfInterval({ start: calStart, end: calEnd }),
      gridStart: calStart,
      gridEnd: calEnd,
    };
  }, [currentMonth]);

  const calendarParams: LeaveCalendarParams = {
    start: format(gridStart, 'yyyy-MM-dd'),
    end: format(gridEnd, 'yyyy-MM-dd'),
    ...(typeFilter !== 'all' ? { leave_type_id: typeFilter } : {}),
    ...(canFilterStatus && statusFilter !== 'all' ? { status: statusFilter } : {}),
    ...(isAdmin && department ? { department } : {}),
  };

  const {
    data,
    isLoading,
    isFetching,
    isError,
    refetch,
  } = useLeaveCalendar(calendarParams);
  const { data: leaveTypes } = useLeaveTypes();
  const { data: workRules } = useWorkRules();

  const weekendDays = workRules?.weekend_days ?? DEFAULT_WEEKEND_DAYS;

  // 'yyyy-MM-dd' → holiday names for that day (usually one).
  const holidaysByDay = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const holiday of data?.holidays ?? []) {
      const key = toDateKey(holiday.date);
      const existing = map.get(key);
      if (existing) {
        existing.push(holiday.name);
      } else {
        map.set(key, [holiday.name]);
      }
    }
    return map;
  }, [data?.holidays]);

  // 'yyyy-MM-dd' → entries covering that day (a multi-day request shows
  // a chip in every cell of its [start_date, end_date] range).
  const entriesByDay = useMemo(() => {
    const map = new Map<string, LeaveCalendarEntry[]>();
    for (const entry of data?.entries ?? []) {
      const startKey = toDateKey(entry.start_date);
      const endKey = toDateKey(entry.end_date);
      if (endKey < startKey) continue; // defensive — never trust ranges blindly
      const days = eachDayOfInterval({
        start: parseISO(startKey),
        end: parseISO(endKey),
      });
      for (const day of days) {
        const key = format(day, 'yyyy-MM-dd');
        const existing = map.get(key);
        if (existing) {
          existing.push(entry);
        } else {
          map.set(key, [entry]);
        }
      }
    }
    return map;
  }, [data?.entries]);

  const hasAnythingVisible = (data?.entries?.length ?? 0) > 0 || (data?.holidays?.length ?? 0) > 0;
  const today = startOfDay(new Date());
  const activeLeaveTypes = (leaveTypes ?? []).filter(type => type.is_active);

  return (
    <Layout title="Leave calendar">
      <div className="space-y-4">
        {/* Filters */}
        <div className="flex flex-wrap items-center gap-2">
          <Select
            value={typeFilter}
            onValueChange={value => setTypeFilter(value)}
          >
            <SelectTrigger className="w-[180px]" aria-label="Filter by leave type">
              <SelectValue placeholder="All leave types" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="all">All leave types</SelectItem>
              {(leaveTypes ?? []).map(type => (
                <SelectItem key={type.id} value={type.id}>
                  <span className="flex items-center gap-2">
                    <span
                      className="inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                      style={{ backgroundColor: type.color }}
                      aria-hidden="true"
                    />
                    {type.name_en}
                  </span>
                </SelectItem>
              ))}
            </SelectContent>
          </Select>

          {canFilterStatus && (
            <Select
              value={statusFilter}
              onValueChange={value => setStatusFilter(value as LeaveRequestStatus | 'all')}
            >
              <SelectTrigger className="w-[200px]" aria-label="Filter by status">
                <SelectValue placeholder="All statuses" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">All statuses</SelectItem>
                {(Object.keys(LEAVE_STATUS_LABELS) as LeaveRequestStatus[]).map(status => (
                  <SelectItem key={status} value={status}>
                    {LEAVE_STATUS_LABELS[status]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          )}

          {isAdmin && (
            <Input
              value={departmentInput}
              onChange={event => setDepartmentInput(event.target.value)}
              placeholder="Filter by department…"
              className="w-[200px]"
              aria-label="Filter by department"
            />
          )}
        </div>

        {/* Month navigation */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentMonth(prev => subMonths(prev, 1))}
              aria-label="Previous month"
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentMonth(prev => addMonths(prev, 1))}
              aria-label="Next month"
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
            <Button
              variant="outline"
              size="sm"
              onClick={() => setCurrentMonth(new Date())}
            >
              Today
            </Button>
          </div>
          <h3 className="text-base font-semibold">
            {format(currentMonth, 'MMMM yyyy')}
          </h3>
        </div>

        <Card>
          {isLoading ? (
            <CalendarSkeleton />
          ) : isError ? (
            <ErrorState onRetry={() => refetch()} />
          ) : (
            <CardContent className="p-2 sm:p-4">
              {/* Horizontal scroll on narrow screens — cells need room for chips */}
              <div className="overflow-x-auto">
                <div
                  className={cn(
                    'min-w-[640px] transition-opacity',
                    isFetching && 'opacity-60',
                  )}
                >
                  {/* Day headers */}
                  <div className="mb-1 grid grid-cols-7 gap-1">
                    {DAY_NAMES.map((name, dayIndex) => (
                      <div
                        key={name}
                        className={cn(
                          'py-2 text-center text-xs font-medium text-muted-foreground',
                          weekendDays.includes(dayIndex) && 'opacity-70',
                        )}
                      >
                        {name}
                      </div>
                    ))}
                  </div>

                  {/* Month grid */}
                  <TooltipProvider delayDuration={300}>
                    <div className="grid grid-cols-7 gap-1">
                      {calendarDays.map(day => {
                        const dateStr = format(day, 'yyyy-MM-dd');
                        const inMonth = isSameMonth(day, currentMonth);
                        const isToday = isSameDay(day, today);
                        const isWeekend = weekendDays.includes(day.getDay());
                        const holidayNames = holidaysByDay.get(dateStr);
                        const dayEntries = entriesByDay.get(dateStr) ?? [];
                        const visibleEntries = dayEntries.slice(0, MAX_CHIPS_PER_DAY);
                        const overflowEntries = dayEntries.slice(MAX_CHIPS_PER_DAY);

                        return (
                          <div
                            key={dateStr}
                            className={cn(
                              'flex min-h-[92px] flex-col gap-1 rounded-lg border border-transparent p-1',
                              !inMonth && 'opacity-40',
                              isWeekend && 'bg-muted/60',
                              holidayNames && 'bg-primary/10',
                              isToday && 'border-primary/40 ring-1 ring-primary/40',
                            )}
                          >
                            {/* Day number + holiday marker */}
                            <div className="flex items-center justify-between gap-1">
                              <span
                                className={cn(
                                  'text-xs font-medium leading-none',
                                  isToday ? 'font-bold text-primary' : 'text-foreground',
                                  !inMonth && 'text-muted-foreground',
                                )}
                              >
                                {format(day, 'd')}
                              </span>
                              {holidayNames && (
                                <Tooltip>
                                  <TooltipTrigger asChild>
                                    <span
                                      className="inline-flex cursor-default items-center"
                                      aria-label={`Public holiday: ${holidayNames.join(', ')}`}
                                    >
                                      <Flag className="h-3 w-3 text-primary" aria-hidden="true" />
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent side="bottom" className="max-w-[220px] text-xs">
                                    {holidayNames.join(', ')}
                                  </TooltipContent>
                                </Tooltip>
                              )}
                            </div>

                            {/* Entry chips */}
                            {visibleEntries.map(entry => {
                              const pendingish = entry.status !== 'approved';
                              return (
                                <Tooltip key={`${entry.id}-${dateStr}`}>
                                  <TooltipTrigger asChild>
                                    <span
                                      className={cn(
                                        'block w-full cursor-default truncate rounded-sm border border-l-[3px] bg-muted/60 px-1 py-0.5 text-left text-[10px] leading-tight text-foreground',
                                        pendingish
                                          ? 'border-dashed border-border opacity-60'
                                          : 'border-transparent',
                                      )}
                                      style={{ borderLeftColor: entry.leave_type.color }}
                                    >
                                      {entry.employee.name.split(' ')[0]}
                                    </span>
                                  </TooltipTrigger>
                                  <TooltipContent side="bottom" className="max-w-[240px]">
                                    <EntryTooltipBody entry={entry} />
                                  </TooltipContent>
                                </Tooltip>
                              );
                            })}

                            {/* Overflow — popover listing the remaining entries */}
                            {overflowEntries.length > 0 && (
                              <Popover>
                                <PopoverTrigger asChild>
                                  <button
                                    type="button"
                                    className="w-full rounded-sm px-1 py-0.5 text-left text-[10px] font-medium text-muted-foreground hover:bg-muted hover:text-foreground"
                                  >
                                    +{overflowEntries.length} more
                                  </button>
                                </PopoverTrigger>
                                <PopoverContent className="w-72 p-3" align="start">
                                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                                    {format(day, 'EEEE, MMM d, yyyy')}
                                  </p>
                                  <ul className="space-y-2">
                                    {overflowEntries.map(entry => (
                                      <li key={entry.id} className="flex items-start gap-2 text-xs">
                                        <span
                                          className="mt-1 inline-block h-2.5 w-2.5 shrink-0 rounded-full"
                                          style={{ backgroundColor: entry.leave_type.color }}
                                          aria-hidden="true"
                                        />
                                        <span className="min-w-0 flex-1">
                                          <span className="block truncate font-medium">
                                            {entry.employee.name}
                                          </span>
                                          <span className="block text-muted-foreground">
                                            {entry.leave_type.name} · {formatEntryRange(entry)} ·{' '}
                                            {formatDays(entry.total_days)}
                                          </span>
                                        </span>
                                        {entry.status !== 'approved' && (
                                          <Badge
                                            variant={LEAVE_STATUS_VARIANTS[entry.status]}
                                            className="shrink-0 text-[10px]"
                                          >
                                            {LEAVE_STATUS_LABELS[entry.status]}
                                          </Badge>
                                        )}
                                      </li>
                                    ))}
                                  </ul>
                                </PopoverContent>
                              </Popover>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </TooltipProvider>
                </div>
              </div>

              {/* Quiet-month hint (grid itself is the content, so keep it slim) */}
              {!hasAnythingVisible && (
                <div className="mt-4 flex items-center justify-center gap-2 text-sm text-muted-foreground">
                  <CalendarDays className="h-4 w-4" aria-hidden="true" />
                  No leave scheduled in this period.
                </div>
              )}

              {/* Legend */}
              <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-2 text-xs text-muted-foreground">
                {activeLeaveTypes.map(type => (
                  <div key={type.id} className="flex items-center gap-1.5">
                    <span
                      className="inline-block h-3 w-3 rounded-full"
                      style={{ backgroundColor: type.color }}
                      aria-hidden="true"
                    />
                    {type.name_en}
                  </div>
                ))}
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded bg-primary/10 ring-1 ring-primary/30" />
                  Holiday
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded bg-muted ring-1 ring-border" />
                  Weekend
                </div>
                <div className="flex items-center gap-1.5">
                  <span className="inline-block h-3 w-3 rounded border border-dashed border-border bg-muted/60 opacity-70" />
                  Awaiting review
                </div>
              </div>
            </CardContent>
          )}
        </Card>
      </div>
    </Layout>
  );
}
