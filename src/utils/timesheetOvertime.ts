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
 * Grid display only: hours past `hoursPerDay` on a given calendar day
 * are overtime. Remaining regular starts at `hoursPerDay` each day and
 * is consumed in row order, so 6h + 6h on two projects is 4h OT on the
 * second row — not 0, and not 2+2.
 *
 * Public holidays and weekends are not special here. Payroll and the
 * review-list cards still use the monthly commitment.
 */
export function splitDayOvertimeByRow(
  weekDates: string[],
  rowCount: number,
  cellHours: (rowIndex: number, workDate: string) => number,
  hoursPerDay: number,
): number[] {
  const perRow = new Array<number>(rowCount).fill(0);
  if (hoursPerDay <= 0 || rowCount === 0) {
    return perRow;
  }

  const dates = [...weekDates].sort();

  for (const date of dates) {
    let remaining = roundHours(hoursPerDay);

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
): number[] {
  const perRow = new Array<number>(rowCount).fill(0);
  if (commitments.length === 0) {
    return perRow;
  }

  const remaining = remainingByMonth(commitments);
  const dates = [...weekDates].sort();
  const holidaySet = new Set(holidayDates);

  for (const date of dates) {
    const key = monthKey(date);
    if (!remaining.has(key)) {
      continue;
    }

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

      const regular = roundHours(Math.min(total, left ?? 0));
      perRow[rowIndex] = roundHours(perRow[rowIndex] + roundHours(total - regular));
      remaining.set(key, roundHours(Math.max(0, (left ?? 0) - regular)));
    }
  }

  return perRow;
}
