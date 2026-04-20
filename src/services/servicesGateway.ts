/**
 * Services catalog gateway — wraps `/services` endpoints.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  Service,
  ServiceCreatePayload,
  ServiceListParams,
  ServiceListResponse,
  ServiceUpdatePayload,
} from '@/types/service';

export async function getServices(params: ServiceListParams = {}): Promise<ServiceListResponse> {
  return laravelGetPaginated<Service>(
    '/services',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getService(id: string): Promise<Service> {
  return await laravelGet<Service>(`/services/${id}`);
}

export async function createService(payload: ServiceCreatePayload): Promise<Service> {
  return await laravelPost<Service>('/services', payload);
}

export async function updateService(id: string, payload: ServiceUpdatePayload): Promise<Service> {
  return await laravelPut<Service>(`/services/${id}`, payload);
}

export async function deleteService(id: string): Promise<void> {
  await laravelDelete(`/services/${id}`);
}

/** POST /api/v1/services/reorder — bulk sort_order update for drag-and-drop. */
export async function reorderServices(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/services/reorder', { items });
}
