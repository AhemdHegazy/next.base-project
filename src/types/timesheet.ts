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
}

export interface TimesheetApprover {
  id: string;
  name: string;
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

  submitted_at: string | null;
  approved_by: string | null;
  approver?: TimesheetApprover | null;
  approved_at: string | null;
  rejection_reason: string | null;

  entries?: TimesheetEntry[];

  created_at: string;
  updated_at: string;
}

export interface TimesheetListParams {
  employee_id?: string;
  status?: TimesheetStatus;
  year?: number;
  month?: number;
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

/** Single row sent in a bulk-save request. */
export interface BulkSaveRow {
  project_id?: string | null;
  non_billable_category?: NonBillableCategory | null;
  work_date: string;
  hours: number;
  overtime_hours: number;
  notes?: string | null;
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
