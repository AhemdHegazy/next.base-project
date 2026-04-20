import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import {
  createEmployeeType,
  deleteEmployeeType,
  getEmployeeTypes,
  reorderEmployeeTypes,
  updateEmployeeType,
} from '@/services/employeeTypesGateway';
import type {
  EmployeeTypeCreatePayload,
  EmployeeTypeListParams,
  EmployeeTypeUpdatePayload,
} from '@/types/employeeType';

const KEY = ['employee-types'] as const;

export function useEmployeeTypesList(params: EmployeeTypeListParams = {}) {
  return useQuery({
    queryKey: [...KEY, 'list', params],
    queryFn: () => getEmployeeTypes(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

export function useActiveEmployeeTypesOptions() {
  return useQuery({
    queryKey: [...KEY, 'options'],
    queryFn: () => getEmployeeTypes({ is_active: true, per_page: 100 }),
    staleTime: 5 * 60 * 1000,
  });
}

export function useCreateEmployeeType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (payload: EmployeeTypeCreatePayload) => createEmployeeType(payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useUpdateEmployeeType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: EmployeeTypeUpdatePayload }) =>
      updateEmployeeType(id, payload),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useDeleteEmployeeType() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => deleteEmployeeType(id),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}

export function useReorderEmployeeTypes() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (items: Array<{ id: string; sort_order: number }>) => reorderEmployeeTypes(items),
    onSuccess: () => qc.invalidateQueries({ queryKey: KEY }),
  });
}
