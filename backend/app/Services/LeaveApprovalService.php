<?php

namespace App\Services;

use App\Enums\EmployeeStatus;
use App\Enums\LeaveRequestActionType;
use App\Enums\LeaveRequestStatus;
use App\Exceptions\LeaveWorkflowException;
use App\Models\LeaveRequest;
use App\Models\User;
use App\Notifications\LeaveRequestApprovedNotification;
use App\Notifications\LeaveRequestModificationRequestedNotification;
use App\Notifications\LeaveRequestRejectedNotification;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

/**
 * Reviewer-side decisions: approve / reject / request modification and
 * the approved-leave cancellation decisions.
 *
 * WHO may decide is enforced by LeaveRequestPolicy before we get here;
 * this service enforces the state machine and balance integrity:
 *  - the request row is locked and its status re-checked inside the
 *    transaction, so two simultaneous reviewers can't both win;
 *  - `balance_deducted_at` / `balance_restored_at` markers make the
 *    balance movements idempotent — a double click can never deduct or
 *    restore twice.
 */
class LeaveApprovalService
{
    public function __construct(
        private readonly LeaveBalanceService $balances,
        private readonly LeaveRequestService $requests,
    ) {}

    public function approve(LeaveRequest $request, User $approver): LeaveRequest
    {
        $approved = DB::transaction(function () use ($request, $approver) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if (! $locked->status->isReviewable()) {
                throw LeaveWorkflowException::invalidState(sprintf(
                    'This request is %s and can no longer be approved.',
                    $locked->status->label()
                ));
            }

            if ($locked->employee->status !== EmployeeStatus::Active) {
                throw new LeaveWorkflowException('EMPLOYEE_INACTIVE', 'The employee is no longer active — reject the request instead.');
            }

            $previous = $locked->status;
            $type = $locked->leaveType;

            // Idempotency guard: only deduct once, ever — and only when
            // the request actually reserved balance at submission time
            // (`deducts_balance` snapshot, not the live type flag).
            if ($locked->deducts_balance && $locked->balance_deducted_at === null) {
                try {
                    // Moves the stored per-year split pending → used and
                    // re-validates availability at approval time (the
                    // balance may have shrunk while the request waited).
                    $this->balances->commit($locked->employee, $type, $locked->daysByYear());
                } catch (\DomainException $e) {
                    throw LeaveWorkflowException::insufficientBalance($e->getMessage());
                }
                $locked->balance_deducted_at = now();
            }

            $locked->fill([
                'status' => LeaveRequestStatus::Approved->value,
                'reviewed_by' => $approver->id,
                'reviewed_at' => now(),
            ])->save();

            $this->requests->recordAction($locked, $approver, LeaveRequestActionType::Approved, $previous, LeaveRequestStatus::Approved);

            if ($locked->balance_deducted_at !== null && $locked->deducts_balance) {
                $this->requests->recordAction($locked, $approver, LeaveRequestActionType::BalanceDeducted, metadata: [
                    'days_by_year' => $locked->daysByYear(),
                ]);
            }

            return $locked;
        });

        Log::info('LeaveRequestApproved', ['leave_request_id' => $approved->id, 'approved_by' => $approver->id]);
        $approved->employee->user?->notify(new LeaveRequestApprovedNotification($approved));

