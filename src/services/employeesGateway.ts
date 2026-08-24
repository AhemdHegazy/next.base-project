/**
 * Employees Gateway
 *
 * Wraps the `/employees` endpoints with typed methods. Components and
 * hooks should call these — never axios or `laravelGet` directly.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
  laravelUpload,
} from '@/integrations/laravel/client';
import type { LaravelGetParams } from '@/integrations/laravel/client';
import type {
  Employee,
  EmployeeCreatePayload,
  EmployeeListParams,
  EmployeeListResponse,
  EmployeeOption,
  EmployeeOptionListResponse,
  EmployeeOptionsParams,
  EmployeeUpdatePayload,
} from '@/types/employee';
import type { Project, ProjectListResponse } from '@/types/project';
import type { Timesheet, TimesheetListResponse } from '@/types/timesheet';

/**
 * Paginated, filtered list.
 *
 * The backend's `ApiResponse::paginated()` helper produces an envelope
 * with `data` and `meta` as *sibling* top-level fields — not `meta`
 * nested inside `data`. `laravelGet` only returns `envelope.data`, so
 * we use `laravelGetPaginated` here to keep both sides of the envelope.
 *
 * GET /api/v1/employees
 */
export async function getEmployees(
  params: EmployeeListParams = {},
): Promise<EmployeeListResponse> {
  return laravelGetPaginated<Employee>(
    '/employees',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

const EMPLOYEES_MAX_PER_PAGE = 100;

/**
 * Fetch every employee the caller is allowed to see by paging through
 * `/employees`. Filter dropdowns (time-tracking report, etc.) need the
 * full roster — a single `per_page: 100` call plus the list's default
 * `created_at desc` sort silently hid older staff and managers behind
 * the newest factory rows.
 */
export async function getAllEmployees(params: EmployeeListParams = {}): Promise<Employee[]> {
  const first = await getEmployees({ ...params, page: 1, per_page: EMPLOYEES_MAX_PER_PAGE });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getEmployees({ ...params, page: i + 2, per_page: EMPLOYEES_MAX_PER_PAGE }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
}

/**
 * GET /api/v1/employees/options — picker list for the project form.
 *
 * Unlike `/employees`, this is NOT narrowed to a manager's own reports,
 * so the engineer and project-manager dropdowns offer the whole firm to
 * admins and managers alike. It only returns name + code + role;
 * anything else about an employee still comes from `/employees`, which
 * keeps its scoping.
 */
export async function getEmployeeOptions(
  params: EmployeeOptionsParams = {},
): Promise<EmployeeOptionListResponse> {
  // `LaravelGetParams` (not the scalar-only Record used by the other
  // getters) so `roles: ['user','manager']` survives as `roles[]=…`.
  return laravelGetPaginated<EmployeeOption>(
    '/employees/options',
    params as LaravelGetParams,
  );
}

const EMPLOYEE_OPTIONS_MAX_PER_PAGE = 200;

/**
 * Page through `/employees/options` so pickers that ask for
 * engineers + managers are not capped at the first 200 rows.
 */
export async function getAllEmployeeOptions(
  params: EmployeeOptionsParams = {},
): Promise<EmployeeOption[]> {
  const first = await getEmployeeOptions({
    ...params,
    page: 1,
    per_page: EMPLOYEE_OPTIONS_MAX_PER_PAGE,
  });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getEmployeeOptions({
        ...params,
        page: i + 2,
        per_page: EMPLOYEE_OPTIONS_MAX_PER_PAGE,
      }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
}

/** GET /api/v1/employees/{id} */
export async function getEmployee(id: string): Promise<Employee> {
  return await laravelGet<Employee>(`/employees/${id}`);
}

/**
 * GET /api/v1/employees/me — the authenticated user's own employee record.
 *
 * Available to every role. Throws `LaravelApiError` with code
 * `EMPLOYEE_NOT_PROVISIONED` (status 404) if HR hasn't linked the
 * caller's user account to an employee row yet.
 */
export async function getMyEmployee(): Promise<Employee> {
  return await laravelGet<Employee>('/employees/me');
}

/** POST /api/v1/employees */
export async function createEmployee(
  payload: EmployeeCreatePayload,
): Promise<Employee> {
  return await laravelPost<Employee>('/employees', payload);
}

/** PUT /api/v1/employees/{id} */
export async function updateEmployee(
  id: string,
  payload: EmployeeUpdatePayload,
): Promise<Employee> {
  return await laravelPut<Employee>(`/employees/${id}`, payload);
}

/** DELETE /api/v1/employees/{id} — soft delete. */
export async function deleteEmployee(id: string): Promise<void> {
  await laravelDelete(`/employees/${id}`);
}

/** POST /api/v1/employees/{id}/toggle-status */
export async function toggleEmployeeStatus(id: string): Promise<Employee> {
  return await laravelPost<Employee>(`/employees/${id}/toggle-status`);
}

/**
 * POST /api/v1/employees/{id}/avatar — upload or replace the
 * employee's profile picture. Multipart form data. Returns the
 * refreshed employee with the new `avatar_url`.
 */
export async function uploadEmployeeAvatar(
  id: string,
  file: File,
): Promise<Employee> {
  const formData = new FormData();
  formData.append('image', file);
  return await laravelUpload<Employee>(`/employees/${id}/avatar`, formData);
}

/** DELETE /api/v1/employees/{id}/avatar — clears the avatar. */
export async function deleteEmployeeAvatar(id: string): Promise<Employee> {
  return await laravelDelete<Employee>(`/employees/${id}/avatar`);
}

export type IdImageSide = 'front' | 'back';

/**
 * POST /api/v1/employees/{id}/id-image — upload or replace a national-ID
 * card image (FEAT-001). `side` picks front/back. Returns the refreshed
 * employee with the new `id_*_url`.
 */
export async function uploadEmployeeIdImage(
  id: string,
  side: IdImageSide,
  file: File,
): Promise<Employee> {
  const formData = new FormData();
  formData.append('side', side);
  formData.append('image', file);
  return await laravelUpload<Employee>(`/employees/${id}/id-image`, formData);
}

/** DELETE /api/v1/employees/{id}/id-image?side=… — clears one ID image. */
export async function deleteEmployeeIdImage(
  id: string,
  side: IdImageSide,
): Promise<Employee> {
  return await laravelDelete<Employee>(`/employees/${id}/id-image?side=${side}`);
}

/** POST /api/v1/employees/{id}/create-account */
export async function createEmployeeAccount(
  id: string,
  payload: { email: string; role: 'user' | 'manager' | 'admin'; password?: string },
): Promise<Employee> {
  return await laravelPost<Employee>(`/employees/${id}/create-account`, payload);
}

/**
 * GET /api/v1/employees/{id}/projects — projects this employee is
 * assigned to (via the `project_employee` pivot). Paginated with the
 * same shape as the main projects list.
 */
export async function getEmployeeProjects(
  id: string,
  params: { page?: number; per_page?: number } = {},
): Promise<ProjectListResponse> {
  return laravelGetPaginated<Project>(
    `/employees/${id}/projects`,
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

/**
 * GET /api/v1/employees/{id}/timesheets — weekly timesheets owned by
 * this employee, newest first. Optional `year` / `status` filters.
 */
export async function getEmployeeTimesheets(
  id: string,
  params: { page?: number; per_page?: number; year?: number; status?: string } = {},
): Promise<TimesheetListResponse> {
  return laravelGetPaginated<Timesheet>(
    `/employees/${id}/timesheets`,
    params as Record<string, string | number | boolean | undefined | null>,
  );
}
