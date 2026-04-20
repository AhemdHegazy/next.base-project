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
  laravelPost,
  laravelPut,
  laravelUpload,
} from '@/integrations/laravel/client';
import type {
  Project,
  ProjectCreatePayload,
  ProjectListParams,
  ProjectListResponse,
  ProjectUpdatePayload,
} from '@/types/project';

/** GET /api/v1/projects — paginated. */
export async function getProjects(
  params: ProjectListParams = {},
): Promise<ProjectListResponse> {
  return laravelGetPaginated<Project>(
    '/projects',
    params as Record<string, string | number | boolean | undefined | null>,
  );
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

/** POST /api/v1/projects/{id}/toggle-status — flip active ↔ archived. */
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
