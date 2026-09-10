/**
 * TanStack Query hooks for the Leave module.
 *
 * Convention (same as useEmployees): hooks own query keys + cache
 * invalidation; toasts live in the pages via mutate() callbacks so each
 * screen can phrase success/error copy for its own context.
 *
 * Everything invalidates under the shared ['leave'] root because most
 * mutations touch several surfaces at once (a decision changes the
 * request, the balances, the pending inbox AND the calendar).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';

import {
  allocateEmployeeLeaveBalance,
  allocateUserLeaveBalance,
  approveLeaveCancellation,
  approveLeaveRequest,
  bulkAllocateLeaveBalances,
  cancelLeaveRequest,
  createLeaveType,
  createPublicHoliday,
  deleteLeaveAttachment,
  deleteLeaveType,
  deletePublicHoliday,
  getAdminLeaveBalances,
  getEmployeeLeaveBalances,
  getLeaveBalanceAdjustments,
  getLeaveCalendar,
  getLeaveRequest,
  getLeaveRequests,
  getLeaveTypes,
  getMyLeaveBalances,
  getMyLeaveSummary,
  getPendingLeaveReview,
  getPublicHolidays,
  previewLeaveDuration,
  rejectLeaveCancellation,
  rejectLeaveRequest,
  requestLeaveCancellation,
  requestLeaveModification,
  resubmitLeaveRequest,
  submitLeaveRequest,
  updateLeaveBalance,
  updateLeaveRequest,
  updateLeaveType,
  updatePublicHoliday,
  uploadLeaveAttachment,
} from '@/services/leaveGateway';
import type {
  AdminLeaveBalancesParams,
  AllocateLeaveBalancePayload,
  BulkAllocateLeaveBalancesPayload,
  LeaveCalendarParams,
  LeaveRequestListParams,
  LeaveTypePayload,
  PendingReviewParams,
  PublicHolidayPayload,
  ResubmitLeaveRequestPayload,
  SubmitLeaveRequestPayload,
  UpdateLeaveBalancePayload,
  UpdateLeaveRequestPayload,
} from '@/types/leave';

const LEAVE_KEY = ['leave'] as const;
const requestKey = (id: string) => ['leave', 'requests', id] as const;

// ---------------------------------------------------------------------------
// Queries
// ---------------------------------------------------------------------------

export function useLeaveTypes() {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'types'],
    queryFn: getLeaveTypes,
    staleTime: 5 * 60 * 1000, // stable config catalog
  });
}

export function usePublicHolidays(params: { year?: number; page?: number; per_page?: number } = {}) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'holidays', params],
    queryFn: () => getPublicHolidays(params),
    staleTime: 5 * 60 * 1000,
    placeholderData: (previous) => previous,
  });
}

export function useMyLeaveBalances(year?: number) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'balances', 'my', year ?? 'current'],
    queryFn: () => getMyLeaveBalances(year),
    staleTime: 60 * 1000,
  });
}

export function useMyLeaveSummary(year?: number) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'summary', year ?? 'current'],
    queryFn: () => getMyLeaveSummary(year),
    staleTime: 60 * 1000,
  });
}

export function useLeaveRequestsList(params: LeaveRequestListParams = {}) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'requests', 'list', params],
    queryFn: () => getLeaveRequests(params),
    staleTime: 60 * 1000,
    placeholderData: (previous) => previous, // smooth pagination
  });
}

export function useLeaveRequest(id: string | undefined) {
  return useQuery({
    queryKey: requestKey(id ?? ''),
    queryFn: () => getLeaveRequest(id!),
    enabled: !!id,
  });
}

export function usePendingLeaveReview(params: PendingReviewParams = {}) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'pending-review', params],
    queryFn: () => getPendingLeaveReview(params),
    staleTime: 30 * 1000,
    placeholderData: (previous) => previous,
  });
}

/**
 * Badge count for the sidebar — how many requests await *this* user's
 * decision. Deliberately reuses `/leave-requests/pending-review` with
 * `per_page: 1` and reads `meta.total` (same recipe as
 * `useOverdueTasksCount`), so there is no new endpoint to maintain and the
 * server keeps owning the scoping: managers see only their
 * ManagerScopeService reach, and everyone's own requests are excluded, so
 * the count can never include a request you are not allowed to decide.
 *
 * Keyed under LEAVE_KEY so the existing leave invalidators already refresh
 * it after an approve/reject — the badge drops the moment you act.
 */
export function usePendingLeaveReviewCount(enabled = true) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'pending-review', 'count'],
    queryFn: () => getPendingLeaveReview({ per_page: 1 }),
    staleTime: 60 * 1000,
    refetchInterval: 60 * 1000,
    // Polling a hidden tab is wasted load.
    refetchIntervalInBackground: false,
    enabled,
  });
}

export function useLeaveCalendar(params: LeaveCalendarParams, enabled = true) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'calendar', params],
    queryFn: () => getLeaveCalendar(params),
    staleTime: 60 * 1000,
    enabled,
    placeholderData: (previous) => previous, // keep grid while month-flipping
  });
}

/** Live working-days preview for the request form. */
export function useLeaveDurationPreview(
  params: { start_date?: string; end_date?: string; start_half_day?: boolean; end_half_day?: boolean },
) {
  const ready = !!params.start_date && !!params.end_date && params.start_date <= params.end_date;

  return useQuery({
    queryKey: [...LEAVE_KEY, 'duration-preview', params],
    queryFn: () =>
      previewLeaveDuration({
        start_date: params.start_date!,
        end_date: params.end_date!,
        start_half_day: params.start_half_day,
        end_half_day: params.end_half_day,
      }),
    enabled: ready,
    staleTime: 60 * 1000,
    retry: false,
  });
}

