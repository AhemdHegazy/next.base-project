/**
 * Countries reference table gateway — wraps `/countries` endpoints.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  Country,
  CountryCreatePayload,
  CountryListParams,
  CountryListResponse,
  CountryUpdatePayload,
} from '@/types/country';

export async function getCountries(params: CountryListParams = {}): Promise<CountryListResponse> {
  return laravelGetPaginated<Country>(
    '/countries',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getCountry(id: string): Promise<Country> {
  return await laravelGet<Country>(`/countries/${id}`);
}

export async function createCountry(payload: CountryCreatePayload): Promise<Country> {
  return await laravelPost<Country>('/countries', payload);
}

export async function updateCountry(id: string, payload: CountryUpdatePayload): Promise<Country> {
  return await laravelPut<Country>(`/countries/${id}`, payload);
}

export async function deleteCountry(id: string): Promise<void> {
  await laravelDelete(`/countries/${id}`);
}

/** POST /api/v1/countries/reorder — bulk sort_order update for drag-and-drop. */
export async function reorderCountries(
  items: Array<{ id: string; sort_order: number }>,
): Promise<void> {
  await laravelPost<null>('/countries/reorder', { items });
}
