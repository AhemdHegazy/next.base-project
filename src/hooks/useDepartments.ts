import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createDepartment,
  deleteDepartment,
  getDepartments,
  reorderDepartments,
  updateDepartment,
} from '@/services/departmentsGateway';
import type {
  DepartmentCreatePayload,
  DepartmentListParams,
  DepartmentUpdatePayload,
} from '@/types/department';

const KEY = ['departments'] as const;

export function useDepartmentsList(params: DepartmentListParams = {}) {
  return useQuery({
    queryKey: [...KEY, 'list', params],
    queryFn: () => getDepartments(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/** Employee form dropdown — up to 100 active departments in one page. */
export function useActiveDepartmentsOptions() {
  return useQuery({
    queryKey: [...KEY, 'options'],
    queryFn: () => getDepartments({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: DepartmentCreatePayload) => createDepartment(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: DepartmentUpdatePayload }) =>
      updateDepartment(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteDepartment() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteDepartment(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useReorderDepartments() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) => reorderDepartments(items),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
