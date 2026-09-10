/**
 * Leave management gateway — the only place leave endpoints are called.
 * Components go through the hooks in `src/hooks/useLeave.ts`.
 *
 * Notes:
 * - Every list call that hits a paginated endpoint uses
 *   `laravelGetPaginated` so the `{ data, meta }` envelope survives.
 * - Submissions go as multipart (optional attachment) — booleans are
 *   serialised as '1'/'0' because Laravel's `boolean` rule rejects the
 *   strings 'true'/'false'.
 */
import {
  laravelDelete,
  laravelDownload,
  laravelGet,
  laravelGetPaginated,
  laravelPost,
  laravelPut,
  laravelUpload,
  type LaravelPaginated,
} from '@/integrations/laravel/client';
import type {
  AdminLeaveBalancesParams,
  AllocateLeaveBalancePayload,
  BulkAllocateLeaveBalancesPayload,
  LeaveBalance,
  LeaveBalanceAdjustment,
  LeaveCalendarData,
  LeaveCalendarParams,
  LeaveDurationPreview,
  LeaveExportParams,
  LeaveRequest,
  LeaveRequestListParams,
  LeaveSummary,
  LeaveType,
  LeaveTypePayload,
  PendingReviewParams,
  PublicHoliday,
  PublicHolidayPayload,
  ResubmitLeaveRequestPayload,
  SubmitLeaveRequestPayload,
  UpdateLeaveBalancePayload,
  UpdateLeaveRequestPayload,
} from '@/types/leave';

// ---------------------------------------------------------------------------
// Leave types
// ---------------------------------------------------------------------------

export async function getLeaveTypes(): Promise<LeaveType[]> {
  // Bounded catalog — the backend returns it unpaginated on purpose.
  return await laravelGet<LeaveType[]>('/leave-types');
}

export async function createLeaveType(payload: LeaveTypePayload): Promise<LeaveType> {
  return await laravelPost<LeaveType>('/leave-types', payload);
}

export async function updateLeaveType(id: string, payload: LeaveTypePayload): Promise<LeaveType> {
  return await laravelPut<LeaveType>(`/leave-types/${id}`, payload);
}

export async function deleteLeaveType(id: string): Promise<void> {
  await laravelDelete(`/leave-types/${id}`);
}

// ---------------------------------------------------------------------------
// Public holidays
// ---------------------------------------------------------------------------

export async function getPublicHolidays(params: {
  year?: number;
  page?: number;
  per_page?: number;
} = {}): Promise<LaravelPaginated<PublicHoliday>> {
  return await laravelGetPaginated<PublicHoliday>('/public-holidays', params);
}

export async function createPublicHoliday(payload: PublicHolidayPayload): Promise<PublicHoliday> {
  return await laravelPost<PublicHoliday>('/public-holidays', payload);
}

export async function updatePublicHoliday(
  id: string,
  payload: PublicHolidayPayload,
): Promise<PublicHoliday> {
  return await laravelPut<PublicHoliday>(`/public-holidays/${id}`, payload);
}

export async function deletePublicHoliday(id: string): Promise<void> {
  await laravelDelete(`/public-holidays/${id}`);
}

// ---------------------------------------------------------------------------
// Self-service balances + dashboard
// ---------------------------------------------------------------------------

export async function getMyLeaveBalances(year?: number): Promise<LeaveBalance[]> {
  return await laravelGet<LeaveBalance[]>('/my-leave-balances', year ? { year } : undefined);
}

export async function getMyLeaveSummary(year?: number): Promise<LeaveSummary> {
  return await laravelGet<LeaveSummary>('/my-leave-summary', year ? { year } : undefined);
}

// ---------------------------------------------------------------------------
// Leave requests — employee side
// ---------------------------------------------------------------------------

export async function getLeaveRequests(
  params: LeaveRequestListParams = {},
): Promise<LaravelPaginated<LeaveRequest>> {
  return await laravelGetPaginated<LeaveRequest>(
    '/leave-requests',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getLeaveRequest(id: string): Promise<LeaveRequest> {
  return await laravelGet<LeaveRequest>(`/leave-requests/${id}`);
}

export async function submitLeaveRequest(payload: SubmitLeaveRequestPayload): Promise<LeaveRequest> {
  const formData = new FormData();
  formData.append('leave_type_id', payload.leave_type_id);
  formData.append('start_date', payload.start_date);
  formData.append('end_date', payload.end_date);
  formData.append('start_half_day', payload.start_half_day ? '1' : '0');
  formData.append('end_half_day', payload.end_half_day ? '1' : '0');
  formData.append('reason', payload.reason);
  if (payload.attachment) {
    formData.append('attachment', payload.attachment);
  }

  return await laravelUpload<LeaveRequest>('/leave-requests', formData);
}

export async function updateLeaveRequest(
  id: string,
  payload: UpdateLeaveRequestPayload,
): Promise<LeaveRequest> {
  return await laravelPut<LeaveRequest>(`/leave-requests/${id}`, payload);
}

export async function resubmitLeaveRequest(
  id: string,
  payload: ResubmitLeaveRequestPayload,
): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/resubmit`, payload);
}

export async function cancelLeaveRequest(id: string, reason?: string): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/cancel`, reason ? { reason } : {});
}

