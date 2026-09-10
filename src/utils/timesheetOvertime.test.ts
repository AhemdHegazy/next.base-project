import { describe, expect, it } from 'vitest';
import {
  isWeekendDay,
  splitDayOvertimeByRow,
  splitLoggedDayHours,
  splitWeekOvertimeByRow,
} from './timesheetOvertime';
import type { MonthCommitment } from '@/types/timesheet';

const AUG: MonthCommitment[] = [
  { month: '2026-08', adjusted_base_hours: 176, prior_hours: 168 },
];

/** Sun 16 Aug → Sat 22 Aug 2026. */
const WEEK = [
  '2026-08-16',
  '2026-08-17',
  '2026-08-18',
  '2026-08-19',
  '2026-08-20',
  '2026-08-21',
  '2026-08-22',
];

function cells(map: Record<string, number>) {
  return (rowIndex: number, date: string) => map[`${rowIndex}:${date}`] ?? 0;
}

describe('splitWeekOvertimeByRow', () => {
  it('claims nothing while the month commitment is unfilled', () => {
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-17': 12, '0:2026-08-18': 12 }),
      commitments,
    );
    expect(rows).toEqual([0]);
  });

  it('starts overtime only after the commitment is filled', () => {
    // 168h already logged, 8h of the 176h commitment left.
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-17': 8, '0:2026-08-18': 8 }),
      AUG,
    );
    expect(rows).toEqual([8]);
  });

  it('counts weekend hours as regular while the commitment is unfilled', () => {
    // 2026-08-21 is a Friday, 08-22 a Saturday — weekend under the
    // Egyptian default, but weekends no longer force overtime.
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-21': 6, '0:2026-08-22': 6 }),
      commitments,
    );
    expect(rows).toEqual([0]);
  });

  it('burns each month separately across a straddling week', () => {
    // Sun 30 Aug – Sat 5 Sep 2026: August is full, September is empty.
    const week = [
      '2026-08-30',
      '2026-08-31',
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
    ];
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 176 },
      { month: '2026-09', adjusted_base_hours: 176, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      week,
      1,
      cells({ '0:2026-08-31': 5, '0:2026-09-01': 9 }),
      commitments,
    );
    // August is already full → all 5h are OT. September has room → 0h.
    expect(rows).toEqual([5]);
  });

  it('shares one month threshold across rows, oldest date first', () => {
    const rows = splitWeekOvertimeByRow(
      WEEK,
      2,
      cells({
        '0:2026-08-17': 6,
        '1:2026-08-17': 6,
        '0:2026-08-18': 4,
      }),
      AUG,
    );
    // 8h left: row 0 takes 6 regular, row 1 gets 2 regular + 4 OT,
    // then row 0's next day is entirely OT.
    expect(rows).toEqual([4, 4]);
  });

  it('never claims overtime for a scheme with no commitment', () => {
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-17': 12 }),
      [{ month: '2026-08', adjusted_base_hours: null, prior_hours: 0 }],
    );
    expect(rows).toEqual([0]);
  });

  it('claims nothing when the server sent no commitment context', () => {
    const rows = splitWeekOvertimeByRow(WEEK, 1, cells({ '0:2026-08-17': 12 }), []);
    expect(rows).toEqual([0]);
  });

  it('treats holiday hours as overtime while the commitment is unfilled', () => {
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-19': 8 }),
      commitments,
      ['2026-08-19'],
    );
    expect(rows).toEqual([8]);
  });

  it('still burns the remainder when holiday hours fill the commitment', () => {
    // 8h left; 8h on a holiday consumes them all, so the next day is OT.
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-19': 8, '0:2026-08-20': 4 }),
      AUG,
      ['2026-08-19'],
    );
    expect(rows).toEqual([12]);
  });

  it('never claims holiday overtime for a scheme with no commitment', () => {
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-19': 8 }),
      [{ month: '2026-08', adjusted_base_hours: null, prior_hours: 0 }],
      ['2026-08-19'],
    );
    expect(rows).toEqual([0]);
  });

  it('ignores holiday dates outside weekDates', () => {
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-17': 8 }),
      commitments,
      ['2026-08-14'],
    );
    expect(rows).toEqual([0]);
  });

  it('classifies a holiday on the September side of a straddling week', () => {
    const week = [
      '2026-08-30',
      '2026-08-31',
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
    ];
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 0 },
      { month: '2026-09', adjusted_base_hours: 176, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      week,
      1,
      cells({ '0:2026-08-31': 5, '0:2026-09-01': 8 }),
      commitments,
      ['2026-09-01'],
    );
    expect(rows).toEqual([8]);
  });

  it('shares holiday overtime across rows in date-then-row order', () => {
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 176, prior_hours: 168 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      2,
      cells({
        '0:2026-08-19': 6,
        '1:2026-08-19': 6,
      }),
      commitments,
      ['2026-08-19'],
    );
    // Both rows' holiday hours are OT; the 8h remainder is burned by
    // row 0 (6) then row 1 (2), matching server (work_date, id) order.
    expect(rows).toEqual([6, 6]);
  });

  it('mirrors HolidayOvertimeTest headline numbers', () => {
    // backend/tests/Feature/Payroll/HolidayOvertimeTest.php
    // test_full_time_holiday_hours_are_overtime_and_still_fill_the_commitment
    const week = [
      '2026-08-02',
      '2026-08-03',
      '2026-08-04',
      '2026-08-05',
      '2026-08-06',
      '2026-08-07',
      '2026-08-08',
    ];
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 168, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      week,
      1,
      cells({ '0:2026-08-05': 8 }),
      commitments,
      ['2026-08-05'],
    );
    expect(rows).toEqual([8]);
  });
});

