import { describe, expect, it } from 'vitest';
import { toLocalDateString } from './localDate';

describe('toLocalDateString', () => {
  it('keeps the calendar day the date picker selected at local midnight', () => {
    // react-day-picker hands us a Date at local midnight. Date#toISOString()
    // is UTC, so in Africa/Cairo (UTC+2/+3) Aug 12 00:00 becomes Aug 11 21:00Z
    // and `.slice(0, 10)` stores the day before.
    const picked = new Date(2026, 7, 12, 0, 0, 0, 0);

    expect(toLocalDateString(picked)).toBe('2026-08-12');
  });

  it('does not follow Date#toISOString when the UTC day differs from local', () => {
    const picked = new Date(2026, 7, 12, 0, 0, 0, 0);
    const utcDay = picked.toISOString().slice(0, 10);
    const localDay = toLocalDateString(picked);

    expect(localDay).toBe('2026-08-12');

    // East of UTC (Egypt), the UTC day is the previous calendar day — that
    // mismatch is the production bug. West of / on UTC the two agree.
    if (picked.getTimezoneOffset() < 0) {
      expect(utcDay).toBe('2026-08-11');
      expect(localDay).not.toBe(utcDay);
    }
  });

  it('serializes the local calendar day even when the UTC day is different', () => {
    const utcMidnight = new Date(Date.UTC(2026, 7, 12, 0, 0, 0));
    const expected = [
      utcMidnight.getFullYear(),
      String(utcMidnight.getMonth() + 1).padStart(2, '0'),
      String(utcMidnight.getDate()).padStart(2, '0'),
    ].join('-');

    expect(toLocalDateString(utcMidnight)).toBe(expected);
  });
});
