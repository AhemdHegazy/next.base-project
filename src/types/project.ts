/**
 * Types for the Project module.
 *
 * As of the Phase 1 refactor, client / service / project_kind are
 * real reference tables — the Project type carries both the raw FK
 * ids (for form state) and a lightweight nested summary object (for
 * display). The controller eager-loads each relationship, so the
 * nested objects are always present on responses that go through
 * `ProjectResource::whenLoaded(...)`.
 */

/**
 * Admin-managed project lifecycle status (mirrors TaskStatus). Replaces
 * the old `'active' | 'archived'` string union. The active/archived
 * distinction is now expressed via `is_terminal` (non-terminal = active,
 * terminal = archived/closed).
 */
export interface ProjectStatus {
  id: string;
  name: string;
  /** Hex color, e.g. '#2563eb'. */
  color: string;
  order: number;
  /** The status applied to new projects when none is picked. */
  is_default: boolean;
  /** Marks a closing/archived state (the old `archived`). */
  is_terminal: boolean;
  created_at?: string;
}

/** Nested status summary emitted by ProjectResource on each project. */
export interface ProjectStatusRef {
  id: string;
  name: string;
  color: string;
  is_terminal: boolean;
}

/** Summary shape emitted by ProjectResource for its nested relations. */
export interface ProjectClientSummary {
  id: string;
  name_en: string;
  name_ar: string | null;
}

export interface ProjectServiceSummary {
  id: string;
  name_en: string;
  name_ar: string | null;
}

export interface ProjectKindSummary {
  id: string;
  code: string;
  name: string;
}

export interface ProjectCountrySummary {
  id: string;
  name_en: string;
  name_ar: string | null;
  code: string;
}

/** Lightweight employee summary emitted by ProjectResource for the PM and roster slots. */
export interface ProjectManagerSummary {
  id: string;
  employee_code: string;
  display_name: string;
  /** Login user id when the manager has an account; used for file viewers. */
  user_id?: string | null;
  can_add_files?: boolean;
}

/** Lightweight user summary emitted by ProjectResource for the assigned accountant. */
export interface ProjectAccountantSummary {
  id: string;
  name: string;
  email: string;
  can_add_files?: boolean;
}

export interface ProjectAssignedEmployee {
  id: string;
  employee_code: string;
  display_name: string;
  pivot_role: 'lead' | 'member';
}

export interface Project {
  id: string;
  code: string;
  /** Two- or four-digit year, e.g. "26" or "2026". */
  year: string | null;
  /** 1–99. Null on projects created before versioning shipped. */
  version: number | null;
  name: string;

  client_id: string | null;
  service_id: string | null;
  project_kind_id: string;

  country_id: string | null;
  project_manager_id: string | null;
  manager_ids?: string[];
  /** Legacy mirror of the first accountant. Source of truth is `accountants`. */
  accountant_id: string | null;

  client: ProjectClientSummary | null;
  service: ProjectServiceSummary | null;
  services?: ProjectServiceSummary[];
  project_kind: ProjectKindSummary | null;
  country: ProjectCountrySummary | null;
  /** Lead PM (single Employee). Present once `projectManager` is eager-loaded. */
  project_manager?: ProjectManagerSummary | null;
  /** Project managers assigned through the many-to-many manager pivot. */
  managers?: ProjectManagerSummary[];
  /** Assigned accountant (legacy mirror of the first). Present once `accountant` is eager-loaded. */
  accountant?: ProjectAccountantSummary | null;
  /** Accountants assigned through the `project_accountant` pivot. */
  accountants?: ProjectAccountantSummary[];
  /** Whether the current user may upload files on this project. */
  can_add_files?: boolean;
  /** Engineers on the `project_employee` pivot. Present once `employees` is eager-loaded (show/store/update/syncMembers). */
  assigned_employees?: ProjectAssignedEmployee[];

  description: string | null;

  // Profitability planning fields. Hours come back as decimal strings
  // (matches the Eloquent `decimal:2` cast); prices are integer
  // piasters that the frontend formats to EGP for display.
  estimated_hours_admin: string | null;
  estimated_hours_manager: string | null;
  contract_price_piasters: number | null;
  margin_price_piasters: number | null;

  // Hours-budget breach fields (populated on list / show / my-projects).
  // `estimated_hours` is the resolved threshold (admin estimate, falling
  // back to the manager estimate); null when the project has no budget.
  // `actual_hours_all` is the team-wide total across ALL non-rejected
  // timesheets — a separate rollup from the approved-only metrics. The
  // frontend tints the row red when `is_over_estimate` is true.
  estimated_hours?: number | null;
  actual_hours_all?: number | null;
  is_over_estimate?: boolean;
  over_by?: number;

  address: string | null;
  contact_person_name: string | null;
  contact_person_email: string | null;
  contact_person_phone: string | null;

  /** Relative storage path (debug field — prefer `image_url` for display). */
  image_path: string | null;
  /** Absolute URL resolved by `Storage::url()` on the backend. */
  image_url: string | null;

  /** FK to the chosen `project_statuses` row. Null only for legacy rows. */
  project_status_id: string | null;
  /** Nested status object — eager-loaded by the controller on list/show. */
  project_status?: ProjectStatusRef | null;
  /**
   * Backward-compatible coarse label derived from `is_terminal` on the
   * backend. Present when `project_status` is loaded. Prefer
   * `project_status` for display; this exists for legacy consumers.
   */
  status?: 'active' | 'archived';
  created_at: string;
  updated_at: string;
}

