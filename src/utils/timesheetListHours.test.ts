import { describe, expect, it } from 'vitest';
import type { Timesheet } from '@/types/timesheet';
import { timesheetListHours, timesheetListStats, timesheetListStatsFromKpis } from './timesheetListHours';

function sheet(overrides: Partial<Timesheet> = {}): Timesheet {
  return {
    id: 'ts-1',
    employee_id: 'emp-1',
    week_start_date: '2026-08-02',
    week_end_date: '2026-08-08',
    month: 8,
    year: 2026,
    status: 'submitted',
    // Whole week pending review — the shape a plain (non-partial) submit
    // produces, so these defaults keep the existing cases meaning what they
    // meant before partial submit existed.
    submitted_through: '2026-08-08',
    approved_through: null,
    open_from: '2026-08-09',
    has_open_days: false,
    is_partially_approved: false,
    is_fully_approved: false,
    pending_hours: 42,
    total_hours: 40,
    total_overtime: 2,
    submitted_at: null,
    approved_by: null,
    approved_at: null,
    rejection_reason: null,
    created_at: '',
    updated_at: '',
    ...overrides,
  };
}

describe('timesheetListHours', () => {
  it('uses the stored week totals when no project filter was applied', () => {
    expect(timesheetListHours(sheet())).toEqual({ hours: 40, overtime: 2 });
  });

  it('uses project-scoped hours when the list filtered by project', () => {
    expect(
      timesheetListHours(
        sheet({
          filtered_hours: 3,
          filtered_overtime: 0,
        }),
      ),
    ).toEqual({ hours: 3, overtime: 0 });
  });
});

describe('timesheetListStats', () => {
  it('adds overtime into total hours and keeps working hours separate', () => {
    expect(
      timesheetListStats([
        sheet({ total_hours: 40, total_overtime: 2, status: 'submitted' }),
        sheet({
          id: 'ts-2',
          total_hours: 8,
          total_overtime: 1,
          status: 'approved',
        }),
        sheet({ id: 'ts-3', total_hours: 5, total_overtime: 0, status: 'draft' }),
      ]),
    ).toEqual({
      workingHours: 53,
      overtimeHours: 3,
      totalHours: 56,
      submitted: 1,
      approved: 1,
      rejected: 0,
      reviewTotal: 2,
      draftHours: 5,
      submittedHours: 42,
      approvedHours: 9,
      rejectedHours: 0,
    });
  });

  it('groups hours by status including overtime and rejected sheets', () => {
    expect(
      timesheetListStats([
        sheet({ total_hours: 8, total_overtime: 1, status: 'draft' }),
        sheet({
          id: 'ts-2',
          total_hours: 40,
          total_overtime: 2,
          status: 'submitted',
        }),
        sheet({
          id: 'ts-3',
          total_hours: 32,
          total_overtime: 0,
          status: 'approved',
        }),
        sheet({
          id: 'ts-4',
          total_hours: 10,
          total_overtime: 1,
          status: 'rejected',
        }),
      ]),
    ).toEqual({
      workingHours: 90,
      overtimeHours: 4,
      totalHours: 94,
      submitted: 1,
      approved: 1,
      rejected: 1,
      reviewTotal: 3,
      draftHours: 9,
      submittedHours: 42,
      approvedHours: 32,
      rejectedHours: 11,
    });
  });

  it('maps monthly list KPIs onto the card stats shape', () => {
    expect(
      timesheetListStatsFromKpis({
        working_hours: 176,
        overtime_hours: 32.5,
        total_hours: 208.5,
        submitted: 2,
        approved: 2,
        rejected: 0,
        review_total: 4,
        draft_hours: 20.5,
        submitted_hours: 101,
        approved_hours: 87,
        rejected_hours: 0,
      }),
    ).toEqual({
      workingHours: 176,
      overtimeHours: 32.5,
      totalHours: 208.5,
      submitted: 2,
      approved: 2,
      rejected: 0,
      reviewTotal: 4,
      draftHours: 20.5,
      submittedHours: 101,
      approvedHours: 87,
      rejectedHours: 0,
    });
  });
});
