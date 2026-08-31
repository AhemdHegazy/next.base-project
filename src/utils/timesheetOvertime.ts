import { parseISO } from 'date-fns';

import { roundHours } from '@/utils/duration';

export interface HoursSplit {
  regular: number;
  overtime: number;
}

/** Day-of-week helper for weekend shading and OT (0 = Sunday). */
export function isWeekendDay(workDate: string, weekendDays: number[]): boolean {
  return weekendDays.includes(parseISO(workDate).getDay());
}

/**
 * Split one day's row totals into regular vs overtime.
 *
 * Weekend → every hour is overtime. Other days → the first
 * `standardHoursPerDay` across all rows (FIFO) are regular.
 */
export function splitDayRowHours(
  rowTotals: number[],
  workDate: string,
  weekendDays: number[],
  standardHoursPerDay: number,
): HoursSplit[] {
  const weekend = isWeekendDay(workDate, weekendDays);
  let remainingRegular = weekend ? 0 : Math.max(0, standardHoursPerDay);

  return rowTotals.map(raw => {
    const total = roundHours(raw);
    if (total <= 0) {
      return { regular: 0, overtime: 0 };
    }
    const regular = roundHours(Math.min(total, remainingRegular));
    const overtime = roundHours(total - regular);
    remainingRegular = roundHours(Math.max(0, remainingRegular - regular));
    return { regular, overtime };
  });
}

/**
 * Single-row helper for tests and callers that have one cell on a day.
 * Multi-row days must use `splitDayRowHours` so they share the cap.
 */
export function splitCellHours(
  total: number,
  workDate: string,
  weekendDays: number[],
  standardHoursPerDay: number,
): HoursSplit {
  return splitDayRowHours([total], workDate, weekendDays, standardHoursPerDay)[0];
}
