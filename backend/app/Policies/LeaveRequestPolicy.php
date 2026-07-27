<?php

namespace App\Policies;

use App\Enums\LeaveRequestStatus;
use App\Models\LeaveRequest;
use App\Models\User;
use App\Services\ManagerScopeService;

/**
 * RegD ERP role matrix for the LeaveRequest model.
 *
 *               | viewAny | view            | create | update/resubmit/cancel | review (approve/reject/modify)
 *  -------------|---------|-----------------|--------|------------------------|--------------------------------
 *  admin        | ✅      | ✅              | own*   | own                    | ✅ (never own)
 *  manager      | ✅      | ✅              | own*   | own                    | ✅ (never own)
 *  user (eng.)  | ✅ own  | own             | own*   | own                    | ❌
 *  accountant   | ✅ (empty) | ❌           | ❌ (no employee row)         | ❌
 *
 *  * create requires a linked employee record — the employee is always
 *    resolved from the authenticated user, never from request input.
 *
 * Managers are admin-equivalent — `User::hasRole('admin')` accepts them — so
 * the `isAdmin()` branches answer first and reviewer scope no longer limits
 * them. The update/resubmit/cancel row stays owner-only for every role,
 * admins included, and nobody reviews their own request.
 * State-machine legality is re-checked under row lock in the services;
 * the policy adds it here too so `allowed_actions` renders truthfully.
 */
class LeaveRequestPolicy
{
    public function __construct(
        private readonly ManagerScopeService $managerScope,
    ) {}

    public function viewAny(User $user): bool
    {
        // Every role gets a list — the controller scopes it per role.
        return true;
    }

    public function view(User $user, LeaveRequest $leaveRequest): bool
    {
        if ($user->isAdmin()) {
            return true;
        }

        if ($this->ownsRequest($user, $leaveRequest)) {
            return true;
        }

        if ($user->isManager()) {
            return $this->inScope($user, $leaveRequest);
        }

        return false;
    }

    public function create(User $user): bool
    {
        // Any role with a linked employee record may request leave.
        // Accountants have none by design.
        return $user->employee !== null;
    }

    public function update(User $user, LeaveRequest $leaveRequest): bool
    {
        return $this->ownsRequest($user, $leaveRequest)
            && $leaveRequest->status === LeaveRequestStatus::Pending;
    }

    public function resubmit(User $user, LeaveRequest $leaveRequest): bool
    {
        return $this->ownsRequest($user, $leaveRequest)
            && $leaveRequest->status === LeaveRequestStatus::ModificationRequested;
    }

    /** Change / remove the attachment while the request is editable. */
    public function manageAttachment(User $user, LeaveRequest $leaveRequest): bool
    {
        return $this->ownsRequest($user, $leaveRequest)
            && $leaveRequest->status->isEditableByOwner();
    }

    public function cancel(User $user, LeaveRequest $leaveRequest): bool
    {
        return $this->ownsRequest($user, $leaveRequest)
            && $leaveRequest->status->isDirectlyCancellable();
    }

    public function requestCancellation(User $user, LeaveRequest $leaveRequest): bool
    {
        // Not-yet-started leave only (today counts as not started —
        // matches the service's under-lock check).
        return $this->ownsRequest($user, $leaveRequest)
            && $leaveRequest->status === LeaveRequestStatus::Approved
            && ($leaveRequest->start_date->isFuture() || $leaveRequest->start_date->isToday());
    }

    /** Approve / reject / request modification. Never on your own request. */
    public function review(User $user, LeaveRequest $leaveRequest): bool
    {
        if (! $leaveRequest->status->isReviewable()) {
            return false;
        }

        return $this->isEligibleReviewer($user, $leaveRequest);
    }

    /** Decide an approved-leave cancellation request. */
    public function decideCancellation(User $user, LeaveRequest $leaveRequest): bool
    {
        if ($leaveRequest->status !== LeaveRequestStatus::CancellationRequested) {
            return false;
        }

        return $this->isEligibleReviewer($user, $leaveRequest);
    }

    // ----------------------------------------------------------------
    // Helpers
    // ----------------------------------------------------------------

    private function isEligibleReviewer(User $user, LeaveRequest $leaveRequest): bool
    {
        // No self-approval, ever — even for admins (same rule as
        // timesheets: the customer requires a second pair of eyes).
        if ($this->ownsRequest($user, $leaveRequest)) {
            return false;
        }

        if ($user->isAdmin()) {
            return true;
        }

        if ($user->isManager()) {
            return $this->inScope($user, $leaveRequest);
        }

        return false;
    }

    private function ownsRequest(User $user, LeaveRequest $leaveRequest): bool
    {
        return $user->employee?->id === $leaveRequest->employee_id;
    }

    private function inScope(User $user, LeaveRequest $leaveRequest): bool
    {
        return in_array($leaveRequest->employee_id, $this->managerScope->scopedEmployeeIds($user), true);
    }
}
