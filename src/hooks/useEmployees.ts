/**
 * TanStack Query hooks for the Employee module.
 *
 * Every page in the Employee section consumes these — components
 * never call the gateway directly. The mutation hooks invalidate
 * both the list and the affected detail key on success so the UI
 * stays in sync without manual refetches.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import {
  createEmployee,
  createEmployeeAccount,
  deleteEmployee,
  deleteEmployeeAvatar,
  deleteEmployeeIdImage,
  getEmployee,
  getAllEmployeeOptions,
  getAllEmployees,
  getEmployeeProjects,
  getEmployeeTimesheets,
  getEmployees,
  getMyEmployee,
  toggleEmployeeStatus,
  updateEmployee,
  uploadEmployeeAvatar,
  uploadEmployeeIdImage,
  type IdImageSide,
} from '@/services/employeesGateway';
import { useAuth } from '@/contexts/AuthContext';
import type {
  EmployeeCreatePayload,
  EmployeeListParams,
  EmployeeOptionsParams,
  EmployeeRole,
  EmployeeUpdatePayload,
} from '@/types/employee';

const EMPLOYEES_KEY = ['employees'] as const;

const employeeKey = (id: string) => ['employees', id] as const;

export function useEmployeesList(params: EmployeeListParams = {}, enabled = true) {
  return useQuery({
    queryKey: [...EMPLOYEES_KEY, 'list', params],
    queryFn: () => getEmployees(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous, // smooth pagination
    enabled,
  });
}

/**
 * Employees with a login of the given role (or any of the given roles),
 * for picker dropdowns.
 *
 * Backed by `/employees/options`, NOT `/employees` — the list endpoint
 * narrows managers to their own reports, which left a PM staffing a
 * project from an empty dropdown. Options is company-wide for admins
 * and managers alike and returns name + code + role only.
 *
 * Pass an array to get several roles in one request — the project roster
 * picker asks for `['user', 'manager']`.
 *
 * Pages through every options page so a roster larger than the
 * server cap (200) still includes managers and later-seeded staff.
 */
export function useEmployeeOptions(
  role: EmployeeRole | EmployeeRole[],
  enabled = true,
) {
  const params: EmployeeOptionsParams = Array.isArray(role)
    ? { roles: role, status: 'active' }
    : { role, status: 'active' };

  return useQuery({
    queryKey: [...EMPLOYEES_KEY, 'options', 'all', params],
    queryFn: async () => {
      const data = await getAllEmployeeOptions(params);
      return {
        data,
        meta: {
          page: 1,
          per_page: data.length,
          total: data.length,
          last_page: 1,
        },
      };
    },
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}

/**
 * Every employee the caller is allowed to see, for filter dropdowns.
 *
 * Backed by `/employees` (NOT `/employees/options`) precisely because
 * that endpoint *is* manager-scoped: a manager filtering timesheets
 * should only be offered engineers inside their reach, never the whole
 * firm. Pages through the roster so staff past the first page still
 * appear.
 *
 * Shares its key with the Time Tracking report's filter query so the two
 * pages fetch the roster once between them.
 */
export function useEmployeeFilterOptions(enabled = true) {
  return useQuery({
    queryKey: [...EMPLOYEES_KEY, 'filter-options', 'all'],
    queryFn: () => getAllEmployees({ sort: 'full_name_en', direction: 'asc' }),
    staleTime: 5 * 60 * 1000,
    enabled,
  });
}

/**
 * Employees with role=manager — populates the project-form's
 * "Project manager" dropdown.
 */
export function useManagerCandidates(enabled = true) {
  return useEmployeeOptions('manager', enabled);
}

export function useEmployee(id: string | undefined) {
  return useQuery({
    queryKey: id ? employeeKey(id) : ['employees', 'undefined'],
    queryFn: () => getEmployee(id!),
    enabled: !!id,
    staleTime: 60 * 1000,
  });
}

/**
 * Projects this employee is assigned to — powers the Projects tab on
 * the employee detail page.
 */
export function useEmployeeProjects(
  id: string | undefined,
  params: { page?: number; per_page?: number } = {},
) {
  return useQuery({
    queryKey: id ? [...EMPLOYEES_KEY, id, 'projects', params] : ['employees', 'undefined', 'projects'],
    queryFn: () => getEmployeeProjects(id!, params),
    enabled: !!id,
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/**
 * Weekly timesheets owned by this employee — powers the Timesheets
 * tab on the employee detail page.
 */
export function useEmployeeTimesheets(
  id: string | undefined,
  params: { page?: number; per_page?: number; year?: number; status?: string } = {},
) {
  return useQuery({
    queryKey: id
      ? [...EMPLOYEES_KEY, id, 'timesheets', params]
      : ['employees', 'undefined', 'timesheets'],
    queryFn: () => getEmployeeTimesheets(id!, params),
    enabled: !!id,
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
  });
}

/**
 * The authenticated user's own employee record. Used by the engineer
 * self-service `/me` page. Disabled until the user is signed in.
 */
export function useMyEmployee() {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['employees', 'me'],
    queryFn: getMyEmployee,
    enabled: !!user,
    staleTime: 5 * 60 * 1000,
    retry: false, // a 404 means "not provisioned" — don't hammer it
  });
}

export function useCreateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (payload: EmployeeCreatePayload) => createEmployee(payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
    },
  });
}

export function useUpdateEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: EmployeeUpdatePayload }) =>
      updateEmployee(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(variables.id) });
    },
  });
}

export function useDeleteEmployee() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteEmployee(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
    },
  });
}

export function useToggleEmployeeStatus() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => toggleEmployeeStatus(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(id) });
    },
  });
}

export function useCreateEmployeeAccount() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({
      id,
      payload,
    }: {
      id: string;
      payload: { email: string; role: 'user' | 'manager' | 'admin'; password?: string };
    }) => createEmployeeAccount(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(variables.id) });
    },
  });
}

export function useUploadEmployeeAvatar() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadEmployeeAvatar(id, file),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(variables.id) });
    },
  });
}

export function useDeleteEmployeeAvatar() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteEmployeeAvatar(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(id) });
    },
  });
}

export function useUploadEmployeeIdImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, side, file }: { id: string; side: IdImageSide; file: File }) =>
      uploadEmployeeIdImage(id, side, file),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(variables.id) });
    },
  });
}

export function useDeleteEmployeeIdImage() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, side }: { id: string; side: IdImageSide }) =>
      deleteEmployeeIdImage(id, side),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: EMPLOYEES_KEY });
      queryClient.invalidateQueries({ queryKey: employeeKey(variables.id) });
    },
  });
}
