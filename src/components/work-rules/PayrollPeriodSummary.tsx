import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';

import { Feature } from '@/components/common/Feature';
import { PayrollPayExamples } from '@/components/work-rules/PayrollPayExamples';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Skeleton } from '@/components/ui/skeleton';
import { useAuth } from '@/contexts/AuthContext';
import { useWorkingMonths, useWorkRules } from '@/hooks/useWorkRules';
import { formatDuration } from '@/utils/duration';
import type { WorkingMonth } from '@/types/workRules';
import { cn } from '@/lib/utils';

interface PayrollPeriodSummaryProps {
  /**
   * `trigger` — calendar + period label; click opens details modal (headers).
   * `inline` — always show the period + hour cards (work-rules settings).
   */
  variant?: 'trigger' | 'inline';
  className?: string;
  /** Optional link target for “View work rules”. */
  workRulesPath?: string;
  /** Live preview while editing hours/day on the settings form. */
  hoursPerDayOverride?: number;
  /** Live preview while editing OT multiplier on the settings form. */
  overtimeMultiplierOverride?: number;
}

/** `2026-09-01` → `Sep 1`; with the year when it closes the label. */
function formatBound(date: string, withYear = false): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
    month: 'short',
    day: 'numeric',
    ...(withYear ? { year: 'numeric' } : {}),
  });
}

interface PeriodSummary {
  periodLabel: string;
  monthLabel: string;
  workingDays: number;
  publicHolidays: number;
  full_time_month_hours: number;
  part_time_month_hours: number;
}

function toSummary(month: WorkingMonth): PeriodSummary {
  return {
    periodLabel: `${formatBound(month.start_date)} – ${formatBound(month.end_date, true)}`,
    monthLabel: month.label,
    workingDays: month.working_days,
    publicHolidays: month.public_holidays,
    full_time_month_hours: month.full_time_month_hours,
    part_time_month_hours: month.part_time_month_hours,
  };
}

function PeriodDetails({
  summary,
  hoursPerDay,
  overtimeMultiplier,
  workRulesPath,
  onNavigate,
}: {
  summary: PeriodSummary;
  hoursPerDay: number;
  overtimeMultiplier: number;
  workRulesPath?: string;
  onNavigate?: () => void;
}) {
  return (
    <div className="space-y-3">
      <div className="rounded-md bg-primary/5 px-3 py-2 text-sm">
        <div className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <span className="text-muted-foreground">Current period: </span>
            <span className="font-medium text-foreground">{summary.periodLabel}</span>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {summary.workingDays} working days
              {summary.publicHolidays > 0
                ? ` (weekends and ${summary.publicHolidays} public holiday${
                    summary.publicHolidays === 1 ? '' : 's'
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
            {formatDuration(summary.full_time_month_hours)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {summary.workingDays} days × {hoursPerDay || '—'} h
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Part-time month hours
          </p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
            {formatDuration(summary.part_time_month_hours)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {summary.workingDays} days × {hoursPerDay > 0 ? hoursPerDay / 2 : '—'} h
          </p>
        </div>
      </div>

      <PayrollPayExamples
        fullTimeMonthHours={summary.full_time_month_hours}
        partTimeMonthHours={summary.part_time_month_hours}
        hoursPerDay={hoursPerDay}
        overtimeMultiplier={overtimeMultiplier}
        periodLabel={summary.monthLabel}
      />

      {workRulesPath && (
        <Link
          to={workRulesPath}
          onClick={onNavigate}
          className="inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
        >
          View work rules
        </Link>
      )}
    </div>
  );
}

export function PayrollPeriodSummary({
  variant = 'trigger',
  className,
  workRulesPath,
  hoursPerDayOverride,
  overtimeMultiplierOverride,
}: PayrollPeriodSummaryProps) {
  const [open, setOpen] = useState(false);
  const { data: rules, isLoading: rulesLoading, isError: rulesError } = useWorkRules();

  // A payroll period is a full calendar month — the unit payroll is run
  // for and the unit the overtime commitment is counted over. Working
  // days come from the API so public holidays are excluded too.
  const currentYear = useMemo(() => new Date().getFullYear(), []);
  const {
    data: months,
    isLoading: monthsLoading,
    isError: monthsError,
  } = useWorkingMonths(currentYear);

  const hoursPerDay =
    hoursPerDayOverride && hoursPerDayOverride > 0
      ? hoursPerDayOverride
      : (rules?.standard_hours_per_day ?? 0);

  const overtimeMultiplier =
    overtimeMultiplierOverride && overtimeMultiplierOverride > 0
      ? overtimeMultiplierOverride
      : (rules?.overtime_multiplier ?? 1.25);

  const summary = useMemo(() => {
    const current = months?.find(month => month.is_current);
    return current ? toSummary(current) : null;
  }, [months]);

  if (rulesLoading || monthsLoading) {
    return variant === 'trigger' ? (
      <Skeleton className={cn('h-9 w-52', className)} />
    ) : (
      <div className={cn('space-y-2', className)}>
        <Skeleton className="h-4 w-48" />
        <div className="grid gap-2 sm:grid-cols-2">
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-20 w-full" />
        </div>
      </div>
    );
  }

  if (rulesError || monthsError || !summary) {
    return null;
  }

  const details = (
    <PeriodDetails
      summary={summary}
      hoursPerDay={hoursPerDay}
      overtimeMultiplier={overtimeMultiplier}
      workRulesPath={workRulesPath}
      onNavigate={() => setOpen(false)}
    />
  );

  if (variant === 'inline') {
    return <div className={cn('space-y-3', className)}>{details}</div>;
  }

  return (
    <div className={cn('flex items-center', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 max-w-[min(100vw-12rem,22rem)] gap-2 border-border/80 bg-background/60 px-2.5 font-normal"
        onClick={() => setOpen(true)}
        aria-label={`Current period ${summary.periodLabel}. Open details.`}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate text-xs sm:text-sm">
          <span className="text-muted-foreground">Current period: </span>
          <span className="font-medium text-foreground">{summary.periodLabel}</span>
        </span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-3xl">
          <DialogHeader>
            <DialogTitle>Payroll period</DialogTitle>
            <DialogDescription>
              Working days in this calendar month, excluding weekends and public
              holidays. Full-time uses hours per day; part-time uses half a day.
              Overtime starts only once these hours are logged.
            </DialogDescription>
          </DialogHeader>
          {details}
        </DialogContent>
      </Dialog>
    </div>
  );
}

/** Header / dashboard trigger — admin + accountant only, time_tracking gated. */
export function PayrollPeriodSummaryPanel(props: PayrollPeriodSummaryProps) {
  const { user } = useAuth();
  const role = user?.role;
  if (role !== 'admin' && role !== 'accountant') {
    return null;
  }

  const workRulesPath =
    props.workRulesPath ??
    (role === 'accountant'
      ? '/accountant/settings/work-rules'
      : '/admin/settings/work-rules');

  return (
    <Feature flag="time_tracking">
      <PayrollPeriodSummary {...props} workRulesPath={workRulesPath} variant={props.variant ?? 'trigger'} />
    </Feature>
  );
}
