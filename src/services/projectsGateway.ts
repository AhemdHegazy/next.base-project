/**
 * Projects Gateway
 *
 * Wraps the `/projects` endpoints with typed methods. Components and
 * hooks must call these — never `laravelGet`/`laravelPost` directly.
 *
 * The list method uses `laravelGetPaginated` per the project-wide
 * pagination rule in CLAUDE.md: the backend's `paginated()` helper
 * returns `{ data, meta }` at the top level of the envelope, and
 * `laravelGet` would drop `meta`.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPatch,
  laravelPost,
  laravelPut,
  laravelUpload,
  type LaravelGetParams,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import type { Employee, EmployeeListResponse } from '@/types/employee';
import type {
  Project,
  ProjectCreatePayload,
  ProjectListParams,
  ProjectListResponse,
  ProjectMetrics,
  ProjectOption,
  ProjectOptionsParams,
  ProjectStatus,
  ProjectUpdatePayload,
} from '@/types/project';

// ── Project Statuses ─────────────────────────────────────────────────────────

/** GET /api/v1/project-statuses — bounded list, used for dropdowns. */
export async function getProjectStatuses(): Promise<ProjectStatus[]> {
  return laravelGet<ProjectStatus[]>('/project-statuses');
}

export async function createProjectStatus(payload: {
  name: string;
  color: string;
  order?: number;
  is_default?: boolean;
  is_terminal?: boolean;
}): Promise<ProjectStatus> {
  return laravelPost<ProjectStatus>('/admin/project-statuses', payload);
}

export async function updateProjectStatus(
  id: string,
  payload: Partial<{ name: string; color: string; order: number; is_default: boolean; is_terminal: boolean }>,
): Promise<ProjectStatus> {
  return laravelPut<ProjectStatus>(`/admin/project-statuses/${id}`, payload);
}

export async function deleteProjectStatus(id: string): Promise<void> {
  return laravelDelete(`/admin/project-statuses/${id}`);
}

export async function reorderProjectStatuses(ids: string[]): Promise<void> {
  return laravelPut('/admin/project-statuses/reorder', { ids });
}

// ── Projects ─────────────────────────────────────────────────────────────────

/** GET /api/v1/projects — paginated. */
export async function getProjects(
  params: ProjectListParams = {},
): Promise<ProjectListResponse> {
  return laravelGetPaginated<Project>(
    '/projects',
    params as LaravelGetParams,
  );
}

const PROJECTS_MAX_PER_PAGE = 100;

/**
 * Fetch every project by paging through `/projects` at the API's max
 * page size. Filter dropdowns need the full catalog — a single
 * `per_page: 100` call silently drops older projects.
 */
export async function getAllProjects(params: ProjectListParams = {}): Promise<Project[]> {
  const first = await getProjects({ ...params, page: 1, per_page: PROJECTS_MAX_PER_PAGE });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getProjects({ ...params, page: i + 2, per_page: PROJECTS_MAX_PER_PAGE }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
}

const PROJECT_OPTIONS_MAX_PER_PAGE = 200;

/** GET /api/v1/projects/options — unscoped picker (admin + manager). */
export async function getProjectOptions(
  params: ProjectOptionsParams = {},
): Promise<LaravelPaginated<ProjectOption>> {
  return laravelGetPaginated<ProjectOption>('/projects/options', params as LaravelGetParams);
}

/** Page through `/projects/options` so a client with >200 projects is complete. */
export async function getAllProjectOptions(
  params: ProjectOptionsParams = {},
): Promise<ProjectOption[]> {
  const first = await getProjectOptions({
    ...params,
    page: 1,
    per_page: PROJECT_OPTIONS_MAX_PER_PAGE,
  });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getProjectOptions({
        ...params,
        page: i + 2,
        per_page: PROJECT_OPTIONS_MAX_PER_PAGE,
      }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
}

/** GET /api/v1/projects/{id}. */
export async function getProject(id: string): Promise<Project> {
  return await laravelGet<Project>(`/projects/${id}`);
}

/** POST /api/v1/projects. */
export async function createProject(
  payload: ProjectCreatePayload,
): Promise<Project> {
  return await laravelPost<Project>('/projects', payload);
}

/** PUT /api/v1/projects/{id} — partial update, any subset of fields. */
export async function updateProject(
  id: string,
  payload: ProjectUpdatePayload,
): Promise<Project> {
  return await laravelPut<Project>(`/projects/${id}`, payload);
}

/** DELETE /api/v1/projects/{id} — soft delete. */
export async function deleteProject(id: string): Promise<void> {
  await laravelDelete(`/projects/${id}`);
}

/**
 * PATCH /api/v1/projects/{id}/status — set the project's status to an
 * explicit `project_statuses` row.
 */
export async function changeProjectStatus(
  id: string,
  projectStatusId: string,
): Promise<Project> {
  return await laravelPatch<Project>(`/projects/${id}/status`, {
    project_status_id: projectStatusId,
  });
}

/**
 * POST /api/v1/projects/{id}/toggle-status — deprecated alias that flips
 * between the default (active) and the "Archived" terminal status. Prefer
 * `changeProjectStatus`.
 *
 * @deprecated
 */
export async function toggleProjectStatus(id: string): Promise<Project> {
  return await laravelPost<Project>(`/projects/${id}/toggle-status`);
}

/**
 * POST /api/v1/projects/{id}/image — upload or replace the project's
 * hero image. Returns the refreshed project with its new image_url.
 */
export async function uploadProjectImage(id: string, file: File): Promise<Project> {
  const formData = new FormData();
  formData.append('image', file);
  return await laravelUpload<Project>(`/projects/${id}/image`, formData);
}

/** DELETE /api/v1/projects/{id}/image — clear the project's hero image. */
export async function deleteProjectImage(id: string): Promise<Project> {
  return await laravelDelete<Project>(`/projects/${id}/image`);
}

/**
 * GET /api/v1/projects/{id}/members — paginated list of engineers
 * assigned to the project via the `project_employee` pivot.
 */
export async function getProjectMembers(
  id: string,
  params: { page?: number; per_page?: number } = {},
): Promise<EmployeeListResponse> {
  return laravelGetPaginated<Employee>(
    `/projects/${id}/members`,
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

/**
 * PUT /api/v1/projects/{id}/members — full-replace sync of the
 * engineer roster. Pass an empty array to clear all members.
 */
export async function syncProjectMembers(
  id: string,
  employeeIds: string[],
): Promise<Project> {
  return await laravelPut<Project>(`/projects/${id}/members`, {
    employee_ids: employeeIds,
  });
}

/**
 * GET /api/v1/projects/{id}/metrics — profitability rollup pairing the
 * planner inputs with approved-timesheet actuals. Cached separately
 * from the project detail so it can refresh independently as
 * timesheets get approved.
 */
export async function getProjectMetrics(id: string): Promise<ProjectMetrics> {
  return await laravelGet<ProjectMetrics>(`/projects/${id}/metrics`);
}
