/**
 * Shared payroll-period detail: the banner, this month's public holidays,
 * the two hour-commitment cards, and the pay examples.
 *
 * Used by the work-rules month explorer and the topbar Payroll-period
 * modal so the two stay visually identical.
 */

import type { ReactNode } from 'react';
import { CalendarDays } from 'lucide-react';

import { PayrollPayExamples } from '@/components/work-rules/PayrollPayExamples';
import { formatDuration } from '@/utils/duration';
import type { WorkingMonth } from '@/types/workRules';

interface PayrollPeriodPanelProps {
  month: WorkingMonth;
  hoursPerDay: number;
  overtimeMultiplier: number;
  showMonthLabel?: boolean;
  footer?: ReactNode;
}

/** `2026-09-01` – `2026-09-30` → `Sep 1 – Sep 30, 2026`. */
export function formatPeriod(month: WorkingMonth): string {
  const start = new Date(`${month.start_date}T00:00:00`);
  const end = new Date(`${month.end_date}T00:00:00`);
  const opts: Intl.DateTimeFormatOptions = { month: 'short', day: 'numeric' };
  return `${start.toLocaleDateString('en-GB', opts)} – ${end.toLocaleDateString('en-GB', {
    ...opts,
    year: 'numeric',
  })}`;
}

function formatHolidayDate(date: string): string {
  return new Date(`${date}T00:00:00`).toLocaleDateString('en-GB', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
  });
}

export function PayrollPeriodPanel({
  month,
  hoursPerDay,
  overtimeMultiplier,
  showMonthLabel = false,
  footer,
}: PayrollPeriodPanelProps) {
  const holidays = month.holidays ?? [];
  const multiplierLabel = Number.isInteger(overtimeMultiplier)
    ? String(overtimeMultiplier)
    : overtimeMultiplier.toFixed(2).replace(/0+$/, '').replace(/\.$/, '');

  return (
    <div className="space-y-3">
      <div className="rounded-md bg-primary/5 px-3 py-2 text-sm">
        <div className="flex items-start gap-2">
          <CalendarDays className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <div className="min-w-0">
            <span className="text-muted-foreground">
              {month.is_current ? 'Current period: ' : 'Period: '}
            </span>
            <span className="font-medium text-foreground">{formatPeriod(month)}</span>
            <p className="mt-0.5 text-xs text-muted-foreground">
              {showMonthLabel ? `${month.label} — ` : ''}
              {month.working_days} working days
              {month.public_holidays > 0
                ? ` (weekends and ${month.public_holidays} public holiday${
                    month.public_holidays === 1 ? '' : 's'
                  } excluded)`
                : ' (weekends excluded)'}
            </p>
          </div>
        </div>
      </div>

      {/* Bounded by the holidays in one calendar month (~12 rows). Fixed-list exception to the pagination rule. */}
      <div className="rounded-lg border border-border">
        {holidays.length === 0 ? (
          <p className="px-3 py-3 text-xs text-muted-foreground">
            No public holidays this month.
          </p>
        ) : (
          <ul className="divide-y divide-border">
            {holidays.map(holiday => (
              <li
                key={holiday.date}
                className="flex items-baseline justify-between gap-3 px-3 py-2 text-sm"
              >
                <span className="min-w-0 truncate font-medium text-foreground">
                  {holiday.name}
                  {holiday.on_weekend && (
                    <span className="ms-1 font-normal text-muted-foreground">
                      · falls on a weekend
                    </span>
                  )}
                </span>
                <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                  {formatHolidayDate(holiday.date)}
                </span>
              </li>
            ))}
          </ul>
        )}
        <p className="border-t border-border px-3 py-2 text-xs text-muted-foreground">
          Hours logged on a public holiday are paid as overtime at the {multiplierLabel}× rate.
        </p>
      </div>

      <div className="grid gap-2 sm:grid-cols-2">
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Full-time month hours
          </p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
            {formatDuration(month.full_time_month_hours)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {month.working_days} days × {hoursPerDay || '—'} h
          </p>
        </div>
        <div className="rounded-lg border bg-card px-3 py-2.5">
          <p className="text-[10px] font-medium uppercase tracking-wide text-muted-foreground">
            Part-time month hours
          </p>
          <p className="mt-0.5 font-mono text-lg font-semibold tabular-nums text-foreground">
            {formatDuration(month.part_time_month_hours)}
          </p>
          <p className="text-[10px] text-muted-foreground">
            {month.working_days} days × {hoursPerDay > 0 ? hoursPerDay / 2 : '—'} h
          </p>
        </div>
      </div>

      <PayrollPayExamples
        fullTimeMonthHours={month.full_time_month_hours}
        partTimeMonthHours={month.part_time_month_hours}
        hoursPerDay={hoursPerDay}
        overtimeMultiplier={overtimeMultiplier}
        periodLabel={month.label}
      />

      {footer}
    </div>
  );
}
