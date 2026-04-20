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
