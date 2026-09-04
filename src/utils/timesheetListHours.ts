import type { Timesheet } from '@/types/timesheet';

/**
 * Hours shown on the review list.
 *
 * `total_hours` / `total_overtime` arrive already classified against the
 * employee's calendar-month commitment (the server splits them; see
 * `TimesheetService::attachClassifiedHours`), so a week contributes
 * overtime only once that month's required hours are filled. A project
 * filter scopes both figures to that project's entries.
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
  /** Working hours + overtime, grouped by timesheet status. */
  draftHours: number;
  submittedHours: number;
  approvedHours: number;
  rejectedHours: number;
}

/** Page-level KPIs for the timesheet review list. */
export function timesheetListStats(timesheets: Timesheet[]): TimesheetListStats {
  let workingHours = 0;
  let overtimeHours = 0;
  let submitted = 0;
  let approved = 0;
  let rejected = 0;
  let draftHours = 0;
  let submittedHours = 0;
  let approvedHours = 0;
  let rejectedHours = 0;

  for (const timesheet of timesheets) {
    const { hours, overtime } = timesheetListHours(timesheet);
    const statusHours = hours + overtime;
    workingHours += hours;
    overtimeHours += overtime;
    if (timesheet.status === 'draft') {
      draftHours += statusHours;
    } else if (timesheet.status === 'submitted') {
      submitted += 1;
      submittedHours += statusHours;
    } else if (timesheet.status === 'approved') {
      approved += 1;
      approvedHours += statusHours;
    } else if (timesheet.status === 'rejected') {
      rejected += 1;
      rejectedHours += statusHours;
    }
  }

  return {
    workingHours,
    overtimeHours,
    totalHours: workingHours + overtimeHours,
    submitted,
    approved,
    rejected,
    reviewTotal: submitted + approved + rejected,
    draftHours,
    submittedHours,
    approvedHours,
    rejectedHours,
  };
}