        return $approved;
    }

    public function reject(LeaveRequest $request, User $reviewer, string $reason): LeaveRequest
    {
        $rejected = DB::transaction(function () use ($request, $reviewer, $reason) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if (! $locked->status->isReviewable()) {
                throw LeaveWorkflowException::invalidState(sprintf(
                    'This request is %s and can no longer be rejected.',
                    $locked->status->label()
                ));
            }

            $previous = $locked->status;

            // Snapshot flag — a live-config toggle must never strand or
            // fabricate a reservation.
            if ($locked->deducts_balance && $previous->holdsPendingReservation()) {
                $this->balances->release($locked->employee, $locked->leaveType, $locked->daysByYear());
            }

            $locked->fill([
                'status' => LeaveRequestStatus::Rejected->value,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => now(),
                'rejection_reason' => $reason,
            ])->save();

            $this->requests->recordAction($locked, $reviewer, LeaveRequestActionType::Rejected, $previous, LeaveRequestStatus::Rejected, $reason);

            return $locked;
        });

        $rejected->employee->user?->notify(new LeaveRequestRejectedNotification($rejected));

        return $rejected;
    }

    /**
     * Send back to the employee for changes. The pending reservation is
     * KEPT while they edit — releasing it would let a second request
     * consume the held days and strand this one un-resubmittable.
     */
    public function requestModification(LeaveRequest $request, User $reviewer, string $message): LeaveRequest
    {
        $updated = DB::transaction(function () use ($request, $reviewer, $message) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if (! $locked->status->isReviewable()) {
                throw LeaveWorkflowException::invalidState(sprintf(
                    'This request is %s — modification can no longer be requested.',
                    $locked->status->label()
                ));
            }

            $previous = $locked->status;

            $locked->fill([
                'status' => LeaveRequestStatus::ModificationRequested->value,
                'modification_message' => $message,
            ])->save();

            $this->requests->recordAction($locked, $reviewer, LeaveRequestActionType::ModificationRequested, $previous, LeaveRequestStatus::ModificationRequested, $message);

            return $locked;
        });

        $updated->employee->user?->notify(new LeaveRequestModificationRequestedNotification($updated));

        return $updated;
    }

    /** Approve an approved-leave cancellation: restore the balance atomically. */
    public function approveCancellation(LeaveRequest $request, User $reviewer): LeaveRequest
    {
        $cancelled = DB::transaction(function () use ($request, $reviewer) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if ($locked->status !== LeaveRequestStatus::CancellationRequested) {
                throw LeaveWorkflowException::invalidState('No cancellation request is awaiting a decision.');
            }

            // Idempotency guard: restore at most once, and only what was
            // actually deducted — `balance_deducted_at` is the source of
            // truth (a live type-config toggle must not block restore).
            if (
                $locked->balance_deducted_at !== null
                && $locked->balance_restored_at === null
            ) {
                $this->balances->restoreUsed($locked->employee, $locked->leaveType, $locked->daysByYear());
                $locked->balance_restored_at = now();
            }

            $locked->fill([
                'status' => LeaveRequestStatus::Cancelled->value,
                'cancelled_at' => now(),
                'cancelled_by' => $reviewer->id,
            ])->save();

            $this->requests->recordAction($locked, $reviewer, LeaveRequestActionType::Cancelled, LeaveRequestStatus::CancellationRequested, LeaveRequestStatus::Cancelled, 'Cancellation approved.');

            if ($locked->balance_restored_at !== null) {
                $this->requests->recordAction($locked, $reviewer, LeaveRequestActionType::BalanceRestored, metadata: [
                    'days_by_year' => $locked->daysByYear(),
                ]);
            }

            return $locked;
        });

        $cancelled->employee->user?->notify(new \App\Notifications\LeaveRequestCancelledNotification($cancelled, decidedByReviewer: true));

        return $cancelled;
    }

    /** Reject the cancellation — the leave stays approved. */
    public function rejectCancellation(LeaveRequest $request, User $reviewer, ?string $note = null): LeaveRequest
    {
        $kept = DB::transaction(function () use ($request, $reviewer, $note) {
            /** @var LeaveRequest $locked */
            $locked = LeaveRequest::query()->lockForUpdate()->findOrFail($request->id);

            if ($locked->status !== LeaveRequestStatus::CancellationRequested) {
                throw LeaveWorkflowException::invalidState('No cancellation request is awaiting a decision.');
            }

            $locked->fill([
                'status' => LeaveRequestStatus::Approved->value,
                'cancellation_reason' => null,
            ])->save();

            $this->requests->recordAction($locked, $reviewer, LeaveRequestActionType::CancellationRejected, LeaveRequestStatus::CancellationRequested, LeaveRequestStatus::Approved, $note);

            return $locked;
        });

        $kept->employee->user?->notify(new \App\Notifications\LeaveRequestCancellationRejectedNotification($kept, $note));

        return $kept;
    }
}
