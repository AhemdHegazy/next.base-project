import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createTaskStatus,
  deleteTaskStatus,
  getTaskStatuses,
  reorderTaskStatuses,
  updateTaskStatus,
} from '@/services/tasksGateway';

const STATUSES_KEY = ['task-statuses'] as const;

export function useTaskStatuses() {
  return useQuery({
    queryKey: STATUSES_KEY,
    queryFn: getTaskStatuses,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createTaskStatus,
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}

export function useUpdateTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateTaskStatus>[1] }) =>
      updateTaskStatus(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}

export function useDeleteTaskStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteTaskStatus,
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}

export function useReorderTaskStatuses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: reorderTaskStatuses,
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}
