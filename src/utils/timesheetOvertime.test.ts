import { describe, expect, it } from 'vitest';
import { splitCellHours } from './timesheetOvertime';

describe('splitCellHours', () => {
  const weekendDays = [5, 6];
  const standard = 8;

  it('returns all zeros for empty input', () => {
    expect(splitCellHours(0, '2026-08-17', weekendDays, standard)).toEqual({
      regular: 0,
      overtime: 0,
    });
  });

  it('stores the full cell total as regular under monthly commitment model', () => {
    expect(splitCellHours(11.75, '2026-08-17', weekendDays, standard)).toEqual({
      regular: 11.75,
      overtime: 0,
    });
  });

  it('does not mark weekend cells as overtime at save time', () => {
    expect(splitCellHours(5, '2026-08-22', weekendDays, standard)).toEqual({
      regular: 5,
      overtime: 0,
    });
  });
});