/**
 * One over-budget project row for the "Projects Exceed Estimated Hours"
 * dashboard section. Returned by `GET /api/v1/dashboard/projects-over-estimate`
 * and embedded in the admin analytics overview as `projectsOverEstimate`.
 */
export interface ProjectOverEstimate {
  id: string;
  code: string;
  name: string;
  estimated_hours: number;
  actual_hours: number;
  over_by: number;
  manager: { id: string; display_name: string } | null;
}

/** Query string params accepted by `GET /api/v1/projects`. */
export interface ProjectListParams {
  search?: string;
  /** Filter by a chosen project status row. */
  project_status_id?: string;
  project_kind_id?: string;
  client_id?: string;
  service_id?: string;
  /** Filter to projects led by a specific employee. Admins only — managers are auto-scoped server-side. */
  project_manager_id?: string;
  /**
   * Filter to projects that list any of these employees on the
   * `project_manager` pivot (OR). Admins only — managers are auto-scoped.
   */
  project_manager_ids?: string[];
  /** Filter to projects assigned to a specific accountant user (pivot). Admins only — accountants are auto-scoped server-side. */
  accountant_id?: string;
  sort?: 'code' | 'name' | 'status' | 'created_at';
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

/** Lightweight project row from `GET /projects/options` (task form picker). */
export interface ProjectOption {
  id: string;
  code: string;
  name: string;
  client_id: string | null;
  client: ProjectClientSummary | null;
}

export interface ProjectOptionsParams {
  client_id?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface ProjectListResponse {
  data: Project[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface ProjectCreatePayload {
  code: string;
  /** Two or four digits, e.g. "26" or "2026". */
  year: string;
  /** 1–99. Zero-padded to two digits inside the generated code. */
  version: number;
  name: string;
  client_id?: string | null;
  /** Deprecated compatibility field. New create/update forms send service_ids. */
  service_id?: string | null;
  service_ids?: string[];
  project_kind_id: string;
  country_id?: string | null;
  /** New multi-manager assignment. Admin-only; managers are assigned server-side on create. */
  manager_ids?: string[];
  project_manager_id?: string | null;
  /** Assigned accountant users. Omit on create to default to the oldest accountant. Admin-only on update. */
  accountant_ids?: string[];
  /** Legacy mirror of the first accountant id. Admin-only on update. */
  accountant_id?: string | null;
  /** Subset of manager_ids who may upload files. Omitted → all assigned. Empty → admin only. Admin-only on update. */
  file_uploader_manager_ids?: string[];
  /** Subset of accountant_ids who may upload files. Omitted → all assigned. Empty → admin only. Admin-only on update. */
  file_uploader_accountant_ids?: string[];
  description?: string | null;
  address?: string | null;
  contact_person_name?: string | null;
  contact_person_email?: string | null;
  contact_person_phone?: string | null;
  /** Decimal hours, e.g. 120 or 120.5. Null clears. Admin-only. */
  estimated_hours_admin?: number | null;
  /** Decimal hours. Editable by admin or the assigned project manager. */
  estimated_hours_manager?: number | null;
  /** Integer piasters. Admin-only. */
  contract_price_piasters?: number | null;
  /** Integer piasters. Admin-only. Must be ≤ contract when both set. */
  margin_price_piasters?: number | null;
  /** FK to a `project_statuses` row. Omit to default to the is_default status. */
  project_status_id?: string | null;
}

export type ProjectUpdatePayload = Partial<ProjectCreatePayload>;

/**
 * Project profitability rollup — returned by
 * `GET /api/v1/projects/{id}/metrics`. Money values are integer
 * piasters (formatter at the boundary divides by 100). For engineer
 * accounts every money/cost field is nulled out server-side.
 */
export interface ProjectMetrics {
  /** Submitted + approved hours (draft / rejected excluded). */
  actual_hours: number;
  actual_regular_hours: number;
  actual_overtime_hours: number;
  submitted_hours: number;
  submitted_regular_hours: number;
  submitted_overtime_hours: number;
  approved_hours: number;
  approved_regular_hours: number;
  approved_overtime_hours: number;
  actual_cost_piasters: number | null;
  avg_hourly_rate_piasters: number | null;
  estimated_hours_admin: number | null;
  estimated_hours_manager: number | null;
  estimated_price_piasters: number | null;
  contract_price_piasters: number | null;
  margin_price_piasters: number | null;
  utilisation: {
    /** actual_hours / estimated_hours_admin × 100. Null when no admin estimate. */
    hours_used_pct: number | null;
    cost_vs_margin_pct: number | null;
    cost_vs_contract_pct: number | null;
    /** actual_cost / estimated_price × 100. Null when no expected price. */
    cost_vs_estimated_pct: number | null;
  };
  alerts: {
    /** ≥ 80% of margin price. */
    near_margin: boolean;
    /** ≥ 100% of margin price — eating expected profit. */
    margin_breached: boolean;
    near_contract: boolean;
    /** ≥ 100% of contract price — net loss territory. */
    contract_breached: boolean;
    /** ≥ 100% of expected price (cost overran the estimate). */
    estimated_price_breached: boolean;
    /** Logged hours have hit or passed the admin estimate. */
    hours_breached: boolean;
  };
}
