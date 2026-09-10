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

/**
 * How much of a calendar month's hour commitment a week inherits.
 *
 * `adjusted_base_hours` is that month's required hours after approved
 * paid leave (null for freelance — no commitment, never any overtime);
 * `prior_hours` is hours that already filled that commitment before
 * this week (regular + public-holiday hours — not overtime logged on a
 * paid-leave day). The grid burns the remainder locally so the Hours / OT
 * columns stay live while the engineer types.
 */
export interface MonthCommitment {
  /** `YYYY-MM`. */
  month: string;
  adjusted_base_hours: number | null;
  prior_hours: number;
}

export interface TimesheetHoliday {
  date: string;
  name: string;
  name_ar: string | null;
  on_weekend: boolean;
}

/** Approved leave whose date falls inside this week's range. */
export interface TimesheetLeave {
  date: string;
  name: string;
  name_ar: string | null;
  /** 1 = full day, 0.5 = half day. */
  fraction: number;
  is_paid: boolean;
}

export interface Timesheet {
  id: string;
  employee_id: string;
  employee?: TimesheetEmployeeSummary | null;

  /**
   * The days this sheet covers — a Sunday–Saturday week clipped to one
   * calendar month, so 1 to 7 days.
   *
   * The straddling week of 30 Aug 2026 is two sheets, 30–31 Aug and 1–5 Sep.
   * `week_start_date` is therefore NOT always a Sunday and `week_end_date` NOT
   * always a Saturday — never derive the columns as start + 6, always walk
   * start → end. Because a segment never crosses a month, `month` / `year`
   * describe every day in it, not just the first.
   */
  week_start_date: string; // YYYY-MM-DD
  week_end_date: string;   // YYYY-MM-DD
  month: number;
  year: number;

  status: TimesheetStatus;

  /**
   * Partial-submit watermarks.
   *
   * `status` describes the CURRENT SUBMISSION, not the week — a sheet can be
   * `approved` through Wednesday while Thursday onward is still the
   * engineer's to edit. These three fields describe the week itself.
   *
   * All are `YYYY-MM-DD`, which sorts lexicographically the same way it
   * sorts chronologically, so a day is locked iff `date < open_from` — a
   * plain string compare, no parsing and no timezone to get wrong.
   */
  /** Last day covered by the current submission (pending or approved). */
  submitted_through: string | null;
  /** Last day actually approved. Frozen — these hours feed payroll. */
  approved_through: string | null;
  /** First day still editable. Never null; a fully locked week returns week_end + 1. */
  open_from: string;
  /** False once the whole week is submitted or approved. */
  has_open_days: boolean;
  is_partially_approved: boolean;
  is_fully_approved: boolean;
  /**
   * Hours awaiting a decision — the range the reviewer is about to act on.
   * Null when nothing is pending. Use this and not `total_hours` in the
   * approve dialog: on a partial submission the week total also counts days
   * already approved and days not yet submitted.
   */
  pending_hours: number | null;
  /**
   * Hours-per-day used by the grid's display OT column. Full-time and
   * freelance use Work Rules `standard_hours_per_day`; part-time is half.
   * Not the payroll / review-card rule.
   */
  hours_per_day?: number;
  /**
   * Regular (non-overtime) hours for the week.
   *
   * On the review list this is the weekly working-days cap (working
   * days in the sheet × hours-per-day, less approved paid leave). On show/salary it is still the
   * monthly commitment split. `total_hours + total_overtime` is the
   * week's logged total either way.
   */
  total_hours: number;
  total_overtime: number;
  /** Present on list responses when `project_id` is set — hours on that project only. */
  filtered_hours?: number | null;
  filtered_overtime?: number | null;
  /** Commitment context for each calendar month this week touches. */
  month_commitments?: MonthCommitment[];
  /**
   * Public holidays whose date falls inside this week's range. Used to
   * tint holiday columns. Weekend-landing holidays are included with
   * `on_weekend: true`. Grid OT treats holiday hours as all overtime,
   * same as weekend days.
   */
  holidays?: TimesheetHoliday[];
  /**
   * Approved leave (including unpaid, and cancellation-requested) whose
   * date falls inside this week's range. Used to tint leave columns.
   * Paid leave shrinks the daily regular cap (0 on a full day, half
   * of hours-per-day on a half day); hours logged that day are OT and
   * do not fill the monthly commitment.
   */
  leaves?: TimesheetLeave[];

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

export interface TimesheetListKpis {
  working_hours: number;
  overtime_hours: number;
  total_hours: number;
  submitted: number;
  approved: number;
  rejected: number;
  review_total: number;
  draft_hours: number;
  submitted_hours: number;
  approved_hours: number;
  rejected_hours: number;
}

export interface TimesheetListResponse {
  data: Timesheet[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
    kpis?: TimesheetListKpis;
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
