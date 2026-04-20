/**
 * Types for the Positions reference table.
 */

export interface Position {
  id: string;
  name: string;
  description: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface PositionListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface PositionListResponse {
  data: Position[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface PositionCreatePayload {
  name: string;
  description?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export type PositionUpdatePayload = Partial<PositionCreatePayload>;
