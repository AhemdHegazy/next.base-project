/**
 * Types for the non-billable categories reference table.
 */

export interface NonBillableCategoryRecord {
  id: string;
  name_en: string;
  name_ar: string | null;
  key: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface NonBillableCategoryListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface NonBillableCategoryListResponse {
  data: NonBillableCategoryRecord[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface NonBillableCategoryCreatePayload {
  name_en: string;
  name_ar?: string | null;
  key?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export type NonBillableCategoryUpdatePayload = Partial<NonBillableCategoryCreatePayload>;
