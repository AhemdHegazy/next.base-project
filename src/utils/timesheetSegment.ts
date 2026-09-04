/**
 * Labels for a timesheet *segment* — one Sunday–Saturday week clipped to a
 * calendar month.
 *
 * A sheet used to be a whole week, so "Week of 30 Aug" was enough to name it.
 * Now the week of 30 Aug 2026 is two sheets — 30–31 Aug and 1–5 Sep — and a
 * label that names only the start is actively misleading about which days (and
 * which month) the sheet covers. Every segment label states its real range.
 */

import {
  differenceInCalendarDays,
  endOfMonth,
  endOfWeek,
  format,
  max as maxDate,
  min as minDate,
  parseISO,
  startOfMonth,
  startOfWeek,
} from 'date-fns';

/**
 * The segment that owns `date` — the mirror of the backend's
 * `TimesheetWeekSegment::containing()`.
 *
 * Kept in sync deliberately: the client needs it to look up "the sheet
 * covering today" without a round trip, and to decide which sheet a clicked
 * calendar day belongs to. The backend remains the authority — it clamps every
 * create — so a drift here costs a redundant request, never a wrong write.
 */
export function segmentStartFor(date: Date): string {
  return format(maxDate([startOfWeek(date, { weekStartsOn: 0 }), startOfMonth(date)]), 'yyyy-MM-dd');
}

export function segmentEndFor(date: Date): string {
  return format(minDate([endOfWeek(date, { weekStartsOn: 0 }), endOfMonth(date)]), 'yyyy-MM-dd');
}

/** Inclusive, so a full week is 7 and a one-day segment is 1. */
export function segmentDayCount(startDate: string, endDate: string): number {
  return differenceInCalendarDays(parseISO(endDate), parseISO(startDate)) + 1;
}

/**
 * The full label, e.g. `30–31 Aug 2026`, `1–5 Sep 2026`, `31 Jan 2027`.
 *
 * Segments never cross a month, but legacy rows written before the split
 * migration can, so the cross-month and cross-year forms are kept rather than
 * assumed away — a label must never misstate the range it names.
 */
export function segmentLabel(startDate: string, endDate: string): string {
  const start = parseISO(startDate);
  const end = parseISO(endDate);

  if (startDate === endDate) {
    return format(start, 'd MMM yyyy');
  }

  if (start.getFullYear() !== end.getFullYear()) {
    return `${format(start, 'd MMM yyyy')} – ${format(end, 'd MMM yyyy')}`;
  }

  if (start.getMonth() !== end.getMonth()) {
    return `${format(start, 'd MMM')} – ${format(end, 'd MMM yyyy')}`;
  }

  return `${format(start, 'd')}–${format(end, 'd MMM yyyy')}`;
}

/** The same label without the year, for tight placements like list cards. */
export function segmentShortLabel(startDate: string, endDate: string): string {
  const start = parseISO(startDate);
  const end = parseISO(endDate);

  if (startDate === endDate) {
    return format(start, 'd MMM');
  }

  if (start.getMonth() !== end.getMonth() || start.getFullYear() !== end.getFullYear()) {
    return `${format(start, 'd MMM')} – ${format(end, 'd MMM')}`;
  }

  return `${format(start, 'd')}–${format(end, 'd MMM')}`;
}
