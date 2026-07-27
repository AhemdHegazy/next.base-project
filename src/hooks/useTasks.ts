import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  addTaskComment,
  changeTaskStatus,
  createTask,
  deleteTask,
  deleteTaskAttachment,
  deleteTaskComment,
  getAllProjectTasks,
  getAllTasks,
  getProjectTasks,
  getTask,
  getTaskComments,
  getTaskTimeAllocations,
  getTasks,
  reorderTask,
  updateTask,
  uploadTaskAttachment,
} from '@/services/tasksGateway';
import type { Task, TaskListParams, TaskListResponse } from '@/types/task';

const TASKS_KEY = ['tasks'] as const;
const taskKey = (id: string) => ['tasks', id] as const;

export function useTasksList(params: TaskListParams = {}) {
  return useQuery({
    queryKey: [...TASKS_KEY, 'list', params],
    queryFn: () => getTasks(params),
    staleTime: 60 * 1000,
    placeholderData: (prev) => prev,
  });
}

/**
 * Every task matching `params`, fetched across all pages — for the kanban
 * board, which groups tasks into status columns client-side and therefore
 * needs the full set (the list endpoint caps `per_page` at 100).
 */
export function useAllTasksList(params: TaskListParams = {}) {
  return useQuery({
    queryKey: [...TASKS_KEY, 'all', params],
    queryFn: () => getAllTasks(params),
    staleTime: 60 * 1000,
    placeholderData: (prev) => prev,
  });
}

export function useProjectTasksList(projectId: string, params: TaskListParams = {}) {
  return useQuery({
    queryKey: [...TASKS_KEY, 'project', projectId, params],
    queryFn: () => getProjectTasks(projectId, params),
    staleTime: 60 * 1000,
    placeholderData: (prev) => prev,
    enabled: !!projectId,
  });
}

/**
 * Every task in a project, fetched across all pages — for the timesheet task
 * picker, which filters/groups client-side and needs the full set (the
 * `/projects/{id}/tasks` endpoint caps `per_page` at 100).
 */
export function useAllProjectTasksList(projectId: string, params: TaskListParams = {}) {
  return useQuery({
    queryKey: [...TASKS_KEY, 'project', projectId, 'all', params],
    queryFn: () => getAllProjectTasks(projectId, params),
    staleTime: 60 * 1000,
    placeholderData: (prev) => prev,
    enabled: !!projectId,
  });
}

export function useTask(id: string | undefined) {
  return useQuery({
    queryKey: id ? taskKey(id) : ['tasks', '__none__'],
    queryFn: () => getTask(id!),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

export function useCreateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createTask,
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useUpdateTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateTask>[1] }) =>
      updateTask(id, payload),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: taskKey(vars.id) });
    },
  });
}

export function useDeleteTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteTask,
    onSuccess: (_data, deletedTaskId) => {
      qc.removeQueries({ queryKey: taskKey(deletedTaskId) });
      qc.setQueriesData({ queryKey: TASKS_KEY }, (old: unknown) =>
        removeTaskFromCachedData(old, deletedTaskId),
      );
      qc.invalidateQueries({ queryKey: TASKS_KEY });
    },
  });
}

function removeTaskFromCachedData(old: unknown, deletedTaskId: string): unknown {
  if (Array.isArray(old)) {
    return old.filter((task): task is Task => isTask(task) && task.id !== deletedTaskId);
  }

  if (!isTaskListResponse(old)) {
    return old;
  }

  const nextData = old.data.filter(task => task.id !== deletedTaskId);
  if (nextData.length === old.data.length) {
    return old;
  }

  const nextTotal = Math.max(0, old.meta.total - 1);
  const nextLastPage = Math.max(1, Math.ceil(nextTotal / Math.max(old.meta.per_page, 1)));

  return {
    ...old,
    data: nextData,
    meta: {
      ...old.meta,
      total: nextTotal,
      last_page: nextLastPage,
      page: Math.min(old.meta.page, nextLastPage),
    },
  };
}

function isTask(value: unknown): value is Task {
  return typeof value === 'object'
    && value !== null
    && 'id' in value
    && typeof (value as { id?: unknown }).id === 'string';
}

function isTaskListResponse(value: unknown): value is TaskListResponse {
  return typeof value === 'object'
    && value !== null
    && Array.isArray((value as { data?: unknown }).data)
    && typeof (value as { meta?: { total?: unknown } }).meta?.total === 'number'
    && typeof (value as { meta?: { per_page?: unknown } }).meta?.per_page === 'number'
    && typeof (value as { meta?: { page?: unknown } }).meta?.page === 'number';
}

export function useChangeTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, statusId }: { id: string; statusId: string }) =>
      changeTaskStatus(id, statusId),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: TASKS_KEY });
      qc.invalidateQueries({ queryKey: taskKey(vars.id) });
    },
  });
}

export function useReorderTask() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, order }: { id: string; order: number }) => reorderTask(id, order),
    onSuccess: () => qc.invalidateQueries({ queryKey: TASKS_KEY }),
  });
}

export function useUploadTaskAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, file }: { taskId: string; file: File }) =>
      uploadTaskAttachment(taskId, file),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: taskKey(vars.taskId) });
      qc.invalidateQueries({ queryKey: TASKS_KEY });
    },
  });
}

export function useDeleteTaskAttachment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, attachmentId }: { taskId: string; attachmentId: string }) =>
      deleteTaskAttachment(taskId, attachmentId),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: taskKey(vars.taskId) });
    },
  });
}

/**
 * Per-task logged-hours breakdown for the Task Detail "Logged hours"
 * panel. Paginated; optional employee filter (admin/manager view).
 */
export function useTaskTimeAllocations(
  taskId: string | undefined,
  params: { page?: number; per_page?: number; employee_id?: string } = {},
) {
  return useQuery({
    queryKey: ['task-time-allocations', taskId, params],
    queryFn: () => getTaskTimeAllocations(taskId!, params),
    enabled: !!taskId,
    staleTime: 30 * 1000,
    placeholderData: (prev) => prev,
  });
}

export function useTaskComments(taskId: string, page = 1) {
  return useQuery({
    queryKey: ['task-comments', taskId, page],
    queryFn: () => getTaskComments(taskId, { page, per_page: 25 }),
    enabled: !!taskId,
    staleTime: 30 * 1000,
  });
}

export function useAddTaskComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, comment }: { taskId: string; comment: string }) =>
      addTaskComment(taskId, comment),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['task-comments', vars.taskId] });
      qc.invalidateQueries({ queryKey: taskKey(vars.taskId) });
    },
  });
}

export function useDeleteTaskComment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ taskId, commentId }: { taskId: string; commentId: string }) =>
      deleteTaskComment(taskId, commentId),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['task-comments', vars.taskId] });
    },
  });
}
