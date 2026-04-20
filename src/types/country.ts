/**
 * Types for the Country reference table.
 */

export interface Country {
  id: string;
  name_en: string;
  name_ar: string | null;
  code: string;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface CountryListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface CountryListResponse {
  data: Country[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface CountryCreatePayload {
  name_en: string;
  name_ar?: string | null;
  code: string;
  is_active?: boolean;
  sort_order?: number;
}

export type CountryUpdatePayload = Partial<CountryCreatePayload>;
