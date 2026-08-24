/**
 * Types for the Employee Types reference table.
 */

export interface EmployeeType {
  id: string;
  code: string;
  name: string;
  pay_scheme: 'full_time' | 'part_time' | 'freelance';
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface EmployeeTypeListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface EmployeeTypeListResponse {
  data: EmployeeType[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface EmployeeTypeCreatePayload {
  code: string;
  name: string;
  pay_scheme: 'full_time' | 'part_time' | 'freelance';
  description?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export type EmployeeTypeUpdatePayload = Partial<EmployeeTypeCreatePayload>;
