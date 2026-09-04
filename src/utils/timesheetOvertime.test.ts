import { describe, expect, it } from 'vitest';
import { isWeekendDay, splitWeekOvertimeByRow } from './timesheetOvertime';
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
});

describe('isWeekendDay', () => {
  it('still identifies weekend days for shading', () => {
    expect(isWeekendDay('2026-08-21', [5, 6])).toBe(true);
    expect(isWeekendDay('2026-08-17', [5, 6])).toBe(false);
  });
});
