/**
 * Types for the ProjectKind reference table.
 *
 * Replaces the old hard-coded `ProjectKind = 'C' | 'T'` union. Admins
 * can now add new kinds (Steel, MEP, Geotechnical…) from the admin UI.
 * The `code` field is still a short uppercase string so timesheet
 * rows and reports keep their C/T-style labels.
 */

export interface ProjectKind {
  id: string;
  code: string;
  name: string;
  /** Arabic display label, optional — shown when the UI locale is `ar`. */
  name_ar: string | null;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProjectKindListParams {
  search?: string;
  is_active?: boolean;
  page?: number;
  per_page?: number;
}

export interface ProjectKindListResponse {
  data: ProjectKind[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface ProjectKindCreatePayload {
  code: string;
  name: string;
  name_ar?: string | null;
  is_active?: boolean;
  sort_order?: number;
}

export type ProjectKindUpdatePayload = Partial<ProjectKindCreatePayload>;
