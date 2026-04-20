/**
 * Types for the Departments reference table.
 */

export interface Department {
  id: string;
  name: string;
  code: string | null;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface DepartmentListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface DepartmentListResponse {
  data: Department[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface DepartmentCreatePayload {
  name: string;
  code?: string | null;
  description?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export type DepartmentUpdatePayload = Partial<DepartmentCreatePayload>;
