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

const SERVICES_MAX_PER_PAGE = 100;

/**
 * Fetch every service by paging through `/services`. Report filter
 * dropdowns need the full catalog — a single `per_page: 100` call
 * silently drops later pages.
 */
export async function getAllServices(params: ServiceListParams = {}): Promise<Service[]> {
  const first = await getServices({ ...params, page: 1, per_page: SERVICES_MAX_PER_PAGE });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getServices({ ...params, page: i + 2, per_page: SERVICES_MAX_PER_PAGE }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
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
