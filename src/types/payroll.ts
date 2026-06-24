export type PayrollPeriodStatus = 'generated' | 'paid';
export type SalarySlipStatus = 'pending' | 'paid';

export interface PayrollPeriod {
  id: string;
  period_start: string;
  period_end: string;
  payday: number;
  status: PayrollPeriodStatus;
  paid_at: string | null;
  paid_by: string | null;
  generated_by: string | null;
  slips_count?: number;
  slips_sum_total_pay_piasters?: number;
  slips?: SalarySlip[];
  created_at: string;
  updated_at: string;
}

export interface SalarySlip {
  id: string;
  payroll_period_id: string;
  employee_id: string;
  employee?: {
    id: string;
    employee_code: string;
    full_name_en: string;
    full_name_ar: string | null;
    display_name: string;
    hourly_rate_piasters: number;
  };
  hourly_rate_piasters: number;
  overtime_multiplier: number;
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
  status: SalarySlipStatus;
  paid_at: string | null;
  paid_by: string | null;
  notes: string | null;
  lines?: SalarySlipLine[];
  created_at: string;
  updated_at: string;
}

export interface SalarySlipLine {
  id: string;
  salary_slip_id: string;
  project_id: string | null;
  project_name: string | null;
  project_code: string | null;
  client_name: string | null;
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
}

export interface PayrollBreakdownRow {
  project_id: string | null;
  project_name: string | null;
  project_code: string | null;
  client_name: string | null;
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
}

export interface PayrollPreviewEmployee {
  employee_id: string;
  employee_name: string;
  employee_name_en: string | null;
  employee_name_ar: string | null;
  project_id: string | null;
  project_name: string | null;
  project_code: string | null;
  client_name: string | null;
  regular_hours: number;
  overtime_hours: number;
}

/** Per-client cost aggregation for a period. */
export interface PayrollClientBreakdownRow {
  client_name: string | null;
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
}

/** Optional scoping filters shared by preview + generate. */
export interface PayrollScopeFilters {
  employee_ids?: string[];
  project_ids?: string[];
  client_ids?: string[];
}

export type SortDirection = 'asc' | 'desc';

/** Sort keys accepted by the salary-slip listing. */
export type SalarySlipSort = 'name' | 'total_hours' | 'total_pay' | 'status';

/**
 * Filters for the period salary-slip listing (Employees tab). Every key
 * is optional and composable; money ranges are sent as integer piasters
 * (the UI converts the EGP the user types ×100 before sending).
 */
export interface PayrollSlipFilters {
  search?: string;
  status?: SalarySlipStatus;
  project_id?: string;
  client_id?: string;
  has_overtime?: boolean;
  min_hours?: number;
  max_hours?: number;
  min_pay_piasters?: number;
  max_pay_piasters?: number;
  sort?: SalarySlipSort;
  direction?: SortDirection;
  page?: number;
  per_page?: number;
}

/** Filtered column totals returned in the slip listing's `meta.totals`. */
export interface PayrollSlipTotals {
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
  count: number;
}

/** Full `{ data, meta }` envelope for the paginated slip listing. */
export interface PayrollSlipsResponse {
  data: SalarySlip[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
    totals: PayrollSlipTotals;
  };
}

/** Sort keys accepted by the breakdown endpoints. */
export type BreakdownSort = 'hours' | 'total_pay';

/** Filters for the per-project breakdown (Projects tab). */
export interface PayrollBreakdownFilters {
  project_id?: string;
  client_id?: string;
  sort?: BreakdownSort;
  direction?: SortDirection;
}

/** Filters for the per-client breakdown (Clients tab). */
export interface PayrollClientBreakdownFilters {
  client_id?: string;
  sort?: BreakdownSort;
  direction?: SortDirection;
}

export interface PayrollPeriodListParams {
  year?: number;
  page?: number;
  per_page?: number;
}

export interface PayrollPeriodListResponse {
  data: PayrollPeriod[];
  meta: { page: number; per_page: number; total: number; last_page: number };
}

export interface GeneratePayrollPayload extends PayrollScopeFilters {
  period_start: string;
  period_end: string;
}

/**
 * Query params for the employee Salary-tab "mini payroll" preview
 * (FEAT-003). Pass either `month` (YYYY-MM) for a whole calendar month or
 * `date_from` + `date_to` for a custom inclusive range.
 */
export interface EmployeeSalaryPreviewParams {
  month?: string;
  date_from?: string;
  date_to?: string;
}

/** One per-project line of the salary preview — mirrors a SalarySlipLine. */
export interface SalaryPreviewLine {
  project_id: string | null;
  project_name: string | null;
  project_code: string | null;
  client_name: string | null;
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
}

/** Read-only salary preview for one employee over a chosen period. */
export interface EmployeeSalaryPreview {
  employee: {
    id: string;
    employee_code: string;
    full_name_en: string;
    full_name_ar: string | null;
    display_name: string;
  };
  date_from: string;
  date_to: string;
  hourly_rate_piasters: number;
  overtime_multiplier: number;
  regular_hours: number;
  overtime_hours: number;
  regular_pay_piasters: number;
  overtime_pay_piasters: number;
  total_pay_piasters: number;
  lines: SalaryPreviewLine[];
}
