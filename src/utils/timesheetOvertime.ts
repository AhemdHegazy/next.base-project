import { parseISO } from 'date-fns';

/**
 * Monthly commitment model: cells store total hours only.
 * Overtime is computed at month/payroll time — the grid preview treats
 * all logged hours as regular until the monthly classifier runs.
 */
export function splitCellHours(
  total: number,
  _workDate: string,
  _weekendDays: number[],
  _standardHoursPerDay: number,
): { regular: number; overtime: number } {
  if (total <= 0) {
    return { regular: 0, overtime: 0 };
  }

  return { regular: total, overtime: 0 };
}

/** @deprecated Use splitCellHours — kept for imports that only need totals. */
export function cellTotalHours(total: number): number {
  return total > 0 ? total : 0;
}

/** Day-of-week helper retained for callers that still need weekend shading. */
export function isWeekendDay(workDate: string, weekendDays: number[]): boolean {
  return weekendDays.includes(parseISO(workDate).getDay());
}