export async function requestLeaveCancellation(id: string, reason: string): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/request-cancellation`, { reason });
}

export async function uploadLeaveAttachment(id: string, file: File): Promise<LeaveRequest> {
  const formData = new FormData();
  formData.append('attachment', file);

  return await laravelUpload<LeaveRequest>(`/leave-requests/${id}/attachment`, formData);
}

export async function deleteLeaveAttachment(id: string): Promise<LeaveRequest> {
  return await laravelDelete<LeaveRequest>(`/leave-requests/${id}/attachment`);
}

/** Server-side working-days preview — authoritative, matches submit. */
export async function previewLeaveDuration(params: {
  start_date: string;
  end_date: string;
  start_half_day?: boolean;
  end_half_day?: boolean;
}): Promise<LeaveDurationPreview> {
  return await laravelGet<LeaveDurationPreview>('/leave-requests/preview-duration', {
    start_date: params.start_date,
    end_date: params.end_date,
    // '1'/'0' — Laravel's boolean rule rejects 'true'/'false' strings.
    start_half_day: params.start_half_day ? 1 : 0,
    end_half_day: params.end_half_day ? 1 : 0,
  });
}

// ---------------------------------------------------------------------------
// Review (manager / admin)
// ---------------------------------------------------------------------------

export async function getPendingLeaveReview(
  params: PendingReviewParams = {},
): Promise<LaravelPaginated<LeaveRequest>> {
  return await laravelGetPaginated<LeaveRequest>(
    '/leave-requests/pending-review',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function approveLeaveRequest(id: string): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/approve`);
}

export async function rejectLeaveRequest(id: string, rejectionReason: string): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/reject`, {
    rejection_reason: rejectionReason,
  });
}

export async function requestLeaveModification(
  id: string,
  modificationMessage: string,
): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/request-modification`, {
    modification_message: modificationMessage,
  });
}

export async function approveLeaveCancellation(id: string): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(`/leave-requests/${id}/approve-cancellation`);
}

export async function rejectLeaveCancellation(id: string, note?: string): Promise<LeaveRequest> {
  return await laravelPost<LeaveRequest>(
    `/leave-requests/${id}/reject-cancellation`,
    note ? { note } : {},
  );
}

// ---------------------------------------------------------------------------
// Calendar
// ---------------------------------------------------------------------------

export async function getLeaveCalendar(params: LeaveCalendarParams): Promise<LeaveCalendarData> {
  return await laravelGet<LeaveCalendarData>('/leave-calendar', {
    start: params.start,
    end: params.end,
    department: params.department,
    leave_type_id: params.leave_type_id,
    employee_id: params.employee_id,
    status: params.status,
  });
}

// ---------------------------------------------------------------------------
// Admin balance management
// ---------------------------------------------------------------------------

export async function getAdminLeaveBalances(
  params: AdminLeaveBalancesParams = {},
): Promise<LaravelPaginated<LeaveBalance>> {
  return await laravelGetPaginated<LeaveBalance>(
    '/admin/leave-balances',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}

export async function getEmployeeLeaveBalances(
  employeeId: string,
  year?: number,
): Promise<LeaveBalance[]> {
  return await laravelGet<LeaveBalance[]>(
    `/admin/employees/${employeeId}/leave-balances`,
    year ? { year } : undefined,
  );
}

export async function allocateEmployeeLeaveBalance(
  employeeId: string,
  payload: AllocateLeaveBalancePayload,
): Promise<LeaveBalance> {
  return await laravelPost<LeaveBalance>(`/admin/employees/${employeeId}/leave-balances`, payload);
}

/** Allocate against a login (`users.id`) — used by the leave-balance pickers. */
export async function allocateUserLeaveBalance(
  userId: string,
  payload: AllocateLeaveBalancePayload,
): Promise<LeaveBalance> {
  return await laravelPost<LeaveBalance>(`/admin/leave-balances/for-user/${userId}`, payload);
}

export async function updateLeaveBalance(
  balanceId: string,
  payload: UpdateLeaveBalancePayload,
): Promise<LeaveBalance> {
  return await laravelPut<LeaveBalance>(`/admin/leave-balances/${balanceId}`, payload);
}

export async function bulkAllocateLeaveBalances(
  payload: BulkAllocateLeaveBalancesPayload,
): Promise<{ created: number }> {
  return await laravelPost<{ created: number }>('/admin/leave-balances/bulk-allocate', payload);
}

export async function getLeaveBalanceAdjustments(
  balanceId: string,
  params: { page?: number; per_page?: number } = {},
): Promise<LaravelPaginated<LeaveBalanceAdjustment>> {
  return await laravelGetPaginated<LeaveBalanceAdjustment>(
    `/admin/leave-balances/${balanceId}/adjustments`,
    params,
  );
}

// ---------------------------------------------------------------------------
// Export
// ---------------------------------------------------------------------------

export async function exportLeaveRequestsExcel(
  params: LeaveExportParams = {},
): Promise<{ blob: Blob; filename: string }> {
  return await laravelDownload(
    '/admin/leave-requests/export/excel',
    params as Record<string, string | number | boolean | undefined | null>,
  );
}
