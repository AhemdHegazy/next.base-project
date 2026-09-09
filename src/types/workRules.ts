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
  /**
   * Days of the week considered weekend. JS Date.getDay() / Carbon
   * dayOfWeek convention: 0=Sun, 1=Mon, …, 6=Sat. Weekend days are
   * excluded from the working-day / commitment count; hours logged on
   * them are regular until the month's commitment is filled. Default
   * [5, 6] (Fri+Sat).
   */
  weekend_days: number[];
  /** Day of month on which salaries are paid (1–31). null = not configured. */
  payday: number | null;
  updated_by: string | null;
  updated_at: string | null;
  created_at: string | null;
}

/** Body accepted by `PUT /api/v1/admin/work-rules`. All fields optional. */
export interface UpdateWorkRulesPayload {
  standard_hours_per_day?: number;
  standard_working_days_per_month?: number;
  overtime_multiplier?: number;
  weekend_days?: number[];
  payday?: number | null;
}

/**
 * One calendar month treated as a payroll period.
 *
 * Mirrors `WorkingMonthResource` on the Laravel side. Working days come
 * from the same calculator payroll and the overtime classification use,
 * so weekends and public holidays are already excluded — which is why
 * this is fetched rather than computed in the browser.
 */
export interface WorkingMonth {
  year: number;
  /** 1-12. */
  month: number;
  /** `YYYY-MM`. */
  key: string;
  /** e.g. `August 2026`. */
  label: string;
  /** e.g. `Aug`. */
  short_label: string;
  start_date: string;
  end_date: string;
  working_days: number;
  /** working_days x standard_hours_per_day. */
  full_time_month_hours: number;
  /** Half a day per working day. */
  part_time_month_hours: number;
  /** Public holidays that fell on an otherwise-working day. */
  public_holidays: number;
  /**
   * Every holiday in the month, including those that land on a weekend.
   * `public_holidays` counts only the working-day ones; `on_weekend`
   * explains why this list can be longer than that count.
   */
  holidays: WorkingMonthHoliday[];
  is_current: boolean;
}

export interface WorkingMonthHoliday {
  date: string;
  name: string;
  name_ar: string | null;
  on_weekend: boolean;
}
