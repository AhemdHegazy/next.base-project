/**
 * Types for the Employee module — kept in sync with the Laravel
 * `EmployeeResource` and the `EmployeeStatus` / `EmploymentType` enums.
 */

export type EmployeeStatus = 'active' | 'inactive' | 'terminated';

export type EmploymentType = 'full_time' | 'part_time' | 'contract';

export type EmployeeRole = 'user' | 'manager' | 'admin' | 'accountant';

export interface EmployeeManagerSummary {
  id: string;
  employee_code: string | null;
  display_name: string | null;
}

export interface EmployeeUserSummary {
  id: string;
  email: string;
  role: EmployeeRole;
}

/** Nested position summary emitted by EmployeeResource::whenLoaded('position'). */
export interface EmployeePositionSummary {
  id: string;
  name: string;
}

/**
 * Matches the JSON shape returned by `EmployeeResource::toArray()`.
 *
 * Money is exchanged as **integer piasters** (`basic_salary_piasters`).
 * The `basic_salary_egp` field is a convenience float for read-only
 * displays — never send it back to the server.
 */
export interface Employee {
  id: string;
  employee_code: string;
  full_name_en: string;
  full_name_ar: string;
  display_name: string;

  department: string;

  // Position is now a FK — raw id for form state, nested summary
  // for display. Both shipped by `EmployeeResource`.
  position_id: string | null;
  position: EmployeePositionSummary | null;

  employment_type: EmploymentType;
  employee_type_id: string | null;
  employee_type: {
    id: string;
    code: string;
    name: string;
    pay_scheme: 'full_time' | 'part_time' | 'freelance';
  } | null;

  hire_date: string; // ISO date (YYYY-MM-DD)
  graduation_date: string | null; // ISO date (YYYY-MM-DD)

  basic_salary_piasters?: number;
  basic_salary_egp?: number;

  /**
   * Per-employee hourly rate. Option B — stored directly, not derived
   * from basic salary. 0 means "not set yet". The employee form has a
   * helper button to calculate a suggested value from basic salary
   * using the current work rules. Omitted when the requester cannot
   * see compensation.
   */
  hourly_rate_piasters?: number;
  hourly_rate_egp?: number;

  /** Raw storage path (null = no upload). Used for delete/replace. */
  avatar_path: string | null;
  /** Fully-resolved public URL. Null when no avatar — UI falls back to initials. */
  avatar_url: string | null;

  /** National-ID card images (FEAT-001). Null when not uploaded. */
  id_front_path: string | null;
  id_front_url: string | null;
  id_back_path: string | null;
  id_back_url: string | null;

  phone: string | null;
  address: string | null;
  national_id: string | null;

  status: EmployeeStatus;

  manager_id: string | null;
  manager?: EmployeeManagerSummary | null;

  user?: EmployeeUserSummary | null;

  years_of_service: number;
  years_of_experience: number | null;
  notes: string | null;

  created_at: string;
  updated_at: string;
}

/** Query string params accepted by `GET /api/v1/employees`. */
export interface EmployeeListParams {
  search?: string;
  department?: string;
  status?: EmployeeStatus;
  employment_type?: EmploymentType;
  /** Filter by linked user role — used by the project form's "Project manager" dropdown. */
  role?: EmployeeRole;
  sort?: 'employee_code' | 'full_name_en' | 'department' | 'hire_date' | 'created_at' | 'status';
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface EmployeeListResponse {
  data: Employee[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

/**
 * Slim employee shape returned by `GET /api/v1/employees/options` —
 * everything a picker needs to label and submit a choice, and nothing
 * else. Personal data (phone, address, national id, ID-card images)
 * stays on the scoped `/employees` endpoint.
 */
export interface EmployeeOption {
  id: string;
  employee_code: string;
  display_name: string;
  full_name_en: string;
  full_name_ar: string;
  status: EmployeeStatus | null;
  /** Role of the linked user account; null when the employee has no login. */
  role?: EmployeeRole | null;
}

/** Query string params accepted by `GET /api/v1/employees/options`. */
export interface EmployeeOptionsParams {
  role?: EmployeeRole;
  /**
   * Multi-role variant, serialized as `roles[]=user&roles[]=manager`.
   * Takes precedence over `role` server-side. Used by the project roster
   * picker, which offers engineers and managers as one list.
   */
  roles?: EmployeeRole[];
  status?: EmployeeStatus;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface EmployeeOptionListResponse {
  data: EmployeeOption[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

/**
 * Payload accepted by `POST /api/v1/employees`. The `account` block is
 * optional — when present it provisions a User row alongside the
 * employee in a single transaction.
 */
export interface EmployeeCreatePayload {
  employee_code?: string;
  full_name_en: string;
  full_name_ar: string;
  department: string;
  position_id?: string | null;
  employment_type: EmploymentType;
  hire_date: string;
  graduation_date?: string | null;
  basic_salary: number; // piasters
  hourly_rate_piasters?: number | null;
  phone?: string | null;
  address?: string | null;
  national_id?: string | null;
  status?: EmployeeStatus;
  manager_id?: string | null;
  notes?: string | null;
  account?: {
    email: string;
    role: EmployeeRole;
    password?: string;
  };
}

/** Same shape minus the `account` block — updates use a dedicated endpoint to provision a login. */
export type EmployeeUpdatePayload = Omit<EmployeeCreatePayload, 'account'>;

/** The four department buckets HR uses today. Free text on the backend, dropdown on the frontend. */
export const EMPLOYEE_DEPARTMENTS = [
  'Engineering',
  'Administration',
  'Accounting',
  'Management',
] as const;

export type EmployeeDepartment = (typeof EMPLOYEE_DEPARTMENTS)[number];
