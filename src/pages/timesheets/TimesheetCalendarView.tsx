/**
 * Calendar view for timesheets — shows a monthly calendar with hours
 * per day. Clicking a past/today cell opens the QuickAddHoursDialog
 * pre-filled with that date. Future days are read-only.
 */

import { useCallback, useMemo, useState } from 'react';
import {
  addMonths,
  eachDayOfInterval,
  endOfMonth,
  format,
  isAfter,
  isSameDay,
  isSameMonth,
  startOfDay,
  startOfMonth,
  startOfWeek,
  endOfWeek,
  subMonths,
} from 'date-fns';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Tooltip,
  TooltipContent,
  TooltipProvider,
  TooltipTrigger,
} from '@/components/ui/tooltip';
import { cn } from '@/lib/utils';

import { useTimesheetsList } from '@/hooks/useTimesheets';
import type { Timesheet, TimesheetEntry } from '@/types/timesheet';
import { QuickAddHoursDialog } from './QuickAddHoursDialog';
import { formatDuration } from '@/utils/duration';

const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Turn a snake_case key like "general_marketing" into "General Marketing". */
function formatCategoryKey(key: string): string {
  return key
    .split('_')
    .map(w => w.charAt(0).toUpperCase() + w.slice(1))
    .join(' ');
}

interface TimesheetCalendarViewProps {
  employeeId: string;
  onRefetch?: () => void;
}

