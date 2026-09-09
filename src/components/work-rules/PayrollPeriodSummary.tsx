import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { CalendarDays } from 'lucide-react';

import { Feature } from '@/components/common/Feature';
import { formatPeriod, PayrollPeriodPanel } from '@/components/work-rules/PayrollPeriodPanel';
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

  const current = useMemo(
    () => months?.find(month => month.is_current) ?? null,
    [months],
  );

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

  if (rulesError || monthsError || !current) {
    return null;
  }

  const panel = (
    <PayrollPeriodPanel
      month={current}
      hoursPerDay={hoursPerDay}
      overtimeMultiplier={overtimeMultiplier}
      footer={
        workRulesPath ? (
          <Link
            to={workRulesPath}
            onClick={() => setOpen(false)}
            className="inline-block text-xs font-medium text-primary underline-offset-4 hover:underline"
          >
            View work rules
          </Link>
        ) : undefined
      }
    />
  );

  if (variant === 'inline') {
    return <div className={cn('space-y-3', className)}>{panel}</div>;
  }

  const periodLabel = formatPeriod(current);

  return (
    <div className={cn('flex items-center', className)}>
      <Button
        type="button"
        variant="outline"
        size="sm"
        className="h-9 max-w-[min(100vw-12rem,22rem)] gap-2 border-border/80 bg-background/60 px-2.5 font-normal"
        onClick={() => setOpen(true)}
        aria-label={`Current period ${periodLabel}. Open details.`}
      >
        <CalendarDays className="h-4 w-4 shrink-0 text-muted-foreground" />
        <span className="truncate text-xs sm:text-sm">
          <span className="text-muted-foreground">Current period: </span>
          <span className="font-medium text-foreground">{periodLabel}</span>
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
          {panel}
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
