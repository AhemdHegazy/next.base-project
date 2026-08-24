/**
 * Types for the Time Tracking module — kept in sync with the Laravel
 * `TimesheetResource` and `TimesheetStatus` enum on the backend.
 *
 * Non-billable categories are now dynamic (managed via the admin UI
 * at /admin/non-billable-categories). The `NonBillableCategory` type
 * is a plain string — the category `key` from the database.
 */

export type TimesheetStatus = 'draft' | 'submitted' | 'approved' | 'rejected';

/** Category key from the `non_billable_categories` table. */
export type NonBillableCategory = string;

export const STATUS_LABELS: Record<TimesheetStatus, string> = {
  draft: 'Draft',
  submitted: 'Submitted',
  approved: 'Approved',
  rejected: 'Rejected',
};

export interface TimesheetEmployeeSummary {
  id: string;
  employee_code: string;
  display_name: string;
  department: string;
}

export interface TimesheetEntryProject {
  id: string;
  code: string;
  name: string;
  client_name: string | null;
  service_name: string | null;
  project_kind: 'C' | 'T';
}

/**
 * One slice of a day-cell's hours assigned to a project task. The cell
 * total equals the sum of its allocations. `task` is a lightweight
 * denormalised summary the grid uses to render the kanban-style ticket
 * even when the full task isn't in the picker list.
 */
export interface TaskAllocation {
  id?: string;
  task_id: string;
  hours: number;
  notes?: string | null;
  task?: {
    id: string;
    title: string;
    project_code: string | null;
    status_name: string | null;
    status_color: string | null;
  } | null;
}

export interface TimesheetEntry {
  id: string;
  timesheet_id: string;
  project_id: string | null;
  project?: TimesheetEntryProject | null;
  work_date: string; // YYYY-MM-DD
  hours: number;
  overtime_hours: number;
  is_billable: boolean;
  non_billable_category: NonBillableCategory | null;
  notes: string | null;
  task_allocations?: TaskAllocation[];
}

export interface TimesheetApprover {
  id: string;
  name: string;
}

/**
 * Live hours-budget warning returned by a bulk-save when the engineer's
 * hours pushed a project's team-wide total over its estimated hours.
 * Drives the inline grid banner + toast.
 */
export interface ProjectBudgetWarning {
  project_id: string;
  code: string;
  name: string;
  estimated_hours: number;
  actual_hours: number;
  over_by: number;
}

export interface Timesheet {
  id: string;
  employee_id: string;
  employee?: TimesheetEmployeeSummary | null;

  week_start_date: string; // YYYY-MM-DD (Sunday)
  week_end_date: string;   // YYYY-MM-DD (Saturday)
  month: number;
  year: number;

  status: TimesheetStatus;
  total_hours: number;
  total_overtime: number;
  /** Present on list responses when `project_id` is set — hours on that project only. */
  filtered_hours?: number | null;
  filtered_overtime?: number | null;

  submitted_at: string | null;
  approved_by: string | null;
  approver?: TimesheetApprover | null;
  approved_at: string | null;
  rejection_reason: string | null;

  entries?: TimesheetEntry[];

  /**
   * Hours-budget warnings, present on a bulk-save response when one or
   * more touched projects are over their estimate. Empty/absent on every
   * other response.
   */
  warnings?: ProjectBudgetWarning[];

  created_at: string;
  updated_at: string;
}

export interface TimesheetListParams {
  employee_id?: string;
  /** Force the logged-in user's employee — personal My timesheets only. */
  mine?: boolean;
  status?: TimesheetStatus;
  year?: number;
  month?: number;
  /** Only timesheets with an entry on this project; list hours then scope to it. */
  project_id?: string;
  /** Inclusive week_start_date lower bound (YYYY-MM-DD). */
  date_from?: string;
  /** Inclusive week_start_date upper bound (YYYY-MM-DD). */
  date_to?: string;
  /** Server-side search across employee name (EN/AR) and code. */
  search?: string;
  page?: number;
  per_page?: number;
}

export interface TimesheetListResponse {
  data: Timesheet[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

/**
 * Single row sent in a bulk-save request.
 *
 * `hours` is the TOTAL hours the engineer worked that day on that row.
 * The server splits it into regular + overtime based on work_rules
 * (weekend_days + standard_hours_per_day). Frontend never sends an
 * overtime field — the split is server-owned.
 */
export interface BulkSaveRow {
  project_id?: string | null;
  non_billable_category?: NonBillableCategory | null;
  work_date: string;
  hours: number;
  notes?: string | null;
  /**
   * Per-task split of this row's hours. Sent only for project rows when
   * the tasks module is on; the server validates that the allocation
   * hours sum exactly to `hours`.
   */
  task_allocations?: { task_id: string; hours: number; notes?: string | null }[];
}

/** Aggregated row returned by `GET /timesheets/summary/{year}/{month}`. */
export interface MonthlySummaryRow {
  project_id: string | null;
  project_code: string | null;
  project_name: string | null;
  client_name: string | null;
  service_name: string | null;
  employee_id: string;
  employee_name: string;
  total_hours: number;
  total_overtime: number;
}

/**
 * Salary preview for a single timesheet (one week). Matches
 * `TimesheetService::weeklySalary()` on the backend.
 */
export interface TimesheetSalary {
  regular_hours: number;
  overtime_hours: number;
  hourly_rate_piasters: number;
  overtime_multiplier: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
}

/**
 * One row per employee for a given month. Matches
 * `TimesheetService::monthlySalaries()` on the backend.
 */
export interface MonthlySalaryRow {
  employee_id: string;
  employee_name: string;
  regular_hours: number;
  overtime_hours: number;
  hourly_rate_piasters: number;
  overtime_multiplier: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
}
