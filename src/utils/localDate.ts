import { format } from 'date-fns';

/**
 * Serialize a Date as a calendar day (YYYY-MM-DD) in the user's timezone.
 *
 * Date pickers (react-day-picker) emit Dates at local midnight. Do not use
 * `date.toISOString().slice(0, 10)` — that is UTC and shifts the day
 * backwards in timezones east of UTC (e.g. Africa/Cairo).
 */
export function toLocalDateString(date: Date): string {
  return format(date, 'yyyy-MM-dd');
}
