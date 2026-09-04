/**
 * Work rules → payroll period per month.
 *
 * Pick a year, click a month, and see exactly what that month commits an
 * employee to before any hour counts as overtime — plus the salary
 * arithmetic that follows from it. The current month is marked so an
 * admin can tell at a glance which figure is live.
 *
 * Working days come from the API (`/work-rules/months`), not the
 * browser, because they exclude public holidays as well as weekends —
 * the same calculator payroll and the overtime split use.
 */

import { useEffect, useMemo, useState } from 'react';
import { AlertCircle, CalendarDays } from 'lucide-react';

import { PayrollPayExamples } from '@/components/work-rules/PayrollPayExamples';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import { useWorkingMonths } from '@/hooks/useWorkRules';
import { formatDuration } from '@/utils/duration';
import { cn } from '@/lib/utils';
import type { WorkingMonth } from '@/types/workRules';

interface MonthlyCommitmentExplorerProps {
  hoursPerDay: number;
  overtimeMultiplier: number;
  className?: string;
}

/** Years an admin can inspect, centred on today. */
function yearOptions(currentYear: number): number[] {
  const years: number[] = [];
  for (let year = currentYear - 3; year <= currentYear + 2; year++) {
    years.push(year);
  }
  return years;
}

function formatPeriod(month: WorkingMonth): string {
  const start = new Date(`${month.start_date}T00:00:00`);
  const end = new Date(`${month.end_date}T00:00:00`);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString('en-GB', opts)} – ${end.toLocaleDateString('en-GB', {
    ...opts,
    year: 'numeric',
  })}`;
}

export function MonthlyCommitmentExplorer({
  hoursPerDay,
  overtimeMultiplier,
  className,
}: MonthlyCommitmentExplorerProps) {
  const today = useMemo(() => new Date(), []);
  const currentYear = today.getFullYear();

  const [year, setYear] = useState(currentYear);
  const [selectedMonth, setSelectedMonth] = useState(today.getMonth() + 1);

  const { data: months, isLoading, isError, refetch } = useWorkingMonths(year);

  // Jump back to the current month when returning to the current year,
  // and to January otherwise — so the selection is never a month the
  // newly-picked year doesn't sensibly default to.
  useEffect(() => {
    setSelectedMonth(year === currentYear ? today.getMonth() + 1 : 1);
  }, [year, currentYear, today]);

  const selected = months?.find(month => month.month === selectedMonth) ?? null;

  return (
    <div className={cn('space-y-4', className)}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h3 className="text-sm font-semibold text-foreground">Payroll period by month</h3>
          <p className="mt-1 text-xs leading-relaxed text-muted-foreground">
            Each calendar month is its own payroll period. Pick a month to see the
            hours it requires and how pay is worked out from them.
          </p>
        </div>

        <div className="w-32">
          <Select value={String(year)} onValueChange={value => setYear(Number(value))}>
            <SelectTrigger aria-label="Year">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {yearOptions(currentYear).map(option => (
                <SelectItem key={option} value={String(option)}>
                  {option}
                  {option === currentYear ? ' (current)' : ''}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
      </div>

      {isLoading && (
        <div className="space-y-3">
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6">
            {Array.from({ length: 12 }).map((_, index) => (
              <Skeleton key={index} className="h-16 w-full" />
            ))}
          </div>
          <Skeleton className="h-24 w-full" />
        </div>
      )}

      {isError && (
        <Alert variant="destructive">
          <AlertCircle className="h-4 w-4" />
          <AlertTitle>Couldn't load the payroll periods</AlertTitle>
          <AlertDescription>
            The working-day calculator didn't respond.{' '}
            <button
              type="button"
              onClick={() => refetch()}
              className="underline underline-offset-2 hover:text-foreground"
            >
              try again
            </button>
            .
          </AlertDescription>
        </Alert>
      )}

      {!isLoading && !isError && months && months.length === 0 && (
        <p className="rounded-md border border-dashed border-border px-3 py-6 text-center text-sm text-muted-foreground">
          No payroll periods for {year}.
        </p>
      )}

      {months && months.length > 0 && (
        <>
          {/* Twelve months by definition — a fixed-size list, so no pagination. */}
          <div
            role="tablist"
            aria-label={`Months of ${year}`}
            className="grid grid-cols-3 gap-2 sm:grid-cols-4 lg:grid-cols-6"
          >
            {months.map(month => {
              const isSelected = month.month === selectedMonth;
              return (
                <button
                  key={month.key}
                  type="button"
                  role="tab"
                  aria-selected={isSelected}
                  onClick={() => setSelectedMonth(month.month)}
                  className={cn(
                    'rounded-lg border px-2 py-2 text-left transition-colors',
                    'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
                    isSelected
                      ? 'border-primary bg-primary/10'
                      : 'border-border bg-card hover:bg-muted/50',
                  )}
                >
                  <span className="flex items-center justify-between gap-1">
                    <span className="text-xs font-medium text-foreground">
                      {month.short_label}
                    </span>
                    {month.is_current && (
                      <Badge variant="secondary" className="h-4 px-1 text-[9px] leading-none">
                        Now
                      </Badge>
                    )}
                  </span>
                  <span className="mt-1 block font-mono text-sm font-semibold tabular-nums text-foreground">
                    {formatDuration(month.full_time_month_hours)}
                  </span>
                  <span className="block text-[10px] text-muted-foreground">
                    {month.working_days} days
                  </span>
                </button>
              );
            })}
          </div>

          {selected && (
            <div className="space-y-3">
              <div className="rounded-md bg-primary/5 px-3 py-2 text-sm">
                <div className="flex items-start gap-2">
                  <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                  <div className="min-w-0">
                    <span className="text-muted-foreground">
                      {selected.is_current ? 'Current period: ' : 'Period: '}
                    </span>
                    <span className="font-medium text-foreground">
                      {formatPeriod(selected)}
                    </span>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {selected.label} — {selected.working_days} working days
                      {selected.public_holidays > 0
                        ? ` (weekends and ${selected.public_holidays} public holiday${
                            selected.public_holidays === 1 ? '' : 's'
                          } excluded)`
                        : ' (weekends excluded)'}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid gap-2 sm:grid-cols-2">
                <div className="rounded-lg border bg-card px-3 py-2.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Full-time month hours
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                    {formatDuration(selected.full_time_month_hours)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {selected.working_days} days × {hoursPerDay || '—'} h
                  </p>
                </div>
                <div className="rounded-lg border bg-card px-3 py-2.5">
                  <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
                    Part-time month hours
                  </p>
                  <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
                    {formatDuration(selected.part_time_month_hours)}
                  </p>
                  <p className="text-[10px] text-muted-foreground">
                    {selected.working_days} days × {hoursPerDay > 0 ? hoursPerDay / 2 : '—'} h
                  </p>
                </div>
              </div>

              <PayrollPayExamples
                fullTimeMonthHours={selected.full_time_month_hours}
                partTimeMonthHours={selected.part_time_month_hours}
                hoursPerDay={hoursPerDay}
                overtimeMultiplier={overtimeMultiplier}
                periodLabel={selected.label}
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