export function TimesheetCalendarView({ employeeId, onRefetch }: TimesheetCalendarViewProps) {
  const [currentMonth, setCurrentMonth] = useState(new Date());
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const [quickAddDate, setQuickAddDate] = useState<Date>(new Date());

  const year = currentMonth.getFullYear();
  const month = currentMonth.getMonth() + 1;

  const { data, isLoading, refetch } = useTimesheetsList(
    {
      year,
      month,
      employee_id: employeeId,
      mine: true,
      per_page: 20,
    },
    { enabled: !!employeeId },
  );

  const timesheets = data?.data ?? [];

  // Build a map: 'YYYY-MM-DD' → { hours, entries }
  const dayDataMap = useMemo(() => {
    const map = new Map<string, { hours: number; entries: TimesheetEntry[] }>();
    for (const ts of timesheets) {
      for (const entry of ts.entries ?? []) {
        const existing = map.get(entry.work_date);
        const entryTotal = entry.hours + (entry.overtime_hours ?? 0);
        if (existing) {
          existing.hours += entryTotal;
          existing.entries.push(entry);
        } else {
          map.set(entry.work_date, { hours: entryTotal, entries: [entry] });
        }
      }
    }
    return map;
  }, [timesheets]);

  // Build calendar grid (6 weeks to cover any month layout)
  const calendarDays = useMemo(() => {
    const monthStart = startOfMonth(currentMonth);
    const monthEnd = endOfMonth(currentMonth);
    const calStart = startOfWeek(monthStart, { weekStartsOn: 0 });
    const calEnd = endOfWeek(monthEnd, { weekStartsOn: 0 });
    return eachDayOfInterval({ start: calStart, end: calEnd });
  }, [currentMonth]);

  const today = startOfDay(new Date());

  const handleDayClick = useCallback((day: Date) => {
    // Only allow clicking today and past days
    if (isAfter(startOfDay(day), today)) return;
    setQuickAddDate(day);
    setQuickAddOpen(true);
  }, [today]);

  const handleSuccess = () => {
    refetch();
    onRefetch?.();
  };

  return (
    <div>
      {/* Month navigation */}
      <div className="mb-4 flex items-center justify-between">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setCurrentMonth(prev => subMonths(prev, 1))}
        >
          <ChevronLeft className="h-4 w-4" />
        </Button>
        <h3 className="text-base font-semibold">
          {format(currentMonth, 'MMMM yyyy')}
        </h3>
        <Button
          variant="outline"
          size="sm"
          onClick={() => setCurrentMonth(prev => addMonths(prev, 1))}
          disabled={isAfter(startOfMonth(addMonths(currentMonth, 1)), today)}
        >
          <ChevronRight className="h-4 w-4" />
        </Button>
      </div>

      {isLoading ? (
        <Skeleton className="h-96 w-full rounded-lg" />
      ) : (
        <Card>
          <CardContent className="p-2 sm:p-4">
            {/* Day headers */}
            <div className="grid grid-cols-7 gap-1 mb-1">
              {DAY_NAMES.map(name => (
                <div
                  key={name}
                  className="py-2 text-center text-xs font-medium text-muted-foreground"
                >
                  {name}
                </div>
              ))}
            </div>

            {/* Calendar grid */}
            <div className="grid grid-cols-7 gap-1">
              {calendarDays.map(day => {
                const dateStr = format(day, 'yyyy-MM-dd');
                const inMonth = isSameMonth(day, currentMonth);
                const isToday = isSameDay(day, today);
                const isFuture = isAfter(startOfDay(day), today);
                const dayData = dayDataMap.get(dateStr);
                const hours = dayData?.hours ?? 0;
                const hasEntries = hours > 0;
                const isClickable = inMonth && !isFuture;

                return (
                  <TooltipProvider key={dateStr} delayDuration={300}>
                    <Tooltip>
                      <TooltipTrigger asChild>
                        <button
                          type="button"
                          disabled={!isClickable}
                          onClick={() => isClickable && handleDayClick(day)}
                          className={cn(
                            'relative flex flex-col items-center justify-start rounded-lg p-1 min-h-[72px] sm:min-h-[80px] text-sm transition-colors',
                            !inMonth && 'opacity-30',
                            inMonth && !isFuture && 'hover:bg-muted/80 cursor-pointer',
                            isFuture && inMonth && 'opacity-50 cursor-not-allowed',
                            isToday && 'ring-2 ring-primary/40 bg-primary/5',
                            hasEntries && inMonth && 'bg-primary/5',
                          )}
                        >
                          {/* Day number */}
                          <span
                            className={cn(
                              'text-xs font-medium leading-none mb-1',
                              isToday && 'text-primary font-bold',
                              !inMonth && 'text-muted-foreground',
                            )}
                          >
                            {format(day, 'd')}
                          </span>

                          {/* Hours badge */}
                          {hasEntries && (
                            <span
                              className={cn(
                                'mt-auto rounded-full px-1.5 py-0.5 text-[10px] font-semibold',
                                hours >= 8
                                  ? 'bg-green-100 text-green-700 dark:bg-green-900/30 dark:text-green-400'
                                  : 'bg-primary/10 text-primary',
                              )}
                            >
                              {formatDuration(hours)}
                            </span>
                          )}

                          {/* Add indicator for clickable empty past days */}
                          {!hasEntries && isClickable && (
                            <Plus className="mt-auto h-3 w-3 text-muted-foreground/30" />
                          )}
                        </button>
                      </TooltipTrigger>
                      {hasEntries && dayData && (
                        <TooltipContent side="bottom" className="max-w-xs">
                          <p className="font-medium text-xs mb-1">
                            {format(day, 'EEEE, d MMM yyyy')} — {formatDuration(hours)}
                          </p>
                          <ul className="text-xs space-y-0.5">
                            {dayData.entries.map((entry, i) => (
                              <li key={i} className="text-muted-foreground">
                                {entry.project?.name ?? (entry.non_billable_category ? formatCategoryKey(entry.non_billable_category) : 'Unknown')}: {formatDuration(entry.hours)}
                                {entry.notes && (
                                  <span dir="auto" className="block text-[10px] italic truncate max-w-[200px]">
                                    {entry.notes}
                                  </span>
                                )}
                              </li>
                            ))}
                          </ul>
                        </TooltipContent>
                      )}
                    </Tooltip>
                  </TooltipProvider>
                );
              })}
            </div>

            {/* Legend */}
            <div className="mt-4 flex items-center gap-4 text-xs text-muted-foreground">
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-green-100 border border-green-200" />
                8h+ (full day)
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded-full bg-primary/10 border border-primary/20" />
                Partial hours
              </div>
              <div className="flex items-center gap-1.5">
                <span className="inline-block h-3 w-3 rounded ring-2 ring-primary/40" />
                Today
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <QuickAddHoursDialog
        open={quickAddOpen}
        onOpenChange={setQuickAddOpen}
        onSuccess={handleSuccess}
        initialDate={quickAddDate}
      />
    </div>
  );
}
