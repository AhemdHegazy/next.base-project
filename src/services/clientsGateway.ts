/**
 * Clients Gateway — wraps `/clients` endpoints with typed methods.
 */

import {
  laravelDelete,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
} from '@/integrations/laravel/client';
import type {
  Client,
  ClientCreatePayload,
  ClientListParams,
  ClientListResponse,
  ClientUpdatePayload,
} from '@/types/client';

export async function getClients(params: ClientListParams = {}): Promise<ClientListResponse> {
  return laravelGetPaginated<Client>(
    '/clients',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

const CLIENTS_MAX_PER_PAGE = 100;

/**
 * Fetch every client by paging through `/clients` at the API's max page
 * size. Filter dropdowns (invoicing report, etc.) need the full catalog —
 * a single `per_page: 100` call silently drops older clients.
 */
export async function getAllClients(params: ClientListParams = {}): Promise<Client[]> {
  const first = await getClients({ ...params, page: 1, per_page: CLIENTS_MAX_PER_PAGE });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getClients({ ...params, page: i + 2, per_page: CLIENTS_MAX_PER_PAGE }),
    ),
  );

  return [first.data, ...rest.map(r => r.data)].flat();
}

export async function getClient(id: string): Promise<Client> {
  return await laravelGet<Client>(`/clients/${id}`);
}

export async function createClient(payload: ClientCreatePayload): Promise<Client> {
  return await laravelPost<Client>('/clients', payload);
}

export async function updateClient(id: string, payload: ClientUpdatePayload): Promise<Client> {
  return await laravelPut<Client>(`/clients/${id}`, payload);
}

export async function deleteClient(id: string): Promise<void> {
  await laravelDelete(`/clients/${id}`);
}

export async function toggleClientStatus(id: string): Promise<Client> {
  return await laravelPost<Client>(`/clients/${id}/toggle-status`);
}
