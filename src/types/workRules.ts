/**
 * Company-wide work rules — a single admin-editable settings row.
 *
 * Shape mirrors `WorkRuleResource::toArray()` on the Laravel side.
 * Read via `useWorkRules()` from an admin settings page and from the
 * employee form's "calculate hourly rate from basic salary" helper.
 * Phase 5 payroll (not yet built) will read `overtime_multiplier` to
 * compute OT pay.
 */
export interface WorkRules {
  id: string;
  /** Typical working day in hours. Default 8. */
  standard_hours_per_day: number;
  /** Typical working days per month. Default 22 (Fri+Sat weekend). */
  standard_working_days_per_month: number;
  /** Multiplier applied to hourly rate for OT. Default 1.5. */
  overtime_multiplier: number;
  updated_by: string | null;
  updated_at: string | null;
  created_at: string | null;
}

/** Body accepted by `PUT /api/v1/admin/work-rules`. All fields optional. */
export interface UpdateWorkRulesPayload {
  standard_hours_per_day?: number;
  standard_working_days_per_month?: number;
  overtime_multiplier?: number;
}
