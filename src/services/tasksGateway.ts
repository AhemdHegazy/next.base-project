import {
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
  laravelPatch,
  laravelDelete,
  laravelUpload,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import {
  DEFAULT_TASK_SORT,
  DEFAULT_TASK_SORT_DIRECTION,
} from '@/utils/taskDueDateSort';
import type {
  Task,
  TaskAttachment,
  TaskComment,
  TaskCreatePayload,
  TaskListParams,
  TaskListResponse,
  TaskStatus,
  TaskTimeAllocationListResponse,
  TaskUpdatePayload,
  AppNotification,
  NotificationListResponse,
} from '@/types/task';
import type { EmployeeOption } from '@/types/employee';

// ── Task Statuses ──────────────────────────────────────────────────────────────

export async function getTaskStatuses(): Promise<TaskStatus[]> {
  return laravelGet<TaskStatus[]>('/task-statuses');
}

export async function createTaskStatus(payload: {
  name: string;
  color: string;
  order?: number;
  is_default?: boolean;
  is_terminal?: boolean;
  shows_overdue_badge?: boolean;
  requires_responsible?: boolean;
  requires_accountable?: boolean;
  requires_consulted?: boolean;
  requires_informed?: boolean;
  requires_due_date?: boolean;
}): Promise<TaskStatus> {
  return laravelPost<TaskStatus>('/admin/task-statuses', payload);
}

export async function updateTaskStatus(
  id: string,
  payload: Partial<{
    name: string;
    color: string;
    order: number;
    is_default: boolean;
    is_terminal: boolean;
    shows_overdue_badge: boolean;
    requires_responsible: boolean;
    requires_accountable: boolean;
    requires_consulted: boolean;
    requires_informed: boolean;
    requires_due_date: boolean;
  }>,
): Promise<TaskStatus> {
  return laravelPut<TaskStatus>(`/admin/task-statuses/${id}`, payload);
}

export async function deleteTaskStatus(id: string): Promise<void> {
  return laravelDelete(`/admin/task-statuses/${id}`);
}

export async function reorderTaskStatuses(ids: string[]): Promise<void> {
  return laravelPut('/admin/task-statuses/reorder', { ids });
}

// ── Tasks ──────────────────────────────────────────────────────────────────────

/** API hard cap on `per_page` (see ListTasksRequest `max:100`). */
const TASKS_MAX_PER_PAGE = 100;

function withDefaultTaskSort(params: TaskListParams): TaskListParams {
  return {
    ...params,
    sort: params.sort ?? DEFAULT_TASK_SORT,
    direction: params.direction ?? DEFAULT_TASK_SORT_DIRECTION,
  };
}

/** Never send `per_page` above the API max — oversized values 422. */
function clampTaskListParams(params: TaskListParams): TaskListParams {
  if (params.per_page === undefined) {
    return params;
  }

  return {
    ...params,
    per_page: Math.min(Math.max(params.per_page, 1), TASKS_MAX_PER_PAGE),
  };
}

export async function getTasks(params: TaskListParams = {}): Promise<TaskListResponse> {
  return laravelGetPaginated<Task>(
    '/tasks',
    withDefaultTaskSort(clampTaskListParams(params)),
  );
}

/** Distinct managers + engineers on visible tasks — task filter assignee picker. */
export async function getTaskAssigneeOptions(): Promise<EmployeeOption[]> {
  return laravelGet<EmployeeOption[]>('/tasks/assignee-options');
}

export async function getProjectTasks(
  projectId: string,
  params: TaskListParams = {},
): Promise<TaskListResponse> {
  return laravelGetPaginated<Task>(
    `/projects/${projectId}/tasks`,
    withDefaultTaskSort(clampTaskListParams(params)),
  );
}

/**
 * Fetch EVERY task matching `params` by paging through the list at the
 * API's max page size. The kanban board needs all tasks at once (columns
 * are grouped client-side), but the endpoint caps `per_page` at 100, so a
 * single oversized request 422s. This walks the pages instead — page 1
 * first to learn `last_page`, then the rest in parallel — so the board
 * stays correct without silently truncating beyond 100 tasks.
 */
export async function getAllTasks(params: TaskListParams = {}): Promise<Task[]> {
  const first = await getTasks({ ...params, page: 1, per_page: TASKS_MAX_PER_PAGE });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getTasks({ ...params, page: i + 2, per_page: TASKS_MAX_PER_PAGE }),
    ),
  );

  return [first.data, ...rest.map((r) => r.data)].flat();
}

