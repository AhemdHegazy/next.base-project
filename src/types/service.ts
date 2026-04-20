/**
 * Types for the Service catalog.
 *
 * Services used to live as a hard-coded array in the frontend
 * (`PROJECT_SERVICE_OPTIONS`) — now they're a real table admins can
 * manage from the admin UI.
 */

export interface Service {
  id: string;
  name_en: string;
  name_ar: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ServiceListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface ServiceListResponse {
  data: Service[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface ServiceCreatePayload {
  name_en: string;
  name_ar?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export type ServiceUpdatePayload = Partial<ServiceCreatePayload>;