describe('splitDayOvertimeByRow', () => {
  it('puts hours past 8 on a single cell into OT', () => {
    expect(
      splitDayOvertimeByRow(WEEK, 1, cells({ '0:2026-08-17': 10 }), 8),
    ).toEqual([2]);
  });

  it('claims nothing at exactly hours-per-day', () => {
    expect(
      splitDayOvertimeByRow(WEEK, 1, cells({ '0:2026-08-17': 8 }), 8),
    ).toEqual([0]);
  });

  it('claims nothing under hours-per-day', () => {
    expect(
      splitDayOvertimeByRow(WEEK, 1, cells({ '0:2026-08-17': 6 }), 8),
    ).toEqual([0]);
  });

  it('shares one day cap across rows in row order', () => {
    expect(
      splitDayOvertimeByRow(
        WEEK,
        2,
        cells({
          '0:2026-08-17': 6,
          '1:2026-08-17': 6,
        }),
        8,
      ),
    ).toEqual([0, 4]);
  });

  it('resets the cap each calendar day', () => {
    expect(
      splitDayOvertimeByRow(
        WEEK,
        1,
        cells({ '0:2026-08-17': 10, '0:2026-08-18': 10 }),
        8,
      ),
    ).toEqual([4]);
  });

  it('puts every weekend hour into OT', () => {
    expect(
      splitDayOvertimeByRow(
        WEEK,
        1,
        cells({ '0:2026-08-21': 6, '0:2026-08-22': 10 }),
        8,
        [5, 6],
      ),
    ).toEqual([16]);
  });

  it('keeps the daily cap on working days in a 5-day week', () => {
    expect(
      splitDayOvertimeByRow(WEEK, 1, cells({ '0:2026-08-17': 10 }), 8, [5, 6]),
    ).toEqual([2]);
  });

  it('uses a 4h cap for part-time working days', () => {
    expect(
      splitDayOvertimeByRow(WEEK, 1, cells({ '0:2026-08-17': 5 }), 4, [5, 6]),
    ).toEqual([1]);
  });

  it('puts every public-holiday hour into OT', () => {
    expect(
      splitDayOvertimeByRow(
        WEEK,
        1,
        cells({ '0:2026-08-19': 8 }),
        8,
        [5, 6],
        ['2026-08-19'],
      ),
    ).toEqual([8]);
  });

  it('puts every full paid-leave hour into OT', () => {
    expect(
      splitDayOvertimeByRow(
        WEEK,
        1,
        cells({ '0:2026-08-17': 8 }),
        8,
        [5, 6],
        [],
        { '2026-08-17': 1 },
      ),
    ).toEqual([8]);
  });

  it('caps a half-day of paid leave at 4h regular', () => {
    expect(
      splitDayOvertimeByRow(
        WEEK,
        1,
        cells({ '0:2026-08-17': 8 }),
        8,
        [5, 6],
        [],
        { '2026-08-17': 0.5 },
      ),
    ).toEqual([4]);
  });

  it('caps a 3-working-day part-time week at 12h regular', () => {
    // 1–5 Sep 2026: Tue–Thu working, Fri–Sat weekend. 4h × 3 = 12.
    const week = [
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
    ];
    expect(
      splitDayOvertimeByRow(
        week,
        1,
        cells({
          '0:2026-09-01': 8,
          '0:2026-09-02': 11,
          '0:2026-09-03': 10,
          '0:2026-09-05': 10,
        }),
        4,
        [5, 6],
      ),
    ).toEqual([27]);
  });

  it('caps a 3-working-day full-time week at 24h regular', () => {
    const week = [
      '2026-09-01',
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
    ];
    expect(
      splitDayOvertimeByRow(
        week,
        1,
        cells({
          '0:2026-09-01': 8,
          '0:2026-09-02': 11,
          '0:2026-09-03': 10,
          '0:2026-09-05': 10,
        }),
        8,
        [5, 6],
      ),
    ).toEqual([15]);
  });
});

