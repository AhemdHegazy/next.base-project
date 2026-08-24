import { format, getDaysInMonth } from 'date-fns';

export interface PayrollPeriodBounds {
  start: Date;
  end: Date;
}

export interface PayrollPeriodHoursSummary {
  periodLabel: string;
  workingDays: number;
  full_time_month_hours: number;
  part_time_month_hours: number;
}

/** Payroll period that contains `reference` — payday to day-before-next-payday. */
export function getPayrollPeriodBounds(
  payday: number,
  reference = new Date(),
): PayrollPeriodBounds {
  const year = reference.getFullYear();
  const month = reference.getMonth();
  const startDay = Math.min(payday, getDaysInMonth(new Date(year, month)));
  const start = new Date(year, month, startDay);
  const end = new Date(year, month + 1, startDay - 1);
  return { start, end };
}

/** Count calendar days in `[start, end]` that are not configured weekend days. */
export function countWorkingDaysInRange(
  start: Date,
  end: Date,
  weekendDays: number[],
): number {
  const weekendSet = new Set(weekendDays);
  const cursor = new Date(start);
  cursor.setHours(0, 0, 0, 0);
  const endAt = new Date(end);
  endAt.setHours(0, 0, 0, 0);

  let count = 0;
  while (cursor <= endAt) {
    if (!weekendSet.has(cursor.getDay())) {
      count++;
    }
    cursor.setDate(cursor.getDate() + 1);
  }

  return count;
}

export function formatPayrollPeriodLabel(start: Date, end: Date): string {
  return `${format(start, 'MMM d')} – ${format(end, 'MMM d, yyyy')}`;
}

/**
 * Working days in the current payroll period × full / half daily hours.
 * Weekends from work rules are excluded; public holidays are not (preview only).
 */
export function computePayrollPeriodHoursSummary(params: {
  payday: number | null;
  weekendDays: number[];
  hoursPerDay: number;
  reference?: Date;
}): PayrollPeriodHoursSummary | null {
  const { payday, weekendDays, hoursPerDay, reference = new Date() } = params;
  if (!payday || payday < 1 || payday > 31 || hoursPerDay <= 0) {
    return null;
  }

  const { start, end } = getPayrollPeriodBounds(payday, reference);
  const workingDays = countWorkingDaysInRange(start, end, weekendDays);
  const fullDay = hoursPerDay;
  const partDay = hoursPerDay / 2;

  return {
    periodLabel: formatPayrollPeriodLabel(start, end),
    workingDays,
    full_time_month_hours: roundHours(workingDays * fullDay),
    part_time_month_hours: roundHours(workingDays * partDay),
  };
}

function roundHours(value: number): number {
  return Math.round(value * 100) / 100;
}