/**
 * Like {@link getAllTasks} but scoped to a single project. The task picker
 * (timesheet cell allocation) groups/filters tasks client-side and needs the
 * full set, but `/projects/{id}/tasks` caps `per_page` at 100 — a single
 * oversized request 422s. Page through at the max page size instead.
 */
export async function getAllProjectTasks(
  projectId: string,
  params: TaskListParams = {},
): Promise<Task[]> {
  const first = await getProjectTasks(projectId, { ...params, page: 1, per_page: TASKS_MAX_PER_PAGE });
  const lastPage = first.meta.last_page ?? 1;
  if (lastPage <= 1) {
    return first.data;
  }

  const rest = await Promise.all(
    Array.from({ length: lastPage - 1 }, (_, i) =>
      getProjectTasks(projectId, { ...params, page: i + 2, per_page: TASKS_MAX_PER_PAGE }),
    ),
  );

  return [first.data, ...rest.map((r) => r.data)].flat();
}

export async function getTask(id: string): Promise<Task> {
  return laravelGet<Task>(`/tasks/${id}`);
}

export async function createTask(payload: TaskCreatePayload): Promise<Task> {
  return laravelPost<Task>('/tasks', payload);
}

export async function updateTask(id: string, payload: TaskUpdatePayload): Promise<Task> {
  return laravelPut<Task>(`/tasks/${id}`, payload);
}

export async function deleteTask(id: string): Promise<void> {
  return laravelDelete(`/tasks/${id}`);
}

export async function changeTaskStatus(id: string, statusId: string): Promise<Task> {
  return laravelPatch<Task>(`/tasks/${id}/status`, { task_status_id: statusId });
}

export async function reorderTask(id: string, order: number): Promise<Task> {
  return laravelPut<Task>(`/tasks/${id}/order`, { order });
}

/**
 * GET /api/v1/tasks/{id}/time-allocations — paginated per-day breakdown
 * of timesheet hours logged against a task. `meta` survives via
 * `laravelGetPaginated`. Numeric DECIMAL hours are coerced at the
 * boundary (Laravel serializes them as strings).
 */
export async function getTaskTimeAllocations(
  taskId: string,
  params: { page?: number; per_page?: number; employee_id?: string } = {},
): Promise<TaskTimeAllocationListResponse> {
  const res = await laravelGetPaginated<TaskTimeAllocationListResponse['data'][number]>(
    `/tasks/${taskId}/time-allocations`,
    params,
  );
  return {
    ...res,
    data: res.data.map((row) => ({ ...row, hours: Number(row.hours) || 0 })),
  };
}

// ── Task Attachments ───────────────────────────────────────────────────────────

export async function uploadTaskAttachment(taskId: string, file: File): Promise<TaskAttachment> {
  const formData = new FormData();
  formData.append('file', file);
  return laravelUpload<TaskAttachment>(`/tasks/${taskId}/attachments`, formData);
}

export async function deleteTaskAttachment(taskId: string, attachmentId: string): Promise<void> {
  return laravelDelete(`/tasks/${taskId}/attachments/${attachmentId}`);
}

// ── Task Comments ──────────────────────────────────────────────────────────────

export async function getTaskComments(
  taskId: string,
  params: { page?: number; per_page?: number } = {},
): Promise<LaravelPaginated<TaskComment>> {
  return laravelGetPaginated<TaskComment>(`/tasks/${taskId}/comments`, params);
}

export async function addTaskComment(taskId: string, comment: string): Promise<TaskComment> {
  return laravelPost<TaskComment>(`/tasks/${taskId}/comments`, { comment });
}

export async function deleteTaskComment(taskId: string, commentId: string): Promise<void> {
  return laravelDelete(`/tasks/${taskId}/comments/${commentId}`);
}

// ── Notifications ──────────────────────────────────────────────────────────────

export async function getNotifications(
  params: { page?: number; per_page?: number } = {},
): Promise<NotificationListResponse> {
  return laravelGetPaginated<AppNotification>('/notifications', params);
}

export async function markNotificationRead(id: string): Promise<void> {
  return laravelPost(`/notifications/${id}/read`);
}

export async function markAllNotificationsRead(): Promise<void> {
  return laravelPost('/notifications/read-all');
}
