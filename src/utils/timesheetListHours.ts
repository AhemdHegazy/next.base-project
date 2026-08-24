import type { Timesheet } from '@/types/timesheet';

/**
 * Hours shown on the review list. A project filter scopes these to that
 * project's entries; every other filter keeps the stored week totals.
 */
export function timesheetListHours(timesheet: Timesheet): { hours: number; overtime: number } {
  return {
    hours: Number(timesheet.filtered_hours ?? timesheet.total_hours) || 0,
    overtime: Number(timesheet.filtered_overtime ?? timesheet.total_overtime) || 0,
  };
}

export interface TimesheetListStats {
  workingHours: number;
  overtimeHours: number;
  /** Regular hours + overtime. */
  totalHours: number;
  submitted: number;
  approved: number;
  rejected: number;
  /** Submitted + approved + rejected (drafts are not part of this KPI). */
  reviewTotal: number;
}

/** Page-level KPIs for the timesheet review list. */
export function timesheetListStats(timesheets: Timesheet[]): TimesheetListStats {
  let workingHours = 0;
  let overtimeHours = 0;
  let submitted = 0;
  let approved = 0;
  let rejected = 0;

  for (const timesheet of timesheets) {
    const { hours, overtime } = timesheetListHours(timesheet);
    workingHours += hours;
    overtimeHours += overtime;
    if (timesheet.status === 'submitted') submitted += 1;
    else if (timesheet.status === 'approved') approved += 1;
    else if (timesheet.status === 'rejected') rejected += 1;
  }

  return {
    workingHours,
    overtimeHours,
    totalHours: workingHours + overtimeHours,
    submitted,
    approved,
    rejected,
    reviewTotal: submitted + approved + rejected,
  };
}
