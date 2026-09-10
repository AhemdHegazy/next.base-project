/**
 * Leave management types — mirror the Laravel resources exactly
 * (LeaveRequestResource, EmployeeLeaveBalanceResource, LeaveTypeResource,
 * PublicHolidayResource, LeaveCalendarService payloads).
 */

export type LeaveRequestStatus =
  | 'pending'
  | 'modification_requested'
  | 'resubmitted'
  | 'approved'
  | 'rejected'
  | 'cancelled'
  | 'cancellation_requested';

export type LeaveActionType =
  | 'submitted'
  | 'updated'
  | 'approved'
  | 'rejected'
  | 'modification_requested'
  | 'resubmitted'
  | 'cancelled'
  | 'cancellation_requested'
  | 'cancellation_rejected'
  | 'balance_deducted'
  | 'balance_restored';

export interface LeaveType {
  id: string;
  code: string;
  name_en: string;
  name_ar: string | null;
  description: string | null;
  is_paid: boolean;
  requires_attachment: boolean;
  allow_half_day: boolean;
  allow_negative_balance: boolean;
  deduct_from_balance: boolean;
  default_days_per_year: number | null;
  color: string;
  is_active: boolean;
  sort_order: number;
  /** Only present on admin reads (withCount). */
  requests_count?: number;
  balances_count?: number;
  created_at: string | null;
  updated_at: string | null;
}

/** Compact embed on requests / balances. */
export interface LeaveTypeSummary {
  id: string;
  code: string;
  name_en: string;
  name_ar: string | null;
  color: string;
  is_paid?: boolean;
  requires_attachment?: boolean;
  allow_half_day?: boolean;
  allow_negative_balance?: boolean;
  deduct_from_balance?: boolean;
  is_active?: boolean;
}

export interface PublicHoliday {
  id: string;
  name: string;
  name_ar: string | null;
  date: string;
  notes: string | null;
  created_at: string | null;
  updated_at: string | null;
}

export interface LeaveEmployeeSummary {
  id: string;
  employee_code: string;
  display_name: string;
  department: string;
}

export interface LeaveUserSummary {
  id: string;
  name: string;
}

export interface LeaveBalance {
  /** Null for zero-filled placeholders (no allocation row exists yet). */
  id: string | null;
  employee_id: string;
  employee?: LeaveEmployeeSummary | null;
  leave_type_id: string;
  leave_type?: LeaveTypeSummary | null;
  year: number;
  allocated_days: number;
  carried_forward_days: number;
  adjustment_days: number;
  used_days: number;
  pending_days: number;
  /** allocated + carried + adjustment − used − pending (server-derived). */
  available_days: number;
  total_entitlement: number;
  created_at?: string | null;
  updated_at?: string | null;
}

export interface LeaveBalanceAdjustment {
  id: string;
  balance_id: string;
  actor: LeaveUserSummary | null;
  old_values: Record<string, number>;
  new_values: Record<string, number>;
  reason: string;
  created_at: string;
}

export interface LeaveRequestAction {
  id: string;
  action: LeaveActionType;
  previous_status: LeaveRequestStatus | null;
  new_status: LeaveRequestStatus | null;
  comment: string | null;
  metadata: Record<string, unknown> | null;
  actor: LeaveUserSummary | null;
  created_at: string;
}

/** Mirrors LeaveRequestPolicy so the UI only renders honest buttons. */
export interface LeaveAllowedActions {
  can_update: boolean;
  can_resubmit: boolean;
  can_cancel: boolean;
  can_request_cancellation: boolean;
  can_manage_attachment: boolean;
  can_review: boolean;
  can_decide_cancellation: boolean;
}

export interface LeaveBalanceSnapshotEntry {
  year: number;
  requested_days: number;
  available_days: number;
}

export interface LeaveAttachment {
  name: string | null;
  mime_type: string | null;
  /** 15-minute signed URL — open immediately, don't cache. */
  download_url: string;
}

export interface LeaveRequest {
  id: string;
  request_number: string;
  employee_id: string;
  employee?: LeaveEmployeeSummary | null;
  leave_type_id: string;
  leave_type?: LeaveTypeSummary | null;
  start_date: string;
  end_date: string;
  start_half_day: boolean;
  end_half_day: boolean;
  total_days: number;
  days_by_year: Record<string, number>;
  reason: string;
  attachment: LeaveAttachment | null;
  status: LeaveRequestStatus;
  reviewer: LeaveUserSummary | null;
  reviewed_at: string | null;
  rejection_reason: string | null;
  modification_message: string | null;
  employee_response: string | null;
  cancellation_reason: string | null;
  cancelled_at: string | null;
  cancelled_by: LeaveUserSummary | null;
  balance_deducted_at: string | null;
  balance_restored_at: string | null;
  /** Only on the pending-review endpoint. */
  balance_snapshot?: LeaveBalanceSnapshotEntry[] | null;
  allowed_actions: LeaveAllowedActions | null;
  /** Only when the detail endpoint loaded the audit trail. */
  history?: LeaveRequestAction[];
  created_at: string | null;
  updated_at: string | null;
}