export function useAdminLeaveBalances(params: AdminLeaveBalancesParams = {}) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'admin-balances', params],
    queryFn: () => getAdminLeaveBalances(params),
    staleTime: 60 * 1000,
    placeholderData: (previous) => previous,
  });
}

export function useEmployeeLeaveBalances(employeeId: string | undefined, year?: number) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'employee-balances', employeeId ?? '', year ?? 'all'],
    queryFn: () => getEmployeeLeaveBalances(employeeId!, year),
    enabled: !!employeeId,
  });
}

export function useLeaveBalanceAdjustments(
  balanceId: string | undefined,
  params: { page?: number; per_page?: number } = {},
) {
  return useQuery({
    queryKey: [...LEAVE_KEY, 'balance-adjustments', balanceId ?? '', params],
    queryFn: () => getLeaveBalanceAdjustments(balanceId!, params),
    enabled: !!balanceId,
    placeholderData: (previous) => previous,
  });
}

// ---------------------------------------------------------------------------
// Mutations — all invalidate the ['leave'] root (see header comment).
// ---------------------------------------------------------------------------

function useLeaveInvalidation() {
  const queryClient = useQueryClient();

  return () => queryClient.invalidateQueries({ queryKey: LEAVE_KEY });
}

function usePublicHolidayInvalidation() {
  const queryClient = useQueryClient();

  return () => {
    queryClient.invalidateQueries({ queryKey: LEAVE_KEY });
    queryClient.invalidateQueries({ queryKey: ['work-rules', 'months'] });
    queryClient.invalidateQueries({ queryKey: ['timesheets'] });
  };
}

export function useSubmitLeaveRequest() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (payload: SubmitLeaveRequestPayload) => submitLeaveRequest(payload),
    onSuccess: invalidate,
  });
}

export function useUpdateLeaveRequest() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: UpdateLeaveRequestPayload }) =>
      updateLeaveRequest(id, payload),
    onSuccess: invalidate,
  });
}

export function useResubmitLeaveRequest() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ResubmitLeaveRequestPayload }) =>
      resubmitLeaveRequest(id, payload),
    onSuccess: invalidate,
  });
}

export function useCancelLeaveRequest() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason?: string }) => cancelLeaveRequest(id, reason),
    onSuccess: invalidate,
  });
}

export function useRequestLeaveCancellation() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      requestLeaveCancellation(id, reason),
    onSuccess: invalidate,
  });
}

export function useUploadLeaveAttachment() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, file }: { id: string; file: File }) => uploadLeaveAttachment(id, file),
    onSuccess: invalidate,
  });
}

export function useDeleteLeaveAttachment() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (id: string) => deleteLeaveAttachment(id),
    onSuccess: invalidate,
  });
}

export function useApproveLeaveRequest() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (id: string) => approveLeaveRequest(id),
    onSuccess: invalidate,
  });
}

export function useRejectLeaveRequest() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => rejectLeaveRequest(id, reason),
    onSuccess: invalidate,
  });
}

export function useRequestLeaveModification() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, message }: { id: string; message: string }) =>
      requestLeaveModification(id, message),
    onSuccess: invalidate,
  });
}

export function useApproveLeaveCancellation() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (id: string) => approveLeaveCancellation(id),
    onSuccess: invalidate,
  });
}

export function useRejectLeaveCancellation() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, note }: { id: string; note?: string }) => rejectLeaveCancellation(id, note),
    onSuccess: invalidate,
  });
}

export function useCreateLeaveType() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (payload: LeaveTypePayload) => createLeaveType(payload),
    onSuccess: invalidate,
  });
}

export function useUpdateLeaveType() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: LeaveTypePayload }) =>
      updateLeaveType(id, payload),
    onSuccess: invalidate,
  });
}

export function useDeleteLeaveType() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (id: string) => deleteLeaveType(id),
    onSuccess: invalidate,
  });
}

export function useCreatePublicHoliday() {
  const invalidate = usePublicHolidayInvalidation();

  return useMutation({
    mutationFn: (payload: PublicHolidayPayload) => createPublicHoliday(payload),
    onSuccess: invalidate,
  });
}

export function useUpdatePublicHoliday() {
  const invalidate = usePublicHolidayInvalidation();

  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: PublicHolidayPayload }) =>
      updatePublicHoliday(id, payload),
    onSuccess: invalidate,
  });
}

export function useDeletePublicHoliday() {
  const invalidate = usePublicHolidayInvalidation();

  return useMutation({
    mutationFn: (id: string) => deletePublicHoliday(id),
    onSuccess: invalidate,
  });
}

export function useAllocateEmployeeLeaveBalance() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ employeeId, payload }: { employeeId: string; payload: AllocateLeaveBalancePayload }) =>
      allocateEmployeeLeaveBalance(employeeId, payload),
    onSuccess: invalidate,
  });
}

export function useAllocateUserLeaveBalance() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ userId, payload }: { userId: string; payload: AllocateLeaveBalancePayload }) =>
      allocateUserLeaveBalance(userId, payload),
    onSuccess: invalidate,
  });
}

export function useUpdateLeaveBalance() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: ({ balanceId, payload }: { balanceId: string; payload: UpdateLeaveBalancePayload }) =>
      updateLeaveBalance(balanceId, payload),
    onSuccess: invalidate,
  });
}

export function useBulkAllocateLeaveBalances() {
  const invalidate = useLeaveInvalidation();

  return useMutation({
    mutationFn: (payload: BulkAllocateLeaveBalancesPayload) =>
      bulkAllocateLeaveBalances(payload),
    onSuccess: invalidate,
  });
}
