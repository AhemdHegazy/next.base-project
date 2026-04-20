import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  EmployeeType,
  EmployeeTypeCreatePayload,
  EmployeeTypeListParams,
  EmployeeTypeListResponse,
  EmployeeTypeUpdatePayload,
} from '@/types/employeeType';

export async function getEmployeeTypes(
  params: EmployeeTypeListParams = {},
): Promise<EmployeeTypeListResponse> {
  return laravelGetPaginated<EmployeeType>(
    '/employee-types',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getEmployeeType(id: string): Promise<EmployeeType> {
  return await laravelGet<EmployeeType>(`/employee-types/${id}`);
}

export async function createEmployeeType(
  payload: EmployeeTypeCreatePayload,
): Promise<EmployeeType> {
  return await laravelPost<EmployeeType>('/employee-types', payload);
}

export async function updateEmployeeType(
  id: string,
  payload: EmployeeTypeUpdatePayload,
): Promise<EmployeeType> {
  return await laravelPut<EmployeeType>(`/employee-types/${id}`, payload);
}

export async function deleteEmployeeType(id: string): Promise<void> {
  await laravelDelete(`/employee-types/${id}`);
}

/** POST /api/v1/employee-types/reorder — bulk sort_order update. */
export async function reorderEmployeeTypes(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/employee-types/reorder', { items });
}