export interface LeaveSummary {
  year: number;
  balances: LeaveBalance[];
  upcoming: LeaveRequest[];
  recent: LeaveRequest[];
}

export interface LeaveDurationPreview {
  total: number;
  by_year: Record<string, number>;
  calendar_days: number;
  holidays: number;
  weekend_days: number;
}

/** Privacy-trimmed calendar entry — never carries reasons/attachments. */
export interface LeaveCalendarEntry {
  id: string;
  employee: { id: string; name: string; department: string };
  leave_type: { id: string; code: string; name: string; color: string };
  start_date: string;
  end_date: string;
  start_half_day: boolean;
  end_half_day: boolean;
  total_days: number;
  status: LeaveRequestStatus;
}

export interface LeaveCalendarData {
  entries: LeaveCalendarEntry[];
  holidays: Array<{ id: string; name: string; date: string }>;
}

// ---------------------------------------------------------------------------
// Request params / payloads
// ---------------------------------------------------------------------------

export interface LeaveRequestListParams {
  status?: LeaveRequestStatus;
  leave_type_id?: string;
  employee_id?: string;
  year?: number;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface PendingReviewParams {
  status?: Extract<LeaveRequestStatus, 'pending' | 'resubmitted' | 'cancellation_requested'>;
  leave_type_id?: string;
  employee_id?: string;
  department?: string;
  search?: string;
  from?: string;
  to?: string;
  page?: number;
  per_page?: number;
}

export interface LeaveCalendarParams {
  start: string;
  end: string;
  department?: string;
  leave_type_id?: string;
  employee_id?: string;
  status?: LeaveRequestStatus;
}

export interface SubmitLeaveRequestPayload {
  leave_type_id: string;
  start_date: string;
  end_date: string;
  start_half_day?: boolean;
  end_half_day?: boolean;
  reason: string;
  attachment?: File | null;
}

export interface UpdateLeaveRequestPayload {
  leave_type_id?: string;
  start_date?: string;
  end_date?: string;
  start_half_day?: boolean;
  end_half_day?: boolean;
  reason?: string;
}

export interface ResubmitLeaveRequestPayload extends UpdateLeaveRequestPayload {
  employee_response?: string;
}

export interface LeaveTypePayload {
  code?: string;
  name_en?: string;
  name_ar?: string | null;
  description?: string | null;
  is_paid?: boolean;
  requires_attachment?: boolean;
  allow_half_day?: boolean;
  allow_negative_balance?: boolean;
  deduct_from_balance?: boolean;
  default_days_per_year?: number | null;
  color?: string;
  is_active?: boolean;
  sort_order?: number;
}

export interface PublicHolidayPayload {
  name?: string;
  name_ar?: string | null;
  date?: string;
  notes?: string | null;
}

export interface AllocateLeaveBalancePayload {
  leave_type_id: string;
  year: number;
  allocated_days: number;
  carried_forward_days?: number;
  adjustment_days?: number;
}

export interface BulkAllocateLeaveBalancesPayload {
  year: number;
  leave_type_id?: string;
  roles?: Array<'user' | 'manager' | 'accountant'>;
  employee_ids?: string[];
  user_ids?: string[];
  allocated_days?: number;
  carried_forward_days?: number;
  adjustment_days?: number;
}

export interface UpdateLeaveBalancePayload {
  allocated_days?: number;
  carried_forward_days?: number;
  adjustment_days?: number;
  reason: string;
}

export interface AdminLeaveBalancesParams {
  year?: number;
  leave_type_id?: string;
  employee_id?: string;
  department?: string;
  search?: string;
  page?: number;
  per_page?: number;
}

export interface LeaveExportParams {
  year?: number;
  status?: LeaveRequestStatus;
  leave_type_id?: string;
  department?: string;
  from?: string;
  to?: string;
}

// ---------------------------------------------------------------------------
// Display maps (shared by list + detail + calendar screens)
// ---------------------------------------------------------------------------

export const LEAVE_STATUS_LABELS: Record<LeaveRequestStatus, string> = {
  pending: 'Pending',
  modification_requested: 'Changes requested',
  resubmitted: 'Resubmitted',
  approved: 'Approved',
  rejected: 'Rejected',
  cancelled: 'Cancelled',
  cancellation_requested: 'Cancellation requested',
};

export const LEAVE_STATUS_VARIANTS: Record<
  LeaveRequestStatus,
  'default' | 'secondary' | 'outline' | 'destructive'
> = {
  pending: 'outline',
  modification_requested: 'secondary',
  resubmitted: 'outline',
  approved: 'default',
  rejected: 'destructive',
  cancelled: 'secondary',
  cancellation_requested: 'secondary',
};
