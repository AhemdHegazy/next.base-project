/**
 * ProjectKinds reference table gateway — wraps `/project-kinds`.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  ProjectKind,
  ProjectKindCreatePayload,
  ProjectKindListParams,
  ProjectKindListResponse,
  ProjectKindUpdatePayload,
} from '@/types/projectKind';

export async function getProjectKinds(
  params: ProjectKindListParams = {},
): Promise<ProjectKindListResponse> {
  return laravelGetPaginated<ProjectKind>(
    '/project-kinds',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getProjectKind(id: string): Promise<ProjectKind> {
  return await laravelGet<ProjectKind>(`/project-kinds/${id}`);
}

export async function createProjectKind(
  payload: ProjectKindCreatePayload,
): Promise<ProjectKind> {
  return await laravelPost<ProjectKind>('/project-kinds', payload);
}

export async function updateProjectKind(
  id: string,
  payload: ProjectKindUpdatePayload,
): Promise<ProjectKind> {
  return await laravelPut<ProjectKind>(`/project-kinds/${id}`, payload);
}

export async function deleteProjectKind(id: string): Promise<void> {
  await laravelDelete(`/project-kinds/${id}`);
}

/** POST /api/v1/project-kinds/reorder — bulk sort_order update. */
export async function reorderProjectKinds(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/project-kinds/reorder', { items });
}
