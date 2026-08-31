import { describe, expect, it } from 'vitest';
import { splitCellHours, splitDayRowHours } from './timesheetOvertime';

describe('timesheet daily overtime', () => {
  const weekendDays = [5, 6];
  const standard = 8;

  it('returns all zeros for empty input', () => {
    expect(splitCellHours(0, '2026-08-17', weekendDays, standard)).toEqual({
      regular: 0,
      overtime: 0,
    });
  });

  it('keeps a weekday cell at or under the daily cap as regular', () => {
    expect(splitCellHours(8, '2026-08-17', weekendDays, standard)).toEqual({
      regular: 8,
      overtime: 0,
    });
  });

  it('spills weekday hours above the daily cap into overtime', () => {
    expect(splitCellHours(11.75, '2026-08-17', weekendDays, standard)).toEqual({
      regular: 8,
      overtime: 3.75,
    });
  });

  it('marks every weekend hour as overtime', () => {
    expect(splitCellHours(5, '2026-08-22', weekendDays, standard)).toEqual({
      regular: 0,
      overtime: 5,
    });
  });

  it('shares the daily cap across rows in FIFO order', () => {
    expect(splitDayRowHours([5, 5], '2026-08-17', weekendDays, standard)).toEqual([
      { regular: 5, overtime: 0 },
      { regular: 3, overtime: 2 },
    ]);
  });

  it('treats both rows on a weekend as overtime', () => {
    expect(splitDayRowHours([3, 2], '2026-08-21', weekendDays, standard)).toEqual([
      { regular: 0, overtime: 3 },
      { regular: 0, overtime: 2 },
    ]);
  });
});
