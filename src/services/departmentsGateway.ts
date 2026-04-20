import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  Department,
  DepartmentCreatePayload,
  DepartmentListParams,
  DepartmentListResponse,
  DepartmentUpdatePayload,
} from '@/types/department';

export async function getDepartments(
  params: DepartmentListParams = {},
): Promise<DepartmentListResponse> {
  return laravelGetPaginated<Department>(
    '/departments',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getDepartment(id: string): Promise<Department> {
  return await laravelGet<Department>(`/departments/${id}`);
}

export async function createDepartment(
  payload: DepartmentCreatePayload,
): Promise<Department> {
  return await laravelPost<Department>('/departments', payload);
}

export async function updateDepartment(
  id: string,
  payload: DepartmentUpdatePayload,
): Promise<Department> {
  return await laravelPut<Department>(`/departments/${id}`, payload);
}

export async function deleteDepartment(id: string): Promise<void> {
  await laravelDelete(`/departments/${id}`);
}

/** POST /api/v1/departments/reorder — bulk sort_order update. */
export async function reorderDepartments(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/departments/reorder', { items });
}