describe('splitLoggedDayHours', () => {
  it('caps a full-time weekday at 8h regular', () => {
    expect(splitLoggedDayHours('2026-08-17', 10, 8, [5, 6])).toEqual({
      regular: 8,
      overtime: 2,
    });
  });

  it('caps a part-time weekday at 4h regular', () => {
    expect(splitLoggedDayHours('2026-08-17', 5, 4, [5, 6])).toEqual({
      regular: 4,
      overtime: 1,
    });
  });

  it('keeps hours under the cap as regular', () => {
    expect(splitLoggedDayHours('2026-08-17', 3, 8, [5, 6])).toEqual({
      regular: 3,
      overtime: 0,
    });
  });

  it('puts every weekend hour into OT', () => {
    expect(splitLoggedDayHours('2026-08-21', 6, 8, [5, 6])).toEqual({
      regular: 0,
      overtime: 6,
    });
  });

  it('puts every public-holiday hour into OT', () => {
    expect(splitLoggedDayHours('2026-08-19', 8, 8, [5, 6], ['2026-08-19'])).toEqual({
      regular: 0,
      overtime: 8,
    });
  });

  it('puts every full paid-leave hour into OT', () => {
    expect(
      splitLoggedDayHours('2026-08-17', 8, 8, [5, 6], [], { '2026-08-17': 1 }),
    ).toEqual({
      regular: 0,
      overtime: 8,
    });
  });

  it('caps a half-day of paid leave at 4h regular', () => {
    expect(
      splitLoggedDayHours('2026-08-17', 8, 8, [5, 6], [], { '2026-08-17': 0.5 }),
    ).toEqual({
      regular: 4,
      overtime: 4,
    });
  });
});

describe('paid leave vs monthly remaining', () => {
  it('treats full leave-day hours as overtime without burning remaining', () => {
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 152, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-17': 8, '0:2026-08-18': 8 }),
      commitments,
      [],
      { '2026-08-17': 1 },
    );
    // Leave day is 8 OT and does not fill 152, so the next day is still regular.
    expect(rows).toEqual([8]);
  });

  it('burns only the half-day regular cap against remaining', () => {
    const commitments: MonthCommitment[] = [
      { month: '2026-08', adjusted_base_hours: 4, prior_hours: 0 },
    ];
    const rows = splitWeekOvertimeByRow(
      WEEK,
      1,
      cells({ '0:2026-08-17': 8, '0:2026-08-18': 4 }),
      commitments,
      [],
      { '2026-08-17': 0.5 },
      8,
    );
    // 4h regular on the half-leave day fills the 4h remainder; extra 4h
    // that day + the next 4h are OT.
    expect(rows).toEqual([8]);
  });
});

describe('isWeekendDay', () => {
  it('still identifies weekend days for shading', () => {
    expect(isWeekendDay('2026-08-21', [5, 6])).toBe(true);
    expect(isWeekendDay('2026-08-17', [5, 6])).toBe(false);
  });
});
