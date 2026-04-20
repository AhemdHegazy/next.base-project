/**
 * Non-billable categories gateway — wraps `/non-billable-categories` endpoints.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  NonBillableCategoryRecord,
  NonBillableCategoryCreatePayload,
  NonBillableCategoryListParams,
  NonBillableCategoryListResponse,
  NonBillableCategoryUpdatePayload,
} from '@/types/nonBillableCategory';

export async function getNonBillableCategories(
  params: NonBillableCategoryListParams = {},
): Promise<NonBillableCategoryListResponse> {
  return laravelGetPaginated<NonBillableCategoryRecord>(
    '/non-billable-categories',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getNonBillableCategory(id: string): Promise<NonBillableCategoryRecord> {
  return await laravelGet<NonBillableCategoryRecord>(`/non-billable-categories/${id}`);
}

export async function createNonBillableCategory(
  payload: NonBillableCategoryCreatePayload,
): Promise<NonBillableCategoryRecord> {
  return await laravelPost<NonBillableCategoryRecord>('/non-billable-categories', payload);
}

export async function updateNonBillableCategory(
  id: string,
  payload: NonBillableCategoryUpdatePayload,
): Promise<NonBillableCategoryRecord> {
  return await laravelPut<NonBillableCategoryRecord>(`/non-billable-categories/${id}`, payload);
}

export async function deleteNonBillableCategory(id: string): Promise<void> {
  await laravelDelete(`/non-billable-categories/${id}`);
}

export async function reorderNonBillableCategories(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/non-billable-categories/reorder', { items });
}
