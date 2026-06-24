/**
 * TanStack Query hooks for Project Statuses (mirrors useTaskStatuses).
 *
 * The list query feeds the project form/filter dropdowns and the admin
 * management screen; the mutations are admin-only and invalidate the
 * shared statuses key on success.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createProjectStatus,
  deleteProjectStatus,
  getProjectStatuses,
  reorderProjectStatuses,
  updateProjectStatus,
} from '@/services/projectsGateway';

const STATUSES_KEY = ['project-statuses'] as const;

export function useProjectStatuses() {
  return useQuery({
    queryKey: STATUSES_KEY,
    queryFn: getProjectStatuses,
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateProjectStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: createProjectStatus,
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}

export function useUpdateProjectStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Parameters<typeof updateProjectStatus>[1] }) =>
      updateProjectStatus(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}

export function useDeleteProjectStatus() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: deleteProjectStatus,
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}

export function useReorderProjectStatuses() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: reorderProjectStatuses,
    onSuccess: () => qc.invalidateQueries({ queryKey: STATUSES_KEY }),
  });
}
