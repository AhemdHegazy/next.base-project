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
  /** When false, Overdue / Today badges stay hidden even if due date is today or past. */
  shows_overdue_badge: boolean;
  requires_responsible: boolean;
  requires_accountable: boolean;
  requires_consulted: boolean;
  requires_informed: boolean;
  requires_due_date: boolean;
  created_at?: string;
}

/** Where a viewer sits relative to a task's currently-active RACI stage. */
export type TaskStageState = 'pending' | 'active' | 'completed';

export interface TaskAssignment {
  id: string;
  employee_id: string;
  raci_role: TaskRaciRole;
  /** When this individual holder signed off their part of the stage. */
  completed_at?: string | null;
  completed_by_user_id?: string | null;
  employee?: {
    id: string;
    display_name: string;
    employee_code: string;
    avatar_url?: string | null;
  } | null;
}

/**
 * A person who can be @mentioned in a task comment. Keyed on `user_id`
 * because mentions notify users — an assignee with no linked account cannot
 * be notified and so is never offered.
 */
export interface TaskMentionable {
  user_id: string;
  employee_id: string | null;
  name: string;
  label: string;
}

export interface TaskEmployeeSummary {
  id: string;
  name?: string;
  display_name: string;
  employee_code: string | null;
  avatar_url?: string | null;
}

export type TaskRaciSummary = Record<TaskRaciRole, TaskEmployeeSummary[]>;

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
    project_manager?: { id: string; display_name: string; employee_code?: string | null } | null;
    managers?: TaskEmployeeSummary[];
  } | null;
  title: string;
  description: string | null;
  task_status_id: string;
  status?: TaskStatus | null;
  due_date: string | null;
  reporter_user_id: string | null;
  reporter?: { id: string; name: string } | null;
  order: number;
  assignments?: TaskAssignment[];
  raci?: TaskRaciSummary;
  attachments?: TaskAttachment[];
  attachments_count?: number;
  comments?: TaskComment[];
  comments_count?: number;
  created_at: string;
  updated_at: string;
  /** Total hours logged against this task across every timesheet day-cell. */
  logged_hours?: number;

  // ---- RACI chain ----------------------------------------------------
  // `task_status_id` / `status` above stay the task's REAL status and are
  // what every filter, report and dashboard uses. The fields below are
  // render-time only — see src/components/tasks/viewerStatus.ts.
  /** The RACI role currently holding the task; null when inert or finished. */
  current_raci_role?: TaskRaciRole | null;
  chain_completed_at?: string | null;
  /** The current user's own RACI roles on this task, in chain order. */
  my_raci_roles?: TaskRaciRole[];
  my_stage_state?: TaskStageState | null;
  /** Sign-off progress of the active stage, e.g. 1 of 2 holders done. */
  stage_progress?: { completed: number; total: number } | null;
  /**
   * The status to SHOW the current user. Differs from `task_status_id` in
   * exactly one case: once your own stage is signed off the task reads as
   * Completed to you while it really sits in the next holder's To Do.
   */
  viewer_status_id?: string;
  viewer_status?: TaskStatus | null;
  /** Who the comment box may offer for @mention. Keyed on USER id. */
  mentionables?: TaskMentionable[];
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
  /** `only` = due on/before today & not completed; `exclude` = the rest. */
  overdue?: 'only' | 'exclude';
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
  client_id: string;
  project_id: string;
  title: string;
  description?: string | null;
  task_status_id?: string | null;
  due_date?: string | null;
  assignments?: { employee_id: string; raci_role: TaskRaciRole }[];
}

export type TaskUpdatePayload = Partial<TaskCreatePayload>;

export interface AppNotification {
  id: string;
  type: string;
  data: {
    // `kind` discriminates the notification type. Task kinds are
    // 'task_assigned' | 'task_handed_off' | 'task_chain_completed' |
    // 'task_commented' | 'task_mentioned'; timesheet kinds are
    // 'timesheet_submitted' | 'timesheet_approved' | 'timesheet_rejected'.
    // Rows written before `kind` existed have none — NotificationBell keeps
    // a title fallback for them.
    kind?: string;
    task_id?: string;
    task_title?: string;
    project_id?: string;
    project_name?: string;
    project_code?: string;
    raci_role?: TaskRaciRole;
    due_date?: string | null;
    days_remaining?: number;
    // task_handed_off / task_chain_completed payloads.
    from_raci_role?: TaskRaciRole;
    last_raci_role?: TaskRaciRole;
    completed_by?: string;
    // task_commented / task_mentioned payloads.
    comment_id?: string;
    comment_excerpt?: string;
    author_name?: string;
    // timesheet_* payloads. `total_hours` is decimal hours, as the API
    // stores them everywhere — format with formatDuration() for display.
    timesheet_id?: string;
    week_start_date?: string;
    week_end_date?: string;
    total_hours?: number;
    approver_name?: string;
    // project_hours_exceeded payload.
    estimated_hours?: number;
    actual_hours?: number;
    over_by?: number;
    // leave_* payloads (kinds: leave_request_submitted / approved /
    // rejected / modification_requested / resubmitted / cancelled /
    // cancellation_requested / cancellation_rejected /
    // leave_balance_adjusted).
    leave_request_id?: string;
    request_number?: string;
    employee_name?: string;
    leave_type?: string;
    start_date?: string;
    end_date?: string;
    total_days?: number;
    status?: string;
    rejection_reason?: string;
    modification_message?: string;
    cancellation_reason?: string;
    reason?: string;
    year?: number;
    available_days?: number;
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
