/**
 * Types for the Client module.
 *
 * Matches `ClientResource` on the backend. Clients were promoted from
 * a free-text column on projects to a real table — every project with
 * a client now references one of these rows via `client_id`.
 */

export type ClientStatus = 'active' | 'inactive';

export interface Client {
  id: string;
  name_en: string;
  name_ar: string | null;
  type: string | null;
  contact_person: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  status: ClientStatus;
  created_at: string;
  updated_at: string;
}

export interface ClientListParams {
  search?: string;
  status?: ClientStatus;
  type?: string;
  sort?: 'name_en' | 'type' | 'status' | 'created_at';
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface ClientListResponse {
  data: Client[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface ClientCreatePayload {
  name_en: string;
  name_ar?: string | null;
  type?: string | null;
  contact_person?: string | null;
  phone?: string | null;
  email?: string | null;
  address?: string | null;
  status?: ClientStatus;
}

export type ClientUpdatePayload = Partial<ClientCreatePayload>;
