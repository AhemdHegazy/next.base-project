export type TaskRaciRole = 'responsible' | 'accountable' | 'consulted' | 'informed';

export const RACI_ROLE_LABELS: Record<TaskRaciRole, string> = {
  responsible: 'Responsible',
  accountable: 'Accountable',
  consulted: 'Consulted',
  informed: 'Informed',
};

export interface TaskStatus {
  id: string;
  name: string;
  color: string;
  order: number;
  is_default: boolean;
  is_terminal: boolean;
  created_at?: string;
}

export interface TaskAssignment {
  id: string;
  employee_id: string;
  raci_role: TaskRaciRole;
  employee?: {
    id: string;
    display_name: string;
    employee_code: string;
    avatar_url?: string | null;
  } | null;
}

export interface TaskAttachment {
  id: string;
  task_id: string;
  file_name: string;
  mime_type: string;
  file_size_bytes: number;
  url: string;
  uploaded_by_user_id: string | null;
  uploaded_by?: { id: string; name: string } | null;
  created_at: string;
}

export interface TaskComment {
  id: string;
  task_id: string;
  user_id: string | null;
  user?: { id: string; name: string } | null;
  comment: string;
  created_at: string;
  updated_at: string;
}

export interface Task {
  id: string;
  project_id: string;
  project?: {
    id: string;
    name: string;
    code: string;
    client?: { id: string; name_en: string; name_ar: string | null } | null;
    project_manager?: { id: string; display_name: string } | null;
  } | null;
  title: string;
  description: string | null;
  task_status_id: string;
  status?: TaskStatus | null;
  admin_due_date: string | null;
  engineer_due_date: string | null;
  reporter_user_id: string | null;
  reporter?: { id: string; name: string } | null;
  order: number;
  assignments?: TaskAssignment[];
  attachments?: TaskAttachment[];
  attachments_count?: number;
  comments?: TaskComment[];
  comments_count?: number;
  created_at: string;
  updated_at: string;
  /** Total hours logged against this task across every timesheet day-cell. */
  logged_hours?: number;
  // Per-record capability flags computed by TaskResource from TaskPolicy for
  // the current user. Drive every action button off these, never off roles.
  can_edit?: boolean;
  can_delete?: boolean;
  can_change_status?: boolean;
  can_edit_assignments?: boolean;
}

/** One row of the per-task logged-hours breakdown (a single day-cell slice). */
export interface TaskTimeAllocation {
  id: string;
  task_id: string;
  hours: number;
  notes: string | null;
  work_date: string | null;
  timesheet_id: string | null;
  timesheet_status: string | null;
  employee: {
    id: string;
    display_name: string;
    employee_code: string;
  } | null;
}

export interface TaskTimeAllocationListResponse {
  data: TaskTimeAllocation[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface TaskListParams {
  project_id?: string;
  client_id?: string;
  /** Multi-select variants used by the task filter bar. */
  project_ids?: string[];
  client_ids?: string[];
  assignee_employee_ids?: string[];
  status_id?: string;
  raci_role?: TaskRaciRole;
  assignee_employee_id?: string;
  reporter_user_id?: string;
  search?: string;
  /** Inclusive lower bound for the due-date range (YYYY-MM-DD). */
  due_from?: string;
  /** Inclusive upper bound for the due-date range (YYYY-MM-DD). */
  due_to?: string;
  /**
   * Which column the due-date range applies to. Defaults to
   * `engineer_due_date` server-side (the date engineers work to);
   * pass `admin_due_date` to filter on the admin deadline instead.
   */
  due_date_field?: 'engineer_due_date' | 'admin_due_date';
  sort?: string;
  direction?: 'asc' | 'desc';
  page?: number;
  per_page?: number;
}

export interface TaskListResponse {
  data: Task[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}

export interface TaskCreatePayload {
  project_id: string;
  title: string;
  description?: string | null;
  task_status_id?: string | null;
  admin_due_date?: string | null;
  engineer_due_date?: string | null;
  assignments?: { employee_id: string; raci_role: TaskRaciRole }[];
}

export type TaskUpdatePayload = Partial<TaskCreatePayload>;

export interface AppNotification {
  id: string;
  type: string;
  data: {
    // `kind` discriminates non-task notifications (e.g.
    // 'project_hours_exceeded'); task notifications omit it.
    kind?: string;
    task_id?: string;
    task_title?: string;
    project_id?: string;
    project_name?: string;
    project_code?: string;
    raci_role?: TaskRaciRole;
    due_date?: string | null;
    days_remaining?: number;
    // project_hours_exceeded payload.
    estimated_hours?: number;
    actual_hours?: number;
    over_by?: number;
  };
  read_at: string | null;
  created_at: string;
}

export interface NotificationListResponse {
  data: AppNotification[];
  meta: {
    page: number;
    per_page: number;
    total: number;
    last_page: number;
  };
}
