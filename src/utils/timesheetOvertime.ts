import { parseISO } from 'date-fns';

import { roundHours } from '@/utils/duration';
import type { MonthCommitment } from '@/types/timesheet';

export interface HoursSplit {
  regular: number;
  overtime: number;
}

/** Day-of-week helper for weekend shading (0 = Sunday). */
export function isWeekendDay(workDate: string, weekendDays: number[]): boolean {
  return weekendDays.includes(parseISO(workDate).getDay());
}

/** `2026-08-17` → `2026-08`. */
function monthKey(workDate: string): string {
  return workDate.slice(0, 7);
}

/**
 * Hours an employee may still log this month before overtime starts,
 * keyed by month. `null` means no commitment at all (freelance), so
 * nothing that month is ever overtime.
 */
function remainingByMonth(commitments: MonthCommitment[]): Map<string, number | null> {
  const remaining = new Map<string, number | null>();

  for (const commitment of commitments) {
    remaining.set(
      commitment.month,
      commitment.adjusted_base_hours === null
        ? null
        : roundHours(Math.max(0, commitment.adjusted_base_hours - commitment.prior_hours)),
    );
  }

  return remaining;
}

/**
 * Grid display only. Working days split at `hoursPerDay` (8 full-time,
 * 4 part-time) across rows in row order. Weekend days, public
 * holidays, and full paid-leave days have no regular bucket — every
 * hour is OT. A half-day of paid leave leaves `0.5 × hoursPerDay`.
 *
 * Payroll and the review-list cards still use the monthly commitment.
 */
export function splitDayOvertimeByRow(
  weekDates: string[],
  rowCount: number,
  cellHours: (rowIndex: number, workDate: string) => number,
  hoursPerDay: number,
  weekendDays: number[] = [],
  holidayDates: string[] = [],
  leaveFractions: Record<string, number> = {},
): number[] {
  const perRow = new Array<number>(rowCount).fill(0);
  if (rowCount === 0) {
    return perRow;
  }

  const dates = [...weekDates].sort();
  const holidaySet = new Set(holidayDates);
  const dailyCap = hoursPerDay > 0 ? roundHours(hoursPerDay) : 0;

  for (const date of dates) {
    const leaveFraction = clampLeaveFraction(leaveFractions[date]);
    const noRegular =
      isWeekendDay(date, weekendDays) || holidaySet.has(date) || leaveFraction >= 1;
    let remaining = noRegular
      ? 0
      : roundHours(dailyCap * (1 - leaveFraction));

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const total = roundHours(cellHours(rowIndex, date));
      if (total <= 0) {
        continue;
      }

      const regular = roundHours(Math.min(total, remaining));
      perRow[rowIndex] = roundHours(perRow[rowIndex] + roundHours(total - regular));
      remaining = roundHours(Math.max(0, remaining - regular));
    }
  }

  return perRow;
}

/**
 * Grid footer: one day's logged hours split into regular vs OT.
 * Weekends, public holidays, and full paid-leave days have no regular bucket.
 */
export function splitLoggedDayHours(
  workDate: string,
  logged: number,
  hoursPerDay: number,
  weekendDays: number[] = [],
  holidayDates: string[] = [],
  leaveFractions: Record<string, number> = {},
): HoursSplit {
  const total = roundHours(Math.max(0, logged));
  if (total <= 0) {
    return { regular: 0, overtime: 0 };
  }

  const leaveFraction = clampLeaveFraction(leaveFractions[workDate]);
  const noRegular =
    isWeekendDay(workDate, weekendDays)
    || holidayDates.includes(workDate)
    || leaveFraction >= 1;
  if (noRegular) {
    return { regular: 0, overtime: total };
  }

  const cap = hoursPerDay > 0 ? roundHours(hoursPerDay * (1 - leaveFraction)) : 0;
  const regular = roundHours(Math.min(total, cap));
  return { regular, overtime: roundHours(total - regular) };
}

function clampLeaveFraction(value: number | undefined): number {
  if (typeof value !== 'number' || Number.isNaN(value) || value <= 0) {
    return 0;
  }

  return Math.min(1, value);
}

/**
 * Split a week's cells into regular vs overtime the same way payroll
 * does: hours stay regular until that calendar month's commitment
 * (working days × hours-per-day, less approved paid leave) is filled,
 * and only what is logged past it is overtime.
 *
 * `commitments` comes from the timesheet's `month_commitments`, which
 * already accounts for hours logged in earlier weeks of the same month.
 * A week straddling two months burns each month's threshold separately.
 *
 * Cells are consumed oldest-date-first, then in row order, matching the
 * server's `(work_date, id)` ordering. Returns one total per row.
 *
 * With no commitments (an endpoint that didn't attach them) nothing is
 * claimed as overtime rather than guessing.
 */
export function splitWeekOvertimeByRow(
  weekDates: string[],
  rowCount: number,
  cellHours: (rowIndex: number, workDate: string) => number,
  commitments: MonthCommitment[],
  holidayDates: string[] = [],
  leaveFractions: Record<string, number> = {},
  hoursPerDay = 8,
): number[] {
  const perRow = new Array<number>(rowCount).fill(0);
  if (commitments.length === 0) {
    return perRow;
  }

  const remaining = remainingByMonth(commitments);
  const dates = [...weekDates].sort();
  const holidaySet = new Set(holidayDates);
  const dailyCap = hoursPerDay > 0 ? roundHours(hoursPerDay) : 0;

  for (const date of dates) {
    const key = monthKey(date);
    if (!remaining.has(key)) {
      continue;
    }

    const leaveFraction = clampLeaveFraction(leaveFractions[date]);
    let dayRegularLeft =
      leaveFraction > 0 && leaveFraction < 1
        ? roundHours(dailyCap * (1 - leaveFraction))
        : null;

    for (let rowIndex = 0; rowIndex < rowCount; rowIndex++) {
      const total = roundHours(cellHours(rowIndex, date));
      if (total <= 0) {
        continue;
      }

      const left = remaining.get(key);
      if (left === null) {
        continue;
      }

      if (holidaySet.has(date)) {
        // A public holiday is premium time: every hour on it is overtime.
        // It still BURNS the monthly commitment, so working the holiday is
        // never punished by owing the hours back later. Mirrored in
        // MonthlyCompensationService::classifyEntries — keep both loops
        // in step.
        perRow[rowIndex] = roundHours(perRow[rowIndex] + total);
        remaining.set(key, roundHours(Math.max(0, (left ?? 0) - total)));
        continue;
      }

      if (leaveFraction >= 1) {
        // Full paid leave: all hours OT, do not burn remaining.
        perRow[rowIndex] = roundHours(perRow[rowIndex] + total);
        continue;
      }

      const dayCap = dayRegularLeft === null ? left ?? 0 : Math.min(left ?? 0, dayRegularLeft);
      const regular = roundHours(Math.min(total, dayCap));
      perRow[rowIndex] = roundHours(perRow[rowIndex] + roundHours(total - regular));
      remaining.set(key, roundHours(Math.max(0, (left ?? 0) - regular)));
      if (dayRegularLeft !== null) {
        dayRegularLeft = roundHours(Math.max(0, dayRegularLeft - regular));
      }
    }
  }

  return perRow;
}
