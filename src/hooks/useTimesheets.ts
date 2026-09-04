/**
 * TanStack Query hooks for the Time Tracking module.
 *
 * Mutations invalidate both the list query and the affected detail
 * key so the UI stays in sync after submit / approve / reject.
 */

import {
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query';
import { useAuth } from '@/contexts/AuthContext';
import { useCanSeeCompensation } from '@/hooks/usePermission';
import {
  approveTimesheet,
  bulkSaveEntries,
  createOrGetTimesheet,
  deleteTimesheet,
  getMonthlySalaries,
  getMonthlySummary,
  getMyAssignedProjects,
  getTimesheet,
  getTimesheets,
  getTimesheetSalary,
  rejectTimesheet,
  submitTimesheet,
  reopenTimesheet,
} from '@/services/timesheetsGateway';
import type { BulkSaveRow, TimesheetListParams } from '@/types/timesheet';

const TIMESHEETS_KEY = ['timesheets'] as const;
const timesheetKey = (id: string) => ['timesheets', id] as const;
const timesheetSalaryKey = (id: string) => ['timesheets', id, 'salary'] as const;

export function useTimesheetsList(
  params: TimesheetListParams = {},
  options?: { enabled?: boolean },
) {
  return useQuery({
    queryKey: [...TIMESHEETS_KEY, 'list', params],
    queryFn: () => getTimesheets(params),
    staleTime: 60 * 1000,
    placeholderData: previous => previous,
    enabled: options?.enabled ?? true,
  });
}

export function useTimesheet(id: string | undefined) {
  return useQuery({
    queryKey: id ? timesheetKey(id) : ['timesheets', 'undefined'],
    queryFn: () => getTimesheet(id!),
    enabled: !!id,
    staleTime: 30 * 1000,
  });
}

export function useCreateOrGetTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: createOrGetTimesheet,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
    },
  });
}

export function useDeleteTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => deleteTimesheet(id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
    },
  });
}

/**
 * Save (or auto-save) the grid. Returns the updated timesheet so the
 * caller can update local state with the recomputed totals.
 *
 * Also invalidates the salary preview key so the grid header shows
 * fresh pay numbers after the server's regular/OT split.
 */
export function useBulkSaveEntries() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ timesheetId, rows }: { timesheetId: string; rows: BulkSaveRow[] }) =>
      bulkSaveEntries(timesheetId, rows),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: timesheetKey(variables.timesheetId) });
      queryClient.invalidateQueries({ queryKey: timesheetSalaryKey(variables.timesheetId) });
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
      // A save can push a project over (or back under) its estimate, so
      // refresh the assigned-projects list that drives the grid's red
      // row highlight, plus the dashboard over-estimate section.
      queryClient.invalidateQueries({ queryKey: ['my-assigned-projects'] });
      queryClient.invalidateQueries({ queryKey: ['dashboard', 'projects-over-estimate'] });
    },
  });
}

/** Submit through a cut-off date. `throughDate` omitted means the whole week. */
export function useSubmitTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, throughDate }: { id: string; throughDate?: string | null }) =>
      submitTimesheet(id, throughDate),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: timesheetKey(id) });
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
      // The weekly pay preview keys off what has been approved, which a
      // partial submit moves.
      queryClient.invalidateQueries({ queryKey: timesheetSalaryKey(id) });
    },
  });
}

/** Reviewer reopens a locked range so the engineer can correct it. */
export function useReopenTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, fromDate, reason }: { id: string; fromDate: string; reason: string }) =>
      reopenTimesheet(id, fromDate, reason),
    onSuccess: (_data, { id }) => {
      queryClient.invalidateQueries({ queryKey: timesheetKey(id) });
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
      queryClient.invalidateQueries({ queryKey: timesheetSalaryKey(id) });
    },
  });
}

export function useApproveTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: (id: string) => approveTimesheet(id),
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: timesheetKey(id) });
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
    },
  });
}

export function useRejectTimesheet() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectTimesheet(id, reason),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: timesheetKey(variables.id) });
      queryClient.invalidateQueries({ queryKey: TIMESHEETS_KEY });
    },
  });
}

/**
 * Projects the authenticated engineer is assigned to. Used by the
 * grid to populate the "add project" dropdown.
 */
export function useMyAssignedProjects(enabled = true) {
  const { user } = useAuth();

  return useQuery({
    queryKey: ['my-assigned-projects'],
    queryFn: getMyAssignedProjects,
    enabled: !!user && enabled,
    staleTime: 5 * 60 * 1000,
  });
}

export function useMonthlySummary(year: number, month: number) {
  return useQuery({
    queryKey: ['timesheets', 'summary', year, month],
    queryFn: () => getMonthlySummary(year, month),
    staleTime: 60 * 1000,
  });
}

/**
 * Weekly salary preview for a timesheet. Auto-invalidated by
 * `useBulkSaveEntries`.
 *
 * Admin-only, and the check is on the literal role: managers are
 * admin-equivalent everywhere else in Time Tracking, but no money is shown
 * in this module to a manager or an engineer. `TimesheetPolicy::viewSalary`
 * enforces the same rule server-side — the gate here only keeps non-admins
 * from firing a request that would 403.
 */
export function useTimesheetSalary(id: string | undefined) {
  const canSee = useCanSeeCompensation();

  return useQuery({
    queryKey: id ? timesheetSalaryKey(id) : ['timesheets', 'undefined', 'salary'],
    queryFn: () => getTimesheetSalary(id!),
    enabled: !!id && canSee,
    staleTime: 30 * 1000,
  });
}

/** Per-employee monthly salaries — payroll.view or employees.view_salary. */
export function useMonthlySalaries(year: number, month: number) {
  const canSee = useCanSeeCompensation();

  return useQuery({
    queryKey: ['timesheets', 'summary', year, month, 'salaries'],
    queryFn: () => getMonthlySalaries(year, month),
    enabled: canSee,
    staleTime: 60 * 1000,
  });
}
