/**
 * Types for the Project module.
 *
 * As of the Phase 1 refactor, client / service / project_kind are
 * real reference tables — the Project type carries both the raw FK
 * ids (for form state) and a lightweight nested summary object (for
 * display). The controller eager-loads each relationship, so the
 * nested objects are always present on responses that go through
 * `ProjectResource::whenLoaded(...)`.
 */

export type ProjectStatus = 'active' | 'archived';

/** Summary shape emitted by ProjectResource for its nested relations. */
export interface ProjectClientSummary {
  id: string;
  name_en: string;
  name_ar: string | null;
}

export interface ProjectServiceSummary {
  id: string;
  name_en: string;
  name_ar: string | null;
}

export interface ProjectKindSummary {
  id: string;
  code: string;
  name: string;
}

export interface ProjectCountrySummary {
  id: string;
  name_en: string;
  name_ar: string | null;
  code: string;
}

export interface Project {
  id: string;
  code: string;
  name: string;

  client_id: string | null;
  service_id: string | null;
  project_kind_id: string;

  country_id: string | null;

  client: ProjectClientSummary | null;
  service: ProjectServiceSummary | null;
  project_kind: ProjectKindSummary | null;
  country: ProjectCountrySummary | null;

  description: string | null;
  address: string | null;
  contact_person_name: string | null;
  contact_person_email: string | null;
  contact_person_phone: string | null;

  /** Relative storage path (debug field — prefer `image_url` for display). */
  image_path: string | null;
  /** Absolute URL resolved by `Storage::url()` on the backend. */
  image_url: string | null;

  status: ProjectStatus;
  created_at: string;
  updated_at: string;
}

/** Query string params accepted by `GET /api/v1/projects`. */
export interface ProjectListParams {
  search?: string;
  status?: ProjectStatus;
  project_kind_id?: string;
  client_id?: string;
  service_id?: string;
  sort?: 'code' | 'name' | 'status' | 'created_at';
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface ProjectListResponse {
  data: Project[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface ProjectCreatePayload {
  code: string;
  name: string;
  client_id?: string | null;
  service_id?: string | null;
  project_kind_id: string;
  country_id?: string | null;
  description?: string | null;
  address?: string | null;
  contact_person_name?: string | null;
  contact_person_email?: string | null;
  contact_person_phone?: string | null;
  status?: ProjectStatus;
}

export type ProjectUpdatePayload = Partial<ProjectCreatePayload>;

/** Human-readable label for the status enum. */
export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'Active',
  archived: 'Archived',
};
