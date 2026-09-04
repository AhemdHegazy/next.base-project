import { describe, expect, it } from 'vitest';

import {
  segmentDayCount,
  segmentEndFor,
  segmentLabel,
  segmentShortLabel,
  segmentStartFor,
} from './timesheetSegment';

describe('segmentLabel', () => {
  it('collapses a range inside one month', () => {
    // The straddling week of 30 Aug 2026 splits into exactly these two.
    expect(segmentLabel('2026-08-30', '2026-08-31')).toBe('30–31 Aug 2026');
    expect(segmentLabel('2026-09-01', '2026-09-05')).toBe('1–5 Sep 2026');
  });

  it('labels a full week the same way', () => {
    expect(segmentLabel('2026-08-02', '2026-08-08')).toBe('2–8 Aug 2026');
  });

  it('drops the range for a single-day segment', () => {
    // 31 Jan 2027 is a Sunday, so January's tail segment is one day.
    expect(segmentLabel('2027-01-31', '2027-01-31')).toBe('31 Jan 2027');
  });

  it('still reads correctly for legacy rows that cross a month', () => {
    // Pre-migration data — the label must not silently lie about the range.
    expect(segmentLabel('2026-08-30', '2026-09-05')).toBe('30 Aug – 5 Sep 2026');
  });

  it('spells out both years when a legacy row crosses one', () => {
    expect(segmentLabel('2026-12-27', '2027-01-02')).toBe('27 Dec 2026 – 2 Jan 2027');
  });
});

describe('segmentShortLabel', () => {
  it('omits the year for compact placements', () => {
    expect(segmentShortLabel('2026-08-30', '2026-08-31')).toBe('30–31 Aug');
    expect(segmentShortLabel('2026-09-01', '2026-09-05')).toBe('1–5 Sep');
    expect(segmentShortLabel('2027-01-31', '2027-01-31')).toBe('31 Jan');
  });
});

describe('segmentDayCount', () => {
  it('counts inclusively', () => {
    expect(segmentDayCount('2026-08-30', '2026-08-31')).toBe(2);
    expect(segmentDayCount('2026-09-01', '2026-09-05')).toBe(5);
    expect(segmentDayCount('2026-08-02', '2026-08-08')).toBe(7);
    expect(segmentDayCount('2027-01-31', '2027-01-31')).toBe(1);
  });
});

describe('segmentStartFor / segmentEndFor', () => {
  it('clips the week to the month, mirroring the backend resolver', () => {
    // The straddling week of 30 Aug 2026 splits at the month end.
    expect(segmentStartFor(new Date(2026, 7, 30))).toBe('2026-08-30');
    expect(segmentEndFor(new Date(2026, 7, 30))).toBe('2026-08-31');
    expect(segmentStartFor(new Date(2026, 7, 31))).toBe('2026-08-30');
    expect(segmentEndFor(new Date(2026, 7, 31))).toBe('2026-08-31');

    expect(segmentStartFor(new Date(2026, 8, 1))).toBe('2026-09-01');
    expect(segmentEndFor(new Date(2026, 8, 1))).toBe('2026-09-05');
    expect(segmentStartFor(new Date(2026, 8, 3))).toBe('2026-09-01');
    expect(segmentEndFor(new Date(2026, 8, 5))).toBe('2026-09-05');
  });

  it('leaves a week wholly inside a month alone', () => {
    expect(segmentStartFor(new Date(2026, 7, 5))).toBe('2026-08-02');
    expect(segmentEndFor(new Date(2026, 7, 5))).toBe('2026-08-08');
  });

  it('handles a month that begins on a Sunday', () => {
    // 1 Nov 2026 is a Sunday, so neither end is clipped.
    expect(segmentStartFor(new Date(2026, 10, 3))).toBe('2026-11-01');
    expect(segmentEndFor(new Date(2026, 10, 3))).toBe('2026-11-07');
  });

  it('handles a one-day segment', () => {
    // 31 Jan 2027 is a Sunday: January's tail segment is that day alone.
    expect(segmentStartFor(new Date(2027, 0, 31))).toBe('2027-01-31');
    expect(segmentEndFor(new Date(2027, 0, 31))).toBe('2027-01-31');
  });

  it('never returns a segment that crosses a month', () => {
    for (let i = 0; i < 400; i++) {
      const day = new Date(2026, 0, 1 + i);
      const start = segmentStartFor(day);
      const end = segmentEndFor(day);
      expect(start.slice(0, 7)).toBe(end.slice(0, 7));
      expect(start <= end).toBe(true);
    }
  });
});
