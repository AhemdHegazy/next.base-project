<?php

namespace App\Http\Resources;

use App\Models\LeaveRequest;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;
use Illuminate\Support\Facades\URL;

/**
 * Full request payload for owners / reviewers / admins. Everyone who
 * receives this resource has already passed LeaveRequestPolicy::view —
 * the shared calendar uses a separate, privacy-trimmed shape instead
 * (LeaveCalendarService), so reasons and attachments never leak there.
 *
 * `allowed_actions` mirrors the policy so the frontend only renders
 * buttons the backend will actually accept.
 *
 * @mixin LeaveRequest
 */
class LeaveRequestResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $user = $request->user();

        return [
            'id' => $this->id,
            'request_number' => $this->request_number,
            'employee_id' => $this->employee_id,
            'employee' => $this->whenLoaded('employee', fn () => $this->employee ? [
                'id' => $this->employee->id,
                'employee_code' => $this->employee->employee_code,
                'display_name' => $this->employee->display_name,
                'department' => $this->employee->department,
            ] : null),
            'leave_type_id' => $this->leave_type_id,
            'leave_type' => $this->whenLoaded('leaveType', fn () => $this->leaveType ? [
                'id' => $this->leaveType->id,
                'code' => $this->leaveType->code,
                'name_en' => $this->leaveType->name_en,
                'name_ar' => $this->leaveType->name_ar,
                'color' => $this->leaveType->color,
                'is_paid' => (bool) $this->leaveType->is_paid,
                'requires_attachment' => (bool) $this->leaveType->requires_attachment,
                'allow_half_day' => (bool) $this->leaveType->allow_half_day,
                'deduct_from_balance' => (bool) $this->leaveType->deduct_from_balance,
            ] : null),
            'start_date' => $this->start_date?->toDateString(),
            'end_date' => $this->end_date?->toDateString(),
            'start_half_day' => (bool) $this->start_half_day,
            'end_half_day' => (bool) $this->end_half_day,
            'total_days' => (float) $this->total_days,
            // Object cast — JsonResource::filter() would reindex an
            // all-numeric-keyed ARRAY ({"2026": 5} → [5]).
            'days_by_year' => (object) $this->daysByYear(),
            'reason' => $this->reason,
            'attachment' => $this->attachment_path ? [
                'name' => $this->attachment_name,
                'mime_type' => $this->attachment_mime_type,
                // Signed, short-lived; the signature is the auth on the
                // download route (same pattern as project attachments).
                'download_url' => URL::temporarySignedRoute(
                    'leave-requests.attachment.download',
                    now()->addMinutes(15),
                    ['leaveRequest' => $this->id]
                ),
            ] : null,
            'status' => $this->status?->value,
            'reviewer' => $this->whenLoaded('reviewer', fn () => $this->reviewer ? [
                'id' => $this->reviewer->id,
                'name' => $this->reviewer->name,
            ] : null),
            'reviewed_at' => $this->reviewed_at?->toIso8601String(),
            'rejection_reason' => $this->rejection_reason,
            'modification_message' => $this->modification_message,
            'employee_response' => $this->employee_response,
            'cancellation_reason' => $this->cancellation_reason,
            'cancelled_at' => $this->cancelled_at?->toIso8601String(),
            'cancelled_by' => $this->whenLoaded('cancelledBy', fn () => $this->cancelledBy ? [
                'id' => $this->cancelledBy->id,
                'name' => $this->cancelledBy->name,
            ] : null),
            'balance_deducted_at' => $this->balance_deducted_at?->toIso8601String(),
            'balance_restored_at' => $this->balance_restored_at?->toIso8601String(),
            // Reviewer screens: per-year available balance for this
            // request's type, bulk-loaded by the controller (transient
            // attribute — same trick as timesheets' budget_warnings).
            'balance_snapshot' => $this->resource->getAttribute('balance_snapshot'),
            'allowed_actions' => $user ? [
                'can_update' => $user->can('update', $this->resource),
                'can_resubmit' => $user->can('resubmit', $this->resource),
                'can_cancel' => $user->can('cancel', $this->resource),
                'can_request_cancellation' => $user->can('requestCancellation', $this->resource),
                'can_manage_attachment' => $user->can('manageAttachment', $this->resource),
                'can_review' => $user->can('review', $this->resource),
                'can_decide_cancellation' => $user->can('decideCancellation', $this->resource),
            ] : null,
            'history' => LeaveRequestActionResource::collection($this->whenLoaded('actions')),
            'created_at' => $this->created_at?->toIso8601String(),
            'updated_at' => $this->updated_at?->toIso8601String(),
        ];
    }
}
